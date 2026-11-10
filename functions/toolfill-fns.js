// toolFill — "type it like you'd text it": an owner describes a job in their
// own words and the free invoice or quote maker on crewdocket.com fills itself
// in. Public (no sign-in), fenced the same way as houseCount:
//
//   GET  → { ok, on }
//   POST { tool: 'invoice'|'quote', text } → { ok, fields: {...}, empty }
//
//   - the operator's AI kill switch (platform/ai {off:true})
//   - TOOL_FILLS_PER_IP a day from one address (default 15)
//   - TOOL_FILL_DAILY_CAP a day in total (default 300; 0 turns it off)
//   - the text is passed to the model and dropped: nothing is stored or logged
//
// Metered under the business id 'public-tools' (orgs/public-tools/usage/ai-YYYY-MM).
'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const AI = require('./lib/ai/gateway.js');
const TF = require('./lib/toolfill.js');
const H = require('./lib/http.js');

const PER_IP = defineString('TOOL_FILLS_PER_IP', { default: '15' });
const DAILY_CAP = defineString('TOOL_FILL_DAILY_CAP', { default: '300' });
const ORG = 'public-tools';
const num = (p, d) => { const n = parseInt(p.value(), 10); return Number.isFinite(n) && n >= 0 ? n : d; };

exports.toolFill = onRequest({ invoker: 'public', secrets: [AI.ANTHROPIC_API_KEY], timeoutSeconds: 90, memory: '256MiB', maxInstances: 4 }, async (req, res) => {
  if (H.cors(req, res)) return;
  const cap = num(DAILY_CAP, 300);
  const on = cap > 0 && AI.configured() && !(await AI.platformOff());
  if (req.method === 'GET') { res.set('Cache-Control', 'public, max-age=120'); return res.status(200).json({ ok: true, on }); }
  if (req.method !== 'POST') return H.fail(res, 405, 'method');
  if (!on) return H.fail(res, 503, 'off');

  const inp = TF.input(req.body);
  if (inp.error) return H.fail(res, 400, inp.error);

  const rateLimited = H.makeRateLimited(admin.firestore());
  if (await rateLimited('toolfill', H.callerIp(req), { windowMs: 24 * 3600e3, max: Math.max(1, num(PER_IP, 15)) })) return H.fail(res, 429, 'your-limit');
  if (!(await AI.allow(ORG, 'toolfill', cap))) return H.fail(res, 429, 'busy-today');

  let response;
  try {
    response = await AI.client({ timeout: 70000 }).beta.messages.create({
      model: AI.model(),
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: TF.SYSTEMS[inp.tool],
      // Reading shorthand into fields: matching, not deep reasoning.
      output_config: { effort: 'low', format: { type: 'json_schema', schema: TF.SCHEMAS[inp.tool] } },
      messages: [{ role: 'user', content: inp.text }]
    });
  } catch (e) {
    const busy = e instanceof AI.SDK.RateLimitError;
    logger.error('toolFill: call failed', { tool: inp.tool, status: e && e.status, err: String(e && e.message).slice(0, 200) });
    return H.fail(res, busy ? 429 : 502, busy ? 'busy' : 'failed');
  }
  await AI.meter(ORG, 'toolfill', response.usage);

  if (response.stop_reason === 'refusal') return H.fail(res, 422, 'declined');
  let raw = null;
  for (const block of response.content || []) {
    if (block.type === 'text' && block.text) { try { raw = JSON.parse(block.text); } catch (_) { raw = null; } }
  }
  if (!raw) { logger.warn('toolFill: no usable answer', { tool: inp.tool, stop: response.stop_reason }); return H.fail(res, 502, 'failed'); }
  const fields = TF.clean(inp.tool, raw);
  return res.status(200).json({ ok: true, fields, empty: !TF.hasContent(inp.tool, fields) });
});
