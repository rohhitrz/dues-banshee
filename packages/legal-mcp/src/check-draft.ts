import { RULE_IDS, parseINR } from "@dues-banshee/engine";
import { invoiceFacts, type Facts } from "./facts";

/** A rule ID as written in draft text. "AUDIT-2" yields no token. */
export const RULE_TOKEN = /\b(?:MSMED|IT)-[A-Za-z0-9]+/g;

/**
 * A ₹ amount as written, with one optional space after ₹ and an optional unit word
 * ("₹4.12L", "₹1.25 crore", "₹4.12 lakhs", "₹ 5,200").
 */
export const AMOUNT_TOKEN = /₹ ?\d+(?:,\d+)*(?:\.\d+)?(?:\s?(?:lakhs?|lacs?|crores?|crs?|l|k)\b)?/gi;

const AMOUNT_NUMBER_PREFIX = /^₹ ?\d+(?:,\d+)*(?:\.\d+)?/;

export type CheckInput = { text: string; buyer_name?: string | undefined; today_iso?: string | undefined };

export type CheckResult = {
  rule_ids: { valid: string[]; invalid: string[] };
  amounts: { as_written: string; paise: number | null }[];
  facts?: Facts;
};

export type CheckOutcome = { ok: true; result: CheckResult } | { ok: false; error: string };

function extractRuleIds(text: string): CheckResult["rule_ids"] {
  const known: readonly string[] = RULE_IDS;
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  // matchAll clones the regex, so the shared global's lastIndex is never touched.
  for (const match of text.matchAll(RULE_TOKEN)) {
    const token = match[0];
    if (seen.has(token)) continue;
    seen.add(token);
    (known.includes(token) ? valid : invalid).push(token);
  }
  return { valid, invalid };
}

function parseAmount(asWritten: string): number | null {
  const numberPrefix = AMOUNT_NUMBER_PREFIX.exec(asWritten)?.[0];
  if (numberPrefix !== asWritten) return null; // a unit word is present
  try {
    return parseINR(asWritten);
  } catch {
    return null;
  }
}

function extractAmounts(text: string): CheckResult["amounts"] {
  return Array.from(text.matchAll(AMOUNT_TOKEN), (match) => ({
    as_written: match[0],
    paise: parseAmount(match[0]),
  }));
}

/** Mechanical extraction of rule IDs and ₹ amounts from a draft. No verdict, no rewriting. */
export function checkDraft(input: CheckInput): CheckOutcome {
  const hasBuyer = input.buyer_name !== undefined;
  const hasToday = input.today_iso !== undefined;
  if (hasBuyer !== hasToday) {
    return { ok: false, error: "buyer_name and today_iso must be given together" };
  }

  const result: CheckResult = {
    rule_ids: extractRuleIds(input.text),
    amounts: extractAmounts(input.text),
  };

  if (input.buyer_name !== undefined && input.today_iso !== undefined) {
    const facts = invoiceFacts(input.buyer_name, input.today_iso);
    if (!facts.ok) return { ok: false, error: facts.error };
    result.facts = facts.facts;
  }
  return { ok: true, result };
}
