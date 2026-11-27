import type { BankRate, Invoice } from "@dues-banshee/engine";
import { DEMO_BANK_RATE, DEMO_INVOICES, DEMO_SUPPLIER, type DemoInvoice } from "@dues-banshee/db/seed";

/** The buyer names of the demo invoices, in seed order. */
export const DEMO_BUYER_NAMES: readonly string[] = DEMO_INVOICES.map((demo) => demo.buyerName);

/** The demo invoice whose `buyerName` equals `name` exactly, or undefined. */
export function findDemoInvoice(name: string): DemoInvoice | undefined {
  return DEMO_INVOICES.find((demo) => demo.buyerName === name);
}

/**
 * The Engine invoice the dashboard builds for a demo invoice, without a database row in between.
 * `id` is the invoice number; optional keys are omitted, never set to undefined.
 */
export function toEngineInvoice(demo: DemoInvoice): Invoice {
  return {
    id: demo.invoiceNumber,
    amountPaise: demo.amountPaise,
    acceptedOn: demo.acceptedOn,
    ...(demo.agreedTermDays === undefined ? {} : { agreedTermDays: demo.agreedTermDays }),
    supplierCategory: DEMO_SUPPLIER.supplierCategory,
    supplierActivity: DEMO_SUPPLIER.supplierActivity,
    udyamRegisteredOn: DEMO_SUPPLIER.udyamRegisteredOn,
    ...(demo.paidOn === undefined ? {} : { paidOn: demo.paidOn }),
  };
}

/** The demo bank rate in the Engine's shape, mapped as `getBankRate` maps the config row. */
export function demoBankRate(): BankRate {
  return { annualBps: DEMO_BANK_RATE.valueInt, asOf: DEMO_BANK_RATE.effectiveFrom };
}
