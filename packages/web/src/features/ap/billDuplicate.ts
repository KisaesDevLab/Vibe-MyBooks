// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Enter Bill's duplicate warning: the same vendor already has a bill with
// this vendor invoice number. The server decides (GET /bills/duplicate-check,
// the same test Bill Capture applies); the form only warns, and the user can
// save anyway. Enter Vendor Credit has the same warning for the vendor's
// credits and the credit memo number (GET /vendor-credits/duplicate-check).

import { apiClient } from '../../api/client';

export interface BillDuplicate {
  transactionId: string;
  txnNumber: string | null;
  matchedOn: 'invoice_number';
}

/**
 * The vendor's existing bill with this invoice number, or null. Void bills
 * never match; excludeId is the bill being edited, which never matches
 * itself. A blank vendor or number asks nothing.
 */
export async function checkBillDuplicate(contactId: string, vendorInvoiceNumber: string, excludeId?: string): Promise<BillDuplicate | null> {
  return checkDuplicate('/bills/duplicate-check', contactId, vendorInvoiceNumber, excludeId);
}

/**
 * The vendor's existing vendor credit with this credit memo number, or null.
 * Void credits never match, and bills are not looked at. A blank vendor or
 * number asks nothing.
 */
export async function checkVendorCreditDuplicate(contactId: string, creditMemoNumber: string, excludeId?: string): Promise<BillDuplicate | null> {
  return checkDuplicate('/vendor-credits/duplicate-check', contactId, creditMemoNumber, excludeId);
}

async function checkDuplicate(path: string, contactId: string, vendorInvoiceNumber: string, excludeId?: string): Promise<BillDuplicate | null> {
  const number = vendorInvoiceNumber.trim();
  if (!contactId || !number) return null;
  const params = new URLSearchParams({ contactId, vendorInvoiceNumber: number });
  if (excludeId) params.set('excludeId', excludeId);
  const res = await apiClient<{ duplicate?: BillDuplicate | null }>(`${path}?${params.toString()}`);
  return res?.duplicate ?? null;
}

/** What identifies a check: the warning and "Save anyway" belong to one vendor + number. */
export function duplicateKey(contactId: string, vendorInvoiceNumber: string): string {
  return `${contactId}|${vendorInvoiceNumber.trim().toLowerCase()}`;
}
