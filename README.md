# Dues Banshee

They forgot your invoice. The taxman won't.

Dues Banshee is an AI collections agent for Indian micro and small suppliers. It chases unpaid invoices over WhatsApp and a Hinglish voice call, and it uses Indian payment law as leverage instead of just sending reminders. I built it with Kiro for Kiroween 2026 (Frankenstein category).

Live: https://duesbanshee.in · Case study: https://rohitraaj.me/dues-banshee · Kiro Crew app: https://github.com/rohhitrz/dues-banshee-crew

![The landing hero: a banshee in a graveyard at night](docs/screenshots/landing.png)

## Why I built this

Indian law already favours small suppliers who get paid late, but almost none of them use it. If you're a manufacturer or service provider registered on Udyam:

- Your buyer has to pay within 45 days of accepting the goods, or 15 days if there's no written agreement (MSMED Act s.15).
- After that they owe compound interest with monthly rests at three times the RBI bank rate (s.16).
- If they still haven't paid by 31 March, they lose that year's tax deduction for the purchase (Income-tax s.43B(h), now s.37(2)(g) in the Income-tax Act 2025).

That last one is the lever. A ₹4 lakh invoice the buyer ignores becomes ₹4 lakh of extra taxable profit on their books. Most suppliers never bring it up because the buyer is their biggest customer and they're scared of losing him. About ₹8.1 lakh crore of MSME payments are stuck like this (Economic Survey figure, via Recordent's Indian SME Receivables Report 2026).

So I wanted an agent that uses the law politely, one step at a time, and never does anything without the owner saying yes.

## What it does

Each unpaid invoice is a tombstone in a graveyard. Taller stone, more money. Moss for days overdue, cracks past 60 days, an ember past 45, a wisp when a promise to pay is pending.

![The graveyard of unpaid invoices](docs/screenshots/graveyard.png)

Every morning a 5-step ladder decides what each buyer gets next:

1. WhatsApp nudge
2. WhatsApp pay link (Razorpay)
3. Voice call in Hinglish
4. Legal notice
5. MSME ODR pack

An LLM drafts each message in Hinglish or English. It never writes the numbers. Amounts, dates and interest come from a rules engine, and every draft has to cite real rule IDs (`MSMED-15`, `IT-43BH` and so on) or it gets blocked. The drafts land in an approvals queue, and nothing goes out until the owner approves it.

![A Hinglish draft waiting for approval](docs/screenshots/approvals.png)

When the buyer pays the Razorpay link, the webhook marks the invoice paid and the tombstone comes back to life.

![Sharma Traders and Verma resurrected](docs/screenshots/resurrected.png)

The voice call was the part I was most nervous about. The owner clicks "Start call", sends the buyer a link, and an AI agent talks to them in Hinglish (or English, it follows whatever the buyer speaks). It says up front that it's an AI and that the call is recorded and transcribed. It looks up the invoice facts mid-call, reads the amount and date back, and only records a promise to pay after an explicit "haan".

![Transcript of a voice call ending in a promise to pay](docs/screenshots/voice-transcript.png)

A promise pauses the ladder until its date. I checked it does: after the call, "Open in WhatsApp" refuses with "Not sent: Promise to pay active".

## Try it (judges)

1. Open https://duesbanshee.in/signin and click **Enter the graveyard (demo)**. No password. It signs you in as the seeded demo supplier.
2. You land on the graveyard. The time-travel buttons jump to **10 Mar 2027 (tax-bomb week)** and **1 Apr 2027 (after 31 March)**.
3. To see the date I recorded the demo on, open https://duesbanshee.in/approvals?today=2026-11-12 and click **Check the ladder now**.

The demo data is fake. Razorpay is in test mode, so no real money moves. The one-button sign-in exists for judging only; a real deployment would use phone OTP.

## How Kiro built this

I used Kiro's spec workflow for every feature: requirements, then design, then a task list, then Kiro runs the tasks. For the riskier specs I had Claude Code review the result (read only) and fed each fix back to Kiro as its own commit.

| Spec | What it is | Tasks | Subtasks |
|---|---|---|---|
| legal-engine | s.15 / s.16 / s.2(b) / 43B(h) rules, interest to the paisa | 13 | 53 |
| ledger-import | Tally / Excel import, money in exact paise | 13 | 60 |
| dashboard-ui | the graveyard | 14 | 38 |
| escalation-ladder | daily ladder, LLM drafts, approvals queue | 23 | 53 |
| debtor-ui | per-buyer candle timeline | 11 | 36 |
| whatsapp-channel | wa.me one tap, Razorpay links, webhook | 14 | 46 |
| buyer-voice-call | Hinglish voice agent over WebRTC | 9 | 32 |
| guardrails-evals | citation, tone and tense checks, offline evals | 6 | 17 |
| crew-api | read-only summary feed for the Crew app | 4 | 10 |
| landing-3d | public landing page | 4 | 9 |
| landing-hero-3d | three.js banshee hero | 3 | 19 |
| legal-mcp | MCP server and reviewer agent that check drafts against the engine | 4 | 17 |
| **12 specs** | | **118** | **390** |
| crew-app ([other repo](https://github.com/rohhitrz/dues-banshee-crew)) | Kiro Crew app, daily 9 AM run | 8 | 22 |

Every task in every list is ticked.

- **Steering** (8 files in `.kiro/steering/`): `product`, `tech`, `structure`, `legal-rules`, `ui-theme`, `voice-persona`, `git-workflow` and `roadmap`. `roadmap.md` holds the scope of every spec, so each spec prompt to Kiro was two lines. `legal-rules.md` is the rule-ID list every draft has to cite from.
- **Hooks** (3 in `.kiro/hooks/`): engine tests on save, ledger tests on save, and the guardrail evals plus voice persona tests whenever a prompt file changes.
- **MCP server** (`packages/legal-mcp`): a stdio server named `dues-legal`, registered in `.kiro/settings/mcp.json`. It has three read-only tools, `invoice_facts`, `list_rules` and `check_draft`, and no DB, network or LLM.
- **Custom agent** (`.kiro/agents/legal-reviewer.md`): read-only, with tools `read` and `@dues-legal` only. It checks a reminder draft's rule IDs and ₹ amounts against the engine.
- **Tests:** 183 test files (180 Vitest, 3 Playwright), with 166 fast-check property tests across 55 of them.
- **Evals:** 19 recorded model outputs in `evals/draft-step/`, each labelled accept or block, run offline with `pnpm --filter @dues-banshee/agent eval`. No live LLM calls in tests or hooks.
- **Log:** what each spec built, what the reviews found and what it cost in credits is in [`docs/kiro-log.md`](docs/kiro-log.md).

![Kiro specs and tasks](docs/screenshots/kiro-specs.png)

The Kiro Crew app lives in its own repo. It runs the ladder every morning at 9 IST and shows a "Graveyard of Dues" page inside Crew. It only creates drafts. The owner still approves them.

## Limits and safety

- Legal rules are as of 7 Oct 2026 (RBI bank rate 5.75%, so 17.25% a year under s.16). These are reminders a supplier sends to its own buyers. Not legal advice.
- Razorpay runs in test mode. No real money.
- The voice call is an AI call over the internet (WebRTC), not a phone call. Phone (PSTN) calls are on the roadmap.
- WhatsApp outbound is a wa.me link: the owner taps Send on their own phone. Inbound WhatsApp is logged only.
- The owner approves every outbound step. Nothing is sent automatically.
- Before anything goes out, the app re-checks the ladder. If a promise to pay is active, it refuses with "Not sent: Promise to pay active".
- Webhooks are HMAC-verified. Secrets are never logged, phone numbers are masked, and no raw call audio is stored.

## Prior work

The landing hero's visual direction is inspired by my earlier design study (meridian-cinematic-landing). No code was reused. Kiro wrote landing-hero-3d from scratch during the Kiroween submission period.

`SPEC.md` is my first spec from the start of the hackathon and is out of date. `.kiro/steering/roadmap.md` replaced it.

## Database

The schema lives in `packages/db`. Every command below needs `DATABASE_URL` set to a Postgres connection string.

| Command | What it does |
| --- | --- |
| `pnpm --filter @dues-banshee/db db:migrate` | Applies the migrations in `packages/db/drizzle`. |
| `pnpm --filter @dues-banshee/db db:seed` | Adds the demo supplier, bank rate, buyers and invoices. Running it again changes nothing. |
| `pnpm --filter @dues-banshee/db db:reset-demo -- --yes` | Deletes every supplier, buyer and invoice (and the tables that hang off them), then reseeds the demo data in one transaction. The `config` table is kept. |

`db:reset-demo` refuses to run without `--yes`. It prints only the database host, never the user or password. If the reseed fails, the delete is rolled back.

### Local setup

1. Create `apps/web/.env.local` with `DATABASE_URL` (a Postgres connection string) and `AUTH_SECRET` (any long random string). `apps/web/.env.example` lists the names.
2. Run `pnpm --filter @dues-banshee/db db:migrate`.
3. Run `pnpm --filter @dues-banshee/db db:seed`.

The sign-in page has one button that signs in as the seeded demo supplier. It exists for judging only. A production deployment would use phone OTP.

## License

MIT. See [LICENSE](LICENSE).
