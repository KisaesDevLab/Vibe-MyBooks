// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Import File (bank CSV): the user says how the file writes money out
// (negative by default, as most banks do); the preview marks each row In or
// Out, and the import sends moneyOut (engine bank-csv-sign-v1).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('../../api/hooks/useBanking', () => ({
  useImportBankFile: () => ({ mutate, isPending: false }),
}));
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange('acct-cash')}>pick Cash</button>
  ),
}));

const { BankImportModal, flowOf } = await import('./BankImportModal');

beforeEach(() => mutate.mockReset());

describe('flowOf', () => {
  it('reads a negative amount as money out when the file writes money out negative', () => {
    expect(flowOf('-15.00', 'negative')).toBe('Out');
    expect(flowOf('40.25', 'negative')).toBe('In');
    expect(flowOf('-15.00', 'positive')).toBe('In');
    expect(flowOf(' 40.25 ', 'positive')).toBe('Out');
    expect(flowOf('0', 'negative')).toBeNull();
    expect(flowOf('n/a', 'negative')).toBeNull();
  });

  it('reads the ways a bank writes an amount, as the engine does', () => {
    expect(flowOf('$15.00', 'negative')).toBe('In');
    expect(flowOf('-$1,234.50', 'negative')).toBe('Out');
    expect(flowOf('(12.50)', 'negative')).toBe('Out');
    expect(flowOf('12.50-', 'negative')).toBe('Out');
    // DR / CR name the direction themselves, whatever the sign choice.
    expect(flowOf('12.50 DR', 'negative')).toBe('Out');
    expect(flowOf('12.50 DR', 'positive')).toBe('Out');
    expect(flowOf('12.50 CR', 'positive')).toBe('In');
    expect(flowOf('0', 'negative')).toBeNull();
    expect(flowOf('', 'negative')).toBeNull();
  });
});

describe('BankImportModal money-out sign', () => {
  it('defaults to negative, previews In/Out, and sends the choice', async () => {
    renderRoute(<BankImportModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick Cash' }));
    const file = new File(['Date,Description,Amount\n2026-11-20,MONTHLY SERVICE FEE,-15.00\n2026-11-21,REFUND,40.25\n'], 'nov.csv', { type: 'text/csv' });
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    await waitFor(() => expect(screen.getAllByTestId('flow')).toHaveLength(2));

    expect(screen.getByRole('radio', { name: /Negative/ })).toBeChecked();
    expect(screen.getAllByTestId('flow').map((c) => c.textContent)).toEqual(['Out', 'In']);

    fireEvent.click(screen.getByRole('radio', { name: 'Positive' }));
    expect(screen.getAllByTestId('flow').map((c) => c.textContent)).toEqual(['In', 'Out']);

    fireEvent.click(screen.getByRole('radio', { name: /Negative/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'acct-cash', moneyOut: 'negative', mapping: { date: 0, description: 1, amount: 2 } }),
      expect.anything(),
    );
  });

  it('keeps a quoted field with a comma in one column', async () => {
    renderRoute(<BankImportModal onClose={() => {}} />);
    const file = new File(['Date,Description,Amount\r\n2026-11-20,"ACME, INC. PAYMENT","-1,234.50"\r\n'], 'nov.csv', { type: 'text/csv' });
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    await waitFor(() => expect(screen.getAllByTestId('flow')).toHaveLength(1));
    expect(screen.getByText('ACME, INC. PAYMENT')).toBeInTheDocument();
    expect(screen.getByText('-1,234.50')).toBeInTheDocument();
    expect(screen.getByTestId('flow').textContent).toBe('Out');
  });

  it('shows the server refusal in the window', async () => {
    mutate.mockImplementation((_input: unknown, opts?: { onError?: (e: Error) => void }) => opts?.onError?.(new Error('No valid rows found in CSV')));
    renderRoute(<BankImportModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick Cash' }));
    const file = new File(['Date,Description,Amount\nx,y,z\n'], 'bad.csv', { type: 'text/csv' });
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was imported. No valid rows found in CSV');
  });

  it('sends no sign for an OFX/QFX file', () => {
    renderRoute(<BankImportModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick Cash' }));
    const file = new File(['<OFX></OFX>'], 'nov.qfx');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(mutate.mock.calls[0]![0]).not.toHaveProperty('moneyOut');
  });
});
