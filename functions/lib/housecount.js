// The pure half of housecount-fns.js: what Claude is asked, the shape of its
// answer, and how per-photo counts become the numbers Price a house fills in.
// Plain node; tested in test/housecount.test.cjs.
'use strict';

const MAX_PER_FIELD = 80;
const FIELDS = ['ground', 'second', 'third', 'large', 'skylights'];

const SYSTEM = `You count windows in photos of a house for a window cleaner who is pricing the job.

The cleaner is standing outside with a phone. They upload one to four photos, usually one per side of the house. Your counts fill in a pricing form, and the cleaner checks them before quoting, so an honest count with a clear note about what you could not see is far more useful than a confident guess.

How to count, for each photo separately:
- Count each window opening that would be cleaned as one window. A unit with several panes inside one frame is one window. A bay or bow window counts as one window per separate glazed section.
- ground: ordinary windows on the ground floor, including basement windows that are visible.
- second: ordinary windows on the second floor.
- third: windows on a third floor, in a gable or attic, or dormers: anything that needs a tall ladder.
- large: picture windows, floor-to-ceiling glass, and glass patio or sliding doors. Put these here and leave them out of the floor counts, whichever floor they are on.
- skylights: glazing set into the roof.
- Leave out glass in ordinary entry doors and garage doors, and windows on neighbouring buildings, vehicles or sheds.
- Count only what you can see. If part of the wall is hidden by a tree, a vehicle, the photo's edge, glare or darkness, count what is visible and say what was hidden in the notes.

For each photo also say in a few words what it shows ("front of a two-storey brick house"), and set usable to false if it is not a photo of a building's exterior or is too dark or blurred to count from; give zeros for an unusable photo.

Then give storeys for the house as a whole (1, 2 or 3; a bungalow with a walk-out basement is 1), and notes: short, plain sentences the cleaner should read before trusting the count, such as a hidden section, two photos that look like the same side (so those windows may be counted twice), or a side of the house with no photo. No more than four notes, and none if there is nothing to flag.

Describe only the building. Do not describe people, read out house numbers or licence plates, or guess the location.`;

const int = { type: 'integer' };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['photos', 'storeys', 'notes'],
  properties: {
    photos: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['shows', 'usable', 'ground', 'second', 'third', 'large', 'skylights'],
        properties: { shows: { type: 'string' }, usable: { type: 'boolean' }, ground: int, second: int, third: int, large: int, skylights: int }
      }
    },
    storeys: int,
    notes: { type: 'array', items: { type: 'string' } }
  }
};

const userText = (n) => (n === 1 ? 'One photo of the house. Count it.' : `${n} photos of the house, in the order they were added. Count each one.`);

const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const count = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_PER_FIELD) : 0; };

/**
 * The model's answer, checked and summed.
 * @param {object} raw     parsed JSON from the model
 * @param {number} sent    how many photos were sent
 * @returns {{ photos: object[], totals: object, storeys: number, notes: string[], usable: number }}
 */
function tally(raw, sent) {
  const list = raw && Array.isArray(raw.photos) ? raw.photos.slice(0, Math.max(0, sent)) : [];
  const photos = list.map((p) => {
    const usable = !!(p && p.usable === true);
    const row = { shows: clean(p && p.shows, 90), usable };
    for (const f of FIELDS) row[f] = usable ? count(p[f]) : 0;
    return row;
  });
  const totals = {};
  for (const f of FIELDS) totals[f] = photos.reduce((s, p) => s + p[f], 0);
  totals.windows = totals.ground + totals.second + totals.third + totals.large;
  const st = Math.round(Number(raw && raw.storeys));
  const storeys = st >= 3 ? 3 : st === 2 ? 2 : 1;
  const notes = (raw && Array.isArray(raw.notes) ? raw.notes : []).map((n) => clean(n, 200)).filter(Boolean).slice(0, 4);
  return { photos, totals, storeys, notes, usable: photos.filter((p) => p.usable).length };
}

module.exports = { SYSTEM, SCHEMA, FIELDS, MAX_PER_FIELD, userText, tally };
