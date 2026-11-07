# CrewDocket Site Brief: land → "this is for me" → signed up → first win

Written 2026-11-07. Distilled from PLATFORM-SPEC, POSITIONING and GO-TO-MARKET, plus a walk-through of the live site, sign-up and demo, plus competitor and market research (§2).

---

## 1. The live journey today (honest audit)

**Homepage (crewdocket.com).** Well built, honest, Canadian, fast. But:
- The hero, *"The office for crews who work outside"*, is a category description, not a nerve. Nothing in the first 5 seconds says *you*.
- It's a **feature catalogue**: ~330 lines of text, 5 steps × 5–6 features each. Everything is true and present; nothing stands out. A tired owner on his phone scrolls twice and leaves.
- **Sam is invisible.** "Made in Collingwood" sits in the footer and "the person who built CrewDocket answers" in the FAQ. Our strongest asset is buried.
- The strongest differentiators are in the product but read as bullets: crew pay and cash, Interac e-transfer, no retyping from quote to invoice.
- **Keep:** the "Two things that aren't live yet" honesty block, provincial tax, the no-card free start, "Your data downloads with one button" (this already exists in Settings; PLATFORM-SPEC §1 is wrong to list export as missing).

**Sign-up (app.crewdocket.com/#/signup).** 3 clean steps: *What do you do?* → *Name it* → account. Good copy ("This is what your customers see on every quote and invoice"). But:
- Visitors from a trade page are asked their trade again (`ref=site-trade-window-cleaning` is ignored).
- Email + password only (typing a password on a phone in a truck is friction).

**After sign-up.** The sample business (crewdocket-demo) is good: clear, safe, "nothing here is real". But a real new account **"starts empty"**, and an empty app is where people quit. There's no guided first win.

---

## 2. What the research says

**Every competitor sells growth and "everything":**
| Competitor | Hero headline |
|---|---|
| Jobber | "Run a stronger service business" … "all-in-one system for high-performing service pros" |
| Housecall Pro | "Everything to run and grow your business" … "Powered by AI built from 100M+ jobs" |
| ServiceM8 | "Smart software for contractors & services" … "Cut paperwork" |
| Squeegee (UK, window cleaners) | Rounds, invoicing, payments for mobile services |

They talk to the owner who wants to **scale**: high performers, AI, 200K pros, growth. **Nobody talks to the owner who wants his life back and the money he's owed.** That's the open lane.

**What the little guy's week actually looks like** (small, vendor-run surveys, so directional only):
- **77% of trades owners do their admin in the evenings** after the working day; nearly half on weekends. Average ~8 hours/week; top wish = invoicing and payment chasing; >⅓ spend 20+ minutes writing one quote. (HeyBRB UK Admin Drain Report 2026, n=167.)
- Close to 40% of trades owners spend 12+ hours/week on paperwork (Tradify Pulse Report).
- Small window cleaners on forums want **simple** ("too faffy" kills a tool), working on phone and computer, made for their trade.
- Cheap single-purpose apps (e.g. a $7.99 window-cleaning estimator, quote templates) are what many use instead of Jobber, which is exactly the duct-taped stack.

---

## 3. Who lands here (write every word for this person)
An owner who **still works on the tools**: 1–6 people, outdoor trade, Canada, reading on his phone between jobs or at 9pm. Runs on some mix of a quote/invoice app, his personal cell, a calendar, a notebook and memory. He isn't "shopping for field service software". He wants **his evenings back**, **to stop losing money he's owed**, and **to look as pro as the big outfits**.

## 4. The nerve endings ("that's me", in his words)
1. "I do the invoices at the kitchen table after a 10-hour day."
2. "I forget to bill jobs. I find them weeks later." *(True for CWC this month.)*
3. "I can't tell who's paid. The e-transfers are buried in my email."
4. "What do I owe my guy? He's holding cash from three jobs." *(True: the Duke audit.)*
5. "Customers text my personal cell at 9pm."
6. "I type the same customer into four apps."
7. "Rain day = fifteen texts to move everyone."
8. "My quotes look like a text message. The big outfits look pro."
9. "I'm paying for apps all winter."
10. "Jobber's built for companies with an office. That's not me."

## 5. The one promise
> **Get your nights back.**
> You finish the job. CrewDocket does the office: the quote becomes the job, the job becomes the invoice, the e-transfer matches itself, and your guy's pay adds up. Built by a window cleaner who did it at the kitchen table for years.

Lines to reuse everywhere (never feature names):
- **"Tap Done. That's the office."**
- **"Type a customer once."**
- **"Know who's paid, and what you owe your guys."**
- **"Built for crews still on the ladder."**

## 6. Homepage architecture (scroll = story, one job per section)
| # | Section | Job | Content |
|---|---|---|---|
| 1 | **Hero** | Nerve + promise + start | Eyebrow: *For owner-operator crews · Built in Canada*. H1 **Get your nights back.** Sub = the one promise. CTAs **Start free** (+ "about a minute, no card") · *Try a sample business*. Visual: a phone showing Done → invoice → Paid. |
| 2 | **Sound familiar?** | "That's me" in 5 seconds | 6 of the nerve lines, each with a one-line answer ("→ The invoice is built when you tap Done"). |
| 3 | **Tap Done. That's the office.** | The loop, not features | One phone, 5 frames: quote accepted → on the schedule → Done → invoice sent → e-transfer matched → crew pay updated. |
| 4 | **What it replaces** | Kill the stack | What they use now (quote/invoice app, notebook, calendar, crew-pay spreadsheet, personal cell) → one CrewDocket. Later: link to a stack-cost calculator. |
| 5 | **Pay your guys right** | The crew-owner nerve | Share of the job, hourly or flat; cash they collected comes off; each guy sees his own pay. |
| 6 | **Canadian, not converted** | Trust + difference | HST/GST by province, Interac e-transfer on every invoice and matched to it, dollars and dates the Canadian way. |
| 7 | **From Sam** | Founder + real proof | Photo, 3–4 sentences in Sam's voice, real CWC facts only, his email. |
| 8 | **Straight answer** | Honesty (keep) | What's not live yet. |
| 9 | **Price** | Remove risk | Free now, no card, data downloads any time, help moving your clients over. Founding offer when decided. |
| 10 | **Questions + last call** | Close | 6 questions max (rest in Help). "Run tomorrow from your phone." |

**Moves off the homepage** (to a `/features` page and the trade pages): per-step feature lists, the tax table, the website-page feature, the what's-new teaser.

**Trade pages** (window cleaning first): the same architecture, their trade's nerves and screens, sign-up link carries the trade.

## 7. Sign-up + first run (app screens: build when the home-PC source is on GitHub)
1. **Skip what we know:** read the trade from the link; start at "Name it".
2. **Google sign-in** alongside email/password.
3. **First run = a 2-minute win, not an empty app:**
   1. "Add yourself as a customer" (their own number prefilled).
   2. "Send yourself a quote" from their trade's price book.
   3. Accept it **on their own phone**, as their customer would.
   4. Tap **Done** → the invoice lands on their phone.
   They feel the whole loop from both sides in 2 minutes.
4. Then a short dashboard checklist, each item saying what it turns on: bring your clients (CSV), set your e-transfer email, invite your crew.

## 8. Rules for every word and screen
- Real facts and real numbers only. Product screens show a made-up business and say so.
- Owner's words: *your guys, the truck, the kitchen table, e-transfer, rain day, off-season.* Never: *workflow, platform, streamline, all-in-one, FSM, leverage, seamless.*
- One idea per section. Phone first (375px): each section lands in one thumb-scroll.
- Honest about what's not live. It's an edge competitors can't copy.

## 9. Decisions for Sam
1. **Hero line:** "Get your nights back." *(recommended)* · "You finish the job. It does the rest." · "Built for crews still on the ladder."
2. **Founder section:** OK to use your name, a photo and the CWC story? Which real CWC facts are OK to show?
3. **Founding offer:** put one on the site now, or keep "free, price posted before it applies"?

Sources: [Jobber](https://www.getjobber.com/) · [Housecall Pro](https://www.housecallpro.com/) · [ServiceM8](https://www.servicem8.com/) · [Squeegee reviews](https://uk.trustpilot.com/review/squeeg.ee?page=2) · [HeyBRB admin survey via Electrical Times](https://www.electricaltimes.co.uk/uk-tradespeople-losing-ten-working-weeks-a-year-to-admin-they-could-automate-survey-finds/) · [Window cleaner forum: best software](https://community.windowcleaner.com/t/best-window-cleaning-software/23824?page=2) · [Window Cleaning Estimator app](https://apps.apple.com/us/app/window-cleaning-estimator/id6496853940?uo=4)
