import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RULE_IDS, formatINR } from "@dues-banshee/engine";
import { checkDraft } from "../src/check-draft";

const KNOWN: readonly string[] = RULE_IDS;

/** Filler with no digits and no "-" or "₹", so it cannot merge with or form a token. */
const PUNCTUATION = fc.constantFrom(",", ".", ";", ":", "!", "?", "(", ")", "…");
const HINGLISH_WORD = fc.constantFrom("hai", "ji", "ka", "ke", "hisaab", "se", "interest", "bhugtan", "kripya");
const filler = fc
  .array(fc.oneof(PUNCTUATION, HINGLISH_WORD), { maxLength: 4 })
  .map((parts) => parts.join(" "));

/** A made-up rule ID: MSMED-<x> or IT-<x>, x alphanumeric and never a real ID. */
const madeUpRuleId = fc
  .tuple(
    fc.constantFrom("MSMED", "IT"),
    fc.string({ unit: fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz"), minLength: 1, maxLength: 6 }),
  )
  .map(([prefix, x]) => `${prefix}-${x}`)
  .filter((id) => !KNOWN.includes(id));

const ruleToken = fc.oneof(fc.constantFrom(...RULE_IDS), madeUpRuleId);

describe("check_draft properties", () => {
  // Feature: legal-mcp, Property 1: Rule tokens are split exactly
  // **Validates: Requirements 3.2, 3.5**
  it("splits rule tokens into valid and invalid exactly, in first-appearance order", () => {
    fc.assert(
      fc.property(
        fc.array(ruleToken, { maxLength: 12 }).chain((tokens) =>
          fc.tuple(fc.constant(tokens), fc.array(filler, { minLength: tokens.length + 1, maxLength: tokens.length + 1 })),
        ),
        ([tokens, fillers]) => {
          let text = fillers[0] ?? "";
          tokens.forEach((token, i) => {
            text += ` ${token} ${fillers[i + 1] ?? ""}`;
          });

          const outcome = checkDraft({ text });
          expect(outcome.ok).toBe(true);
          if (!outcome.ok) return;
          const { valid, invalid } = outcome.result.rule_ids;

          const distinct = [...new Set(tokens)];
          expect(new Set([...valid, ...invalid])).toEqual(new Set(distinct));
          expect(valid.length + invalid.length).toBe(distinct.length);
          expect(valid.filter((id) => invalid.includes(id))).toEqual([]);
          expect(valid.every((id) => KNOWN.includes(id))).toBe(true);
          expect(invalid.some((id) => KNOWN.includes(id))).toBe(false);
          expect(valid).toEqual(distinct.filter((id) => KNOWN.includes(id)));
          expect(invalid).toEqual(distinct.filter((id) => !KNOWN.includes(id)));
        },
      ),
      { numRuns: 100 },
    );
  });

  const BEFORE = fc.constantFrom("", " ", "(", "Rs ", "total: ", "hai ");
  // After the token: whitespace, punctuation, or a Hinglish word after a space. Never a digit or a bare letter.
  const AFTER = fc.constantFrom("", " ", ",", ".", ")", "!", " hai", " ji, due");
  const UNITS = ["lakhs", "lakh", "lacs", "lac", "crores", "crore", "crs", "cr", "l", "k"] as const;
  const casedUnit = fc
    .constantFrom(...UNITS)
    .chain((unit) =>
      fc
        .array(fc.boolean(), { minLength: unit.length, maxLength: unit.length })
        .map((upper) => [...unit].map((ch, i) => (upper[i] ? ch.toUpperCase() : ch)).join("")),
    );
  // "₹" is the canonical formatINR prefix; "₹ " (one space after ₹) is captured but parseINR rejects it.
  const PREFIX = fc.constantFrom("₹", "₹ ");

  // Feature: legal-mcp, Property 2: Canonical amounts round-trip
  // **Validates: Requirements 3.3**
  it("reads a canonical formatINR amount back as the same paise, and drops paise for a spaced ₹ or a unit word", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: Number.MAX_SAFE_INTEGER }),
        BEFORE,
        AFTER,
        fc.constantFrom("", " "),
        casedUnit,
        PREFIX,
        (paise, before, after, space, unit, prefix) => {
          const canonical = formatINR(paise, "full");
          const token = `${prefix}${canonical.slice("₹".length)}`;

          const plain = checkDraft({ text: `${before}${token}${after}` });
          expect(plain.ok).toBe(true);
          if (!plain.ok) return;
          expect(plain.result.amounts).toEqual([{ as_written: token, paise: prefix === "₹" ? paise : null }]);

          const withUnit = checkDraft({ text: `${before}${token}${space}${unit}${after}` });
          expect(withUnit.ok).toBe(true);
          if (!withUnit.ok) return;
          expect(withUnit.result.amounts).toEqual([{ as_written: `${token}${space}${unit}`, paise: null }]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
