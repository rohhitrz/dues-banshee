import { RULE_IDS, RULE_SOURCES } from "@dues-banshee/engine";
import type { RuleId } from "@dues-banshee/engine";

/** One-line summaries of the rows in `.kiro/steering/legal-rules.md`. A test keeps the key set in sync. */
export const RULE_SUMMARIES: Readonly<Record<RuleId, string>> = Object.freeze({
  "MSMED-15":
    "Buyer must pay a micro/small supplier by the agreed date, at most 45 days from acceptance or deemed acceptance; 15 days with no written agreement.",
  "MSMED-16":
    "Late payment carries compound interest with monthly rests at 3× the RBI bank rate, from the day after the due date until payment.",
  "MSMED-18":
    "Supplier may refer the dispute to the MSE Facilitation Council; new claims are filed on the MSME ODR portal (MSMED-ODR).",
  "IT-43BH":
    "Paid after the s.15 due date: buyer deducts only in the year paid. Deadline is the later of 31 March and the s.15 due date; no return-filing grace.",
  "MSMED-SCOPE":
    "s.15–18 and IT-43BH apply only to Udyam-registered micro/small manufacturers and service providers; traders, medium and unregistered suppliers are excluded.",
  "MSMED-ODR":
    "New delayed-payment claims are filed on the MSME ODR portal (odr.msme.gov.in), which replaced Samadhaan for fresh applications.",
  "MSMED-2B":
    "Acceptance is the day of delivery; a written objection within 15 days moves it to the day the objection is removed, else delivery is deemed acceptance.",
});

export type RuleEntry = { id: RuleId; summary: string; source: string };

/** Every Engine rule ID, in `RULE_IDS` order, with its summary and source. */
export function listRules(): RuleEntry[] {
  return RULE_IDS.map((id) => ({ id, summary: RULE_SUMMARIES[id], source: RULE_SOURCES[id] }));
}
