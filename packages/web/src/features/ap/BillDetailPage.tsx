// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBill, useVoidBill } from '../../api/hooks/useAp';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { reconcileErrorMessage } from '../banking/reconcileErrors';
import { AttachmentPanel } from '../attachments/AttachmentPanel';
import { RelatedTransactionsCard } from '../transactions/RelatedTransactionsCard';
import { TransactionReportButton } from '../transactions/TransactionReportButton';
import { usePermissions } from '../../api/hooks/usePermissions';
import { findPaymentTerm } from '@kis-books/shared';

import { formatMoney } from '../../utils/money';
const STATUS_COLORS: Record<string, string> = {
  unpaid: 'bg-yellow-100 text-yellow-800',
  partial: 'bg-blue-100 text-blue-800',
  paid: 'bg-green-100 text-green-800',
  overdue: 'bg-red-100 text-red-800',
};

export function BillDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useBill(id || '');
  const voidBill = useVoidBill();
  const [showVoid, setShowVoid] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const { can } = usePermissions();
  const canTransactions = can('transactions');
  // View-only members can read the bill; the server refuses the rest.
  const canChangeBill = can('bills', 'update');
  const canPayBills = can('pay_bills', 'create');

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage message="Couldn't load this bill." onRetry={() => refetch()} />;
  const bill = data?.bill;
  if (!bill) return <p className="text-sm text-gray-500">Bill not found.</p>;

  const isVoid = bill.status === 'void';
  const status = bill.billStatus || 'unpaid';
  // A void bill keeps its old balance on the server; it owes nothing.
  const balanceDue = isVoid ? 0 : parseFloat(bill.balanceDue || '0');

  const expenseLines = (bill.lines || []).filter((l) => parseFloat(l.debit) > 0);

  const handleVoid = () => {
    if (!voidReason) return;
    voidBill.mutate({ id: id!, reason: voidReason }, {
      onSuccess: () => navigate('/bills'),
    });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Bill {bill.txnNumber}
            {/* A void bill shows only VOID: its old payment status means nothing. */}
            {isVoid ? (
              <span className="ml-3 inline-block px-2 py-0.5 text-xs rounded bg-gray-200 text-gray-700 align-middle">VOID</span>
            ) : (
              <span className={`ml-3 inline-block px-2 py-0.5 text-xs rounded align-middle ${STATUS_COLORS[status] || ''}`}>
                {status.toUpperCase()}
              </span>
            )}
          </h1>
        </div>
        <div className="flex gap-2">
          {canTransactions && <TransactionReportButton transactionId={bill.id} size="md" />}
          {!isVoid && canChangeBill && (
            <Button variant="secondary" onClick={() => navigate(`/bills/${id}/edit`)}>
              {status === 'unpaid' ? 'Edit' : 'Edit Lines'}
            </Button>
          )}
          {!isVoid && status === 'unpaid' && canChangeBill && (
            <Button variant="danger" onClick={() => { voidBill.reset(); setShowVoid(true); }}>Void</Button>
          )}
          {/* Nothing to pay on a void or fully paid bill. */}
          {!isVoid && status !== 'paid' && canPayBills && (
            <Button onClick={() => navigate('/pay-bills')}>Pay Bill</Button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-gray-500 text-xs uppercase">Vendor</div>
            <div className="font-medium">{bill.contactName || (bill.contactId ? '(see contact)' : '—')}</div>
          </div>
          <div>
            <div className="text-gray-500 text-xs uppercase">Bill Date</div>
            <div>{bill.txnDate}</div>
          </div>
          <div>
            <div className="text-gray-500 text-xs uppercase">Due Date</div>
            <div>{bill.dueDate || '—'}</div>
          </div>
          <div>
            <div className="text-gray-500 text-xs uppercase">Vendor Invoice #</div>
            <div>{bill.vendorInvoiceNumber || '—'}</div>
          </div>
          <div>
            <div className="text-gray-500 text-xs uppercase">Payment Terms</div>
            <div>{bill.paymentTerms ? (findPaymentTerm(bill.paymentTerms)?.label ?? bill.paymentTerms) : '—'}</div>
          </div>
          <div>
            <div className="text-gray-500 text-xs uppercase">Memo</div>
            <div>{bill.memo || '—'}</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Expense Lines</h2>
        <table className="min-w-full">
          <thead>
            <tr className="border-b">
              <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2">Account</th>
              <th className="text-left text-xs font-medium text-gray-500 uppercase pb-2">Description</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase pb-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {expenseLines.map((line) => (
              <tr key={line.id} className="border-b last:border-0">
                <td className="py-2 text-sm">{line.accountNumber} {line.accountName}</td>
                <td className="py-2 text-sm">{line.description || '—'}</td>
                <td className="py-2 text-sm text-right font-mono">{formatMoney(parseFloat(line.debit))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
        <div className="flex justify-end">
          <div className="w-72 space-y-1 text-sm">
            <div className="flex justify-between">
              <span>Total</span>
              <span className="font-mono">{formatMoney(parseFloat(bill.total || '0'))}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Amount Paid</span>
              <span className="font-mono">{formatMoney(parseFloat(bill.amountPaid || '0'))}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Credits Applied</span>
              <span className="font-mono">{formatMoney(parseFloat(bill.creditsApplied || '0'))}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t pt-2">
              <span>Balance Due</span>
              <span className="font-mono">{formatMoney(balanceDue)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* The payments and vendor credits applied to this bill. Served by the
          transactions API, so it follows that permission. */}
      {canTransactions && <RelatedTransactionsCard transactionId={bill.id} />}

      {/* Attachments — vendor invoices, supporting docs, etc.
          Uses attachableType="bill" so the same panel that the
          Enter Bill page uses in edit mode shows the same files.
          The bill OCR upload zone on EnterBillPage stores files
          under this same key after the bill is saved. */}
      <div className="mt-4">
        <AttachmentPanel attachableType="bill" attachableId={bill.id} />
      </div>

      {showVoid && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="font-bold mb-3">Void Bill</h3>
            <p className="text-sm text-gray-600 mb-3">
              Voiding a bill will reverse its journal entries. This action cannot be undone.
            </p>
            <textarea
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Reason for voiding"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm mb-3"
              rows={3}
            />
            {/* A refusal (closed period, payments applied, ...) is said here;
                the box stays open. Same wording as the transaction page. */}
            {voidBill.isError && (
              <p role="alert" className="text-sm text-red-600 mb-3">
                {reconcileErrorMessage(voidBill.error, 'The bill could not be voided. Nothing was changed.')}
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="danger" onClick={handleVoid} loading={voidBill.isPending} disabled={!voidReason}>
                Void Bill
              </Button>
              <Button variant="secondary" onClick={() => { setShowVoid(false); voidBill.reset(); }}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
