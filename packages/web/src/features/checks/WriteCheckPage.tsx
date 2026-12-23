// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useState, useRef, useEffect, useMemo, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWriteCheck, useCheckSettings } from '../../api/hooks/useChecks';
import { useContact } from '../../api/hooks/useContacts';
import { AttachmentPanel } from '../attachments/AttachmentPanel';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DatePicker } from '../../components/forms/DatePicker';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { ContactSelector, type ContactSelection } from '../../components/forms/ContactSelector';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { LineTagPicker } from '../../components/forms/SplitRowV2';
import { ENTRY_FORMS_V2 } from '../../utils/feature-flags';
import { ShortcutTooltip } from '../../components/ui/ShortcutTooltip';
import { numberToWords, addressText, vendorAccountMemo, CHECK_MEMO_PRINT_LIMIT } from '@kis-books/shared';
import { Plus, Trash2 } from 'lucide-react';

import { formatMoney } from '../../utils/money';
import { findIncompleteLine, incompleteLineMessage } from '../../utils/incompleteLines';
interface ExpenseLine {
  accountId: string;
  description: string;
  amount: string;
  tagId: string | null;
  userHasTouchedTag: boolean;
}

const emptyLine = (): ExpenseLine => ({
  accountId: '',
  description: '',
  amount: '',
  tagId: null,
  userHasTouchedTag: false,
});

export function WriteCheckPage() {
  const navigate = useNavigate();
  const writeCheck = useWriteCheck();
  const { data: settingsData } = useCheckSettings();
  const today = todayLocalISO();

  const [bankAccountId, setBankAccountId] = useState(
    settingsData?.settings?.defaultBankAccountId || '',
  );
  const [contactId, setContactId] = useState('');
  const [payeeNameOnCheck, setPayeeNameOnCheck] = useState('');
  // Mailing address printed on the z-fold panel / #10 envelope. Prefilled
  // from the vendor record, but the check carries its own copy so a
  // one-off "send it here instead" doesn't rewrite the contact.
  const [payeeAddress, setPayeeAddress] = useState('');
  const [addressEdited, setAddressEdited] = useState(false);
  const [txnDate, setTxnDate] = useState(today);
  const [amount, setAmount] = useState('');
  const [printedMemo, setPrintedMemo] = useState('');
  // Prefilled from the vendor's account number until the user types their
  // own memo — same hands-off rule as the address above.
  const [printedMemoEdited, setPrintedMemoEdited] = useState(false);
  const [memo, setMemo] = useState('');
  const [printLater, setPrintLater] = useState(false);
  // Manual check-number override for hand-written checks (blank = the
  // company's auto counter assigns the next number). Hidden when
  // queueing for print — print assigns numbers at print time.
  const [checkNumber, setCheckNumber] = useState('');
  const [lines, setLines] = useState<ExpenseLine[]>([emptyLine()]);
  // Attachments upload against this id while the check is still a draft;
  // POST /checks relinks them to the saved transaction.
  const [draftId] = useState(() => crypto.randomUUID());
  // A check must be written against a vendor record, not a free-typed name:
  // the contact is what links the check to the payee's ledger, 1099 totals
  // and address book. Typing a name/address without picking (or adding) a
  // contact is the mistake this warning catches; submit is blocked on it.
  const [contactError, setContactError] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const contactMissing = !contactId && (payeeNameOnCheck.trim() !== '' || payeeAddress.trim() !== '');

  // The vendor's address on file. Billing is the payment address; shipping
  // stands in for vendors who only ever filled that one out.
  const { data: contactData } = useContact(contactId);
  const onFileAddress = useMemo(() => {
    const c = contactData?.contact;
    if (!c) return '';
    return addressText({
      line1: c.billingLine1, line2: c.billingLine2,
      city: c.billingCity, state: c.billingState, zip: c.billingZip,
    }) || addressText({
      line1: c.shippingLine1, line2: c.shippingLine2,
      city: c.shippingCity, state: c.shippingState, zip: c.shippingZip,
    });
  }, [contactData]);

  useEffect(() => {
    if (addressEdited) return;
    setPayeeAddress(onFileAddress);
  }, [onFileAddress, addressEdited]);

  // The account number the vendor assigned us goes on the memo line so they
  // can apply the payment. Vendors without one leave the memo blank.
  const onFileMemo = vendorAccountMemo(contactData?.contact?.vendorAccountNumber);
  useEffect(() => {
    if (printedMemoEdited) return;
    setPrintedMemo(onFileMemo);
  }, [onFileMemo, printedMemoEdited]);

  const amountWords = numberToWords(amount);
  const linesTotal = lines.reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0);

  const updateLine = (i: number, field: 'accountId' | 'description' | 'amount', value: string) =>
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, [field]: value } : l)));

  const updateLineTag = (i: number, tagId: string | null, touched: boolean) =>
    setLines((prev) =>
      prev.map((l, idx) =>
        idx === i ? { ...l, tagId, userHasTouchedTag: l.userHasTouchedTag || touched } : l,
      ),
    );

  const handleContactSelect = (contact: ContactSelection | null) => {
    // A different payee means a different address — drop any edit that was
    // aimed at the previous one so the new vendor's address loads.
    setAddressEdited(false);
    // The memo follows the vendor too — but only where that is safe. A memo
    // the user typed themselves ("June rent") survives a change of payee;
    // one that still carries the PREVIOUS vendor's account number does not,
    // because that number must never ride along onto another payee's check.
    if (printedMemo.trim() === '' || (onFileMemo !== '' && printedMemo.includes(onFileMemo))) {
      setPrintedMemoEdited(false);
    }
    setContactError(null);
    if (contact) {
      setPayeeNameOnCheck(contact.displayName);
      // Auto-fill first expense line account if the contact has a default
      if (contact.defaultExpenseAccountId && lines.length > 0 && !lines[0]!.accountId) {
        updateLine(0, 'accountId', contact.defaultExpenseAccountId);
      }
    } else {
      setPayeeNameOnCheck('');
    }
  };

  // WriteCheck is a two-action form (Save vs Save & Queue for Print)
  // rather than a save-and-new pattern — keyboard chords map to the
  // two distinct destinations. Ctrl/Cmd+Enter saves; Ctrl/Cmd+Shift+
  // Enter saves and queues for print.
  const formRef = useRef<HTMLFormElement>(null);
  const handleKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod || e.key !== 'Enter') return;
    e.preventDefault();
    // Fake a synthetic form event; handleSubmit only needs .preventDefault.
    const synthetic = { preventDefault: () => {} } as FormEvent;
    // The Print Later tick decides; Shift always queues.
    handleSubmit(synthetic, printLater || e.shiftKey);
  };

  const handleSubmit = (e: FormEvent, queueForPrint: boolean) => {
    e.preventDefault();
    if (!contactId) {
      setContactError('Select a vendor in "Pay to the Order of" before saving this check. Type the name to search, or add a new vendor from the list.');
      document.getElementById('write-check-contact-warning')?.scrollIntoView?.({ block: 'center' });
      return;
    }
    setContactError(null);
    // One expense line with no amount takes the check amount (the usual
    // single-account check). Otherwise the lines must add up to the check.
    let useLines = lines;
    const withAccount = lines.filter((l) => l.accountId);
    if (withAccount.length === 1 && !withAccount[0]!.amount && amount) {
      useLines = lines.map((l) => (l === withAccount[0] ? { ...l, amount } : l));
      setLines(useLines);
    }
    // A line with an amount and no account is named, not left out (the
    // totals message below would only say the lines do not add up).
    const incomplete = findIncompleteLine(useLines, {
      amounts: (l) => [l.amount],
      hasAccount: (l) => !!l.accountId,
    });
    if (incomplete) { setLineError(incompleteLineMessage(incomplete)); return; }
    const posted = useLines.filter((l) => l.accountId && l.amount);
    const cents = (v: string) => Math.round((parseFloat(v) || 0) * 100);
    const linesCents = posted.reduce((sum, l) => sum + cents(l.amount), 0);
    if (posted.length === 0) {
      setLineError('Choose an expense account for the check under Expense Line Items.');
      return;
    }
    if (linesCents !== cents(amount)) {
      setLineError(`The expense lines total ${formatMoney(linesCents / 100)}, but the check is for ${formatMoney(cents(amount) / 100)}. Make them match before saving.`);
      return;
    }
    setLineError(null);
    writeCheck.mutate(
      {
        bankAccountId,
        contactId: contactId || undefined,
        payeeNameOnCheck,
        payeeAddress: payeeAddress.trim() || undefined,
        txnDate,
        amount,
        printedMemo: printedMemo || undefined,
        memo: memo || undefined,
        printLater: queueForPrint,
        draftAttachmentId: draftId,
        checkNumber: !queueForPrint && checkNumber.trim() ? Number(checkNumber) : undefined,
        lines: posted
          .map((l) => ({
            accountId: l.accountId,
            description: l.description || undefined,
            amount: l.amount,
            tagId: l.tagId,
          })),
      },
      { onSuccess: () => navigate('/transactions') },
    );
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Write Check</h1>
      <form
        ref={formRef}
        onSubmit={(e) => handleSubmit(e, printLater)}
        onKeyDown={handleKeyDown}
        className="max-w-4xl space-y-6"
      >
        {/* Bank Account & Date */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <AccountSelector
              label="Bank Account"
              value={bankAccountId}
              onChange={setBankAccountId}
              accountTypeFilter="asset"
              required
            />
            <DatePicker
              label="Date"
              value={txnDate}
              onChange={(e) => setTxnDate(e.target.value)}
              required
            />
            {!printLater && (
              <Input
                label="Check no."
                type="number"
                min={1}
                value={checkNumber}
                onChange={(e) => setCheckNumber(e.target.value)}
                placeholder="Blank = next number"
              />
            )}
          </div>
        </div>

        {/* Payee & Amount */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <ContactSelector
            label="Pay to the Order of"
            value={contactId}
            onChange={setContactId}
            onSelect={handleContactSelect}
            contactTypeFilter="vendor"
            required
          />
          {(contactError || contactMissing) && (
            <div
              id="write-check-contact-warning"
              role="alert"
              className={`rounded-md border px-3 py-2 text-sm ${contactError ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}
            >
              {contactError
                ?? 'No vendor is selected. The payee name and address below print on the check, but the check must be linked to a vendor — pick one in "Pay to the Order of" (type to search, or add a new vendor).'}
            </div>
          )}
          <Input
            label="Payee Name on Check"
            value={payeeNameOnCheck}
            onChange={(e) => setPayeeNameOnCheck(e.target.value)}
            required
            placeholder="Name as it will appear on the check"
          />
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="payee-address" className="block text-sm font-medium text-gray-700">
                Mailing Address
              </label>
              {addressEdited && onFileAddress && payeeAddress.trim() !== onFileAddress && (
                <button
                  type="button"
                  onClick={() => { setPayeeAddress(onFileAddress); setAddressEdited(false); }}
                  className="text-xs text-primary-600 hover:underline"
                >
                  Use address on file
                </button>
              )}
            </div>
            <textarea
              id="payee-address"
              value={payeeAddress}
              onChange={(e) => { setPayeeAddress(e.target.value); setAddressEdited(true); }}
              rows={3}
              placeholder={contactId ? 'No address on this vendor record' : 'Street, then City, ST ZIP'}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
            <p className="text-xs text-gray-500">
              Prints on the mailing panel of z-fold checks and on #10 envelopes.
              {contactId && !onFileAddress && ' This vendor has no address on file.'}
            </p>
          </div>
          <div>
            <MoneyInput
              label="Amount"
              value={amount}
              onChange={setAmount}
              required
              className="text-lg font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700">
              Amount in Words
            </label>
            <div className="block w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 italic min-h-[38px]">
              {amountWords || 'Enter an amount above'}
            </div>
          </div>
        </div>

        {/* Memo fields */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <div>
            <Input
              label="Printed Memo"
              value={printedMemo}
              onChange={(e) => { setPrintedMemoEdited(true); setPrintedMemo(e.target.value); }}
              maxLength={255}
              placeholder="Memo printed on the check"
            />
            {printedMemo.length > CHECK_MEMO_PRINT_LIMIT && (
              <p className="mt-1 text-xs text-amber-600">
                Only about the first {CHECK_MEMO_PRINT_LIMIT} characters fit on the memo line.
              </p>
            )}
          </div>
          <Input
            label="Internal Memo"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="Internal note (does not print)"
          />
        </div>

        {/* Expense Line Items */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <h2 className="text-sm font-medium text-gray-700 mb-3">
            Expense Line Items
          </h2>
          {/* Phones: labelled card per line; md+: the table. */}
          <table className="w-full">
            <thead className="hidden md:table-header-group">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-1/3">
                  Account
                </th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-44">
                  Amount
                </th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2">
                  Description
                </th>
                {ENTRY_FORMS_V2 && (
                  <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-40">
                    Tag
                  </th>
                )}
                <th className="w-10 pb-2" />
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
                    <MoneyInput
                      value={line.amount}
                      onChange={(v) => updateLine(i, 'amount', v)}
                    />
                  </td>
                  <td className="col-span-2 md:table-cell md:px-2 md:py-1">
                    <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Description</span>
                    <input
                      value={line.description}
                      onChange={(e) =>
                        updateLine(i, 'description', e.target.value)
                      }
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
                  <td className="col-span-2 order-first flex items-center justify-between md:order-none md:table-cell md:pl-2 md:py-1">
                    <span className="md:hidden text-xs font-semibold text-gray-700">Line {i + 1}</span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLines((p) => p.filter((_, idx) => idx !== i))
                        }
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
            <Plus className="h-4 w-4" /> Add line item
          </button>

          <div className="flex justify-end mt-4 border-t pt-4">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between">
                <span>Lines Total</span>
                <span className="font-mono">{formatMoney(linesTotal)}</span>
              </div>
              <div className="flex justify-between font-bold text-lg border-t pt-2">
                <span>Check Amount</span>
                <span className="font-mono">
                  {formatMoney((parseFloat(amount) || 0))}
                </span>
              </div>
              {amount &&
                linesTotal > 0 &&
                Math.abs(linesTotal - parseFloat(amount)) > 0.001 && (
                  <p className="text-xs text-amber-600">
                    Line items total does not match the check amount
                  </p>
                )}
            </div>
          </div>
        </div>

        {/* Attachments — uploaded against the draft id, relinked on save */}
        <AttachmentPanel attachableType="draft" attachableId={draftId} />

        {/* Print Later Toggle */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={printLater}
              onChange={(e) => setPrintLater(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 h-4 w-4"
            />
            <div>
              <span className="text-sm font-medium text-gray-700">
                Print Later
              </span>
              <p className="text-xs text-gray-500">
                Queue this check for batch printing
              </p>
            </div>
          </label>
        </div>

        {/* Error */}
        {lineError && (
          <p role="alert" className="text-sm text-red-600">{lineError}</p>
        )}
        {writeCheck.error && (
          <p className="text-sm text-red-600">{writeCheck.error.message}</p>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          <ShortcutTooltip chord="Ctrl/Cmd+Enter">
            <Button
              type="submit"
              loading={writeCheck.isPending}
              onClick={(e) => handleSubmit(e, printLater)}
            >
              {/* The label says what Save will do with the Print Later tick. */}
              {printLater ? 'Save & Queue for Print' : 'Save'}
            </Button>
          </ShortcutTooltip>
          {/* With Print Later ticked the main button already queues. */}
          {!printLater && (
            <ShortcutTooltip chord="Ctrl/Cmd+Shift+Enter">
              <Button
                type="button"
                variant="secondary"
                loading={writeCheck.isPending}
                onClick={(e) => handleSubmit(e, true)}
              >
                Save &amp; Queue for Print
              </Button>
            </ShortcutTooltip>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate('/transactions')}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
