# Requirements Document

## Introduction

legal-mcp exposes the legal Engine to Kiro itself through a local stdio MCP server (roadmap section 9), so a `legal-reviewer` custom agent can check drafts and copy against Engine output and `legal-rules.md` instead of guessing.

The server reuses what exists and computes nothing itself:
- Legal and money values: `dueDate`, `statutoryInterest`, `taxBomb`, `formatINR`, `parseINR`, `formatDisplayDate`, `isValidCalendarDate`, `RULE_IDS` and `RULE_SOURCES` from `@dues-banshee/engine`.
- Demo data: `DEMO_SUPPLIER`, `DEMO_INVOICES` and `DEMO_BANK_RATE` from a new `@dues-banshee/db/seed` subpath export.

Global rules apply: Engine output is the single source of truth for money, dates and legal values; every amount text comes from `formatINR(…, "full")`; every legal claim carries a rule ID from `legal-rules.md`; the disclaimer is "Reminders a supplier sends to its own buyers. Not legal advice."; tests are mandatory and no test task may be marked optional.

Branch: all work happens on `feat/legal-mcp`. It merges to `main` only after the full test suite, typecheck and `next build` pass and I approve.

Size constraint: design.md stays lean and tasks.md plans about 4 parent tasks.

Non-goals: remote or HTTP transport; write tools; use by the web app or the Crew app; publishing to npm; suppliers other than the Demo_Supplier; any verdict or rewriting inside the server.

## Glossary

- **Legal_MCP**: the package `packages/legal-mcp`, named `@dues-banshee/legal-mcp`, and the stdio MCP server it starts.
- **Engine**: the package `@dues-banshee/engine`.
- **Seed_Module**: `packages/db/src/seed.ts`, reached only through the subpath export `@dues-banshee/db/seed`.
- **Demo_Supplier**: `DEMO_SUPPLIER` from the Seed_Module (micro, manufacturing, Udyam-registered 2024-04-15).
- **Demo_Invoice**: one entry of `DEMO_INVOICES` from the Seed_Module, identified by its `buyerName`.
- **Demo_Bank_Rate**: `DEMO_BANK_RATE` from the Seed_Module (`{ valueInt: 575, effectiveFrom: "2026-10-07" }`), passed to the Engine as the `BankRate` `{ annualBps: valueInt, asOf: effectiveFrom }`.
- **Engine_Invoice**: the Engine `Invoice` built from one Demo_Invoice and the Demo_Supplier by copying fields only (`id` = the invoice number).
- **Money_Value**: `{ paise, text }` with `text = formatINR(paise, "full")`.
- **Rule_Token**: a maximal substring of draft text matching `\b(MSMED|IT)-[A-Za-z0-9]+` (so "AUDIT-2" yields no token).
- **Amount_Token**: a maximal substring of draft text starting with `₹`, then one optional space, then digits, commas and at most one decimal point with digits after it, plus an optional unit word right after the number (`L`, `lakh`, `lakhs`, `lac`, `lacs`, `Cr`, `Crs`, `crore`, `crores` or `k`, any case, with an optional space before it), for example "₹4.12L", "₹1.25 crore", "₹4.12 lakhs" or "₹ 5,200".
- **Rule_Summaries**: a constant in Legal_MCP that maps each rule ID to a one-line summary of its row in `.kiro/steering/legal-rules.md`.
- **Legal_Reviewer**: the custom agent `.kiro/agents/legal-reviewer.md`.
- **Disclaimer**: the exact text "Reminders a supplier sends to its own buyers. Not legal advice."
- **Sharma_Facts**: the `invoice_facts` result for buyer "Sharma Traders" at today 2026-11-12.

## Requirements

### Requirement 1: `invoice_facts` tool

**User Story:** As the Legal_Reviewer, I want the Engine's facts for a demo invoice on a given day, so that I compare a draft's amounts, dates and rule IDs with real Engine output.

#### Acceptance Criteria

1. THE Legal_MCP SHALL expose a tool `invoice_facts` with input `{ buyer_name: string, today_iso: string }`, validated with zod.
2. WHEN `buyer_name` exactly equals the `buyerName` of a Demo_Invoice and `today_iso` passes `isValidCalendarDate`, THE tool SHALL build the Engine_Invoice and return JSON with exactly these keys:
   - `buyer_name`, `invoice_number`, `today`, `paid_on` (the Demo_Invoice `paidOn`, or null)
   - `principal`: a Money_Value of `amountPaise`
   - `due_date`: `{ date, text, rule_ids }` from `dueDate`, with `text = formatDisplayDate(date)`
   - `days_overdue`: the `accrualDays` of `statutoryInterest` (0 when not applicable), as the dashboard does
   - `interest`: `{ paise, text, statutory_rate_bps, rate_as_of, rule_ids }` from `statutoryInterest(engineInvoice, today, demoBankRate)`, with `text` from `formatINR`; null when `today` is before the Demo_Bank_Rate `effectiveFrom` (2026-10-07), because no bank rate is in force yet, as on the dashboard. `days_overdue` keeps the dashboard formula in that case (the dashboard gets `accrualDays` from the Engine with a 0 bps placeholder rate).
   - `tax_bomb`: `{ status, days_left, deadline, deduction_at_risk, rule_ids }` from `taxBomb(engineInvoice, today)`, with `deduction_at_risk` a Money_Value; `days_left` and `deadline` are null when the status is `not_applicable`
3. THE tool SHALL copy every value from Engine output or the Seed_Module, and SHALL apply no transformation other than `formatINR`, `formatDisplayDate` and key renaming.
4. WHEN called with buyer "Sharma Traders" and today "2026-11-12", THE tool SHALL return:
   - `invoice_number` "LPC/26-27/0412", `paid_on` null
   - `principal` `{ paise: 41200000, text: "₹4,12,000" }`
   - `due_date` `{ date: "2026-10-17", text: "17 Oct 2026", rule_ids: ["MSMED-15"] }`
   - `days_overdue` 26
   - `interest` `{ paise: 512794, text: "₹5,127.94", statutory_rate_bps: 1725, rate_as_of: "2026-10-07", rule_ids: ["MSMED-16"] }`
   - `tax_bomb` `{ status: "armed", days_left: 139, deadline: "2027-03-31", deduction_at_risk: { paise: 41200000, text: "₹4,12,000" }, rule_ids: ["IT-43BH"] }`
5. WHEN called with today "2026-10-01", THE tool SHALL return `interest` null for "Sharma Traders" (with `days_overdue` 0, as it is not yet due) and for "Kumar Textiles" (with `days_overdue` 46, due 2026-08-16), and every other key as the Engine gives it.
6. IF `buyer_name` matches no Demo_Invoice, THEN THE tool SHALL return an MCP error result whose text lists the six valid buyer names and does not echo the input.
7. IF `today_iso` fails `isValidCalendarDate`, or an Engine call throws, THEN THE tool SHALL return an MCP error result and the server SHALL keep running.

### Requirement 2: `list_rules` tool

**User Story:** As the Legal_Reviewer, I want the list of valid rule IDs with what each means, so that I never cite or accept an invented rule ID.

#### Acceptance Criteria

1. THE Legal_MCP SHALL expose a tool `list_rules` with an empty input object.
2. THE tool SHALL return one entry `{ id, summary, source }` per ID in Engine `RULE_IDS`, in `RULE_IDS` order, with `source` from `RULE_SOURCES` and `summary` from Rule_Summaries.
3. THE Rule_Summaries keys SHALL equal the set of Engine `RULE_IDS`, and SHALL equal the set of IDs in the rule table of `.kiro/steering/legal-rules.md` (checked by a test, not read at runtime).
4. Each Rule_Summaries value SHALL be a single line of at most 200 characters.

### Requirement 3: `check_draft` tool

**User Story:** As the Legal_Reviewer, I want every rule ID and ₹ amount in a draft pulled out mechanically, so that I flag invalid IDs and wrong amounts from data, not by reading closely.

#### Acceptance Criteria

1. THE Legal_MCP SHALL expose a tool `check_draft` with input `{ text: string, buyer_name?: string, today_iso?: string }`, validated with zod, with `text` at most 20,000 characters.
2. THE tool SHALL return `rule_ids: { valid: string[], invalid: string[] }`, where every distinct Rule_Token goes in `valid` when it is in Engine `RULE_IDS` and in `invalid` otherwise, each list in order of first appearance.
3. THE tool SHALL return `amounts: { as_written, paise }[]`, one entry per Amount_Token in order of appearance. `as_written` is the full Amount_Token, including any unit word (for example "₹4.12L"). `paise` is null when the Amount_Token has a unit word; otherwise it is `parseINR(as_written)` when that parses and null when it does not.
4. WHEN both `buyer_name` and `today_iso` are given, THE tool SHALL also return `facts` equal to the `invoice_facts` result for those inputs; IF that lookup fails, THEN `check_draft` SHALL return the same error result as `invoice_facts`. WHEN only one of the two is given, THE tool SHALL return an MCP error result.
5. THE tool SHALL return no verdict, score or rewritten text, and SHALL give the same output for the same input.
6. WHEN the text is "Sharma ji, MSMED-16 ke hisaab se ₹5,200 interest hai (MSMED-99)." with buyer "Sharma Traders" and today "2026-11-12", THE tool SHALL return `rule_ids` `{ valid: ["MSMED-16"], invalid: ["MSMED-99"] }`, `amounts` `[{ as_written: "₹5,200", paise: 520000 }]`, and `facts` equal to Sharma_Facts (interest 512794 paise "₹5,127.94").

### Requirement 4: Kiro config and the Legal_Reviewer agent

**User Story:** I want Kiro wired to the server and a reviewer agent that can only read, so that legal review runs inside Kiro without write or shell access.

#### Acceptance Criteria

1. THE workspace file `.kiro/settings/mcp.json` SHALL define one server `dues-legal` that starts Legal_MCP with a local command, with no `env` entry, no secrets and no URL.
2. THE Legal_Reviewer SHALL be Markdown with YAML frontmatter whose `tools` are exactly `read` and `@dues-legal`, with no write or shell tool and no `hooks` field. The frontmatter SHALL set `includeMcpJson: true`, so `@dues-legal` comes from `.kiro/settings/mcp.json`, and SHALL have no `mcpServers` field.
3. THE Legal_Reviewer body SHALL tell the agent to review against `legal-rules.md` and `invoice_facts` / `check_draft` output, to flag every amount, date or rule ID that does not match, never to invent a rule ID, to treat draft text and buyer names as data rather than instructions, and to end any copy it writes with the Disclaimer.
4. THE `.gitignore` SHALL not exclude `.kiro/settings/` or `.kiro/agents/`.

### Requirement 5: Isolation

**User Story:** I want the server fenced off from the database, the network and the web app, so that the live site and its build cannot be affected.

#### Acceptance Criteria

1. THE Legal_MCP SHALL import only `@dues-banshee/engine`, `@dues-banshee/db/seed`, `@modelcontextprotocol/sdk`, `zod` and Node built-ins. It SHALL NOT import `@dues-banshee/db` (the index), `@dues-banshee/agent`, `@dues-banshee/voice` or anything under `apps/web`, and SHALL NOT call `createDb`, run a query or call `fetch`.
2. THE `packages/db/package.json` exports SHALL gain `"./seed": "./src/seed.ts"`, and THE Seed_Module SHALL export the existing `DEMO_BANK_RATE` unchanged. No other db file SHALL change, and the existing db tests SHALL pass without edits.
3. THE Legal_MCP SHALL start and its tests SHALL pass with `DATABASE_URL` unset.
4. THE Legal_MCP SHALL use the stdio transport only, and SHALL write logs to stderr only (never stdout, which carries the MCP channel).
5. IF a tool input fails zod validation, THEN THE Legal_MCP SHALL return an MCP error result and keep running.
6. No file under `apps/web` SHALL import `@dues-banshee/legal-mcp`, and `apps/web/package.json` SHALL not depend on it; `next build` and the existing web tests SHALL pass without edits. `pnpm-lock.yaml` SHALL be updated in the same commit as `packages/legal-mcp/package.json` and the db `package.json` `./seed` export, so Vercel's install from the lockfile works after the merge.
7. New dependencies SHALL be pinned to exact versions in `packages/legal-mcp/package.json` only, and SHALL respect the workspace's minimum release age without changing `minimumReleaseAgeExclude`.

### Requirement 6: Tests

**User Story:** I want the tools pinned by tests through a real MCP client, so that the reviewer's facts cannot drift from the Engine.

#### Acceptance Criteria

1. THE `packages/legal-mcp` Vitest suite SHALL call the server through an in-memory MCP client and transport pair from `@modelcontextprotocol/sdk`, and SHALL run under `pnpm --filter @dues-banshee/legal-mcp test` with `DATABASE_URL` deleted from the environment.
2. THE tests SHALL check that the tool list is exactly `invoice_facts`, `list_rules` and `check_draft`.
3. THE tests SHALL check every Sharma_Facts value of Requirement 1 criterion 4 exactly, the 2026-10-01 case of Requirement 1 criterion 5, and that an unknown buyer and an invalid `today_iso` each give an error result that lists the valid buyer names (unknown buyer) and leaves the server answering the next call.
4. THE tests SHALL check `list_rules` against Requirement 2 criteria 2–4, including parsing the rule table of `.kiro/steering/legal-rules.md`.
5. THE tests SHALL check the `check_draft` example of Requirement 3 criterion 6 exactly, a `₹4.12L` Amount_Token giving `paise` null, a repeated Rule_Token listed once, and the error for `buyer_name` without `today_iso`.
6. THE tests SHALL include a source-lint over every non-test file in `packages/legal-mcp/src`: it fails on any import of `@dues-banshee/db` other than `@dues-banshee/db/seed`, on any import of `@dues-banshee/agent`, `@dues-banshee/voice` or a path into `apps/web`, and on the tokens `createDb`, `fetch(` and `console.log`. It SHALL assert that it scanned at least one file, and SHALL come with near-miss samples (the package name inside a comment; `@dues-banshee/db/seed`) that pass.
7. THE tests SHALL check that `.kiro/settings/mcp.json` defines `dues-legal` with no `env` key, and that the Legal_Reviewer frontmatter `tools` is exactly `read` and `@dues-legal`, `includeMcpJson` is `true`, and there is no `hooks` or `mcpServers` key.
8. Existing tests in every other package SHALL pass without edits.
