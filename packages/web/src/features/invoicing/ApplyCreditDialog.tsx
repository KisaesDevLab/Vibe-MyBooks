// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Apply a customer's credit (an overpayment, an unapplied payment or a
// credit memo) to open invoices. No money is received: the credit and the
// invoices' balances go down.

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { isApiError } from '../../api/client';
import { useApplyCredit, type CustomerCredit, type OpenInvoice } from '../../api/hooks/usePayments';
import { Button } from '../../components/ui/Button';
import { DatePicker } from '../../components/forms/DatePicker';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { formatMoney } from '../../utils/money';
import { todayLocalISO } from '../../utils/date';
import { defaultCreditAmounts, planCredit } from './applyCredit';

export function creditLabel(credit: Pick<CustomerCredit, 'kind' | 'number'>): string {
  const what = credit.kind === 'credit_memo' ? 'Credit memo' : 'Payment';
  return credit.number ? `${what} ${credit.number}` : what;
}

function describeApplyError(err: unknown): string {
  if (isApiError(err)) {
    if (err.code === 'INVOICE_BALANCE_CHANGED') return 'An invoice changed since this window opened, so nothing was applied. Close this window and try again.';
    if (err.code === 'APPLY_DATE_BEFORE_SOURCE') return 'The date is before the date of the credit. Choose a later date. Nothing was applied.';
    return `The credit was not applied. ${err.message}`;
  }
  return `The credit was not applied. ${err instanceof Error ? err.message : 'Try again.'}`;
}

interface Props {
  credit: CustomerCredit;
  invoices: OpenInvoice[];
  onClose: () => void;
  onApplied: (total: string) => void;
}

export function ApplyCreditDialog({ credit, invoices, onClose, onApplied }: Props) {
  const today = todayLocalISO();
  const creditDate = String(credit.date).slice(0, 10);
  // A credit cannot be applied before its own date.
  const [date, setDate] = useState(creditDate > today ? creditDate : today);
  const [amounts, setAmounts] = useState<Record<string, string>>(() => defaultCreditAmounts(credit.remaining, invoices, credit.intendedInvoiceId));
  const apply = useApplyCredit();
  const plan = planCredit(credit.remaining, invoices, amounts);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (plan.problem || apply.isPending) return;
    apply.mutate({ credit, date, applications: plan.applications }, { onSuccess: () => onApplied(plan.total) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-labelledby="apply-credit-title">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 id="apply-credit-title" className="text-lg font-semibold">Apply credit</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <p className="text-sm text-gray-700">
            {creditLabel(credit)} has <span className="font-semibold">{formatMoney(parseFloat(credit.remaining))}</span> available.
            Applying it lowers the invoice balances. No money is received or deposited.
          </p>
          <div className="max-w-xs">
            <DatePicker label="Date applied" value={date} min={creditDate} onChange={(e) => setDate(e.target.value)} required />
          </div>
          {invoices.length === 0 ? (
            <p className="text-sm text-gray-500">This customer has no open invoices to apply the credit to.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-gray-500 uppercase">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3 text-right">Balance</th>
                  <th className="py-2 text-right">Credit to apply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2 pr-3 font-medium text-gray-900">{inv.invoiceNumber || 'No number'}</td>
                    <td className="py-2 pr-3 text-gray-600">{String(inv.txnDate).slice(0, 10)}</td>
                    <td className="py-2 pr-3 text-right font-mono">{formatMoney(parseFloat(inv.balanceDue))}</td>
                    <td className="py-2 w-36">
                      <MoneyInput
                        aria-label={`Credit to apply to invoice ${inv.invoiceNumber || inv.id}`}
                        value={amounts[inv.id] ?? ''}
                        onChange={(v) => setAmounts((prev) => ({ ...prev, [inv.id]: v }))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-sm text-gray-700">
            Total to apply: <span className="font-mono font-semibold">{formatMoney(parseFloat(plan.total))}</span>
          </p>
          {plan.problem && invoices.length > 0 && <p className="text-sm text-amber-700">{plan.problem}</p>}
          {apply.error && <p role="alert" className="text-sm text-red-600">{describeApplyError(apply.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={apply.isPending} disabled={!!plan.problem || invoices.length === 0}>Apply credit</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
