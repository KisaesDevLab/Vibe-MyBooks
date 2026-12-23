// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useInvoice, useVoidInvoice, useDuplicateInvoice } from '../../api/hooks/useInvoices';
import { useContact } from '../../api/hooks/useContacts';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { RecordPaymentModal } from './RecordPaymentModal';
import { SendInvoiceModal } from './SendInvoiceModal';
import { fetchInvoicePdf } from './invoicePdf';
import { Send, DollarSign, Download, Copy, Ban, CheckCircle, Pencil } from 'lucide-react';
import { AttachmentPanel } from '../attachments/AttachmentPanel';
import { ShareLinkButton } from './ShareLinkButton';
import { RelatedTransactionsCard } from '../transactions/RelatedTransactionsCard';
import { TransactionReportButton } from '../transactions/TransactionReportButton';
import { usePermissions } from '../../api/hooks/usePermissions';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { isNonZeroAmount, voidInvoiceErrorMessage } from './voidInvoiceError';
import { findPaymentTerm } from '@kis-books/shared';
import { useToast } from '../../components/ui/Toaster';

import { formatMoney } from '../../utils/money';
const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  sent: 'bg-blue-100 text-blue-700',
  partial: 'bg-yellow-100 text-yellow-700',
  paid: 'bg-green-100 text-green-700',
  void: 'bg-red-100 text-red-700',
};

const statusSteps = ['draft', 'sent', 'partial', 'paid'];

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useInvoice(id!);
  const canTransactions = usePermissions().can('transactions');
  // Build-plan Phase 8 — fetch the full contact record so the customer
  // panel can render name, email, phone, and billing address. The
  // invoice payload only carries contactId; the contacts endpoint is
  // the authoritative source for the rest. `enabled` guards against
  // firing before the invoice resolves.
  const contactId = data?.invoice?.contactId ?? '';
  const { data: contactData } = useContact(contactId);
  const voidInvoice = useVoidInvoice();
  const duplicateInvoice = useDuplicateInvoice();

  const queryClient = useQueryClient();
  const toast = useToast();
  const [showPayment, setShowPayment] = useState(false);
  const [showSend, setShowSend] = useState(false);
  const [showVoid, setShowVoid] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const markAsSent = useMutation({
    mutationFn: () => apiClient(`/invoices/${id}/mark-sent`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices', id] });
      refetch();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not mark the invoice as sent.'),
  });

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError || !data) return <ErrorMessage onRetry={() => refetch()} />;

  const inv = data.invoice;
  const lines = inv.lines || [];
  const revenueLines = lines.filter((l) => parseFloat(l.credit) > 0);
  const currentStep = statusSteps.indexOf(inv.invoiceStatus || 'draft');
  // Payments applied block a void (409 INVOICE_HAS_PAYMENTS). The engine
  // also counts a refund applied to the invoice, which amountPaid may not
  // show; that case still gets the explained error from the server.
  const hasPayments = isNonZeroAmount(inv.amountPaid);
  const closeVoid = () => { setShowVoid(false); voidInvoice.reset(); };

  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    setPdfError('');
    try {
      const blob = await fetchInvoicePdf(inv.id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `invoice-${inv.txnNumber || inv.id.slice(0, 8)}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF download failed');
    }
    setPdfLoading(false);
  };

  return (
    <div>
      {pdfError && (
        <div role="alert" className="mb-3 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          <span>{pdfError}</span>
          <button onClick={() => setPdfError('')} className="text-xs underline text-red-600 hover:text-red-800">Dismiss</button>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoice {inv.txnNumber ? `#${inv.txnNumber}` : ''}</h1>
          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium mt-1 ${statusColors[inv.invoiceStatus || 'draft'] || ''}`}>
            {inv.invoiceStatus || 'draft'}
          </span>
        </div>
        <div className="flex gap-2">
          {inv.invoiceStatus !== 'void' && inv.invoiceStatus !== 'paid' && (
            <>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/invoices/${inv.id}/edit`)}>
                <Pencil className="h-4 w-4 mr-1" /> Edit
              </Button>
              {inv.invoiceStatus === 'draft' && (
                <Button variant="secondary" size="sm" onClick={() => markAsSent.mutate()} loading={markAsSent.isPending}>
                  <CheckCircle className="h-4 w-4 mr-1" /> Mark as Sent
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setShowSend(true)}>
                <Send className="h-4 w-4 mr-1" /> Send
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowPayment(true)}>
                <DollarSign className="h-4 w-4 mr-1" /> Record Payment
              </Button>
            </>
          )}
          <ShareLinkButton
            invoiceId={inv.id}
            invoiceNumber={inv.txnNumber || undefined}
            total={inv.total || undefined}
            contactPhone={inv.contactPhone ?? undefined}
          />
          <Button variant="secondary" size="sm" onClick={handleDownloadPdf} loading={pdfLoading}>
            <Download className="h-4 w-4 mr-1" /> PDF
          </Button>
          {canTransactions && <TransactionReportButton transactionId={inv.id} />}
          <Button variant="secondary" size="sm" loading={duplicateInvoice.isPending} onClick={() => duplicateInvoice.mutate(inv.id, {
            // Open the copy, so its new number and due date can be checked.
            onSuccess: (res) => {
              toast.success('Invoice duplicated. This is the copy.');
              navigate(res?.invoice?.id ? `/invoices/${res.invoice.id}` : '/invoices');
            },
            onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not duplicate the invoice.'),
          })}>
            <Copy className="h-4 w-4 mr-1" /> Duplicate
          </Button>
          {inv.invoiceStatus !== 'void' && (
            <Button variant="danger" size="sm" onClick={() => setShowVoid(true)}>
              <Ban className="h-4 w-4 mr-1" /> Void
            </Button>
          )}
        </div>
      </div>

      {/* Timeline */}
      <div className="flex items-center gap-2 mb-6">
        {statusSteps.map((step, i) => (
          <div key={step} className="flex items-center gap-2">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
              i <= currentStep ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-500'
            }`}>{i + 1}</div>
            <span className={`text-xs capitalize ${i <= currentStep ? 'text-primary-600 font-medium' : 'text-gray-400'}`}>{step}</span>
            {i < statusSteps.length - 1 && <div className={`w-8 h-0.5 ${i < currentStep ? 'bg-primary-600' : 'bg-gray-200'}`} />}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Invoice Preview */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <div className="flex justify-between mb-6">
            <div>
              <p className="text-sm text-gray-500">Date: {inv.txnDate}</p>
              {inv.dueDate && <p className="text-sm text-gray-500">Due: {inv.dueDate}</p>}
              {inv.paymentTerms && <p className="text-sm text-gray-500">Terms: {findPaymentTerm(inv.paymentTerms)?.label ?? inv.paymentTerms.replace(/_/g, ' ')}</p>}
            </div>
          </div>

          <div className="overflow-x-auto">
          <table className="min-w-full text-sm mb-6">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Description</th>
                <th className="text-center py-2">Qty</th>
                <th className="text-right py-2">Rate</th>
                <th className="text-right py-2">Amount</th>
              </tr>
            </thead>
            <tbody>
              {revenueLines.map((line) => (
                <tr key={line.id} className="border-b border-gray-100">
                  <td className="py-2">{line.description || '—'}</td>
                  <td className="py-2 text-center">{line.quantity || '1'}</td>
                  <td className="py-2 text-right font-mono">{formatMoney(parseFloat(line.unitPrice || '0'))}</td>
                  <td className="py-2 text-right font-mono">{formatMoney(parseFloat(line.credit))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatMoney(parseFloat(inv.subtotal || '0'))}</span></div>
              {parseFloat(inv.taxAmount || '0') > 0 && (
                <div className="flex justify-between"><span>Tax</span><span className="font-mono">{formatMoney(parseFloat(inv.taxAmount || '0'))}</span></div>
              )}
              <div className="flex justify-between font-bold border-t pt-1"><span>Total</span><span className="font-mono">{formatMoney(parseFloat(inv.total || '0'))}</span></div>
              {parseFloat(inv.amountPaid || '0') > 0 && (
                <>
                  <div className="flex justify-between text-green-600"><span>Paid</span><span className="font-mono">-{formatMoney(parseFloat(inv.amountPaid || '0'))}</span></div>
                  <div className="flex justify-between font-bold"><span>Balance Due</span><span className="font-mono">{formatMoney(parseFloat(inv.balanceDue || '0'))}</span></div>
                </>
              )}
            </div>
          </div>

          {inv.memo && (
            <div className="mt-6 p-3 bg-gray-50 rounded-lg text-sm">
              <strong>Notes:</strong> {inv.memo}
            </div>
          )}
        </div>

        {/* Sidebar Info */}
        <div className="space-y-4">
          {contactData?.contact && (
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
              <h2 className="text-sm font-medium text-gray-700 mb-3">Customer</h2>
              <div className="space-y-1 text-sm">
                <div className="font-medium text-gray-900">{contactData.contact.displayName}</div>
                {contactData.contact.companyName && contactData.contact.companyName !== contactData.contact.displayName && (
                  <div className="text-gray-500">{contactData.contact.companyName}</div>
                )}
                <div className="text-gray-600">{contactData.contact.email || '—'}</div>
                <div className="text-gray-600">{contactData.contact.phone || '—'}</div>
                {(contactData.contact.billingLine1 || contactData.contact.billingCity) ? (
                  <div className="pt-2 text-gray-600 border-t border-gray-100 mt-2">
                    {contactData.contact.billingLine1 && <div>{contactData.contact.billingLine1}</div>}
                    {contactData.contact.billingLine2 && <div>{contactData.contact.billingLine2}</div>}
                    {(contactData.contact.billingCity || contactData.contact.billingState || contactData.contact.billingZip) && (
                      <div>
                        {contactData.contact.billingCity}
                        {contactData.contact.billingCity && contactData.contact.billingState && ', '}
                        {contactData.contact.billingState} {contactData.contact.billingZip}
                      </div>
                    )}
                    {contactData.contact.billingCountry && contactData.contact.billingCountry !== 'US' && (
                      <div>{contactData.contact.billingCountry}</div>
                    )}
                  </div>
                ) : (
                  <div className="pt-2 text-gray-400 border-t border-gray-100 mt-2">No billing address on file</div>
                )}
              </div>
            </div>
          )}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
            <h2 className="text-sm font-medium text-gray-700 mb-3">Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Total</span><span className="font-mono font-medium">{formatMoney(parseFloat(inv.total || '0'))}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Paid</span><span className="font-mono">{formatMoney(parseFloat(inv.amountPaid || '0'))}</span></div>
              <div className="flex justify-between font-medium border-t pt-1"><span>Balance Due</span><span className="font-mono">{formatMoney(parseFloat(inv.balanceDue || '0'))}</span></div>
            </div>
          </div>
          <AttachmentPanel attachableType="invoice" attachableId={inv.id} />
        </div>
      </div>

      {/* The payments and credits applied to this invoice. Served by the
          transactions API, so it follows that permission. */}
      {canTransactions && (
        <div id="related-transactions">
          <RelatedTransactionsCard transactionId={inv.id} />
        </div>
      )}

      {/* Modals */}
      {showPayment && <RecordPaymentModal invoice={inv} onClose={() => { setShowPayment(false); refetch(); }} />}
      {showSend && (
        <SendInvoiceModal
          invoice={inv}
          customerEmail={contactData?.contact?.email || undefined}
          customerName={contactData?.contact?.displayName || undefined}
          onClose={() => { setShowSend(false); refetch(); }}
        />
      )}

      {showVoid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Void Invoice</h2>
            {hasPayments ? (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {`This invoice has payments applied, so it can't be voided yet. Void the payments first ${
                  canTransactions ? '(listed under Related Transactions on this page)' : '(ask someone with access to transactions)'
                }, then void the invoice.`}
              </p>
            ) : (
              <textarea value={voidReason} onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason..." className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={3} />
            )}
            {voidInvoice.isError && (
              <p role="alert" className="text-sm text-red-600">{voidInvoiceErrorMessage(voidInvoice.error)}</p>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={closeVoid}>{hasPayments ? 'Close' : 'Cancel'}</Button>
              {hasPayments ? (
                canTransactions && (
                  <Button variant="primary" onClick={() => {
                    closeVoid();
                    document.getElementById('related-transactions')?.scrollIntoView({ behavior: 'smooth' });
                  }}>Show payments</Button>
                )
              ) : (
                <Button variant="danger" disabled={!voidReason.trim()} loading={voidInvoice.isPending}
                  onClick={() => voidInvoice.mutate({ id: inv.id, reason: voidReason }, { onSuccess: () => { setShowVoid(false); refetch(); } })}>Void</Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
