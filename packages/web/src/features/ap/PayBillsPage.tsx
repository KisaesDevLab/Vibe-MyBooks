// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePayableBills, usePayBills } from '../../api/hooks/useAp';
import { useCompanySettings } from '../../api/hooks/useCompany';
import { useCheckSettings } from '../../api/hooks/useChecks';
import { useAccounts } from '../../api/hooks/useAccounts';
import { usePermissions } from '../../api/hooks/usePermissions';
import { reconcileErrorMessage } from '../banking/reconcileErrors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DatePicker } from '../../components/forms/DatePicker';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useToast } from '../../components/ui/Toaster';
import { CHECK_MEMO_PRINT_LIMIT, type BillPaymentMethod } from '@kis-books/shared';
import { displayBalanceMoney, subCentPart, wholeCentsDown } from './subCentBalance';

import { formatMoney } from '../../utils/money';
interface BillSelection {
  selected: boolean;
  amount: string;
}

interface CreditSelection {
  selected: boolean;
  amount: string;
  // The bill the credit is allocated to. Defaults to the oldest selected bill
  // for the same vendor; user can change.
  billId: string;
}

export function PayBillsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const today = todayLocalISO();
  const { data: settingsData } = useCheckSettings();

  const [bankAccountId, setBankAccountId] = useState(
    settingsData?.settings?.defaultBankAccountId || '',
  );
  const [txnDate, setTxnDate] = useState(today);
  const [method, setMethod] = useState<BillPaymentMethod>('check');
  // Paying by credit card: the payment is recorded against a credit card
  // (liability) account, not the bank. The card choice is kept apart from
  // the bank choice so switching the method back restores the bank account,
  // and the check-printing default never lands in the card box.
  const canPrintChecks = usePermissions().can('checks', 'update');
  const paysByCard = method === 'credit_card';
  const [cardAccountId, setCardAccountId] = useState('');
  const payFromAccountId = paysByCard ? cardAccountId : bankAccountId;
  const { data: accountsData } = useAccounts({ isActive: true, limit: 500, offset: 0 });
  const hasNoCardAccount = !!accountsData && !(accountsData.data ?? []).some((a) => a.detailType === 'credit_card');
  // Memo line for the check face. Left blank the server fills in the bill /
  // vendor-invoice numbers being paid, which is what a vendor needs to apply
  // the payment; it stays editable in the print queue until the check prints.
  const [printedMemo, setPrintedMemo] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string>('');
  const [dueOnOrBefore, setDueOnOrBefore] = useState<string>('');

  const { data, isLoading } = usePayableBills({
    contactId: vendorFilter || undefined,
    dueOnOrBefore: dueOnOrBefore || undefined,
  });
  const payBills = usePayBills();

  // Local form state, keyed by bill/credit id
  const [billSelections, setBillSelections] = useState<Record<string, BillSelection>>({});
  const [creditSelections, setCreditSelections] = useState<Record<string, CreditSelection>>({});

  // Sync default bank account once settings load
  useEffect(() => {
    if (!bankAccountId && settingsData?.settings?.defaultBankAccountId) {
      setBankAccountId(settingsData.settings.defaultBankAccountId);
    }
  }, [settingsData, bankAccountId]);

  // Memoize the fallback-to-empty arrays so downstream useMemo/useEffect
  // deps stay stable while the request is pending. Without this, every
  // render rebuilds `data?.bills || []` into a fresh `[]` reference,
  // which re-triggers the credit-sync effect below on every render and
  // sends us into an infinite render loop.
  const bills = useMemo(() => data?.bills ?? [], [data?.bills]);
  const credits = useMemo(() => data?.credits ?? [], [data?.credits]);

  // Group bills by vendor for credit-allocation logic
  const billsByVendor = useMemo(() => {
    const m = new Map<string, typeof bills>();
    for (const b of bills) {
      if (!b.contactId) continue;
      const arr = m.get(b.contactId) || [];
      arr.push(b);
      m.set(b.contactId, arr);
    }
    return m;
  }, [bills]);

  const toggleBill = (billId: string, balanceDue: string) => {
    setBillSelections((prev) => {
      const cur = prev[billId];
      if (cur?.selected) {
        const next = { ...prev };
        delete next[billId];
        return next;
      }
      return { ...prev, [billId]: { selected: true, amount: wholeCentsDown(balanceDue || '0') } };
    });
  };

  const updateBillAmount = (billId: string, amount: string) => {
    setBillSelections((prev) => ({
      ...prev,
      [billId]: { selected: true, amount },
    }));
  };

  const toggleCredit = (creditId: string, balanceDue: string, vendorId: string | null) => {
    setCreditSelections((prev) => {
      const cur = prev[creditId];
      if (cur?.selected) {
        const next = { ...prev };
        delete next[creditId];
        return next;
      }
      // Auto-allocate to the oldest selected bill for the same vendor
      const vendorBills = vendorId ? billsByVendor.get(vendorId) || [] : [];
      const targetBill = vendorBills.find((b) => billSelections[b.id]?.selected);
      if (!targetBill) return prev; // ignore until a bill from this vendor is selected
      return {
        ...prev,
        [creditId]: {
          selected: true,
          amount: wholeCentsDown(balanceDue || '0'),
          billId: targetBill.id,
        },
      };
    });
  };

  const updateCreditAmount = (creditId: string, amount: string) => {
    setCreditSelections((prev) => {
      const cur = prev[creditId];
      if (!cur) return prev;
      return { ...prev, [creditId]: { ...cur, amount } };
    });
  };

  const updateCreditBill = (creditId: string, billId: string) => {
    setCreditSelections((prev) => {
      const cur = prev[creditId];
      if (!cur) return prev;
      return { ...prev, [creditId]: { ...cur, billId } };
    });
  };

  // Aggregates
  const selectedBillIds = Object.keys(billSelections).filter((id) => billSelections[id]?.selected);
  const totalBills = selectedBillIds.reduce(
    (s, id) => s + (parseFloat(billSelections[id]?.amount || '0') || 0),
    0,
  );
  const selectedCreditIds = Object.keys(creditSelections).filter((id) => creditSelections[id]?.selected);
  const totalCredits = selectedCreditIds.reduce(
    (s, id) => s + (parseFloat(creditSelections[id]?.amount || '0') || 0),
    0,
  );
  const netPayment = Math.max(0, totalBills - totalCredits);

  // Bills saved before whole cents (balance 100.005) paid down to their
  // fraction: the engine writes the fraction off to a discount account, so
  // one has to be named (the company default, if any, is offered).
  const writesOffFraction = selectedBillIds.some((id) => {
    const bill = bills.find((b) => b.id === id);
    const balance = bill?.balanceDue || '0';
    return !!subCentPart(balance) && billSelections[id]?.amount === wholeCentsDown(balance);
  });
  const { data: companySettings } = useCompanySettings();
  const [writeOffAccountId, setWriteOffAccountId] = useState('');
  const writeOffAccount = writeOffAccountId || companySettings?.settings?.billDiscountAccountId || '';

  const filteredCredits = useMemo(() => {
    // Only show credits for vendors who have a selected bill
    const selectedVendors = new Set(
      selectedBillIds
        .map((id) => bills.find((b) => b.id === id)?.contactId)
        .filter((v): v is string => !!v),
    );
    return credits.filter((c) => c.contactId && selectedVendors.has(c.contactId));
  }, [credits, bills, selectedBillIds]);

  // Disable credits whose vendor was deselected. Returns `prev` unchanged
  // when nothing would differ, otherwise React sees a new object reference
  // and re-runs the effect — which combined with upstream memos that are
  // sensitive to the same inputs loops us back into another setState.
  useEffect(() => {
    setCreditSelections((prev) => {
      const prevKeys = Object.keys(prev);
      if (prevKeys.length === 0) return prev;
      const next: Record<string, CreditSelection> = {};
      let changed = false;
      for (const [cid, cs] of Object.entries(prev)) {
        const credit = credits.find((c) => c.id === cid);
        if (!credit?.contactId) {
          changed = true;
          continue;
        }
        const vendorBills = billsByVendor.get(credit.contactId) || [];
        const stillSelected = vendorBills.some((b) => billSelections[b.id]?.selected);
        if (stillSelected) {
          // Keep the bill the user chose while it is still selected; only a
          // credit whose bill was unticked moves to the vendor's first
          // selected bill. (It used to snap back to the first bill on every
          // change, undoing the "Apply To Bill" choice.)
          const keepsChoice = vendorBills.some((b) => b.id === cs.billId && billSelections[b.id]?.selected);
          const targetBill = vendorBills.find((b) => billSelections[b.id]?.selected);
          const nextBillId = keepsChoice ? cs.billId : targetBill?.id || cs.billId;
          if (nextBillId !== cs.billId) changed = true;
          next[cid] = { ...cs, billId: nextBillId };
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [billSelections, credits, billsByVendor]);

  // txnDate must be present — if a user clears the date input the
  // current value is '' and the API records a payment with no posted
  // date. The DatePicker has `required` but native validation only
  // fires on form submit; keeping it in canSubmit guards the
  // imperative button click path too.
  const canSubmit = payFromAccountId && selectedBillIds.length > 0 && txnDate.length > 0 && (!writesOffFraction || !!writeOffAccount);
  const paysByCheck = method === 'check' || method === 'check_handwritten';

  const handlePay = () => {
    if (!canSubmit) return;
    const billsPayload = selectedBillIds.map((id) => ({
      billId: id,
      amount: billSelections[id]!.amount,
    }));
    const creditsPayload = selectedCreditIds
      .map((id) => {
        const sel = creditSelections[id]!;
        return { creditId: id, billId: sel.billId, amount: sel.amount };
      })
      .filter((c) => c.billId);

    payBills.mutate(
      {
        bankAccountId: payFromAccountId,
        txnDate,
        method,
        printLater: method === 'check',
        printedMemo: printedMemo.trim() || undefined,
        // A check's number is its reference; the field only shows otherwise.
        referenceNumber: paysByCheck ? undefined : referenceNumber.trim() || undefined,
        bills: billsPayload,
        credits: creditsPayload.length > 0 ? creditsPayload : undefined,
        discountAccountId: writesOffFraction ? writeOffAccount : undefined,
      },
      {
        onSuccess: (result) => {
          // Print Checks needs full access to Checks; a member who may pay
          // bills but not print gets the confirmation and Bills instead.
          if (method === 'check' && canPrintChecks) {
            navigate('/checks/print');
            return;
          }
          // Everything that isn't a queued check (ACH, handwritten check,
          // card, cash…) is finished at this point. There is no bill-payment
          // list screen, so confirm and return to Bills, where the paid bills
          // now show their new status. Bills rather than the Bill Payment
          // History report: an AP-only user may not have the reports resource.
          const n = result.payments.length;
          toast.success(
            (n === 1 ? 'Payment recorded' : `${n} payments recorded`)
            + (method === 'check' ? '. The checks are waiting in the print queue.' : ''),
          );
          navigate('/bills');
        },
      },
    );
  };

  if (isLoading) return <LoadingSpinner className="py-12" />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Pay Bills</h1>

      {/* Payment setup */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {paysByCard ? (
            <div>
              <AccountSelector
                key="card"
                label="Credit card account"
                value={cardAccountId}
                onChange={setCardAccountId}
                detailTypeFilter="credit_card"
                required
              />
              <p className="mt-1 text-xs text-gray-500">
                Records the payment against the card. It does not charge the card.
              </p>
              {hasNoCardAccount && (
                <p className="mt-1 text-xs text-amber-700">
                  No credit card account yet. Add one in the Chart of Accounts (type Liability, detail type Credit Card) first.
                </p>
              )}
            </div>
          ) : (
            <AccountSelector
              key="bank"
              label="Pay From"
              value={bankAccountId}
              onChange={setBankAccountId}
              accountTypeFilter="asset"
              required
            />
          )}
          <DatePicker label="Payment Date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as BillPaymentMethod)}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="check">Check (Print Later)</option>
              <option value="check_handwritten">Check (Hand-written)</option>
              <option value="ach">ACH</option>
              <option value="credit_card">Credit Card</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        {!paysByCheck && (
          <div className="mt-4 sm:max-w-sm">
            <Input
              label="Ref #"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              maxLength={100}
              placeholder="ACH trace, confirmation or authorization number"
            />
            <p className="mt-1 text-xs text-gray-500">
              Optional. Saved on every payment in this run and shown on the payment and its Transaction Report.
            </p>
          </div>
        )}
        {paysByCheck && (
          <div className="mt-4">
            <Input
              label="Memo on check"
              value={printedMemo}
              onChange={(e) => setPrintedMemo(e.target.value)}
              maxLength={255}
              placeholder="Blank prints the vendor’s account number and the bill numbers being paid"
            />
            <p className="mt-1 text-xs text-gray-500">
              Prints on the check's memo line — one memo for every check in this run.
              {method === 'check'
                ? ' You can still edit any individual check’s memo from Print Checks before it prints.'
                : ' Hand-written checks skip the print queue, so this is your only chance to set it.'}
            </p>
            {printedMemo.length > CHECK_MEMO_PRINT_LIMIT && (
              <p className="mt-1 text-xs text-amber-600">
                Only about the first {CHECK_MEMO_PRINT_LIMIT} characters fit on the
                memo line — the rest won't print.
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <DatePicker
            label="Show bills due on or before"
            value={dueOnOrBefore}
            onChange={(e) => setDueOnOrBefore(e.target.value)}
          />
        </div>
      </div>

      {/* Bills */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Unpaid Bills</h2>
        {bills.length === 0 ? (
          <p className="text-sm text-gray-500">No unpaid bills found.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b">
                <th className="w-8" />
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Vendor</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Bill #</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Vendor Inv #</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Due</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 px-2">Balance</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 px-2 w-32">Payment</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => {
                const sel = billSelections[b.id];
                const fraction = subCentPart(b.balanceDue || '0');
                const overdue = b.daysOverdue && b.daysOverdue > 0;
                return (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="py-2 pr-1">
                      <input
                        type="checkbox"
                        checked={!!sel?.selected}
                        onChange={() => toggleBill(b.id, b.balanceDue || '0')}
                      />
                    </td>
                    <td className="py-2 px-2 text-sm">{b.contactName}</td>
                    <td className="py-2 px-2 text-sm font-mono">{b.txnNumber}</td>
                    <td className="py-2 px-2 text-sm">{b.vendorInvoiceNumber || '—'}</td>
                    <td className={`py-2 px-2 text-sm ${overdue ? 'text-red-600 font-medium' : ''}`}>
                      {b.dueDate || '—'}
                      {overdue ? ` (${b.daysOverdue}d)` : ''}
                    </td>
                    <td className="py-2 px-2 text-sm text-right font-mono">{displayBalanceMoney(b.balanceDue || '0')}</td>
                    <td className="py-2 px-2">
                      {sel?.selected ? (
                        <>
                          <MoneyInput
                            value={sel.amount}
                            onChange={(v) => updateBillAmount(b.id, v)}
                          />
                          {fraction && sel.amount === wholeCentsDown(b.balanceDue || '0') && (
                            <p className="mt-1 text-xs text-gray-500">
                              The last ${fraction} (saved before whole cents) is written off to the bill discount account.
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {writesOffFraction && (
        <div className="bg-amber-50 rounded-lg border border-amber-200 p-4 mb-4">
          <p className="text-sm text-amber-900 mb-3">
            A selected bill has a balance with a fraction of a cent, saved before amounts were whole cents. It is paid in
            whole cents and the fraction is written off to this account.
          </p>
          <div className="max-w-sm">
            <AccountSelector
              label="Write-off account"
              value={writeOffAccount}
              onChange={setWriteOffAccountId}
              required
            />
          </div>
        </div>
      )}

      {/* Credits */}
      {filteredCredits.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Available Vendor Credits</h2>
          <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b">
                <th className="w-8" />
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Vendor</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Credit #</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2">Date</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 px-2">Available</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 px-2 w-32">Apply</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 px-2 w-40">Apply To Bill</th>
              </tr>
            </thead>
            <tbody>
              {filteredCredits.map((c) => {
                const sel = creditSelections[c.id];
                const vendorBills = c.contactId ? billsByVendor.get(c.contactId) || [] : [];
                const selectedVendorBills = vendorBills.filter((b) => billSelections[b.id]?.selected);
                return (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="py-2 pr-1">
                      <input
                        type="checkbox"
                        checked={!!sel?.selected}
                        onChange={() => toggleCredit(c.id, c.balanceDue || '0', c.contactId)}
                      />
                    </td>
                    <td className="py-2 px-2 text-sm">{c.contactName}</td>
                    <td className="py-2 px-2 text-sm font-mono">{c.txnNumber}</td>
                    <td className="py-2 px-2 text-sm">{c.txnDate}</td>
                    <td className="py-2 px-2 text-sm text-right font-mono">
                      {displayBalanceMoney(c.balanceDue || '0')}
                    </td>
                    <td className="py-2 px-2">
                      {sel?.selected ? (
                        <MoneyInput value={sel.amount} onChange={(v) => updateCreditAmount(c.id, v)} />
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {sel?.selected ? (
                        <select
                          value={sel.billId}
                          onChange={(e) => updateCreditBill(c.id, e.target.value)}
                          className="block w-full rounded-lg border border-gray-300 px-2 py-1 text-xs"
                        >
                          {selectedVendorBills.map((b) => (
                            <option key={b.id} value={b.id}>{b.txnNumber}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <div className="flex justify-end">
          <div className="w-80 space-y-1 text-sm">
            <div className="flex justify-between">
              <span>Bills selected ({selectedBillIds.length})</span>
              <span className="font-mono">{formatMoney(totalBills)}</span>
            </div>
            {totalCredits > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Credits applied ({selectedCreditIds.length})</span>
                <span className="font-mono">-{formatMoney(totalCredits)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-lg border-t pt-2">
              <span>Net Payment</span>
              <span className="font-mono">{formatMoney(netPayment)}</span>
            </div>
          </div>
        </div>
      </div>

      {payBills.error && <p role="alert" className="text-sm text-red-600 mb-3">{reconcileErrorMessage(payBills.error, 'The payment was not recorded.')}</p>}

      <div className="flex gap-3">
        <Button type="button" onClick={handlePay} disabled={!canSubmit} loading={payBills.isPending}>
          {totalBills > 0 && netPayment === 0 ? 'Apply Credits' : 'Pay Selected'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => navigate('/bills')}>Cancel</Button>
      </div>
    </div>
  );
}
