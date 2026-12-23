// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Send Invoice really emails: the window posts the address, subject, message
// and the PDF to the email route (never the old status-only /send), and a
// "mail not set up" refusal keeps the window open with a clear message.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import type { Transaction } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';
import { invoicesMocks, companyMocks, passthroughMutation } from '../../test-mocks';
import { ApiError } from '../../api/client';

const state = vi.hoisted(() => ({
  mutate: vi.fn(),
  error: null as unknown,
}));

vi.mock('../../api/hooks/useInvoices', () => ({
  ...invoicesMocks(),
  useEmailInvoice: () => ({ ...passthroughMutation(), mutate: state.mutate, error: state.error, isError: !!state.error }),
}));
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('./invoicePdf', async (orig) => ({
  ...(await orig<typeof import('./invoicePdf')>()),
  invoicePdfBase64: vi.fn(() => Promise.resolve('JVBERi0xLjQ=')),
}));

import { SendInvoiceModal, splitAddresses, defaultInvoiceSubject } from './SendInvoiceModal';
import { invoicePdfFileName } from './invoicePdf';

const invoice = {
  id: 'inv-1', txnNumber: '1042', total: '50.0000', balanceDue: '50.0000', dueDate: '2026-12-31', invoiceStatus: 'draft',
} as Transaction;

beforeEach(() => {
  state.mutate.mockReset();
  state.error = null;
});

describe('SendInvoiceModal', () => {
  it('starts with the customer address, the default subject and a message', () => {
    renderRoute(<SendInvoiceModal invoice={invoice} customerEmail="pat@example.com" customerName="Pat" onClose={vi.fn()} />);
    expect((screen.getByLabelText('To Email') as HTMLInputElement).value).toBe('pat@example.com');
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Invoice 1042 from Test Co');
    const message = (screen.getByLabelText('Message') as HTMLTextAreaElement).value;
    expect(message).toMatch(/Hello Pat,/);
    expect(message).toMatch(/Invoice 1042 for \$50\.00/);
  });

  it('sends the addresses, subject, message and the PDF to the email route', async () => {
    const onClose = vi.fn();
    renderRoute(<SendInvoiceModal invoice={invoice} customerEmail="pat@example.com" onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('To Email'), { target: { value: 'pat@example.com, books@example.com' } });
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Your invoice' } });
    fireEvent.click(screen.getByRole('button', { name: /send invoice/i }));
    await waitFor(() => expect(state.mutate).toHaveBeenCalledTimes(1));
    const sent = state.mutate.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent).toMatchObject({
      id: 'inv-1',
      to: ['pat@example.com', 'books@example.com'],
      subject: 'Your invoice',
      pdfFileName: 'Invoice-1042.pdf',
      pdfBase64: 'JVBERi0xLjQ=',
    });
    expect(String(sent['body'])).toMatch(/Invoice 1042/);
    expect(String(sent['idempotencyKey'])).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    // The window closes only when the send succeeds.
    expect(onClose).not.toHaveBeenCalled();
    (state.mutate.mock.calls[0]![1] as { onSuccess: () => void }).onSuccess();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('refuses an address that is not an email address and sends nothing', async () => {
    renderRoute(<SendInvoiceModal invoice={invoice} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('To Email'), { target: { value: 'not an address' } });
    fireEvent.click(screen.getByRole('button', { name: /send invoice/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email address/i);
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it('mail not set up: says so, links to Settings > Email, and stays open', () => {
    state.error = new ApiError('Email is not set up for this company.', 'SMTP_NOT_CONFIGURED', undefined, 400);
    const onClose = vi.fn();
    renderRoute(<SendInvoiceModal invoice={invoice} customerEmail="pat@example.com" onClose={onClose} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Email is not set up, so the invoice was not sent/);
    expect(screen.getByRole('link', { name: /settings > email/i })).toHaveAttribute('href', '/settings/email');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('another refusal shows the server message', () => {
    state.error = new ApiError('The mail server refused the login.', 'SMTP_SEND_FAILED', { reason: 'auth' }, 400);
    renderRoute(<SendInvoiceModal invoice={invoice} customerEmail="pat@example.com" onClose={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The invoice was not sent. The mail server refused the login.');
  });
});

describe('send invoice helpers', () => {
  it('splits addresses on commas and semicolons', () => {
    expect(splitAddresses(' a@x.com, b@y.com ;c@z.com,, ')).toEqual(['a@x.com', 'b@y.com', 'c@z.com']);
  });
  it('builds the default subject', () => {
    expect(defaultInvoiceSubject('1042', 'Acme LLC')).toBe('Invoice 1042 from Acme LLC');
  });
  it('makes a file name the server accepts', () => {
    expect(invoicePdfFileName('INV/2026:7')).toBe('Invoice-INV-2026-7.pdf');
    expect(invoicePdfFileName(null)).toBe('Invoice.pdf');
    expect(invoicePdfFileName('1042')).toMatch(/^[A-Za-z0-9][A-Za-z0-9 ._()#-]{0,115}\.pdf$/);
  });
});
