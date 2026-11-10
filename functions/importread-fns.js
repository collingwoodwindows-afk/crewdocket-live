// importRead — "snap your notebook": read customers out of photos or pasted
// text so an owner never retypes their book. Used by Your files on
// crewdocket.com. Signed-in owners and office staff only.
//
//   GET  → { ok, on }
//   POST (Bearer ID token) { images?: [{ media_type, data }], text? }
//   → { ok, customers: [{ name, phone, email, address, notes, unsure }], unreadable, comment }
//
// Nothing is saved here: the page shows the list, the owner unticks what's
// wrong, and the page writes the customers itself. The photos and text are
// passed to the model and dropped.
//
// Reading handwriting is the hardest thing CrewDocket asks of a model, so this
// runs on IMPORT_MODEL (default claude-fable-5-2), not the gateway's everyday
// model. Each business gets IMPORTS_PER_DAY reads (default 15); the operator's
// AI kill switch applies. Metered on the business like every AI call.
'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const AI = require('./lib/ai/gateway.js');
const AQ = require('./lib/aiquote.js');
const IR = require('./lib/importread.js');
const H = require('./lib/http.js');

const IMPORT_MODEL = defineString('IMPORT_MODEL', { default: 'claude-fable-5-2' });
const PER_DAY = defineString('IMPORTS_PER_DAY', { default: '15' });
const OFFICE = ['owner', 'admin', 'sales'];

exports.importRead = onRequest({ invoker: 'public', secrets: [AI.ANTHROPIC_API_KEY], timeoutSeconds: 300, memory: '512MiB', maxInstances: 4 }, async (req, res) => {
  if (H.cors(req, res, { headers: 'Content-Type, Authorization' })) return;
  const on = AI.configured() && !(await AI.platformOff());
  if (req.method === 'GET') { res.set('Cache-Control', 'public, max-age=120'); return res.status(200).json({ ok: true, on }); }
  if (req.method !== 'POST') return H.fail(res, 405, 'method');
  if (!on) return H.fail(res, 503, 'off');

  let me;
  try {
    const bearer = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!bearer) return H.fail(res, 401, 'unauthenticated');
    const t = await admin.auth().verifyIdToken(bearer);
    if (!t.org) return H.fail(res, 403, 'no-org');
    me = { uid: t.uid, org: t.org, role: t.role || 'cleaner' };
  } catch (e) { return H.fail(res, 401, 'unauthenticated'); }
  if (!OFFICE.includes(me.role)) return H.fail(res, 403, 'office-only');

  const photos = AQ.photoBlocks(req.body && req.body.images);
  if (photos.error) return H.fail(res, 400, photos.error);
  const inp = IR.input(req.body, photos.blocks.length);
  if (inp.error) return H.fail(res, 400, inp.error);

  const cap = Math.max(1, parseInt(PER_DAY.value(), 10) || 15);
  if (!(await AI.allow(me.org, 'import', cap))) return H.fail(res, 429, 'daily-cap');

  const content = [...photos.blocks, { type: 'text', text: IR.userText({ photos: photos.blocks.length, hasText: !!inp.text }) + (inp.text ? '\n\n' + inp.text : '') }];
  let response;
  try {
    // A full page of customers is a long answer: stream it so the request can't time out mid-way.
    response = await AI.client({ timeout: 280000 }).beta.messages.stream({
      model: String(IMPORT_MODEL.value() || AI.model()),
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: IR.SYSTEM,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: IR.SCHEMA } },
      messages: [{ role: 'user', content }]
    }).finalMessage();
  } catch (e) {
    const busy = e instanceof AI.SDK.RateLimitError;
    logger.error('importRead: call failed', { org: me.org, status: e && e.status, err: String(e && e.message).slice(0, 200) });
    return H.fail(res, busy ? 429 : 502, busy ? 'busy' : 'failed');
  }
  await AI.meter(me.org, 'import', response.usage);

  if (response.stop_reason === 'refusal') return H.fail(res, 422, 'declined');
  if (response.stop_reason === 'max_tokens') return H.fail(res, 413, 'too-much');
  let raw = null;
  for (const block of response.content || []) {
    if (block.type === 'text' && block.text) { try { raw = JSON.parse(block.text); } catch (_) { raw = null; } }
  }
  if (!raw) { logger.warn('importRead: no usable answer', { org: me.org, stop: response.stop_reason }); return H.fail(res, 502, 'failed'); }
  const out = IR.tidy(raw);
  logger.info('importRead: read', { org: me.org, photos: photos.blocks.length, text: !!inp.text, customers: out.customers.length, unreadable: out.unreadable });
  return res.status(200).json({ ok: true, ...out });
});
