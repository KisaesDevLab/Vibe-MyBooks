// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useState, useEffect, type FormEvent } from 'react';
import { findIncompleteLine, incompleteLineMessage } from '../../utils/incompleteLines';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { JournalLine, JournalLineInput } from '@kis-books/shared';
import { useCreateTransaction, useUpdateTransaction, useTransaction } from '../../api/hooks/useTransactions';
import { useJeTemplate } from '../../api/hooks/useJeTemplates';

type Basis = 'cash' | 'accrual' | 'both';

interface JournalEntryPayload extends Record<string, unknown> {
  txnType: 'journal_entry';
  txnDate: string;
  memo: string;
  basis: Basis;
  lines: JournalLineInput[];
  draftAttachmentId?: string;
  // Automatic reversal date (U-61). On an edit the form sends back the date
  // GET returned, so the reversal moves with the edited lines; null when
  // the entry has none.
  reverseOn?: string | null;
  // Closed-period override (TB module ADR-TB-04) — set only after the
  // user confirms the warning modal; the server audit-logs the act.
  overrideConfirmed?: boolean;
}
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DatePicker } from '../../components/forms/DatePicker';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { ContactSelector } from '../../components/forms/ContactSelector';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { focusSelector } from '../../components/forms/focusNav';
import { SplitRowV2, LineTagPicker } from '../../components/forms/SplitRowV2';
import { ShortcutTooltip } from '../../components/ui/ShortcutTooltip';
import { useFormShortcuts } from '../../hooks/useFormShortcuts';
import { ENTRY_FORMS_V2 } from '../../utils/feature-flags';
import { AttachmentPanel } from '../attachments/AttachmentPanel';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Plus, Trash2, Repeat } from 'lucide-react';
import { RecurringScheduleModal } from './RecurringScheduleModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

import { formatMoney } from '../../utils/money';
// `tagId` + `userHasTouchedTag` land with ADR 0XY/0XZ. The stickiness flag
// is false on newly-created lines so default-tag recomputation is free to
// fill them in; it flips true the first time the user interacts with the
// tag field on the row (see LineTagPicker).
interface Line {
  accountId: string;
  description: string;
  debit: string;
  credit: string;
  tagId: string | null;
  userHasTouchedTag: boolean;
  // Line name (customer / vendor). Required by the engine on an Accounts
  // Receivable or Accounts Payable line (JE_AR_AP_NAME_REQUIRED).
  contactId: string;
  // Template-seeded metadata: the side the template prescribed and
  // whether an amount is mandatory before posting.
  templateSide?: 'debit' | 'credit';
  templateRequired?: boolean;
}

function emptyLine(): Line {
  return { accountId: '', description: '', debit: '', credit: '', tagId: null, userHasTouchedTag: false, contactId: '' };
}

export function JournalEntryForm() {
  const { id: editId } = useParams<{ id: string }>();
  const isEdit = !!editId;
  const navigate = useNavigate();
  // ?template=<id> pre-fills the form from a Journal Entry Template
  // (Transactions → Journal Templates): line descriptions, accounts,
  // and required flags come from the template; amounts are typed here.
  const [searchParams] = useSearchParams();
  const templateId = !isEdit ? (searchParams.get('template') ?? undefined) : undefined;
  const { data: templateData } = useJeTemplate(templateId);
  const createTxn = useCreateTransaction();
  const updateTxn = useUpdateTransaction();
  const { data: existingData, isLoading: loadingExisting } = useTransaction(editId || '');
  const today = todayLocalISO();

  const [txnDate, setTxnDate] = useState(today);
  const [memo, setMemo] = useState('');
  const [basis, setBasis] = useState<Basis>('both');
  const [lines, setLines] = useState<Line[]>([emptyLine(), emptyLine()]);
  const [reverseOn, setReverseOn] = useState<string | null>(null);
  const [draftId] = useState(() => crypto.randomUUID());
  const [loaded, setLoaded] = useState(false);
  const [showRecurring, setShowRecurring] = useState(false);

  useEffect(() => {
    if (isEdit && existingData?.transaction && !loaded) {
      const txn = existingData.transaction;
      setTxnDate(txn.txnDate);
      setMemo(txn.memo || '');
      setBasis((txn.basis as Basis) || 'both');
      setReverseOn(txn.reverseOn ?? null);

      const txnLines = txn.lines || [];
      if (txnLines.length > 0) {
        setLines(txnLines.map((l: JournalLine) => ({
          accountId: l.accountId,
          description: l.description || '',
          debit: parseFloat(l.debit) > 0 ? parseFloat(l.debit).toString() : '',
          credit: parseFloat(l.credit) > 0 ? parseFloat(l.credit).toString() : '',
          tagId: l.tagId ?? null,
          // Loaded lines with a tag are treated as user-intent so future
          // defaults (e.g., after changing Item) don't overwrite them.
          userHasTouchedTag: l.tagId != null,
          contactId: l.contactId ?? '',
        })));
      }
      setLoaded(true);
    }
  }, [isEdit, existingData, loaded]);

  // Seed from the template exactly once (guarded by `loaded`, shared
  // with the edit path — a form is seeded from a template OR an
  // existing transaction, never both).
  useEffect(() => {
    if (isEdit || loaded || !templateData?.template) return;
    const tpl = templateData.template;
    const tplLines = tpl.lines.filter((l) => l.isActive);
    if (tplLines.length > 0) {
      setLines(tplLines.map((l) => ({
        accountId: l.accountId ?? '',
        description: l.label,
        debit: '',
        credit: '',
        tagId: tpl.defaultTagId ?? null,
        userHasTouchedTag: false,
        contactId: '',
        templateSide: l.normalSide,
        templateRequired: l.isRequired,
      })));
    }
    if (tpl.memo) setMemo(tpl.memo);
    setLoaded(true);
  }, [isEdit, loaded, templateData]);

  const updateLine = (index: number, field: keyof Line, value: string) => {
    setLines((prev) => prev.map((l, i) => i === index ? { ...l, [field]: value } : l));
  };

  const updateLineTag = (index: number, tagId: string | null, touched: boolean) => {
    setLines((prev) =>
      prev.map((l, i) =>
        i === index ? { ...l, tagId, userHasTouchedTag: l.userHasTouchedTag || touched } : l,
      ),
    );
  };

  const addLine = () => setLines((prev) => [...prev, emptyLine()]);
  const removeLine = (index: number) => setLines((prev) => prev.filter((_, i) => i !== index));

  const totalDebits = lines.reduce((sum, l) => sum + (parseFloat(l.debit) || 0), 0);
  const totalCredits = lines.reduce((sum, l) => sum + (parseFloat(l.credit) || 0), 0);
  const difference = totalDebits - totalCredits;
  const isBalanced = Math.abs(difference) < 0.01 && totalDebits > 0;
  const mutation = isEdit ? updateTxn : createTxn;

  const { formRef, handleKeyDown, saveChord } = useFormShortcuts({
    onSave: () => formRef.current?.requestSubmit(),
  });

  // Template lines flagged required must carry an amount before posting.
  const missingRequired = lines.filter(
    (l) => l.templateRequired && !(parseFloat(l.debit) > 0 || parseFloat(l.credit) > 0),
  );

  // Closed-period override handshake (TB module ADR-TB-04): a 423 with
  // canOverride prompts the warning modal; confirming resubmits the same
  // payload with overrideConfirmed, which the server audit-logs.
  const [lockPrompt, setLockPrompt] = useState<{ payload: JournalEntryPayload; message: string } | null>(null);

  const submitPayload = (payload: JournalEntryPayload) => {
    const onError = (err: unknown) => {
      const apiErr = err as { status?: number; message?: string; details?: { canOverride?: boolean } };
      if (apiErr?.status === 423 && apiErr.details?.canOverride && !payload.overrideConfirmed) {
        setLockPrompt({ payload, message: apiErr.message ?? 'This period was closed.' });
      }
    };
    if (isEdit) {
      updateTxn.mutate({ id: editId!, ...payload }, { onSuccess: () => navigate(`/transactions/${editId}`), onError });
    } else {
      // Land on the new entry's detail page (not the list) so it can be acted
      // on right after posting — e.g. "Make recurring".
      createTxn.mutate(payload, { onSuccess: (res) => navigate(`/transactions/${res.transaction.id}`), onError });
    }
  };

  // A line with a debit or credit and no account is refused by name: the
  // save used to leave it out, and the server then spoke only of balance.
  const [lineError, setLineError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const incomplete = findIncompleteLine(lines, {
      amounts: (l) => [l.debit, l.credit],
      hasAccount: (l) => !!l.accountId,
    });
    if (incomplete) { setLineError(incompleteLineMessage(incomplete)); return; }
    setLineError(null);
    if (!isBalanced) return;
    if (missingRequired.length > 0) return;

    const payload: JournalEntryPayload = {
      txnType: 'journal_entry',
      txnDate,
      memo,
      basis,
      lines: lines.filter((l) => l.accountId).map((l) => ({
        accountId: l.accountId,
        debit: l.debit || '0',
        credit: l.credit || '0',
        description: l.description,
        tagId: l.tagId,
        contactId: l.contactId || null,
      })),
    };
    if (!isEdit) payload.draftAttachmentId = draftId;
    else payload.reverseOn = reverseOn;
    submitPayload(payload);
  };

  if (isEdit && loadingExisting) return <LoadingSpinner className="py-12" />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{isEdit ? 'Edit Journal Entry' : 'New Journal Entry'}</h1>
      <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="max-w-4xl space-y-6">
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePicker label="Date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} required />
            <Input label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          {ENTRY_FORMS_V2 ? (
            <div className="space-y-2">
              {lines.map((line, i) => (
                <SplitRowV2
                  key={i}
                  index={i}
                  total={lines.length}
                  isFirst={i === 0}
                  onDelete={lines.length > 2 ? () => removeLine(i) : undefined}
                  onDuplicate={() => setLines((prev) => {
                    const src = prev[i];
                    if (!src) return prev;
                    // Clone including tag + stickiness flag per ADR 0XY §4.4.
                    return [...prev.slice(0, i + 1), { ...src }, ...prev.slice(i + 1)];
                  })}
                  onAddRow={i === lines.length - 1 ? addLine : undefined}
                  onApplyTagToAll={i === 0 && line.tagId ? () => {
                    // Copy the first row's tag to every row below that
                    // has not been touched (ADR 0XY §4.3).
                    setLines((prev) => prev.map((l, idx) =>
                      idx === 0 || l.userHasTouchedTag ? l : { ...l, tagId: line.tagId },
                    ));
                  } : undefined}
                  line1={
                    <>
                      {/* Phones: account full width, debit + credit split the
                          next row (with labels); md+: the dense single row. */}
                      <div className="w-full md:w-auto md:flex-1 min-w-0">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Account</span>
                        <AccountSelector value={line.accountId} onChange={(v) => updateLine(i, 'accountId', v)} onAdvance={() => focusSelector(`[data-je-debit="${i}"]`, formRef.current)} />
                      </div>
                      <div className="flex-1 min-w-0 md:flex-none md:w-32">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Debit</span>
                        <MoneyInput value={line.debit} onChange={(v) => updateLine(i, 'debit', v)} data-je-debit={i} aria-label={`Line ${i + 1} debit`} />
                      </div>
                      <div className="flex-1 min-w-0 md:flex-none md:w-32">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Credit</span>
                        <MoneyInput value={line.credit} onChange={(v) => updateLine(i, 'credit', v)} aria-label={`Line ${i + 1} credit`} />
                      </div>
                    </>
                  }
                  line2={
                    <>
                      <div className="w-full md:w-auto md:flex-1 min-w-0">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Description</span>
                        <input
                          value={line.description}
                          onChange={(e) => updateLine(i, 'description', e.target.value)}
                          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          placeholder="Description"
                        />
                      </div>
                      <div className="w-full md:w-44">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Name</span>
                        <ContactSelector value={line.contactId} onChange={(v) => updateLine(i, 'contactId', v)} compact />
                      </div>
                      <div className="w-full md:w-44">
                        <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Tag</span>
                        <LineTagPicker
                          value={line.tagId}
                          onChange={(tagId, touched) => updateLineTag(i, tagId, touched)}
                          compact
                        />
                      </div>
                    </>
                  }
                />
              ))}
            </div>
          ) : (
            <table className="w-full">
              <thead className="hidden md:table-header-group">
                <tr>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-1/3">Account</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2">Description</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2 w-44">Name</th>
                  <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 w-32">Debit</th>
                  <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2 w-32">Credit</th>
                  <th className="w-10 pb-2" />
                </tr>
              </thead>
              <tbody className="block space-y-3 md:table-row-group md:space-y-0">
                {lines.map((line, i) => (
                  <tr key={i} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-gray-200 bg-gray-50/60 p-3 md:table-row md:border-0 md:bg-transparent md:p-0">
                    <td className="col-span-2 md:table-cell md:pr-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Account</span>
                      <AccountSelector value={line.accountId} onChange={(v) => updateLine(i, 'accountId', v)} onAdvance={() => focusSelector(`[data-je-debit="${i}"]`, formRef.current)} />
                    </td>
                    <td className="col-span-2 order-last md:order-none md:table-cell md:px-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Description</span>
                      <input value={line.description} onChange={(e) => updateLine(i, 'description', e.target.value)}
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" placeholder="Description" />
                    </td>
                    <td className="col-span-2 order-last md:order-none md:table-cell md:px-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Name</span>
                      <ContactSelector value={line.contactId} onChange={(v) => updateLine(i, 'contactId', v)} compact />
                    </td>
                    <td className="col-span-1 md:table-cell md:px-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Debit</span>
                      <MoneyInput value={line.debit} onChange={(v) => updateLine(i, 'debit', v)} data-je-debit={i} aria-label={`Line ${i + 1} debit`} />
                    </td>
                    <td className="col-span-1 md:table-cell md:px-2 md:py-1">
                      <span className="block md:hidden text-xs font-medium text-gray-500 uppercase mb-1">Credit</span>
                      <MoneyInput value={line.credit} onChange={(v) => updateLine(i, 'credit', v)} aria-label={`Line ${i + 1} credit`} />
                    </td>
                    <td className="col-span-2 order-first flex items-center justify-between md:order-none md:table-cell md:pl-2 md:py-1">
                      <span className="md:hidden text-xs font-semibold text-gray-700">Line {i + 1}</span>
                      {lines.length > 2 && (
                        <button type="button" onClick={() => removeLine(i)} className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-500" aria-label={`Remove line ${i + 1}`}>
                          <Trash2 className="h-4 w-4" /><span className="md:hidden">Remove</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button type="button" onClick={addLine} className="mt-3 flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700">
            <Plus className="h-4 w-4" /> Add line
          </button>
          <div className="flex flex-wrap justify-between items-end gap-4 mt-4 border-t pt-4 text-sm">
            <div>
              <label htmlFor="je-basis" className="block text-xs font-medium text-gray-500 uppercase mb-1">Basis</label>
              <select
                id="je-basis"
                value={basis}
                onChange={(e) => setBasis(e.target.value as Basis)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="both">Both (cash &amp; accrual)</option>
                <option value="accrual">Accrual only</option>
                <option value="cash">Cash only</option>
              </select>
              <p className="text-xs text-gray-400 mt-1 max-w-xs">
                Which report bases this entry appears on. Use “Accrual only” for adjusting entries (e.g. depreciation) that shouldn’t hit cash-basis reports.
              </p>
            </div>
            <div className="space-y-1 text-right">
              <p>Total Debits: <span className="font-mono font-medium">{formatMoney(totalDebits)}</span></p>
              <p>Total Credits: <span className="font-mono font-medium">{formatMoney(totalCredits)}</span></p>
              <p className={difference === 0 && totalDebits > 0 ? 'text-green-600' : 'text-red-600'}>
                Difference: <span className="font-mono font-medium">{formatMoney(Math.abs(difference))}</span>
              </p>
            </div>
          </div>
        </div>

        {lineError && <p role="alert" className="text-sm text-red-600">{lineError}</p>}
        {mutation.error && <p className="text-sm text-red-600">{mutation.error.message}</p>}
        {missingRequired.length > 0 && (
          <p className="text-sm text-amber-700">
            The template requires an amount on: {missingRequired.map((l) => l.description || '(unnamed line)').join(', ')}.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <ShortcutTooltip chord={saveChord}>
            <Button type="submit" disabled={!isBalanced || missingRequired.length > 0} loading={mutation.isPending}>{isEdit ? 'Save Changes' : 'Post Journal Entry'}</Button>
          </ShortcutTooltip>
          <Button type="button" variant="secondary" onClick={() => navigate(isEdit ? `/transactions/${editId}` : '/transactions')}>Cancel</Button>
          {isEdit && (
            <Button type="button" variant="secondary" onClick={() => setShowRecurring(true)}>
              <Repeat className="h-4 w-4 mr-1" /> Make recurring
            </Button>
          )}
        </div>

        {isEdit
          ? <AttachmentPanel attachableType="journal_entry" attachableId={editId!} />
          : <AttachmentPanel attachableType="draft" attachableId={draftId} />
        }
      </form>

      {isEdit && showRecurring && (
        <RecurringScheduleModal transactionId={editId!} onClose={() => setShowRecurring(false)} />
      )}

      <ConfirmDialog
        open={lockPrompt !== null}
        title="Post into a closed period?"
        message={`${lockPrompt?.message ?? ''} Proceeding will change closed-period balances; the override is recorded in the audit log.`}
        confirmLabel="Override and post"
        variant="danger"
        onConfirm={() => {
          if (lockPrompt) submitPayload({ ...lockPrompt.payload, overrideConfirmed: true });
          setLockPrompt(null);
        }}
        onCancel={() => setLockPrompt(null)}
      />
    </div>
  );
}
