// The pure half of importread-fns.js: an owner photographs their customer book
// (or a spreadsheet on a screen, old invoices, a contacts list) or pastes text,
// and Claude reads it into customer records they review before saving.
// Plain node; tested in test/importread.test.cjs.
'use strict';

const MAX_TEXT = 12000;
const MAX_CUSTOMERS = 150;

const SYSTEM = `You read a small service business's customer records out of whatever the owner has: photos of a handwritten customer book or job diary, a spreadsheet or another app shown on a screen, old invoices or quotes, a contacts list, or pasted text.

The owner runs an outdoor service crew in Canada (window cleaning, eavestroughs, lawn care, snow and the like) and is moving their customers into new software. They will review your list before anything is saved, and a wrong phone number or a misread name is worse for them than a blank, because they would text or bill the wrong person. So:

- One entry per customer. A customer is a person or a business the owner does work for. Skip the owner's own business details, suppliers, column headings, totals and notes that are not about a customer.
- Copy what is written. Never guess a digit, a street number or a spelling. If a phone number or address is partly unreadable, leave that field empty and say so in that customer's "unsure" (for example "phone smudged after 705-44"). If you cannot make out the name at all, leave the entry out and count it in unreadable.
- name: as written, with normal capitalisation ("ROSALIE MBEKI" and "rosalie mbeki" are both "Rosalie Mbeki"). For a couple or household keep it as written ("Dave & Lin Park").
- phone: digits as written, formatted (705) 555-0147 when it has ten digits. Empty if absent.
- email: exactly as written, lower case. Empty if absent.
- address: the service address as written, street first. Add the town if it is written with that customer or clearly applies to the whole page. Empty if absent.
- notes: anything else written about that customer that would help the crew, in the owner's words, kept short: gate codes, the dog, what they usually have done and what they pay ("In and out twice a year, $320. Dog in yard."). Empty if nothing.
- unsure: empty when you are confident in the entry; otherwise a few words on what to double-check.
- If the same customer appears more than once (several invoices, repeat visits in a diary), give one entry and merge what you learn.
- Keep the order they appear in.

Also return unreadable (how many customer entries you could see but not read) and comment: one plain sentence for the owner if something about the source limited what you could read (a blurred photo, a page cut off, glare), otherwise empty.`;

const str = { type: 'string' };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['customers', 'unreadable', 'comment'],
  properties: {
    customers: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['name', 'phone', 'email', 'address', 'notes', 'unsure'],
        properties: { name: str, phone: str, email: str, address: str, notes: str, unsure: str }
      }
    },
    unreadable: { type: 'integer' },
    comment: str
  }
};

function userText({ photos, hasText }) {
  const parts = [];
  if (photos) parts.push(photos === 1 ? 'One photo of my customer records.' : `${photos} photos of my customer records.`);
  if (hasText) parts.push('The text below is pasted from my records.');
  parts.push('Read out the customers.');
  return parts.join(' ');
}

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const digits = (v) => String(v || '').replace(/\D/g, '');

/** A phone as the app shows it: (705) 555-0147 for ten digits (a leading 1 dropped); otherwise what was written. */
function phone(v) {
  const raw = clean(v, 30);
  let d = digits(raw);
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return d.length >= 7 ? raw : '';
}
function email(v) {
  const e = clean(v, 120).toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : '';
}

/** What the owner sent, checked. */
function input(body, photoCount) {
  const b = body && typeof body === 'object' ? body : {};
  const text = String(b.text == null ? '' : b.text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim();
  if (text.length > MAX_TEXT) return { error: 'too-long' };
  if (!photoCount && text.length < 8) return { error: 'nothing' };
  return { text };
}

/**
 * The model's answer, checked entry by entry; duplicates inside one read merged.
 * @returns {{ customers: object[], unreadable: number, comment: string }}
 */
function tidy(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = [];
  const seen = new Map();
  for (const c of (Array.isArray(r.customers) ? r.customers : []).slice(0, MAX_CUSTOMERS * 2)) {
    if (!c || typeof c !== 'object') continue;
    const row = { name: clean(c.name, 80), phone: phone(c.phone), email: email(c.email), address: clean(c.address, 140), notes: clean(c.notes, 300), unsure: clean(c.unsure, 120) };
    if (row.name.length < 2) continue;
    const key = row.name.toLowerCase() + '|' + (digits(row.phone) || row.address.toLowerCase());
    const prev = seen.get(key);
    if (prev) {
      for (const f of ['phone', 'email', 'address', 'unsure']) if (!prev[f] && row[f]) prev[f] = row[f];
      if (row.notes && !prev.notes.includes(row.notes)) prev.notes = clean(prev.notes ? prev.notes + ' ' + row.notes : row.notes, 300);
      continue;
    }
    seen.set(key, row);
    out.push(row);
    if (out.length >= MAX_CUSTOMERS) break;
  }
  const un = Math.round(Number(r.unreadable));
  return { customers: out, unreadable: Number.isFinite(un) && un > 0 ? Math.min(un, 500) : 0, comment: clean(r.comment, 200) };
}

module.exports = { SYSTEM, SCHEMA, MAX_TEXT, MAX_CUSTOMERS, userText, input, tidy, phone, email };
