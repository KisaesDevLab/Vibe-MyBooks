// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Import File (OFX): when the file reuses a bank transaction id, the engine
// imports every line and returns a warning sentence; the dialog shows it.

import { describe, it, expect, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const { mutate, info } = vi.hoisted(() => ({ mutate: vi.fn(), info: vi.fn() }));
vi.mock('../../api/hooks/useBanking', () => ({
  useImportBankFile: () => ({ mutate, isPending: false }),
}));
vi.mock('../../components/ui/Toaster', async (orig) => ({
  ...(await orig<typeof import('../../components/ui/Toaster')>()),
  useToast: () => ({ info, success: vi.fn(), error: vi.fn() }),
}));
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange }: { onChange: (v: string) => void }) => (
    <button type="button" onClick={() => onChange('acct-cash')}>pick Cash</button>
  ),
}));

const { BankImportModal } = await import('./BankImportModal');

describe('BankImportModal repeated bank ids', () => {
  it('shows the engine warning after an import', () => {
    mutate.mockImplementation((_input: unknown, opts: { onSuccess: (d: unknown) => void }) => opts.onSuccess({
      imported: 4, items: [], repeatedFitids: ['0'],
      warning: 'One bank transaction id was used by more than one line in this file (0). All lines were imported; check them for a line the bank listed twice.',
    }));
    renderRoute(<BankImportModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick Cash' }));
    const file = new File(['OFXHEADER:100'], 'nov.ofx');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(info).toHaveBeenCalledWith(expect.stringContaining('All lines were imported'));
  });

  it('says nothing extra when there is no warning', () => {
    info.mockReset();
    mutate.mockImplementation((_input: unknown, opts: { onSuccess: (d: unknown) => void }) => opts.onSuccess({ imported: 2, items: [], repeatedFitids: [] }));
    renderRoute(<BankImportModal onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick Cash' }));
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.ofx')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(info).not.toHaveBeenCalled();
  });
});
