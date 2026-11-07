# CrewDocket: first 25 crews (executable plan)

Written 2026-11-07. Method: find people who already have the problem, talk to them as a person.
Ten real conversations beat a thousand messages. **Sam sends every message**; Claude researches, drafts, builds and tracks.

## Why now
It's November. Window cleaning is winding down and owners have time to set things up **before spring**. The target: **25 crews set up by March 31**, so they run spring on CrewDocket.

## The offer (same in every message)
- Free right now, the whole crew, no card.
- **Sam moves your clients over for you** (send a spreadsheet, a Jobber export, or a photo of your notebook).
- **Founding crews get Sam's cell** and a say in what gets built next.
- Business texting number in early access for founding crews.

## Channel 1: Sam's own network (highest odds) · target 8 crews
People who already trust Sam. Sam knows these names better than any search.

| Who | Why they fit | Message |
|---|---|---|
| Guys who've worked for Sam and went (or will go) solo | They know how he runs things; they'll need the office side | Text A |
| Other subs he's met on Dazzle / A Plus jobs | Same pain, same trade | Text A |
| Window/exterior owners he knows from supply runs, jobs, the area | Peers | Text A |
| Lawn/snow/landscaping owners he knows | Seasonal owners, same nights at the kitchen table | Text A |

**Sam's task:** write down 15 names (10 minutes). Claude personalises a text for each.

**Text A (Sam, by text):**
> Hey [name], it's Sam. Random one: I built an app for running my window cleaning business (quotes, invoices, crew pay, all from the phone) because I was doing everything at the kitchen table at night. It's free right now and I'm looking for a few crews to use it this winter and tell me what sucks. I'll move your customer list over for you. Want me to set you up? crewdocket.com

## Channel 2: local owner-operators (researched) · target 5 crews
Public business contacts only, from each business's own site (checked 2026-11-07). These are other window cleaners, so they're also Sam's competitors. The angle is "fellow window cleaner", never "your competitor".

| Business | Area | What's visible | Published contact | Source |
|---|---|---|---|---|
| Marchmont Window Cleaning | Orillia, Barrie, Muskoka | Student-owned, started 2023, small crew | marchmontwindowcleaning@gmail.com · (705) 955-1904 | marchmontwindowcleaning.ca |
| Orillia Window Cleaning | Orillia | Local owner-run, WordPress site | info@orilliawindowcleaning.com · (249) 209-4400 | orilliawindowcleaning.com |
| Sparkle Window Cleaning | Owen Sound, Grey Bruce | Husband-and-wife business | (519) 372-0827 | sparkleyourwindows.ca |
| Gem Window Cleaning | Barrie | Family-owned, one-page site | via site | gemwindowcleaning.carrd.co |
| Spring City Window Cleaning | Barrie | Local, BBB listed | via site | springcitywindowcleaning.ca |

**Each one has its own 12-second video** that opens with their business name: `marketing/videos/personal/<name>.mp4` (marchmont, orillia-wc, sparkle, gem, spring-city). Attach it to Email B, or text it to their published business number. Change the first line of the email to: *"Made you a 12-second video, it's attached."* Personal video gets opened where a plain email gets skipped. To make one for anyone new: `npx remotion render Personal out.mp4 --props='{"business":"Name","town":"Town"}'` in `marketing/video` (Claude does this on request).

Skipped on purpose: franchises (Shack Shine, Men In Kilts) that already have head-office software; multi-location companies (Mac-Klean); Sam's own businesses.

**Email B (Sam, from his own email, one at a time):**
> Subject: From one window cleaner to another
>
> Hi [name], I'm Sam, I run Collingwood Window Cleaning. I got sick of doing quotes, invoices and crew pay at the kitchen table after a long day, so I built an app that does it from the phone: crewdocket.com.
>
> It's free right now, and I'm looking for a handful of crews to use it this winter and tell me what's missing. If you send me your customer list, I'll set it up for you.
>
> Worth a look before spring?
> Sam · (647) 561-9500
>
> (Not interested? Just say so and I won't email again.)

## Channel 3: Facebook groups · target 5 crews
Window cleaning / pressure washing / lawn care owner groups (Canada and Ontario first). **Sam posts as himself**, and only where the group allows it, following each group's self-promo rules. One post per group, then answer comments. Never DM people who didn't ask.

**Post C:**
> Window cleaner here (Collingwood, ON). For years my "office" was a notebook, an invoice app, my personal cell and doing invoices at 10pm. So I built an app that runs it all from the phone: quotes customers accept from a link, invoices built when you tap Done, crew pay with the cash they collected taken off, e-transfer tracking.
>
> It's free right now. I'm looking for a few crews to use it this winter and roast it. Comment or DM and I'll set you up and move your customer list over. crewdocket.com

## Channel 4: show, don't tell (Claude builds, Sam posts) · ongoing
- **8 launch posts + profile images** (in progress: `marketing/posts/`).
- **A 20–30 second product video:** quote → done → invoice → paid (Remotion, real app screens).
- **Short phone clips from Sam:** "doing my invoices in the truck in 30 seconds". Sam films, Claude edits and captions.

## Channel 5: search (already working for us)
The free HST calculator and job price calculator pages rank for searches small owners make. Each ends in "Start free". Next: a **crew pay calculator** page, the most "only CrewDocket" tool there is.

## The weekly loop (every Monday, 30 minutes)
1. Claude: count new sign-ups by channel (the `ref=` on every link), list replies needing an answer, draft next week's messages.
2. Sam: send 10 messages, answer replies, call anyone who said "maybe".
3. Claude: onboard anyone who said yes (import their client list, set up their trade, test their first quote), then ask each new crew one question: *"What almost stopped you signing up?"*

## Week 1 (starting now)
| Day | Claude | Sam |
|---|---|---|
| 1 | Plan, prospect list, all drafts (done) | Write 15 names for Channel 1 |
| 2 | Personalise 15 texts | Send the first 5 texts |
| 3 | Profile images + 8 posts ready | Create Facebook page + Instagram (bios ready to paste) |
| 4 | Video draft | Send 5 more texts + 2 emails from Channel 2 |
| 5 | Onboard anyone who said yes | Post C in 2 groups |
| 6–7 | Write up what people said, in their words | Answer replies |

**Measure what matters:** conversations started, crews set up, crews who sent a real quote through it. Not followers.

## Rules (so nothing comes back on Sam)
- Sam reads and sends every message. Claude never sends, posts, follows or DMs.
- Every cold message has a way to say no; anyone who says no goes on a do-not-contact list, checked before every send.
- Published business contacts only. No bought lists, no scraping private groups.
- Every claim is true: "free right now" (yes), "texting in early access" (not "live").
