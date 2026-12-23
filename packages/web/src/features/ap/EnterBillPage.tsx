// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useState, useEffect, useMemo, useRef, type FormEvent, type DragEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PAYMENT_TERMS, type JournalLine, type Transaction, type AccountType } from '@kis-books/shared';
import { useCreateBill, useUpdateBill } from '../../api/hooks/useAp';
import { useAiStatus } from '../../api/hooks/useAi';
import { apiClient } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DatePicker } from '../../components/forms/DatePicker';
import { ContactSelector } from '../../components/forms/ContactSelector';
import { ShortcutTooltip } from '../../components/ui/ShortcutTooltip';
import { useFormShortcuts } from '../../hooks/useFormShortcuts';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { AttachmentPanel } from '../attachments/AttachmentPanel';
import { FieldHelpIcon } from '../chat/FieldHelpIcon';
import { ErrorHelpLink } from '../chat/ErrorHelpLink';
import { Sparkles, AlertTriangle } from 'lucide-react';
import { AiBannerForTask } from '../../components/ui/AiBannerForTask';
import {
  type BillLine, type OcrExtraction, VALID_TERMS, emptyLine, calcDueDate,
  amountUnits, sumAmountUnits, editAmount, editPercent, billLinePayload,
} from './billFormShared';
import { BillLinesTable } from './BillLinesTable';
import { NumericField } from '../../components/forms/NumericField';
import { findIncompleteLine, incompleteLineMessage } from '../../utils/incompleteLines';
import { checkBillDuplicate, duplicateKey, type BillDuplicate } from './billDuplicate';

export function EnterBillPage() {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const isEdit = !!editId;
  const today = todayLocalISO();

  const createBill = useCreateBill();
  const updateBill = useUpdateBill();

  const [contactId, setContactId] = useState('');
  const [txnDate, setTxnDate] = useState(today);
  const [dueDate, setDueDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('net_30');
  const [customDays, setCustomDays] = useState('');
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [memo, setMemo] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  // The owner's due date (typed, or read from the vendor's invoice). Only
  // then is dueDate sent; otherwise the engine computes it from the terms
  // and the date shown is a preview (review L2).
  const [dueDateManual, setDueDateManual] = useState(false);
  // Custom-terms early-payment discount (bill-terms-v1), round-tripped on edit.
  const [discountPercent, setDiscountPercent] = useState('');
  const [discountDays, setDiscountDays] = useState('');
  // A discount date the owner set, kept while the terms stay as loaded.
  const [loadedTerms, setLoadedTerms] = useState<string | null>(null);
  const [discountDateOverride, setDiscountDateOverride] = useState<string | null>(null);
  const [lines, setLines] = useState<BillLine[]>([emptyLine()]);
  const [loaded, setLoaded] = useState(!isEdit);
  const [andNew, setAndNew] = useState(false);
  // A line the save would otherwise leave out (amount but no account).
  const [lineError, setLineError] = useState<string | null>(null);

  // ─── Duplicate warning ────────────────────────────────────────
  // The same vendor already has a bill with this Vendor Invoice #. Checked
  // when the number box is left and again on save. It only warns: ticking
  // "Save anyway" lets the bill through. The answer belongs to one vendor +
  // number (dupKey); changing either asks again and clears the tick.
  const dupKey = contactId && vendorInvoiceNumber.trim() ? duplicateKey(contactId, vendorInvoiceNumber) : '';
  const [duplicate, setDuplicate] = useState<{ key: string; hit: BillDuplicate | null } | null>(null);
  const [saveAnyway, setSaveAnyway] = useState(false);
  useEffect(() => { setSaveAnyway(false); }, [dupKey]);
  const shownDuplicate = duplicate && duplicate.key === dupKey ? duplicate.hit : null;

  /** The vendor's other bill with this number, or null. A failed check never blocks the save. */
  const findDuplicate = async (): Promise<BillDuplicate | null> => {
    if (!dupKey) { setDuplicate(null); return null; }
    if (duplicate && duplicate.key === dupKey) return duplicate.hit;
    let hit: BillDuplicate | null = null;
    try {
      hit = await checkBillDuplicate(contactId, vendorInvoiceNumber, editId);
    } catch {
      hit = null;
    }
    setDuplicate({ key: dupKey, hit });
    return hit;
  };

  // Lock mode: we're editing a bill that already has payments or
  // credits applied. The user can shift money between expense
  // accounts but can NOT change total / vendor / bill date. The
  // server enforces the same rules — see bill.service.updateBill.
  const [isLocked, setIsLocked] = useState(false);
  // The stored total as a decimal string: compared exactly (review L6).
  const [lockedTotal, setLockedTotal] = useState<string | null>(null);

  // ─── OCR / Attachment state ───────────────────────────────────
  // A stable draft id for this bill-entry session. Any uploaded
  // attachments (from either the OCR drop zone here or the
  // AttachmentPanel below the form) are saved with
  // attachable_type='draft' + attachable_id=draftId so we can re-link
  // them to the real bill after it's saved (via /bills/:id/attach-draft).
  // The id is regenerated by resetForNew() so "Save + New" starts fresh.
  const [draftId, setDraftId] = useState(() => crypto.randomUUID());
  const [ocrPending, setOcrPending] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrExtraction, setOcrExtraction] = useState<OcrExtraction | null>(null);
  const [ocrDragging, setOcrDragging] = useState(false);
  const ocrFileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // AI feature availability. `useAiStatus` hits /ai/status which is
  // safe for all tenant users (unlike /ai/admin/config). We hide the
  // OCR drop zone entirely when bill OCR isn't available and show an
  // amber info banner instead, so users aren't left clicking a
  // control that would fail server-side with "AI processing is not
  // enabled".
  const { data: aiStatus, isLoading: aiStatusLoading } = useAiStatus();
  const billOcrAvailable = aiStatus?.hasBillOcr === true;

  // Edit-mode load
  const { data: existingData } = useQuery({
    queryKey: ['bills', editId],
    queryFn: () => apiClient<{ bill: Transaction }>(`/bills/${editId}`),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!existingData?.bill) return;
    const b = existingData.bill;
    setContactId(b.contactId || '');
    setTxnDate(b.txnDate || today);
    setDueDate(b.dueDate || '');
    // A legacy free-text code is kept as is (the engine accepts it sent
    // back unchanged) and shown as its own option.
    setPaymentTerms(b.paymentTerms || 'net_30');
    setLoadedTerms(b.paymentTerms ?? null);
    setCustomDays(b.termsDays != null ? String(b.termsDays) : '');
    setDiscountPercent(b.paymentTerms === 'custom' && b.discountPercent ? editPercent(b.discountPercent) : '');
    setDiscountDays(b.paymentTerms === 'custom' && b.discountDays != null ? String(b.discountDays) : '');
    setDiscountDateOverride(b.discountDateOverridden && b.discountDate ? b.discountDate : null);
    setVendorInvoiceNumber(b.vendorInvoiceNumber || '');
    setMemo(b.memo || '');
    setInternalNotes(b.internalNotes || '');
    setDueDateManual(b.dueDateOverridden === true);

    // Detect lock mode: any billStatus other than 'unpaid' means
    // payments/credits are already applied. We still let the user
    // edit expense lines but the total must match what's already
    // been paid against.
    const locked = !!b.billStatus && b.billStatus !== 'unpaid';
    setIsLocked(locked);
    if (locked) {
      setLockedTotal(b.total || '0');
    }

    // The bill's expense lines (debits), with the item-line fields this
    // form has no columns for, so Save sends them back (review L1).
    const billLines: BillLine[] = (b.lines || [])
      .filter((l: JournalLine) => (amountUnits(l.debit) ?? BigInt(0)) > BigInt(0) && l.accountId)
      .map((l: JournalLine) => ({
        accountId: l.accountId,
        description: l.description || '',
        amount: editAmount(l.debit),
        tagId: l.tagId ?? null,
        userHasTouchedTag: l.tagId != null,
        itemId: l.itemId ?? null,
        quantity: l.quantity ?? null,
        unitPrice: l.unitPrice ?? null,
        contactId: l.contactId ?? null,
        isBillable: l.isBillable === true,
        loadedAmount: editAmount(l.debit),
      }));
    if (billLines.length > 0) setLines(billLines);
    setLoaded(true);
  }, [existingData, today]);

  // Preview the due date when the terms or the bill date change, unless the
  // owner set it. The engine computes the stored one. Legacy free-text terms
  // compute nothing; their stored date stays on screen.
  useEffect(() => {
    if (dueDateManual || !txnDate || !loaded) return;
    if (!VALID_TERMS.has(paymentTerms) && paymentTerms !== 'custom') return;
    setDueDate(calcDueDate(txnDate, paymentTerms, customDays));
  }, [txnDate, paymentTerms, customDays, dueDateManual, loaded]);

  // ─── OCR upload + extract pipeline ────────────────────────────
  //
  // Flow:
  //   1. Upload file → POST /api/v1/attachments (multipart) with
  //      attachable_type='draft', attachable_id=draftId. Returns an attachment id.
  //   2. Run extraction → POST /api/v1/bills/extract-from-attachment/:id.
  //      Returns parsed vendor/dates/lines plus a resolved contactId if the
  //      vendor name matched a tenant contact.
  //   3. Apply extraction → fill any blank form fields. We don't overwrite
  //      fields the user has already typed in.
  //
  // The extraction is idempotent: re-running it on the same file returns the
  // same fields, and the user can clear-and-redo if needed.
  const handleOcrFile = async (file: File) => {
    setOcrError(null);
    setOcrPending(true);
    try {
      // 1. Upload as a draft attachment
      const formData = new FormData();
      formData.append('file', file);
      formData.append('attachableType', 'draft');
      formData.append('attachableId', draftId);
      const uploadRes = await fetch(`${import.meta.env.BASE_URL}api/v1/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || ''}` },
        body: formData,
      });
      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}));
        throw new Error(err?.error?.message || 'File upload failed');
      }
      const uploadData = await uploadRes.json();
      const attachmentId: string = uploadData.attachment.id;

      // Refresh the AttachmentPanel below the form so the user sees
      // the file appear immediately rather than after the next
      // background refetch.
      queryClient.invalidateQueries({ queryKey: ['attachments'] });

      // 2. Run bill OCR
      const extractRes = await apiClient<{ extraction: OcrExtraction }>(
        `/bills/extract-from-attachment/${attachmentId}`,
        { method: 'POST' },
      );
      const ext = extractRes.extraction;
      setOcrExtraction(ext);

      // 3. Pre-fill the form. Only fill fields the user hasn't already
      // touched, so re-running OCR or uploading a second file doesn't wipe
      // manual edits.
      applyExtraction(ext);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to extract bill data');
    } finally {
      setOcrPending(false);
    }
  };

  // ─── Create-bill-from-library flow ─────────────────────────────
  //
  // /bills/new?fromAttachment=<id> (the Attachment Library's "Create bill"
  // row action on an unfiled attachment): adopt the existing attachment
  // into this session's draft set, then run the exact same bill OCR
  // extraction the drop zone uses (same endpoint, same PII gating). On
  // save, the normal attach-draft relink files it under the new bill, so
  // it disappears from "unfiled".
  const [searchParams, setSearchParams] = useSearchParams();
  const fromAttachmentId = searchParams.get('fromAttachment');
  const consumedFromAttachment = useRef(false);
  useEffect(() => {
    if (isEdit || !fromAttachmentId || aiStatusLoading || consumedFromAttachment.current) return;
    consumedFromAttachment.current = true;
    (async () => {
      setOcrError(null);
      try {
        // 1. Adopt the attachment into this draft session. If the user
        //    abandons the form it stays unfiled (type 'draft'), same as
        //    any other draft upload.
        await apiClient(`/attachments/${fromAttachmentId}/link`, {
          method: 'POST',
          body: JSON.stringify({ attachableType: 'draft', attachableId: draftId }),
        });
        queryClient.invalidateQueries({ queryKey: ['attachments'] });
        // 2. Extract + pre-fill when bill OCR is available. Without it
        //    the file is still attached and the user fills the form
        //    manually.
        if (billOcrAvailable) {
          setOcrPending(true);
          const extractRes = await apiClient<{ extraction: OcrExtraction }>(
            `/bills/extract-from-attachment/${fromAttachmentId}`,
            { method: 'POST' },
          );
          setOcrExtraction(extractRes.extraction);
          applyExtraction(extractRes.extraction);
        }
      } catch (err) {
        setOcrError(err instanceof Error ? err.message : 'Failed to process the attachment');
      } finally {
        setOcrPending(false);
        // Drop the param so a browser refresh doesn't re-link/re-extract
        // (extraction is an AI call — don't re-spend on reload).
        setSearchParams({}, { replace: true });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, fromAttachmentId, aiStatusLoading, billOcrAvailable, draftId]);

  /**
   * Apply OCR results to form state. Only writes to fields that are still
   * empty (or default for date fields), so we never clobber user input.
   */
  const applyExtraction = (ext: OcrExtraction) => {
    if (ext.contactId && !contactId) setContactId(ext.contactId);
    if (ext.billDate) {
      setTxnDate(ext.billDate);
    }
    if (ext.vendorInvoiceNumber && !vendorInvoiceNumber) setVendorInvoiceNumber(ext.vendorInvoiceNumber);
    if (ext.notes && !memo) setMemo(ext.notes);

    // Payment terms: only set if model returned one of our known codes.
    // If it gave us a non-standard string we leave the existing value alone
    // so the dropdown stays valid.
    if (ext.paymentTerms && VALID_TERMS.has(ext.paymentTerms)) {
      setPaymentTerms(ext.paymentTerms);
      setDueDateManual(false); // let the auto-recalc fire from new bill date + terms
    }

    // Due date: prefer model's explicit due date over the calc; mark as
    // manual so the terms-based recalc doesn't immediately overwrite it.
    if (ext.dueDate) {
      setDueDate(ext.dueDate);
      setDueDateManual(true);
    }

    // Line items: replace the empty initial line with the extracted ones.
    // Use vendor's defaultExpenseAccountId for any line that doesn't get a
    // model-suggested account (which is none — the model returns descriptions
    // and amounts, not GL accounts).
    if (ext.lineItems && ext.lineItems.length > 0) {
      const formLines: BillLine[] = ext.lineItems
        .filter((li) => li.amount && parseFloat(li.amount) > 0)
        .map((li) => ({
          accountId: ext.defaultExpenseAccountId || '',
          description: li.description || '',
          amount: parseFloat(li.amount!).toFixed(2),
          tagId: null,
          userHasTouchedTag: false,
        }));
      if (formLines.length > 0) {
        // Only replace if the form is still showing the initial empty line.
        // If the user already typed something, append instead.
        const hasUserContent = lines.some((l) => l.accountId || l.description || l.amount);
        setLines(hasUserContent ? [...lines, ...formLines] : formLines);
      }
    } else if (ext.total && parseFloat(ext.total) > 0) {
      // Fall back: no line items but a total — create one summary line.
      const formLines: BillLine[] = [{
        accountId: ext.defaultExpenseAccountId || '',
        description: ext.notes || 'Vendor invoice',
        amount: parseFloat(ext.total).toFixed(2),
        tagId: null,
        userHasTouchedTag: false,
      }];
      const hasUserContent = lines.some((l) => l.accountId || l.description || l.amount);
      if (!hasUserContent) setLines(formLines);
    }
  };

  const handleOcrDrop = (e: DragEvent) => {
    e.preventDefault();
    setOcrDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleOcrFile(file);
  };

  const ocrConfidenceBadge = useMemo(() => {
    if (!ocrExtraction) return null;
    const c = ocrExtraction.confidence;
    if (c >= 0.85) return { label: 'High', cls: 'bg-green-100 text-green-700' };
    if (c >= 0.6) return { label: 'Medium', cls: 'bg-yellow-100 text-yellow-700' };
    return { label: 'Low — please review', cls: 'bg-red-100 text-red-700' };
  }, [ocrExtraction]);

  // When locked, the sum of lines must equal the original bill total
  // exactly, as the engine checks it (review L6: no 0.01 tolerance).
  const totalMismatch = isLocked && lockedTotal !== null
    ? sumAmountUnits(lines.map((l) => l.amount)) !== (amountUnits(lockedTotal) ?? BigInt(0))
    : false;

  const isCustom = paymentTerms === 'custom';
  const buildPayload = () => ({
    contactId,
    txnDate,
    // Only the owner's own due date; otherwise the engine computes it from
    // the terms (review L2).
    dueDate: dueDateManual && dueDate ? dueDate : undefined,
    paymentTerms,
    termsDays: isCustom && customDays ? parseInt(customDays, 10) : undefined,
    // Custom terms carry their own discount (both or neither).
    discountPercent: isCustom && discountPercent && discountDays ? discountPercent : undefined,
    discountDays: isCustom && discountPercent && discountDays ? parseInt(discountDays, 10) : undefined,
    discountDate: discountDateOverride && paymentTerms === loadedTerms ? discountDateOverride : undefined,
    vendorInvoiceNumber: vendorInvoiceNumber || undefined,
    memo: memo || undefined,
    internalNotes: internalNotes || undefined,
    lines: lines
      .filter((l) => l.accountId && (amountUnits(l.amount) ?? BigInt(0)) > BigInt(0))
      .map(billLinePayload),
  });

  const resetForNew = () => {
    setContactId('');
    setVendorInvoiceNumber('');
    setMemo('');
    setInternalNotes('');
    setLines([emptyLine()]);
    setDueDateManual(false);
    setAndNew(false);
    setLineError(null);
    setDuplicate(null);
    setSaveAnyway(false);
    // Fresh draft id for the next bill so the new AttachmentPanel
    // starts empty rather than showing the previous bill's drafts.
    setDraftId(crypto.randomUUID());
    setOcrExtraction(null);
    setOcrError(null);
  };

  const { formRef, handleKeyDown, saveChord, saveAndNewChord } = useFormShortcuts({
    onSave: () => { setAndNew(false); formRef.current?.requestSubmit(); },
    onSaveAndNew: isEdit ? undefined : () => { setAndNew(true); formRef.current?.requestSubmit(); },
  });

  // The duplicate check is a round trip before the save: a second click or
  // Enter while it is out must not send the bill twice.
  const submitting = useRef(false);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      await submitBill();
    } finally {
      submitting.current = false;
    }
  };
  const submitBill = async () => {
    // A line with an amount and no account is never dropped silently: the
    // total on screen counts it, so the bill would be saved for less.
    const incomplete = findIncompleteLine(lines, {
      amounts: (l) => [l.amount],
      hasAccount: (l) => !!l.accountId,
      isValidAmount: (a) => (amountUnits(a) ?? BigInt(0)) > BigInt(0),
    });
    if (incomplete) { setLineError(incompleteLineMessage(incomplete)); return; }
    const payload = buildPayload();
    if (payload.lines.length === 0) {
      setLineError('Add at least one line with an account and an amount.');
      return;
    }
    setLineError(null);

    // Block the submit if the user is in locked mode and the lines
    // don't sum back to the original total. The server rejects this
    // too, but catching it client-side gives a better error.
    if (totalMismatch) return;

    // Held until "Save anyway" is ticked when the vendor already has a bill
    // with this invoice number.
    if (!saveAnyway && (await findDuplicate())) {
      setLineError('This may be a duplicate bill. Tick "Save anyway" under Vendor Invoice # to save it, or change the number.');
      return;
    }

    if (isEdit) {
      updateBill.mutate({ id: editId!, input: payload }, {
        onSuccess: () => navigate(`/bills/${editId}`),
      });
    } else {
      createBill.mutate(payload, {
        onSuccess: async (data) => {
          // Always relink any draft attachments under our session's
          // draftId to the new bill. The endpoint is a no-op when
          // there are no drafts to reassign, so we don't need to
          // track upload state locally — the user may have uploaded
          // via the OCR drop zone, the AttachmentPanel below the
          // form, or both.
          try {
            await apiClient(`/bills/${data.bill.id}/attach-draft`, {
              method: 'POST',
              body: JSON.stringify({ draftId }),
            });
          } catch {
            // best-effort — the bill is already created; the user can
            // manually attach files from the bill detail page if this fails
          }
          if (andNew) resetForNew();
          else navigate(`/bills/${data.bill.id}`);
        },
      });
    }
  };

  const error = isEdit ? updateBill.error : createBill.error;
  const isPending = isEdit ? updateBill.isPending : createBill.isPending;

  if (!loaded) return <LoadingSpinner className="py-12" />;

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{isEdit ? 'Edit Bill' : 'Enter Bill'}</h1>
        {!isEdit && <AiBannerForTask task="receipt_ocr" />}
      </div>

      {/* Locked-edit banner. Shown when editing a bill that already
          has payments or credits applied. Explains what can and
          cannot be changed so the user isn't surprised by the
          disabled fields or the total-lock validation. */}
      {isLocked && (
        <div className="max-w-5xl mb-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-blue-800">
                This bill has payments or credits applied
              </p>
              <p className="text-xs text-blue-700 mt-1">
                You can reallocate expense lines between accounts, change descriptions,
                split a line, or add new lines — but the <strong>total must stay the same</strong>
                {lockedTotal !== null && <> (<span className="font-mono">${editAmount(lockedTotal)}</span>)</>}.
                Vendor, bill date, and payment terms are locked. To change those, void the
                related payments first.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* OCR upload zone — only on new bills, not on edit, and only when
          bill OCR is actually available. When AI is disabled or no
          provider is configured, show an amber info banner instead so
          users know the feature exists but needs admin setup rather
          than seeing a control that errors out on click. */}
      {!isEdit && !aiStatusLoading && !billOcrAvailable && (
        <div className="max-w-5xl mb-6">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">AI bill scanning is not enabled</p>
              <p className="text-xs text-amber-700 mt-1">
                You can still enter bills manually below. To auto-fill from a vendor
                invoice PDF or image, ask an administrator to enable AI processing in
                Admin &gt; AI Processing.
              </p>
            </div>
          </div>
          {/* Errors from the create-bill-from-attachment flow still need a
              home when the OCR drop zone (its usual host) is hidden. */}
          {ocrError && (
            <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {ocrError}
            </div>
          )}
        </div>
      )}
      {!isEdit && billOcrAvailable && (
        <div className="max-w-5xl mb-6">
          <div
            onDragOver={(e) => { e.preventDefault(); setOcrDragging(true); }}
            onDragLeave={() => setOcrDragging(false)}
            onDrop={handleOcrDrop}
            onClick={() => ocrFileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
              ocrDragging ? 'border-primary-400 bg-primary-50' : 'border-gray-300 hover:border-gray-400 bg-white'
            }`}
          >
            <input
              ref={ocrFileInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleOcrFile(file);
                e.target.value = '';
              }}
            />
            {ocrPending ? (
              <div className="flex items-center justify-center gap-3 py-2">
                <LoadingSpinner />
                <span className="text-sm text-gray-600">Reading vendor invoice with AI...</span>
              </div>
            ) : (
              <>
                <Sparkles className="h-8 w-8 text-primary-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">
                  Drop a vendor invoice (PDF or image) to auto-fill this form
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  AI extracts vendor, dates, invoice number, and line items. You review and save.
                </p>
              </>
            )}
          </div>

          {ocrError && (
            <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {ocrError}
            </div>
          )}

          {ocrExtraction && ocrConfidenceBadge && (
            <div className="mt-2 p-3 bg-primary-50 border border-primary-200 rounded-lg text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary-600" />
                <span className="text-gray-700">
                  Pre-filled from vendor invoice
                  {ocrExtraction.contactId && ' — vendor matched'}
                  {!ocrExtraction.contactId && ocrExtraction.vendor && ` — vendor "${ocrExtraction.vendor}" not in your contacts (please pick or create)`}
                </span>
              </div>
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${ocrConfidenceBadge.cls}`}>
                {ocrConfidenceBadge.label}
              </span>
            </div>
          )}
          {/* Uploaded file list lives in the AttachmentPanel below
              the form — no need to duplicate it here. */}
        </div>
      )}

      <form ref={formRef} onSubmit={(e) => { void handleSubmit(e); }} onKeyDown={handleKeyDown} className="space-y-6 max-w-5xl">
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          {/* Vendor selector. ContactSelector doesn't accept a
              `disabled` prop directly, so we wrap it to visually
              and functionally lock it when the bill already has
              payments. The server enforces the same restriction
              regardless of what the client sends. */}
          <div className={isLocked ? 'pointer-events-none opacity-60' : ''}>
            <ContactSelector
              label="Vendor"
              value={contactId}
              onChange={setContactId}
              contactTypeFilter="vendor"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <DatePicker
              label="Bill Date"
              value={txnDate}
              onChange={(e) => setTxnDate(e.target.value)}
              required
              disabled={isLocked}
            />
            <DatePicker
              label="Due Date"
              value={dueDate}
              onChange={(e) => { setDueDate(e.target.value); setDueDateManual(true); }}
              disabled={isLocked}
            />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Payment Terms
                <FieldHelpIcon
                  fieldName="Payment Terms"
                  screenName="Enter Bill"
                  className="ml-1 align-middle"
                />
              </label>
              <select
                value={paymentTerms}
                onChange={(e) => { setPaymentTerms(e.target.value); setDueDateManual(false); }}
                disabled={isLocked}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50 disabled:text-gray-500"
              >
                {/* The engine's terms table, plus a saved bill's free-text
                    terms from before it (kept when sent back unchanged). */}
                {PAYMENT_TERMS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
                {!VALID_TERMS.has(paymentTerms) && paymentTerms !== 'custom' && (
                  <option value={paymentTerms}>{paymentTerms}</option>
                )}
              </select>
            </div>
          </div>
          {paymentTerms === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <NumericField
                label="Custom Days"
                integer
                min={0}
                value={customDays}
                onChange={(v) => { setCustomDays(v); setDueDateManual(false); }}
              />
              <Input
                label="Early-payment discount %"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value.trim())}
                placeholder="e.g. 2"
                inputMode="decimal"
                disabled={isLocked}
              />
              <NumericField
                label="Discount days"
                integer
                min={0}
                value={discountDays}
                onChange={(v) => setDiscountDays(v)}
              />
            </div>
          )}
          <Input
            label="Vendor Invoice #"
            value={vendorInvoiceNumber}
            onChange={(e) => setVendorInvoiceNumber(e.target.value)}
            onBlur={() => { void findDuplicate(); }}
            placeholder="The vendor's reference number"
          />
          {shownDuplicate && (
            <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
              <p>
                <span className="font-medium">Possible duplicate.</span>{' '}
                This vendor already has{' '}
                <a
                  href={`${import.meta.env.BASE_URL}bills/${shownDuplicate.transactionId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-medium"
                >
                  bill {shownDuplicate.txnNumber || '(no number)'}
                </a>{' '}
                with this vendor invoice number. Check it before you save.
              </p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded border-gray-300"
                  checked={saveAnyway}
                  onChange={(e) => setSaveAnyway(e.target.checked)}
                />
                Save anyway. This is a different bill.
              </label>
            </div>
          )}
        </div>

        <BillLinesTable lines={lines} onChange={setLines} lockedTotal={isLocked ? lockedTotal : null} />

        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <Input label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
          <Input label="Internal Notes" value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
        </div>

        {lineError && <p role="alert" className="text-sm text-red-600">{lineError}</p>}
        {error && (
          <div className="space-y-1">
            <p className="text-sm text-red-600">{error.message}</p>
            <ErrorHelpLink errorMessage={error.message} screenName="Enter Bill" />
          </div>
        )}
        {totalMismatch && (
          <div className="space-y-1">
            <p className="text-sm text-red-600">
              Line totals must sum to the original bill total before you can save. Adjust the
              amounts above so the difference is $0.00.
            </p>
            <ErrorHelpLink
              errorMessage="Line totals don't match the locked total on a paid bill"
              screenName="Enter Bill"
              contextNote="The bill is locked because it already has payments applied."
            />
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <ShortcutTooltip chord={saveChord}>
            <Button type="submit" loading={isPending && !andNew} disabled={totalMismatch}>
              {isEdit ? 'Save Changes' : 'Create Bill'}
            </Button>
          </ShortcutTooltip>
          {!isEdit && (
            <ShortcutTooltip chord={saveAndNewChord}>
              <Button
                type="button"
                variant="secondary"
                loading={isPending && andNew}
                onClick={() => { setAndNew(true); formRef.current?.requestSubmit(); }}
              >
                Save + New
              </Button>
            </ShortcutTooltip>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(isEdit ? `/bills/${editId}` : '/bills')}
          >
            Cancel
          </Button>
        </div>

        {/* Attachment panel — placed below the action buttons so it
            doesn't push Save / Cancel down the page when the user
            attaches several files. On a new bill we render against
            the session's draftId so uploads land under
            attachable_type='draft', then the create handler relinks
            them to the new bill via /bills/:id/attach-draft. On an
            existing bill we render against attachableType='bill'
            directly. The `key` makes the panel unmount/remount when
            the draftId changes (after "Save + New") so its query
            state resets cleanly. Files can be added via either this
            panel OR the OCR drop zone above — both write to the
            same draft id. */}
        {isEdit
          ? <AttachmentPanel attachableType="bill" attachableId={editId!} />
          : <AttachmentPanel key={draftId} attachableType="draft" attachableId={draftId} />
        }
      </form>
    </div>
  );
}
