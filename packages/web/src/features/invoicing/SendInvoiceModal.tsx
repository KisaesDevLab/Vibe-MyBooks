// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Transaction } from '@kis-books/shared';
import { useEmailInvoice } from '../../api/hooks/useInvoices';
import { useCompany } from '../../api/hooks/useCompany';
import { isApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { X } from 'lucide-react';
import { invoicePdfBase64, invoicePdfFileName } from './invoicePdf';
import { formatDateOnly } from '../../utils/date';
import { newIdempotencyKey } from '../../utils/idempotencyKey';

import { formatMoney } from '../../utils/money';
interface SendInvoiceModalProps {
  invoice: Transaction;
  customerEmail?: string;
  customerName?: string;
  onClose: () => void;
}

/** "a@x.com, b@y.com; c@z.com" as a list of trimmed addresses. */
export function splitAddresses(text: string): string[] {
  return text.split(/[,;]/).map((a) => a.trim()).filter((a) => a !== '');
}

const ADDRESS_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function defaultInvoiceSubject(invoiceNumber: string, companyName: string): string {
  return `Invoice ${invoiceNumber} from ${companyName}`.trim();
}

export function defaultInvoiceMessage(o: { customerName?: string; invoiceNumber: string; amount: string; dueDate?: string | null; companyName: string }): string {
  const due = o.dueDate ? `, due ${formatDateOnly(o.dueDate)}` : '';
  return [
    o.customerName ? `Hello ${o.customerName},` : 'Hello,',
    '',
    `Invoice ${o.invoiceNumber} for ${o.amount}${due} is attached.`,
    '',
    'Thank you,',
    o.companyName,
  ].join('\n').trim();
}

export function SendInvoiceModal({ invoice, customerEmail, customerName, onClose }: SendInvoiceModalProps) {
  const { data: companyData } = useCompany();
  const companyName = companyData?.company?.businessName ?? '';
  const invoiceNumber = invoice.txnNumber || invoice.id.slice(0, 8);
  const amount = formatMoney(parseFloat(invoice.balanceDue || invoice.total || '0'));

  // The defaults are filled in until the user types in the box, so a company
  // name that loads a moment after the window opens still lands in them.
  const [email, setEmail] = useState(customerEmail || '');
  const [subjectEdit, setSubjectEdit] = useState<string | null>(null);
  const [messageEdit, setMessageEdit] = useState<string | null>(null);
  const subject = subjectEdit ?? defaultInvoiceSubject(invoiceNumber, companyName);
  const message = messageEdit ?? defaultInvoiceMessage({ customerName, invoiceNumber, amount, dueDate: invoice.dueDate, companyName });

  const emailInvoice = useEmailInvoice();
  const [preparing, setPreparing] = useState(false);
  const [localError, setLocalError] = useState('');
  // The PDF is fetched once per open window. busy guards a double click
  // while the PDF is still loading (before the mutation is pending).
  const pdfRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    const to = splitAddresses(email);
    if (to.length === 0 || to.some((a) => !ADDRESS_RE.test(a))) {
      setLocalError('Enter a valid email address. Separate several addresses with commas.');
      return;
    }
    busyRef.current = true;
    setLocalError('');
    emailInvoice.reset();
    setPreparing(true);
    try {
      if (pdfRef.current === null) pdfRef.current = await invoicePdfBase64(invoice.id);
    } catch {
      busyRef.current = false;
      setPreparing(false);
      setLocalError('The invoice PDF could not be made, so nothing was sent. Try again.');
      return;
    }
    setPreparing(false);
    emailInvoice.mutate({
      id: invoice.id,
      to,
      subject: subject.trim(),
      body: message,
      pdfFileName: invoicePdfFileName(invoice.txnNumber),
      pdfBase64: pdfRef.current,
      // A new key for each attempt: a failed attempt wrote nothing, and the
      // next one may carry a changed message.
      idempotencyKey: newIdempotencyKey(),
    }, {
      onSuccess: onClose,
      onSettled: () => { busyRef.current = false; },
    });
  };

  const error = emailInvoice.error;
  const notSetUp = isApiError(error) && error.code === 'SMTP_NOT_CONFIGURED';
  const sending = preparing || emailInvoice.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4" role="dialog" aria-modal="true" aria-labelledby="send-invoice-title">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 id="send-invoice-title" className="text-lg font-semibold">Send Invoice</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          <div>
            <Input label="To Email" value={email} onChange={(e) => setEmail(e.target.value)} type="text" inputMode="email"
              autoComplete="email" placeholder="name@example.com" required />
            <p className="mt-1 text-xs text-gray-500">Separate several addresses with commas.</p>
          </div>

          <Input label="Subject" value={subject} onChange={(e) => setSubjectEdit(e.target.value)} maxLength={500} />

          <div className="space-y-1">
            <label htmlFor="send-invoice-message" className="block text-sm font-medium text-gray-700">Message</label>
            <textarea id="send-invoice-message" value={message} onChange={(e) => setMessageEdit(e.target.value)} rows={6}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" />
          </div>

          <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm">
            <p>Invoice {invoiceNumber} for {formatMoney(parseFloat(invoice.total || '0'))}</p>
            <p className="text-gray-500 mt-1">PDF will be attached to the email.</p>
          </div>

          {localError && <p role="alert" className="text-sm text-red-600">{localError}</p>}
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {notSetUp ? (
                <>
                  <p>Email is not set up, so the invoice was not sent and its status has not changed.</p>
                  <p className="mt-1">
                    Enter your mail server in <Link to="/settings/email" className="underline font-medium">Settings &gt; Email</Link>, then send again.
                  </p>
                </>
              ) : (
                <p>The invoice was not sent. {error.message}</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={sending} disabled={sending}>Send Invoice</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
