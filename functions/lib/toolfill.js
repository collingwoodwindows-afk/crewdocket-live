// The pure half of toolfill-fns.js: an owner types a job the way they'd text
// it, and Claude turns it into the fields of a free tool (invoice or quote).
// What Claude is asked, the answer's shape, and the checks on what comes back.
// Plain node; tested in test/toolfill.test.cjs.
'use strict';

const MAX_TEXT = 1500;

const SHARED = `The person writing is the owner of a small outdoor service crew in Canada (window cleaning, eavestroughs, pressure washing, lawn care, snow, holiday lights, painting). They are usually typing or dictating on a phone, in a truck, so expect shorthand, typos, missing punctuation, dictation mistakes ("eves" for eaves, "to" for 2) and trade slang ("in and out" means inside and outside; "eaves" or "troughs" means eavestrough cleaning).

Your answer fills in a form they will read and correct before anything reaches their customer. So:
- Use only what they said. Never make up a price, a quantity, a name, an address or a phone number. If something the form needs was not said, leave that field empty (or 0 for a number) and add a short plain note to "missing" saying what to add, for example "No price for the screens."
- Money is in dollars, before tax, as plain numbers. "6.50 each", "$6.50/window" and "at 6 fifty" are all 6.5. "2 bucks" is 2. "a hundo" is 100.
- Write descriptions the way a tidy invoice would: "Window cleaning · inside and out", "Screen cleaning", "Eavestrough cleaning". Capitalise names and addresses properly. Fix obvious typos. Keep their meaning.
- At most three notes in "missing", and none when nothing is missing. If the text is not about a job at all, return empty fields and one note saying so.`;

const SYSTEMS = {
  invoice: `You turn a crew owner's quick description of a finished job into the fields of an invoice.

${SHARED}

Fields:
- customer, address, phone, email: the customer's, when given.
- lines: one per thing they are charging for. qty is how many (1 for a flat price); price is the price for one. "24 windows at 6.50" is qty 24, price 6.5. "eaves 160" is qty 1, price 160. A total given with no breakdown is one line with that price.
- discount: what they said, as they'd type it into a discount box: "10%" for ten percent, "25" for twenty-five dollars, "" for none.
- paid: dollars the customer has already paid (a deposit, cash on the day), or 0.
- note: a short thank-you or message for the customer only if they asked for one; otherwise "".`,

  quote: `You turn a crew owner's quick description of a job they are quoting into the fields of a quote with packages.

${SHARED}

Fields:
- customer, address, phone, email: the customer's, when given.
- packages: one to four choices the customer picks between, cheapest first. If they describe several levels of service with a price each ("outside only 240, in and out 395, the works 520"), each is a package. If they give a single price, that is one package. name is two to four words ("Outside", "Inside and out", "The works"). price is that package's whole price. included is what that package covers, as short separate items, using only what they said about it; an item they said applies to every package goes in every package.
- extras: optional add-ons the customer can tick, each with its own price ("eaves extra 160").
- deposit_pct: the deposit to book as a percentage if they asked for one, otherwise 0.
- note: a short line for the customer only if they asked for one; otherwise "".`
};

const str = { type: 'string' }, numT = { type: 'number' };
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const SCHEMAS = {
  invoice: obj({
    customer: str, address: str, phone: str, email: str,
    lines: { type: 'array', items: obj({ desc: str, qty: numT, price: numT }) },
    discount: str, paid: numT, note: str,
    missing: { type: 'array', items: str }
  }),
  quote: obj({
    customer: str, address: str, phone: str, email: str,
    packages: { type: 'array', items: obj({ name: str, price: numT, included: { type: 'array', items: str } }) },
    extras: { type: 'array', items: obj({ name: str, price: numT }) },
    deposit_pct: numT, note: str,
    missing: { type: 'array', items: str }
  })
};

const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const money = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= 0 && n <= 1e6 ? n : 0; };
const qty = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n > 0 && n <= 10000 ? n : 1; };
const notes = (v) => (Array.isArray(v) ? v : []).map((n) => text(n, 160)).filter(Boolean).slice(0, 3);
const who = (raw) => ({ customer: text(raw.customer, 80), address: text(raw.address, 140), phone: text(raw.phone, 30), email: text(raw.email, 120) });

/** What the owner typed, cleaned; null if there is nothing to work from. */
function input(body) {
  const b = body && typeof body === 'object' ? body : {};
  const tool = Object.prototype.hasOwnProperty.call(SYSTEMS, b.tool) ? b.tool : '';
  const t = String(b.text == null ? '' : b.text).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim();
  if (!tool) return { error: 'bad-tool' };
  if (t.length < 6) return { error: 'too-short' };
  if (t.length > MAX_TEXT) return { error: 'too-long' };
  return { tool, text: t };
}

/** The model's answer, checked field by field. Nothing passes through unexamined. */
function clean(tool, raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  if (tool === 'invoice') {
    const lines = (Array.isArray(r.lines) ? r.lines : []).slice(0, 20)
      .map((l) => ({ desc: text(l && l.desc, 120), qty: qty(l && l.qty), price: money(l && l.price) }))
      .filter((l) => l.desc || l.price);
    const d = text(r.discount, 12).replace(/\s+/g, '');
    return { ...who(r), lines, discount: /^\d+(\.\d+)?%?$/.test(d) ? d : '', paid: money(r.paid), note: text(r.note, 200), missing: notes(r.missing) };
  }
  const packages = (Array.isArray(r.packages) ? r.packages : []).slice(0, 4)
    .map((p) => ({ name: text(p && p.name, 40), price: money(p && p.price), included: (Array.isArray(p && p.included) ? p.included : []).map((i) => text(i, 80)).filter(Boolean).slice(0, 8) }))
    .filter((p) => p.name || p.price);
  const extras = (Array.isArray(r.extras) ? r.extras : []).slice(0, 12)
    .map((x) => ({ name: text(x && x.name, 60), price: money(x && x.price) })).filter((x) => x.name || x.price);
  const dep = Math.round(Number(r.deposit_pct));
  return { ...who(r), packages, extras, deposit_pct: Number.isFinite(dep) && dep > 0 && dep <= 100 ? dep : 0, note: text(r.note, 200), missing: notes(r.missing) };
}

/** Did anything usable come back? */
function hasContent(tool, out) {
  return tool === 'invoice' ? !!(out.customer || out.lines.length) : !!(out.customer || out.packages.length || out.extras.length);
}

module.exports = { SYSTEMS, SCHEMAS, MAX_TEXT, input, clean, hasContent };
