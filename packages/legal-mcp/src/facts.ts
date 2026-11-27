import {
  ValidationError,
  dueDate,
  formatDisplayDate,
  formatINR,
  isValidCalendarDate,
  statutoryInterest,
  taxBomb,
  type BankRate,
  type Paise,
  type TaxBombStatus,
} from "@dues-banshee/engine";
import { DEMO_BANK_RATE } from "@dues-banshee/db/seed";
import { DEMO_BUYER_NAMES, demoBankRate, findDemoInvoice, toEngineInvoice } from "./demo";

export type Money = { paise: number; text: string };

export type Facts = {
  buyer_name: string;
  invoice_number: string;
  today: string;
  paid_on: string | null;
  principal: Money;
  /** Null only when the invoice is not covered (none of the six demo invoices is). */
  due_date: { date: string; text: string; rule_ids: string[] } | null;
  days_overdue: number;
  /** Null when `today` is before the demo bank rate takes effect, or the invoice is not covered. */
  interest: (Money & { statutory_rate_bps: number; rate_as_of: string; rule_ids: string[] }) | null;
  tax_bomb: {
    status: TaxBombStatus | "not_applicable";
    days_left: number | null;
    deadline: string | null;
    deduction_at_risk: Money;
    rule_ids: string[];
  };
};

export type FactsResult = { ok: true; facts: Facts } | { ok: false; error: string };

/** Same placeholder the dashboard uses when no bank rate is in force: only `accrualDays` is kept. */
const NO_RATE_PLACEHOLDER: BankRate = { annualBps: 0, asOf: "2024-01-01" };

function money(paise: Paise): Money {
  return { paise, text: formatINR(paise, "full") };
}

/** Engine facts for one demo invoice on `todayIso`. Every value is copied from Engine or seed output. */
export function invoiceFacts(buyerName: string, todayIso: string): FactsResult {
  if (!isValidCalendarDate(todayIso)) {
    return { ok: false, error: "today_iso must be a real YYYY-MM-DD date" };
  }
  const demo = findDemoInvoice(buyerName);
  if (demo === undefined) {
    return { ok: false, error: `Unknown buyer. Valid buyers: ${DEMO_BUYER_NAMES.join(", ")}` };
  }
  try {
    const invoice = toEngineInvoice(demo);
    const due = dueDate(invoice);
    const bomb = taxBomb(invoice, todayIso);
    const rateInForce = todayIso >= DEMO_BANK_RATE.effectiveFrom;
    const interest = statutoryInterest(invoice, todayIso, rateInForce ? demoBankRate() : NO_RATE_PLACEHOLDER);
    const paid = demo.paidOn !== undefined && demo.paidOn <= todayIso;
    const daysOverdue = paid || !interest.applicable ? 0 : interest.accrualDays;

    const facts: Facts = {
      buyer_name: demo.buyerName,
      invoice_number: demo.invoiceNumber,
      today: todayIso,
      paid_on: demo.paidOn ?? null,
      principal: money(demo.amountPaise),
      due_date: due.applicable
        ? { date: due.dueDate, text: formatDisplayDate(due.dueDate), rule_ids: [...due.ruleIds] }
        : null,
      days_overdue: daysOverdue,
      interest:
        rateInForce && interest.applicable
          ? {
              ...money(interest.interestPaise),
              statutory_rate_bps: interest.statutoryRateBps,
              rate_as_of: interest.rateAsOf,
              rule_ids: [...interest.ruleIds],
            }
          : null,
      tax_bomb: bomb.applicable
        ? {
            status: bomb.status,
            days_left: bomb.daysLeft,
            deadline: bomb.deductionDeadline,
            deduction_at_risk: money(bomb.deductionAtRiskPaise),
            rule_ids: [...bomb.ruleIds],
          }
        : {
            status: bomb.status,
            days_left: null,
            deadline: null,
            deduction_at_risk: money(bomb.deductionAtRiskPaise),
            rule_ids: [...bomb.ruleIds],
          },
    };
    return { ok: true, facts };
  } catch (error) {
    if (error instanceof ValidationError) {
      return { ok: false, error: `engine rejected the input: ${error.field}` };
    }
    throw error;
  }
}
