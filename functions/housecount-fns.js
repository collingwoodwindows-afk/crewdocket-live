// houseCount — count the windows in photos of a house, for the free Price a
// house tool on crewdocket.com. Public (no sign-in), so it is fenced:
//
//   GET  → { ok, on }                          is counting available right now?
//   POST { images: [{ media_type, data }] }   1–4 photos, shrunk in the browser first
//   → { ok, photos: [{ shows, usable, ground, second, third, large, skylights }], totals, storeys, notes }
//
//   - the operator's AI kill switch (platform/ai {off:true}) stops it within a minute
//   - PHOTO_COUNTS_PER_IP a day from one address (default 5)
//   - PHOTO_COUNT_DAILY_CAP a day in total (default 150; 0 turns the feature off)
//   - photos are passed to the model and dropped: nothing is stored, nothing logged but counts
//
// Usage is metered like every AI call, under the business id 'public-tools'
// (orgs/public-tools/usage/ai-YYYY-MM), so the spend is visible on /platform.
'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const AI = require('./lib/ai/gateway.js');
const AQ = require('./lib/aiquote.js');
const HC = require('./lib/housecount.js');
const H = require('./lib/http.js');

const PER_IP = defineString('PHOTO_COUNTS_PER_IP', { default: '5' });
const DAILY_CAP = defineString('PHOTO_COUNT_DAILY_CAP', { default: '150' });
// Counting windows on a real house is hard seeing: it runs on the strongest model, not the everyday one.
const COUNT_MODEL = defineString('PHOTO_COUNT_MODEL', { default: 'claude-fable-5-2' });
const ORG = 'public-tools';
const num = (p, d) => { const n = parseInt(p.value(), 10); return Number.isFinite(n) && n >= 0 ? n : d; };

exports.houseCount = onRequest({ invoker: 'public', secrets: [AI.ANTHROPIC_API_KEY], timeoutSeconds: 120, memory: '512MiB', maxInstances: 4 }, async (req, res) => {
  if (H.cors(req, res)) return;
  const cap = num(DAILY_CAP, 150);
  const on = cap > 0 && AI.configured() && !(await AI.platformOff());
  // The page asks first, and only shows the photo card when counting is on.
  if (req.method === 'GET') { res.set('Cache-Control', 'public, max-age=120'); return res.status(200).json({ ok: true, on }); }
  if (req.method !== 'POST') return H.fail(res, 405, 'method');
  if (!on) return H.fail(res, 503, 'off');

  const photos = AQ.photoBlocks(req.body && req.body.images);
  if (photos.error || !photos.blocks.length) return H.fail(res, 400, photos.error || 'no-photos');

  const rateLimited = H.makeRateLimited(admin.firestore());
  if (await rateLimited('housecount', H.callerIp(req), { windowMs: 24 * 3600e3, max: Math.max(1, num(PER_IP, 5)) })) return H.fail(res, 429, 'your-limit');
  if (!(await AI.allow(ORG, 'housecount', cap))) return H.fail(res, 429, 'busy-today');

  let response;
  try {
    response = await AI.client({ timeout: 100000 }).beta.messages.create({
      model: String(COUNT_MODEL.value() || AI.model()),
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: HC.SYSTEM,
      // Counting needs care; the answer itself is small.
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: HC.SCHEMA } },
      messages: [{ role: 'user', content: [...photos.blocks, { type: 'text', text: HC.userText(photos.blocks.length) }] }]
    });
  } catch (e) {
    const busy = e instanceof AI.SDK.RateLimitError;
    logger.error('houseCount: call failed', { status: e && e.status, err: String(e && e.message).slice(0, 200) });
    return H.fail(res, busy ? 429 : 502, busy ? 'busy' : 'failed');
  }
  await AI.meter(ORG, 'housecount', response.usage);

  if (response.stop_reason === 'refusal') return H.fail(res, 422, 'declined');
  let raw = null;
  for (const block of response.content || []) {
    if (block.type === 'text' && block.text) { try { raw = JSON.parse(block.text); } catch (_) { raw = null; } }
  }
  if (!raw) { logger.warn('houseCount: no usable answer', { stop: response.stop_reason }); return H.fail(res, 502, 'failed'); }
  const out = HC.tally(raw, photos.blocks.length);
  logger.info('houseCount: counted', { photos: photos.blocks.length, usable: out.usable, windows: out.totals.windows });
  return res.status(200).json({ ok: true, ...out });
});
