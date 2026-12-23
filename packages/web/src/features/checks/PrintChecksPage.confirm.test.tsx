// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Print Checks, the "Did the checks print correctly?" box: each printed
// check can be ticked as "did not print", only the ticked ones go back to
// the queue, and a refused return is shown in the box, which stays open.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { checksMocks, accountsMocks, companyMocks } from '../../test-mocks';

const { apiClientMock, printAsync } = vi.hoisted(() => ({ apiClientMock: vi.fn(), printAsync: vi.fn() }));

const queue = [
  { id: 'c1', txnDate: '2026-09-01', amount: '50.00', contactName: 'Zed Hardware', payeeNameOnCheck: null, memo: null, printedMemo: null, source: null },
  { id: 'c2', txnDate: '2026-09-02', amount: '5.00', contactName: 'Acme Supplies', payeeNameOnCheck: null, memo: null, printedMemo: null, source: null },
];

vi.mock('../../api/hooks/useChecks', () => ({
  ...checksMocks(),
  usePrintQueue: () => ({ data: { data: queue }, isLoading: false, isError: false, refetch: vi.fn() }),
  usePrintChecks: () => ({ mutateAsync: printAsync, isPending: false }),
  useCheckSettings: () => ({ data: { settings: { nextCheckNumber: 2001 } } }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: apiClientMock };
});
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('bank-1')}>pick bank</button>
  ),
}));

import { PrintChecksPage } from './PrintChecksPage';

let requeueReply: () => Promise<unknown>;
const requeueCalls = () => apiClientMock.mock.calls.filter((c) => c[0] === '/checks/requeue').map((c) => JSON.parse((c[1] as { body: string }).body) as { checkIds: string[] });

beforeEach(() => {
  sessionStorage.clear();
  printAsync.mockReset().mockResolvedValue({ batchId: 'pb1', checksPrinted: 2, checkNumberRange: '2001–2002' });
  requeueReply = async () => ({ checks: [], skipped: [] });
  apiClientMock.mockReset().mockImplementation(async (path: string) => {
    if (path === '/checks/requeue') return requeueReply();
    return { data: [], signatures: [] };
  });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob(['pdf']) })));
  vi.stubGlobal('open', vi.fn(() => null));
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { vi.unstubAllGlobals(); });

async function printBoth() {
  const { container } = renderRoute(<PrintChecksPage />);
  fireEvent.click(screen.getByRole('button', { name: 'pick bank' }));
  for (const name of ['Zed Hardware', 'Acme Supplies']) {
    fireEvent.click(within(screen.getByText(name).closest('tr')!).getByRole('checkbox'));
  }
  fireEvent.submit(container.querySelector('form')!);
  await screen.findByText('Did the checks print correctly?');
}

describe('Print Checks: did the checks print correctly?', () => {
  it('lists each check with its number; only the ticked ones go back', async () => {
    await printBoth();
    const first = screen.getByText('#2001').closest('label')!;
    expect(first).toHaveTextContent('Zed Hardware');
    expect(first).toHaveTextContent('$50.00');
    const second = screen.getByText('#2002').closest('label')!;
    expect(second).toHaveTextContent('Acme Supplies');
    expect(screen.getByRole('button', { name: /No, return all to queue/ })).toBeInTheDocument();

    fireEvent.click(within(second).getByRole('checkbox'));
    // With a check ticked as bad, "all printed correctly" is not offered.
    expect(screen.getByRole('button', { name: /Yes, all printed correctly/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Return 1 ticked check to queue/ }));
    await waitFor(() => expect(requeueCalls()).toEqual([{ checkIds: ['c2'] }]));
    expect(await screen.findByRole('status')).toHaveTextContent('1 check returned to the print queue. The old check numbers are recorded as spoiled.');
    expect(screen.queryByText('Did the checks print correctly?')).toBeNull();
  });

  it('a refused return is shown and the box stays open', async () => {
    requeueReply = async () => { throw new Error('The books are closed through 2026-08-31.'); };
    await printBoth();
    fireEvent.click(screen.getByRole('button', { name: /No, return all to queue/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The books are closed through 2026-08-31.');
    expect(requeueCalls()).toEqual([{ checkIds: ['c1', 'c2'] }]);
    expect(screen.getByText('Did the checks print correctly?')).toBeInTheDocument();
  });
});
