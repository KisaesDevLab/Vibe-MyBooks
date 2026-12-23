// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Undo a committed import: the button is for owners and accountants only,
// asks first, calls the batch undo, and says why when the server refuses.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const state = vi.hoisted(() => ({
  role: 'owner' as string,
  batchId: 'batch-1' as string | null,
  batch: { batch: { id: 'batch-1', status: 'committed' }, progress: null } as unknown,
  undoMutate: vi.fn(),
  undoError: null as unknown,
}));

vi.mock('../../api/hooks/useImports', () => {
  class ImportApiError extends Error {
    constructor(public status: number, message: string, public code?: string, public details?: Record<string, unknown>) {
      super(message);
    }
  }
  return {
    ImportApiError,
    useUploadImport: () => ({ mutate: vi.fn(), isPending: false, error: null }),
    useImportSession: () => ({
      data: {
        session: {
          id: 'sess-1', tenantId: 't', companyId: 'c', kind: 'contacts', sourceSystem: 'generic', status: 'committed',
          originalFilename: 'customers.csv', fileHash: 'x', rowCount: 3, errorCount: 0, reportDate: null, options: null,
          commitResult: { created: 3 }, createdBy: null, createdAt: new Date().toISOString(), batchId: state.batchId,
        },
        preview: { sampleRows: [] },
        validationErrors: [],
      },
      isLoading: false, error: null, refetch: vi.fn(),
    }),
    useImportSessions: () => ({ data: { sessions: [], total: 0 }, isLoading: false }),
    useCommitImport: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, error: null }),
    useDeleteImport: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
    useImportBatch: (id: string | null, opts: { enabled?: boolean } = {}) => ({ data: id && opts.enabled !== false ? state.batch : undefined }),
    useUndoImportBatch: () => ({ mutate: state.undoMutate, isPending: false, error: state.undoError }),
    invalidateImportedData: vi.fn(),
    downloadSampleTemplate: vi.fn(),
  };
});
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: 'u', role: state.role, isSuperAdmin: false } } }),
}));

import { BulkImportPage, describeUndoError } from './BulkImportPage';
import { ImportApiError } from '../../api/hooks/useImports';

const open = () => renderRoute(<BulkImportPage />, { route: '/imports/sess-1', path: '/imports/:sessionId' });

beforeEach(() => {
  state.role = 'owner';
  state.batchId = 'batch-1';
  state.batch = { batch: { id: 'batch-1', status: 'committed' }, progress: null };
  state.undoMutate.mockReset();
  state.undoError = null;
});

describe('Undo import', () => {
  it('asks first, says the removal is permanent, then calls the batch undo', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Undo import' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/permanently removes every entry, contact, item, tag and account/);
    expect(dialog).toHaveTextContent(/cannot be reversed/);
    expect(state.undoMutate).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo import' }));
    expect(state.undoMutate).toHaveBeenCalledWith({ batchId: 'batch-1' });
  });

  it('cancel does nothing', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Undo import' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));
    expect(state.undoMutate).not.toHaveBeenCalled();
  });

  it('is shown to an accountant, and hidden from a bookkeeper', () => {
    state.role = 'accountant';
    const first = open();
    expect(screen.getByRole('button', { name: 'Undo import' })).toBeInTheDocument();
    first.unmount();
    state.role = 'bookkeeper';
    open();
    expect(screen.queryByRole('button', { name: 'Undo import' })).not.toBeInTheDocument();
  });

  it('is hidden when the import has no batch', () => {
    state.batchId = null;
    open();
    expect(screen.queryByRole('button', { name: 'Undo import' })).not.toBeInTheDocument();
  });

  it('shows progress while undoing and the result when done', () => {
    state.batch = { batch: { id: 'batch-1', status: 'undoing' }, progress: { step: 'delete', done: 2, total: 5 } };
    const first = open();
    expect(screen.getByText(/Undoing the import \(2 of 5\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo import' })).not.toBeInTheDocument();
    first.unmount();
    state.batch = { batch: { id: 'batch-1', status: 'undone' }, progress: null };
    open();
    expect(screen.getByText(/Import undone/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo import' })).not.toBeInTheDocument();
  });

  it('says why a blocked undo was refused', () => {
    state.undoError = new ImportApiError(409, 'blocked', 'IMPORT_UNDO_BLOCKED', {
      blockers: [{ kind: 'x', id: '1', reason: 'reconciled' }, { kind: 'x', id: '2', reason: 'reconciled' }, { kind: 'y', id: '3', reason: 'deposited' }],
    });
    open();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/cannot be undone/);
    expect(alert).toHaveTextContent(/in a bank reconciliation \(2\)/);
    expect(alert).toHaveTextContent(/in a bank deposit/);
  });
});

describe('describeUndoError', () => {
  it('maps busy and unknown refusals to plain words', () => {
    expect(describeUndoError(new ImportApiError(409, 'x', 'IMPORT_BUSY')).message).toMatch(/Another import is running/);
    expect(describeUndoError(new ImportApiError(500, 'Server said no', 'OTHER')).message).toBe('The import was not undone. Server said no');
  });
});
