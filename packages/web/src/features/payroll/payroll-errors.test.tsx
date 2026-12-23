// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// A refusal from the server is shown where the user is looking: the
// Validate step has an error card with Try again (it used to go blank), and
// the Reverse box and the column mapping say why nothing happened.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { payrollImportMocks } from '../../test-mocks';

const { validateAsync, reverseAsync, applyAsync, state } = vi.hoisted(() => ({
  validateAsync: vi.fn(),
  reverseAsync: vi.fn(),
  applyAsync: vi.fn(),
  state: { validateError: null as Error | null },
}));

const session = { id: 's1', tenantId: 't1', companyId: null, importMode: 'employee_level', templateId: null, originalFilename: 'june.csv',
  filePath: '/x', fileHash: 'h', companionFilename: null, companionFilePath: null, payPeriodStart: '2026-06-01', payPeriodEnd: '2026-06-15',
  checkDate: null, status: 'posted', rowCount: 12, errorCount: 0, jeCount: 1, journalEntryId: null, journalEntryIds: null,
  columnMapSnapshot: null, metadata: null, createdAt: '2026-06-20T00:00:00.000Z', updatedAt: '2026-06-20T00:00:00.000Z' };

vi.mock('../../api/hooks/usePayrollImport', () => ({
  ...payrollImportMocks(),
  usePayrollSessions: () => ({ data: { data: [session], total: 1 }, isLoading: false }),
  useValidateSession: () => ({
    mutateAsync: validateAsync, isPending: false, isError: !!state.validateError, error: state.validateError,
  }),
  useReversePayroll: () => ({ mutateAsync: reverseAsync, isPending: false }),
  useApplyMapping: () => ({ mutateAsync: applyAsync, isPending: false }),
}));

import { ValidationResults } from './ValidationResults';
import { PayrollHistoryPage } from './PayrollHistoryPage';
import { ColumnMapper } from './ColumnMapper';

beforeEach(() => {
  validateAsync.mockReset();
  reverseAsync.mockReset();
  applyAsync.mockReset();
  state.validateError = null;
  sessionStorage.clear();
});

describe('payroll import: server refusals are shown', () => {
  it('Validate shows an error card with Try again when the request fails', async () => {
    state.validateError = new Error('Session not found');
    validateAsync.mockRejectedValue(state.validateError);
    const onBack = vi.fn();
    renderRoute(<ValidationResults sessionId="s1" importMode="employee_level" onComplete={() => {}} onBack={onBack} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Session not found');
    expect(validateAsync).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(validateAsync).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Back to mapping' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('Reverse keeps the box open and shows why it was refused', async () => {
    reverseAsync.mockRejectedValue(new Error('The period is closed.'));
    renderRoute(<PayrollHistoryPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Reverse' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Mistaken upload' } });
    const dialog = screen.getByRole('dialog');
    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Reverse')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('The period is closed.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Column mapping shows a refusal and does not move on; the row boxes are gone', async () => {
    applyAsync.mockRejectedValue(new Error('Mapping refused'));
    const onComplete = vi.fn();
    renderRoute(<ColumnMapper sessionId="s1" headers={['Employee Name', 'Check Date', 'Gross Pay', 'Net Pay']} sampleRows={[]} onComplete={onComplete} />);
    expect(screen.queryByText('Header Row')).toBeNull();
    expect(screen.queryByText('Data Start Row')).toBeNull();
    const apply = screen.getByRole('button', { name: /Apply Mapping/ });
    expect(apply).not.toBeDisabled();
    fireEvent.click(apply);
    expect(await screen.findByRole('alert')).toHaveTextContent('Mapping refused');
    await waitFor(() => expect(onComplete).not.toHaveBeenCalled());
    expect(applyAsync.mock.calls[0]![0].config).toMatchObject({ header_row: 0, data_start_row: 1 });
  });
});
