// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The payroll upload is a raw multipart fetch. It must carry the active
// company (X-Company-Id): without it the server files the import under the
// client's oldest company.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../client', () => ({ apiClient: vi.fn(), API_BASE: '/api/v1', APP_BASE: '/' }));

import { usePayrollUpload, payrollUploadHeaders } from './usePayrollImport';

const fetchMock = vi.fn();

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ session: { id: 's1' }, preview: {} }) });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('payroll upload headers', () => {
  it('names the active company and the signed-in user', () => {
    localStorage.setItem('accessToken', 'tok');
    localStorage.setItem('activeCompanyId', 'company-2');
    expect(payrollUploadHeaders()).toEqual({ Authorization: 'Bearer tok', 'X-Company-Id': 'company-2' });
  });

  it('sends no company header when none is active', () => {
    expect(payrollUploadHeaders()).toEqual({});
  });

  it('the upload request carries X-Company-Id', async () => {
    localStorage.setItem('accessToken', 'tok');
    localStorage.setItem('activeCompanyId', 'company-2');
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => usePayrollUpload(), { wrapper });
    result.current.mutate({ file: new File(['a,b'], 'payroll.csv', { type: 'text/csv' }) });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/payroll-import/upload');
    expect(init.headers).toMatchObject({ 'X-Company-Id': 'company-2', Authorization: 'Bearer tok' });
  });
});
