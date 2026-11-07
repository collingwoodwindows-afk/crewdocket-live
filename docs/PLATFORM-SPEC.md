# CrewDocket Platform Spec: texting, billing, compliance, data ownership

Written 2026-11-07. Owner: Sam (Collingwood Window Cleaning Inc., operating as CrewDocket).
Goal: run CrewDocket like a professional platform from customer #1 to customer #1,000 with no rework later.

---

## 0. Principles (the rules everything below follows)

1. **One owner of record.** CrewDocket is operated by **Collingwood Window Cleaning Inc.** Every legal page, Twilio profile, Stripe account and invoice says so, until CrewDocket becomes its own company.
2. **Every business is isolated.** Own Twilio subaccount, own number, own Stripe connected account, own data. One bad actor never touches another customer.
3. **Nothing costs Sam money that the customer isn't paying for.** No number is bought, and no texting is enabled, without an active paid plan or a card on file.
4. **Compliance is built in, not bolted on.** Consent, STOP/HELP, sender ID, US registration and audit trails are enforced by the backend, not left to users.
5. **Your data is yours.** Export everything at any time, nightly backup to the customer's own Drive, port your number out, and a written promise covering shutdown.
6. **GitHub is the single source of truth.** All deploys come from the repo. No more "the real code is on the other PC".

---

## 1. What already exists (live backend, verified 2026-11-07)

| Area | Built | Notes |
|---|---|---|
| Twilio subaccount per business | ✅ | `texting-fns.js` creates on first claim, never stores sub tokens |
| Pick + buy local number | ✅ | `textingNumbersAvailable`, `textingClaimNumber` |
| Send / inbound / delivery status | ✅ | `twilioSend`, `twilioInbound`, `twilioStatus`, signature-checked |
| STOP / START / UNSTOP | ✅ | append-only `consentEvents` ledger |
| HELP keyword | ❌ | **Missing.** Carriers require a HELP auto-reply |
| Smart encoding (curly quotes etc.) | ✅ | `SmartEncoded` on sends |
| Daily cap + platform allow/suspend/cap | ✅ | `platformTexting`, default 300/day |
| Usage counts per business | ✅ | `orgs/{org}/usage/{day|month}` |
| Release number | ⚠️ | API exists (`releaseNumber`), nothing calls it on cancel/non-payment |
| Customer card payments (Stripe Connect) | ✅ | 1% platform fee, built but not configured |
| **CrewDocket's own subscription billing** | ❌ | Orgs have `status: 'trial'` + `trialEndsAt`, but nothing charges them |
| Texting billing | ❌ | |
| US A2P registration | ❌ | |
| Data export / backups | ❌ | |
| Firestore backups of the platform | ❌ | |
| Ops alerts (Twilio balance, error spikes) | ❌ | `clientError`/`platformErrors` capture app errors only |

**Blockers found:** Twilio keys in Secret Manager are malformed (401). Twilio Trust Hub profile is an approved **Business** profile (Bundle `BUd128…d0d0`) but likely classified **Direct**, not **ISV**. Website privacy/terms say nothing about SMS and don't name the operator.

---

## 2. Money: how CrewDocket gets paid

### 2.1 Plans (Stripe Billing on the CrewDocket platform Stripe account)
| Plan | Price (CAD, + HST) | Notes |
|---|---|---|
| Trial | Free, 14 days | Full app, **no texting number** (texting uses the phone's own app, as today) |
| Crew | e.g. $49/mo flat, unlimited users | Annual option with 2 months free |
| Founding member | One payment (e.g. $600–800), first 25–50 only | Hosted forever + updates. Texting still billed monthly at usage |
| Texting add-on | $15/mo: local number + 500 segments; overage ~3¢/segment | Canada. US: +$49 one-time "US texting setup" and +$4/mo |

Prices are placeholders: Sam decides. The structure is what matters.

### 2.2 Implementation
- `billing-fns.js` (new): `billingCheckout` (Stripe Checkout, subscription mode, Stripe Tax for HST), `billingPortal` (Stripe customer portal: update card, cancel, invoices), `billingWebhook` (subscription created/updated/deleted, invoice paid/failed).
- `orgs/{org}.billing = { plan, status: trialing|active|past_due|canceled, customerId, subscriptionId, currentPeriodEnd, founding: bool }`. **Server-written only.**
- **Texting usage:** nightly job reads `usage/{month}` segment counts, reports to a Stripe **Meter** (`texting_segments`). Base number fee is a subscription item.
- **Dunning:** payment fails → `past_due` → 7-day grace (texting keeps working, banner shown) → texting **suspended** → 30 days → number **released** (with 2 warning emails). App data is never deleted for non-payment; account goes read-only.
- **Cost reconciliation:** monthly job pulls Twilio usage **per subaccount** and writes `platform/margins/{month}`: what each business cost vs what it paid. Shown on the Platform screen.

---

## 3. Texting infrastructure

### 3.1 Twilio account structure
```
Twilio parent account (CrewDocket, ISV)      holds NO numbers, only pays + registers
├── Trust Hub: Primary Business Profile       Collingwood Window Cleaning Inc., ISV/Reseller
├── Subaccount: <business A>                  number(s), messages, usage
├── Subaccount: <business B>
└── Subaccount: Collingwood Window Cleaning   CWC moves here as customer #1
```
- Parent auto-recharge ON. Alert when balance < 2 weeks of average spend.
- Subaccount default limit 1,000. Request an increase at ~700.

### 3.2 Number lifecycle (`textingAccounts/{org}.state`)
`none → requested → provisioning → active ⇄ suspended → releasing → released`
- **Claim gate:** plan active (or founding) **and** card on file **and** business name + address complete **and** (US) registration approved.
- **Release:** on cancel or 30 days unpaid, after warnings. **Port-out** on request: we unlock the number so they can take it to any carrier (selling point: *your number is yours*).

### 3.3 Sending guardrails (all server-side in `twilioSend`)
1. Sender is a member of the org; org texting `active`.
2. Recipient not opted out (consent ledger).
3. **New-account ramp:** first 14 days capped at 50/day, then plan cap (300/day default).
4. **Content checks:** block public link shorteners (bit.ly etc.); flag first texts containing links to unknown domains.
5. **Sender ID:** if this is the first text to this number in 90 days, auto-prefix the business name (`"Collingwood Window Cleaning: …"`). Required by CASL and the carriers.
6. **Quiet hours:** warn (not block) 9pm–8am recipient-local.
7. **Covenant:** a human presses send. No bulk blasts without per-message review in v1.

### 3.4 Keywords (inbound)
| Keyword | Action | Auto-reply (required) |
|---|---|---|
| STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT, ARRET | opt out, ledger event | "You're unsubscribed from <Business>. No more messages. Reply START to resubscribe." |
| START, UNSTOP, YES | opt back in | "You're resubscribed to <Business>. Reply STOP to opt out." |
| **HELP, INFO, AIDE** | **(to build)** | "<Business>: <phone/email>. Msg & data rates may apply. Reply STOP to opt out." |

### 3.5 Canada vs US recipients
- Detect recipient country by NANP area code (Canadian area-code list).
- **Canadian business → Canadian phones:** allowed once active. Watch: Twilio's Canada page lists no long-code registration but says carriers filter A2P strictly; one third-party source claims numbers bought after 2025-03-26 need registration. **Verify in the console before launch.**
- **Any business → US phones:** blocked until that business's A2P 10DLC brand + campaign is approved (or the message is refused with a clear reason).

### 3.6 US A2P 10DLC (phase 2: build when the first US customer is real)
- Parent profile must be **ISV** (support ticket; see owner tasks).
- Per business: Secondary Customer Profile → Brand (Standard or Sole Proprietor) → Campaign (use case "Customer Care / Account Notifications", 2 sample messages, opt-in description) → Messaging Service with their number.
- `usRegistration/{org}.state`: `draft → submitted → brand_approved → campaign_pending → approved | rejected(reason)`. A poller checks Twilio every 6h. Rejections email the owner with what to fix.
- Fees passed through: one-time setup fee + monthly campaign fee.

### 3.7 Calls and caller ID (later)
SHAKEN/STIR + CNAM via Trust Hub so calls show the business name, not "Spam Likely".

---

## 4. Data ownership (the differentiator)

- **Export everything:** `exportOrg` callable → zip in Storage (signed link, 24h): JSON of every collection, CSVs (clients, jobs, quotes, invoices, payments, messages), invoice/quote PDFs, photos. Owner only. Rate-limited 1/hour.
- **Nightly backup to the customer's Google Drive:** OAuth with `drive.file` scope (only files we create). Off by default, one switch in Settings.
- **Delete my account:** 30-day soft delete, then hard delete of org data; financial records kept only where law requires (7 years), stated in the privacy policy.
- **Number port-out:** see 3.2.
- **Shutdown promise (Terms):** if CrewDocket ever shuts down, 90 days' notice, full export, and the source code released so customers can self-host.

---

## 5. Operations: "no trouble later"

- **Platform backups:** daily Firestore managed export to a GCS bucket in another region, 30-day retention, versioning ON. (Lesson from CWC: photos had no off-site copy.)
- **Alerts** (email + push to Sam): Twilio balance low; texting error rate > 5%/hour; webhook signature failures; Stripe payment failures; a business hits 80% of its daily cap; STOP rate > 3% for a business (spam signal → auto-suspend for review).
- **Audit log:** every platform action (allow/suspend/cap/release/refund) with who and when. Already partially exists in `platformTexting`.
- **Environments:** `demo-crewdocket` emulator for tests (exists); prod `crewdocket`. Never test against prod.
- **Deploy from GitHub only:** GitHub Action on `main` → run tests → `firebase deploy`. Removes the "two PCs, two versions" risk for good.
- **Secrets:** Secret Manager only; rotate Twilio/Stripe keys yearly; never in the repo (`.gitignore` already covers `.env*`, `.secret.local`).

---

## 6. Legal + website changes (crewdocket.com, editable now)

1. **Footer + Terms + Privacy:** "CrewDocket is operated by Collingwood Window Cleaning Inc." + address.
2. **Terms, new sections:** Texting (customer is the sender; must have consent; CASL; we may suspend for abuse), Acceptable Use Policy, Billing (plans, HST, usage, dunning, refunds), Data ownership + shutdown promise, Number porting.
3. **Privacy, new sections:** what SMS data we store (numbers, messages, consent events) and why; subprocessors (Google Cloud/Firebase, Twilio, Stripe, Anthropic) with countries; retention; export/deletion rights (PIPEDA).
4. **New `/sms-policy` page:** opt-in, STOP/HELP, "Msg & data rates may apply", frequency, contact. Twilio and carriers look for this URL.
5. **Pricing page:** real plans, founding-member offer, texting add-on, "no per-user fees", "your data is yours".
6. **Data ownership page:** the export/backup/port-out/shutdown promise in plain words. This is the marketing headline.

---

## 7. App screen changes (need the Svelte source from the home PC)

1. **Billing screen** (Settings): plan, next charge, texting usage this month, "Manage billing" (Stripe portal).
2. **Trial banner / paywall:** days left, upgrade button; read-only mode when cancelled.
3. **Texting setup wizard:** business details → plan check → pick number → (US) registration form + status tracker.
4. **HELP/consent UX:** show opt-out status on each client; "first message will include your business name" hint.
5. **Data & privacy screen:** Export everything, Drive backup switch, Delete account.
6. **Platform screen (Sam):** margins per business, flags (cap hits, STOP rate, failed payments), number lifecycle actions, US registration queue.

---

## 8. Owner tasks (Sam only)

| # | Task | When |
|---|---|---|
| 1 | Log into Twilio (recovery code is on the home PC) | When home |
| 2 | Turn on auto-recharge | Same session |
| 3 | Replace Twilio keys: `firebase functions:secrets:set TWILIO_MASTER_SID` / `TWILIO_MASTER_TOKEN` (paste yourself) | Same session |
| 4 | Support ticket: Primary Business Profile Direct → ISV (text drafted in chat) | Same session |
| 5 | Confirm in console whether Canadian long codes need registration | Same session |
| 6 | Push home-PC CrewDocket source into `collingwoodwindows-afk/crewdocket-live` | When home |
| 7 | Decide prices (plan, founding, texting) | Anytime |
| 8 | Stripe: platform account for CrewDocket, enable Billing + Tax (HST) + Connect | Anytime |
| 9 | Register "CrewDocket" business name for CWC Inc. (Ontario) + check HST setup with accountant | Anytime |

---

## 9. Build order

| Phase | What | Needs |
|---|---|---|
| **1. Now** | Pitch + Founding 50 on the site; legal pages + SMS policy + operator name; HELP keyword; texting claim gate tied to billing; Firestore daily backups; ops alerts | Nothing (backend + site) |
| **2. Billing** | `billing-fns.js`, plans, Stripe Tax, meter, dunning, release-on-cancel, margins job | Stripe (task 8), prices (task 7) |
| **3. Texting live (Canada)** | Keys fixed, CWC moved to its own subaccount, end-to-end test on a test org, then open to customers | Tasks 1–5 |
| **4. App screens** | Billing, trial banner, texting wizard, data screen, platform flags | Home-PC source (task 6) |
| **5. Data ownership** | Export zip, Drive backup, delete account, port-out flow | Phase 4 for the screens; backend can go first |
| **6. US** | A2P registration engine + form | ISV switch (task 4) + a real US customer |
| **7. CI** | GitHub Action deploys from `main` | Phase 4 (full source in repo) |

---

## 10. Two lines per business: Main line + Promo line (STOP handling)

**Problem:** a customer who texts STOP to a promo blast must never cut off the business's real line (quotes, "we're on our way", invoices). Owners will refuse to run campaigns if that risk exists.

**Design: every business can have two numbers, with different jobs.**

| | **Main line** | **Promo line** (add-on) |
|---|---|---|
| Used for | 1:1 conversations, quotes, booking, reminders, on-the-way, invoices, receipts | Campaigns, seasonal offers, re-booking pushes, review requests |
| Message type (CASL) | Transactional: exempt from CASL consent when it's about a quote they asked for, an ongoing job, or a payment | Commercial (CEM): needs consent and an unsubscribe in every message |
| STOP on this line means | "Stop all texts from this business number." Carriers enforce it, so we must honour it | "Stop promos." **Main line keeps working** |
| US registration (later) | Campaign use case: Customer Care / Account Notifications | Separate campaign: Marketing |
| Sender ID | Business name on the first text in 90 days | Business name + "Reply STOP to opt out" on **every** promo |

**Consent model** (per client, server-written, every change logged in `consentEvents`):
```
client.consent = {
  transactional: implied (they're a customer or asked for a quote) | stopped,
  marketing: none | express (date, source) | implied (purchase date → expires +2 yrs; inquiry → +6 mo) | stopped,
  stoppedLines: ['main' | 'promo'],
}
```
- **Campaigns only go to** clients with marketing consent that hasn't expired and who haven't stopped the promo line. The app shows *"412 eligible, 38 excluded (no consent / expired / opted out)"* before send.
- **Implied consent expiry is automatic.** CASL: 2 years after the last paid job, 6 months after an inquiry. A job done today renews it. This alone is a feature Jobber doesn't do.
- **Express consent capture:** checkbox on the booking/quote-accept page and lead form ("Text me seasonal offers"), plus "Reply YES to get offers" from the main line. Stored with timestamp + source.
- **Replies to the promo line are never lost:** they land in the same customer conversation in the app, tagged *Promo*, and the owner replies from the **main line** by default.
- **If someone STOPs the main line:** the client card shows *"Texts off. Call or email."* The owner can send one email asking them to text START if it was a mistake. We never text them again until they do.
- **No promo line?** Campaigns are disabled on the main line, to protect it. That's the upsell, and it's the right thing to do anyway.

**Build:** `lines/{org}/{main|promo}` instead of a single `number`; `twilioSend` takes `line`; campaign sender enforces promo line + consent filter; inbound routing maps the number to org + line; STOP handling is scoped per line.

---

## 11. Pricing and positioning: why a crew picks CrewDocket "without a doubt"

### 11.1 The pitch (what nobody else says)
> **"Half the price of Jobber for your whole crew. Your price never goes up. Pause it in the off-season. Take your data and your phone number any time. We'll move you over for free."**

Each part answers a real pain:
| Promise | Pain it kills | Cost to us |
|---|---|---|
| **Whole crew, one price** (no per-user fees) | Jobber/Housecall charge ~$29–100 per extra user | ~$0: users are nearly free to host |
| **Price lock for life** | Jobber raised Core $39→$49 and Connect $119→$139 in 2026 | Inflation only; offset by add-ons |
| **Season pause: $5/mo** keeps data + number | Window/lawn/snow/pressure-washing crews pay for 4–5 dead months | Hosting is pennies; number ~$1.15 |
| **Your data + your number are yours** (export, Drive backup, port-out, shutdown promise) | Fear of being trapped | Small one-time build |
| **Free move-over** (we import their Jobber/HCP export) | Switching is the #1 reason people stay | Our time at first, then a script |
| **Built for crews that actually run like this:** crew % pay, cash collected by crew, subcontract (Dazzle-style) payouts, HST built in | Every owner who's had a "what do I owe my guy?" argument | Already partly built |

### 11.2 Plans (CAD, placeholders for Sam to finalise)
| Plan | Price | Who | Includes |
|---|---|---|---|
| **Free** | $0 | Solo starting out | Up to 25 active clients, quotes, invoices, scheduling. No business line. Light AI (10 drafts/mo). **This is the distribution engine.** |
| **Crew** | **$39/mo**, or $390/yr | Everyone else | Unlimited clients and users, crew pay, payments, AI (fair use), client hub |
| **Season pause** | $5/mo | Crew plan, off-season | Read-only, data + numbers kept, unpause any time |
| **Founding 50** | $499 once | First 50 businesses | Crew plan forever, price-locked; texting usage still billed |
| Main line | +$15/mo | | Local number, 500 texts included, ~3¢ after |
| Promo line | +$9/mo | | Second number, 500 texts included, ~3¢ after |
| US texting setup | +$49 once, +$4/mo | US businesses | Carrier registration done for them |
| Card payments | 1% on top of Stripe | | Already built (`PLATFORM_FEE_PCT`); waived for Founding |

### 11.3 Does it lose money? (per business per month, CAD, rough)
| | Revenue | Our cost | Margin |
|---|---|---|---|
| Free | $0 | ~$0.30 (hosting + capped AI) | −$0.30 → fine as marketing, capped at 25 clients |
| Crew | $39 | ~$2–4 (hosting, AI, Stripe billing fee) | **~$35** |
| Crew + main line (500 texts) | $54 | ~$10–12 | **~$42** |
| Crew + both lines | $63 | ~$17–19 | **~$45** |
| Season pause | $5 | ~$1.50 (number + storage) | ~$3.50 |
| Founding $499 | $499 once | ~$3/mo forever | Covers ~12 years at cost; worth it for 50 early users who become the reviews |

**Guardrails so nothing runs at a loss:** AI fair-use caps per plan; texting is always usage-billed; founding is capped at 50; Free has no number and a client cap.

### 11.4 What to do first (before any of the build)
1. Put the pitch + Founding 50 on crewdocket.com.
2. Hand-sell to 20 owners Sam knows (window cleaning groups, Dazzle subs, local crews). Do the move-over for them personally.
3. The first 10 paying crews decide the real prices. Adjust before opening to the public.

---

## 12. What can go wrong, and how it's designed around

Rated by **impact if it happens** (🔴 business-ending · 🟠 serious · 🟡 annoying). Each has a design answer; ✅ = already handled in code.

### 12.1 Phone numbers and texting
| # | Risk | Impact | Design |
|---|---|---|---|
| T1 | **One customer spams → Twilio suspends the whole parent account → every customer's texting dies** | 🔴 | Business check before a number (real website or Google listing, business address, card on file); 14-day ramp (50/day); auto-suspend on STOP rate > 3% or carrier-filter rate > 5%; first 3 campaigns held for Sam's one-tap approval; AUP in Terms. Keep `twilio-rest.js` provider-neutral so a second carrier (Telnyx/Bandwidth) can be added as a fallback. |
| T2 | **Carriers silently filter a number** (texts "sent" but never arrive) | 🟠 | Track delivery error codes per line (30007 filtered, 30003/30005 unreachable). Line health score on the Platform screen; auto-pause promos on that line; one-click **number swap** that keeps the conversation history and tells customers the new number. |
| T3 | **Customers want to keep the business number they already have** | 🟠 | Three options in the setup wizard: (a) new local number **forwarding calls to their cell** (calls still reach them); (b) **text-enable their existing landline/VoIP number** (Twilio Hosted SMS, no port; not possible for mobile numbers); (c) **port it in**. Defaults to (a). |
| T4 | **Released number gets reassigned** → a stranger receives the old business's customer texts | 🟠 | Never release straight back to the pool: hold 90 days after cancel with an auto-reply ("<Business> has a new number: …"), and offer port-out first. |
| T5 | Twilio balance hits $0 → everything stops silently | 🔴 | Auto-recharge (owner task) + alert at 2 weeks of runway + daily balance check job. |
| T6 | Our webhooks are down → inbound texts lost | 🟠 | Twilio fallback URL; hourly backfill job pulls recent messages from the Twilio API and inserts any missing ones (keyed by message SID, so no duplicates). |
| T7 | Double sends on retry | 🟡 | ✅ `sendClaims` one-text-per-request-id. |
| T8 | Long texts or emoji turn 1 text into 3 (cost) | 🟡 | ✅ SmartEncoded. Add a live segment counter + cost preview in the composer; promos capped at 2 segments. |
| T9 | Texting a landline (fails, still billed) | 🟡 | Twilio Lookup on the first text to a new number (~$0.005), result cached on the client record. |
| T10 | Photos (MMS) are pricey and spotty in Canada | 🟡 | Send photos as a link to the client hub (already built: `sharePhotos`) instead of MMS. |
| T11 | Calls to the business line | 🟡 | Forward-only (no outbound calling from CrewDocket numbers in v1). Avoids 911/E911 obligations. Voicemail goes to the owner's own phone. |

### 12.2 Legal and compliance
| # | Risk | Impact | Design |
|---|---|---|---|
| L1 | **US TCPA class actions** ($500–$1,500 *per text*) if a US customer texts promos without written consent | 🔴 | US promo line requires **express written consent** captured in-app (checkbox + timestamp + source); US quiet hours enforced as a **hard block** 8am–8pm recipient-local (stricter states such as FL/OK follow the strictest rule); no promos to US numbers on implied consent. Terms: the business is the sender and indemnifies CrewDocket. |
| L2 | CASL complaint in Canada | 🟠 | Consent model (§10) with expiry, sender ID, unsubscribe in every promo, records kept 3+ years. |
| L3 | Homeowner asks a business (or us) to delete their data | 🟡 | Terms/Privacy: business = controller, CrewDocket = processor. "Delete client" in the app removes messages + PII and keeps only what tax law needs (invoice totals). |
| L4 | Data residency: a customer asks "is my data in Canada?" | 🟡 | Disclose hosting regions in Privacy (PIPEDA allows cross-border with disclosure). Revisit a Canadian Firestore region if a bigger customer asks. |
| L5 | Someone else owns "CrewDocket" | 🟠 | Trademark search (CIPO + USPTO) before spending on marketing. |
| L6 | We get sued for a bug (wrong invoice, missed booking) | 🟠 | Limitation of liability in Terms; tech E&O + cyber insurance once paying customers exist. |

### 12.3 Money
| # | Risk | Impact | Design |
|---|---|---|---|
| M1 | **Stripe Connect Express: the platform is on the hook for a business's negative balance** (refunds/chargebacks after payout) | 🔴 | Use **Standard** connected accounts (the business carries its own losses) or keep Express with Stripe-managed risk + payout delays for new accounts. **Decide before turning payments on.** |
| M2 | Fraud sign-ups with stolen cards to get numbers and spam | 🟠 | Stripe Radar, card check before any number, ramp (T1), no number on Free. |
| M3 | "Why is my bill $80?" disputes | 🟡 | Live usage meter in the app, alerts at 80%/100% of included texts, optional hard spending cap per business. |
| M4 | Founding lifetime deals become a liability | 🟡 | Capped at 50; covers the Crew plan only; texting/AI usage still billed; AI fair-use clause. |
| M5 | Wrong tax on CrewDocket invoices (HST by province, US sales tax) | 🟡 | Stripe Tax; register for HST under CWC Inc. (accountant). |
| M6 | AI or Firebase bill spike (bug loop or abuse) | 🟠 | Google Cloud budget alerts at 50/90/100%; per-org rate limits (✅ `rateLimits` exists); max instances on functions; AI caps per plan. |

### 12.4 Security and data
| # | Risk | Impact | Design |
|---|---|---|---|
| S1 | **Crew member leaves with the whole client list** | 🟠 | Roles: crew sees only their assigned jobs/clients; export + bulk views are owner-only; audit log of bulk access. |
| S2 | Owner account taken over | 🔴 | 2-step login for owners (Firebase MFA); new-device email alerts; export and number changes need re-auth. |
| S3 | Owner locked out (lost email/phone) | 🟠 | Optional second owner; documented recovery process with ID check. |
| S4 | Backups exist but never actually restore | 🔴 | Daily Firestore export (§5) + a **restore drill every quarter** into a scratch project, written down. |
| S5 | Firestore rules bug exposes one business's data to another | 🔴 | Rules unit tests in CI (emulator), a cross-tenant read test as a required check. |
| S6 | Secret leaked | 🟠 | ✅ secrets only in Secret Manager + gitignore; GitHub secret scanning on; yearly rotation. |

### 12.5 Running the business
| # | Risk | Impact | Design |
|---|---|---|---|
| B1 | **Sam is the only person who knows how it works** | 🟠 | Runbook in `docs/` (deploy, restore, suspend a business, swap a number, refund); all alerts go to one inbox. |
| B2 | Two computers, two versions (happened this month) | 🔴 | Deploy only from GitHub via CI (§5). |
| B3 | Twilio/Stripe/Google outage | 🟡 | Status page; sends queue and retry; the app keeps working offline-first for jobs and quotes. |
| B4 | Support load crushes Sam as sign-ups grow | 🟠 | Help center (✅ site/help), in-app ticket (✅ `helpTickets`), AI first-reply draft for tickets, canned answers. |
| B5 | Nobody signs up (current state) | 🔴 | §11.4: the pitch, Founding 50 and hand-selling come **before** more building. |

### 12.6 The top 8 to lock down before the first paying customer
1. T1 abuse controls (ramp, auto-suspend on STOP rate, business check)
2. T5 Twilio auto-recharge + balance alert
3. M1 decide Standard vs Express connected accounts
4. S4 daily backups + one restore drill
5. S5 cross-tenant rules test
6. L1 US hard rules (or simply **Canada-only at launch**)
7. B2 deploy from GitHub only
8. Legal pages (§6) with the AUP and operator name

---

## 13. Research pass 2: verified facts and corrections (2026-11-07)

### 13.1 Correction: Canada probably needs registration too
- Twilio's international SMS guide lists **"long code or 10DLC | US, Canada | Country registration: Yes | ~1 week"**. Twilio's Canada guidelines page says "N/A". Twilio's own pages contradict each other, and one third-party source says Canadian numbers bought after 2025-03-26 need registration.
- **Design change: assume every business needs a registered brand + campaign, Canada included.** Build the registration engine (§3.6) in phase 3, not phase 6, and treat "Canadian numbers work unregistered" as a bonus if Twilio confirms it.
- **So the Direct → ISV switch is needed before the first customer, not just the first US customer.** Move owner task 4 to the top.
- Sole-proprietor brands are allowed for **US and Canada** senders without a business number. That covers the 1-person crews.

### 13.2 Number type options, compared
| | Local 10DLC | Toll-free (8xx) | Hosted SMS on their existing landline/VoIP |
|---|---|---|---|
| Feels local / trusted | ✅ best | ⚠️ looks like a call centre | ✅ it's their real number |
| Registration | Brand + campaign (~1 week, fees) | Toll-free verification per number (no monthly campaign fee) | Brand + campaign + signed LOA + verification call |
| Calls | Forward to cell | Forward to cell | Unchanged: stays with their phone company |
| Mobile numbers | n/a | n/a | ❌ not possible for cell numbers |
| Twilio status | GA | GA | API still **Developer Preview** |
| Use in CrewDocket | **Default** | Fallback if 10DLC is slow or rejected | "Bring your landline" option, flagged as beta |

### 13.3 Stripe Connect liability (confirms M1)
- **Express accounts: the platform (CrewDocket) covers connected accounts' negative balances.** Standard accounts cover their own. Canada supports auto-debit to recover a negative balance from the business's bank (Express: any amount; Standard: over $10).
- New in 2026 (preview API): Express accounts can be set so **Stripe absorbs** negative balances (`losses[payments]=stripe`, with Stripe-owned pricing).
- **The live code uses Express accounts (`functions/lib/stripe.js`), so as written CrewDocket would carry the losses.** Recommendation:, switch new accounts to **Express with Stripe-owned loss liability** once that's GA. Until then, use **Standard** accounts. Never launch payments with the platform carrying losses.

### 13.4 CASL (confirms §10, with one tightening)
- The **quote/estimate exemption (s.6(6)) only covers a message whose *sole* purpose is the requested quote**, and the sender-ID and unsubscribe *form* requirements still apply.
- **Design tightening:** every CrewDocket text, main line included, carries the business identity, and the first text in a thread includes "Reply STOP to opt out". No marketing content in transactional texts. The composer warns if an "on our way" text also contains an offer.
- Implied-consent windows (2 years after purchase, 6 months after inquiry) are from CASL s.10; **have a lawyer confirm once before launch.**

### 13.5 Revised top priorities (replaces §12.6 order)
1. **ISV switch** (support ticket) + **Twilio keys** + **auto-recharge**: unblocks everything
2. **Registration engine** (brand + campaign per business, Canada and US) with toll-free fallback
3. Abuse controls (T1) + balance alerts (T5)
4. Stripe Connect account type decision (13.3)
5. Daily backups + restore drill; cross-tenant rules test
6. Legal pages + SMS policy + AUP
7. Deploy from GitHub only

Sources: [Twilio international SMS guide](https://www.twilio.com/docs/messaging/guides/sending-international-sms-guide) · [Twilio Canada SMS guidelines](https://www.twilio.com/en-us/guidelines/ca/sms) · [Twilio 10DLC](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc) · [Twilio Hosted Numbers](https://www.twilio.com/docs/phone-numbers/hosted-numbers/quickstart) · [Stripe Connect account balances](https://docs.stripe.com/connect/account-balances) · [Stripe auto-debit FAQ](https://support.stripe.com/questions/auto-debit-faq) · [Stripe 2026 Express loss liability changelog](https://docs.stripe.com/changelog/dahlia/2026-06-24/express-connected-accounts-v2-stripe-owned-pricing-negative-balance-liability) · [CASL checklist (Mondaq)](https://mondaq.co.uk/advicecentre/content/1368/checklist-for-compliance-with-the-commercial-electronic-message-requirements-in-canadas-anti-spam-law)
