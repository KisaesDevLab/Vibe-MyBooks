// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useCompanySettings, useUpdateCompanySettings, useSimpleModeImpact, type SimpleModeImpact } from '../../api/hooks/useCompany';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

/** The D3 summary: what business users stop seeing. Exported for tests. */
export function simpleModeImpactMessage(impact: SimpleModeImpact | undefined): string {
  const parts: string[] = [];
  const add = (n: number, one: string, many: string) => { if (n > 0) parts.push(`${n} ${n === 1 ? one : many}`); };
  if (impact) {
    add(impact.openInvoices, 'open invoice', 'open invoices');
    add(impact.unpaidBills, 'unpaid bill', 'unpaid bills');
    add(impact.activeItems, 'item', 'items');
    add(impact.inventoryItemsOnHand, 'inventory item in stock', 'inventory items in stock');
  }
  const hidden = parts.length > 0
    ? `${parts.join(', ')} will be hidden from business users. Your accountant still sees them, and nothing is deleted.`
    : 'Invoices, bills, items and journal entries will be hidden from business users. Your accountant still sees everything.';
  return `${hidden} The accounting method changes to cash basis. You can turn Simple Mode off at any time.`;
}

/**
 * Simple Mode switch (MODULE.md D2–D4): turning it on asks first, showing
 * what will be hidden (D3), and sets cash basis (the server does that in
 * the same update). Turning it off restores every screen and leaves the
 * accounting method as it is.
 */
export function SimpleModeSetting() {
  const { data } = useCompanySettings();
  const update = useUpdateCompanySettings();
  const [confirming, setConfirming] = useState(false);
  const impact = useSimpleModeImpact(confirming);
  const on = data?.settings?.simpleMode === true;

  const save = (simpleMode: boolean) => update.mutate({ simpleMode }, { onSettled: () => setConfirming(false) });

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Simple Mode</h2>
          <p className="text-sm text-gray-600 mt-1">
            For businesses that only track money coming in and going out. Business users see expenses, deposits,
            transfers, checks, banking and a short list of reports. Invoices, bills, items and journal entries are
            hidden from them. Your accountant always sees everything.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer">
          <input
            type="checkbox"
            role="switch"
            aria-checked={on}
            aria-label="Simple Mode"
            checked={on}
            disabled={update.isPending || !data}
            onChange={() => (on ? save(false) : setConfirming(true))}
            className="h-4 w-4 rounded border-gray-300"
          />
          <span className="text-sm font-medium text-gray-700">{on ? 'On' : 'Off'}</span>
        </label>
      </div>
      {update.isError && (
        <p role="alert" className="text-sm text-red-600">
          {update.error instanceof Error ? update.error.message : 'Could not change Simple Mode.'}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        title="Turn on Simple Mode?"
        message={impact.isLoading ? 'Checking what will be hidden…' : simpleModeImpactMessage(impact.data?.impact)}
        confirmLabel="Turn on"
        onConfirm={() => save(true)}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
