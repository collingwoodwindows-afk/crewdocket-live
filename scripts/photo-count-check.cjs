#!/usr/bin/env node
// One real call to the live houseCount function with a photo, printing what
// came back. Costs a few cents on the Anthropic account.
// Usage: node scripts/photo-count-check.cjs path/to/house.jpg [more.jpg ...]
'use strict';
const fs = require('fs');
const files = process.argv.slice(2);
if (!files.length) { console.error('Give it one to four photos.'); process.exit(1); }
(async () => {
  const URL_ = 'https://us-central1-crewdocket.cloudfunctions.net/houseCount';
  const probe = await fetch(URL_, { headers: { Origin: 'https://crewdocket.com' } }).then((r) => r.json()).catch((e) => ({ error: e.message }));
  console.log('available:', JSON.stringify(probe));
  if (!probe.on) return;
  const images = files.map((f) => ({ media_type: /\.png$/i.test(f) ? 'image/png' : 'image/jpeg', data: fs.readFileSync(f).toString('base64') }));
  const t0 = Date.now();
  const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://crewdocket.com' }, body: JSON.stringify({ images }) });
  const j = await r.json().catch(() => ({}));
  console.log('status', r.status, 'in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  console.log(JSON.stringify(j, null, 2));
})();
