// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AccountType } from '@kis-books/shared';
import { useCreateVendorCredit } from '../../api/hooks/useAp';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DatePicker } from '../../components/forms/DatePicker';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { ContactSelector } from '../../components/forms/ContactSelector';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { LineTagPicker } from '../../components/forms/SplitRowV2';
import { ENTRY_FORMS_V2 } from '../../utils/feature-flags';
import { ShortcutTooltip } from '../../components/ui/ShortcutTooltip';
import { useFormShortcuts } from '../../hooks/useFormShortcuts';
import { Plus, Trash2 } from 'lucide-react';

import { formatMoney } from '../../utils/money';
import { findIncompleteLine, incompleteLineMessage } from '../../utils/incompleteLines';
import { checkVendorCreditDuplicate, duplicateKey, type BillDuplicate } from './billDuplicate';
interface CreditLine {
  accountId: string;
  description: string;
  amount: string;
  tagId: string | null;
  userHasTouchedTag: boolean;
}

const emptyLine = (): CreditLine => ({ accountId: '', description: '', amount: '', tagId: null, userHasTouchedTag: false });

export function EnterVendorCreditPage() {
  const navigate = useNavigate();
  const today = todayLocalISO();
  const createCredit = useCreateVendorCredit();

  const [contactId, setContactId] = useState('');
  const [txnDate, setTxnDate] = useState(today);
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState<CreditLine[]>([emptyLine()]);
  // A line the save would otherwise leave out (amount but no account).
  const [lineError, setLineError] = useState<string | null>(null);

  // ─── Duplicate warning (the same as Enter Bill's) ─────────────
  // The same vendor already has a credit with this Vendor Credit Memo #.
  // Checked when the number box is left and again on save. It only warns:
  // ticking "Save anyway" lets the credit through. The answer belongs to one
  // vendor + number (dupKey); changing either asks again and clears the tick.
  const dupKey = contactId && vendorInvoiceNumber.trim() ? duplicateKey(contactId, vendorInvoiceNumber) : '';
  const [duplicate, setDuplicate] = useState<{ key: string; hit: BillDuplicate | null } | null>(null);
  const [saveAnyway, setSaveAnyway] = useState(false);
  useEffect(() => { setSaveAnyway(false); }, [dupKey]);
  const shownDuplicate = duplicate && duplicate.key === dupKey ? duplicate.hit : null;

  /** The vendor's other credit with this number, or null. A failed check never blocks the save. */
  const findDuplicate = async (): Promise<BillDuplicate | null> => {
    if (!dupKey) { setDuplicate(null); return null; }
    if (duplicate && duplicate.key === dupKey) return duplicate.hit;
    let hit: BillDuplicate | null = null;
    try {
      hit = await checkVendorCreditDuplicate(contactId, vendorInvoiceNumber);
    } catch {
      hit = null;
    }
    setDuplicate({ key: dupKey, hit });
    return hit;
  };

  const updateLine = (i: number, field: 'accountId' | 'description' | 'amount', value: string) =>
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, [field]: value } : l)));

  const updateLineTag = (i: number, tagId: string | null, touched: boolean) =>
    setLines((prev) =>
      prev.map((l, idx) =>
        idx === i ? { ...l, tagId, userHasTouchedTag: l.userHasTouchedTag || touched } : l,
      ),
    );

  const total = lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);

  const { formRef, handleKeyDown, saveChord } = useFormShortcuts({
    onSave: () => formRef.current?.requestSubmit(),
  });

  // The duplicate check is a round trip before the save: a second click or
  // Enter while it is out must not send the credit twice.
  const submitting = useRef(false);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      await submitCredit();
    } finally {
      submitting.current = false;
    }
  };
  const submitCredit = async () => {
    const incomplete = findIncompleteLine(lines, {
      amounts: (l) => [l.amount],
      hasAccount: (l) => !!l.accountId,
      isValidAmount: (a) => parseFloat(a) > 0,
    });
    if (incomplete) { setLineError(incompleteLineMessage(incomplete)); return; }
    const payload = {
      contactId,
      txnDate,
      vendorInvoiceNumber: vendorInvoiceNumber || undefined,
      memo: memo || undefined,
      lines: lines
        .filter((l) => l.accountId && l.amount && parseFloat(l.amount) > 0)
        .map((l) => ({
          accountId: l.accountId,
          description: l.description || undefined,
          amount: l.amount,
          tagId: l.tagId,
        })),
    };
    if (payload.lines.length === 0) {
      setLineError('Add at least one line with an account and an amount.');
      return;
    }
    setLineError(null);
    // Held until "Save anyway" is ticked when the vendor already has a credit
    // with this credit memo number.
    if (!saveAnyway && (await findDuplicate())) {
      setLineError('This may be a duplicate vendor credit. Tick "Save anyway" under Vendor Credit Memo # to save it, or change the number.');
      return;
    }
    createCredit.mutate(payload, {
      onSuccess: () => navigate('/vendor-credits'),
    });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Enter Vendor Credit</h1>
      <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="space-y-6 max-w-5xl">
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <ContactSelector
            label="Vendor"
            value={contactId}
            onChange={setContactId}
            contactTypeFilter="vendor"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePicker label="Credit Date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} required />
            <Input
              label="Vendor Credit Memo #"
              value={vendorInvoiceNumber}
              onChange={(e) => setVendorInvoiceNumber(e.target.value)}
              onBlur={() => { void findDuplicate(); }}
            />
          </div>
          {shownDuplicate && (
            <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
              <p>
                <span className="font-medium">Possible duplicate.</span>{' '}
                This vendor already has{' '}
                <a
                  href={`${import.meta.env.BASE_URL}transactions/${shownDuplicate.transactionId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-medium"
                >
                  vendor credit {shownDuplicate.txnNumber || '(no number)'}
                </a>{' '}
                with this credit memo number. Check it before you save.
              </p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded border-gray-300"
                  checked={saveAnyway}
                  onChange={(e) => setSaveAnyway(e.target.checked)}
                />
                Save anyway. This is a different credit.
              </label>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Credit Lines</h2>
          {/* Phones: labelled card per line; md+: the table. */}
          <table className="w-full">
            <thead className="hidden md:table-header-group">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-1/3">Account</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-44">Amount</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2">Description</th>
                {ENTRY_FORMS_V2 && (
                  <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-40">Tag</th>
                )}
                <th className="w-8 pb-2" />
              </tr>
            </thead>
            <tbody className="block space-y-3 md:table-row-group md:space-y-0">
              {lines.map((line, i) => (
                <tr key={i} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-gray-200 bg-gray-50/60 p-3 md:table-row md:border-0 md:bg-transparent md:p-0 md:align-top">
                  <td className="col-span-2 md:table-cell md:pr-2 md:py-1">
                    <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Account</span>
                    <AccountSelector
                      value={line.accountId}
                      onChange={(v) => updateLine(i, 'accountId', v)}
                    />
                  </td>
                  <td className="col-span-2 md:table-cell md:px-2 md:py-1">
                    <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Amount</span>
                    <MoneyInput value={line.amount} onChange={(v) => updateLine(i, 'amount', v)} />
                  </td>
                  <td className="col-span-2 md:table-cell md:px-2 md:py-1">
                    <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Description</span>
                    <input
                      value={line.description}
                      onChange={(e) => updateLine(i, 'description', e.target.value)}
                      className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      placeholder="Description"
                    />
                  </td>
                  {ENTRY_FORMS_V2 && (
                    <td className="col-span-2 order-last md:order-none md:table-cell md:px-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Tag</span>
                      <LineTagPicker value={line.tagId} onChange={(t, touched) => updateLineTag(i, t, touched)} compact />
                    </td>
                  )}
                  <td className="col-span-2 order-first flex items-center justify-between md:order-none md:table-cell md:pl-1 md:py-1 md:pt-2.5">
                    <span className="md:hidden text-xs font-semibold text-gray-700">Line {i + 1}</span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((p) => p.filter((_, idx) => idx !== i))}
                        className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-500"
                        aria-label={`Remove line ${i + 1}`}
                      >
                        <Trash2 className="h-4 w-4" /><span className="md:hidden">Remove</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={() => setLines((p) => [...p, emptyLine()])}
            className="mt-3 flex items-center gap-1 text-sm text-primary-600"
          >
            <Plus className="h-4 w-4" /> Add line
          </button>

          <div className="flex justify-end mt-4 border-t pt-4">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between font-bold text-lg">
                <span>Total Credit</span>
                <span className="font-mono">{formatMoney(total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <Input label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>

        {lineError && <p role="alert" className="text-sm text-red-600">{lineError}</p>}
        {createCredit.error && <p className="text-sm text-red-600">{createCredit.error.message}</p>}

        <div className="flex flex-wrap gap-3">
          <ShortcutTooltip chord={saveChord}>
            <Button type="submit" loading={createCredit.isPending}>Create Vendor Credit</Button>
          </ShortcutTooltip>
          <Button type="button" variant="secondary" onClick={() => navigate('/vendor-credits')}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
