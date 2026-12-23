// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The invoice PDF as the server renders it (GET /invoices/:id/pdf), for the
// PDF button and for the copy attached to an invoice email.

/** Fetches the invoice PDF with the signed-in user's token. */
export async function fetchInvoicePdf(invoiceId: string): Promise<Blob> {
  const token = localStorage.getItem('accessToken');
  const res = await fetch(`${import.meta.env.BASE_URL}api/v1/invoices/${invoiceId}/pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to generate PDF');
  return res.blob();
}

/** A blob as plain base64 (no "data:...;base64," prefix). */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the PDF'));
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * The attachment name for an invoice email: "Invoice-1042.pdf". The server
 * accepts letters, digits, space . _ - ( ) # only, so anything else in the
 * invoice number becomes "-".
 */
export function invoicePdfFileName(invoiceNumber: string | null | undefined): string {
  const safe = (invoiceNumber ?? '').trim().replace(/[^A-Za-z0-9 ._()#-]/g, '-').slice(0, 80);
  return safe ? `Invoice-${safe}.pdf` : 'Invoice.pdf';
}

/** The invoice PDF as base64, ready to attach. */
export async function invoicePdfBase64(invoiceId: string): Promise<string> {
  return blobToBase64(await fetchInvoicePdf(invoiceId));
}
