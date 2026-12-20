// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The DR bundle builds in the background: the section starts a job, shows it
// building, then offers each file. A bundle already running is picked up, a
// failed one shows why, and a reload resumes the job.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { DrBundleSection, DR_JOB_STORAGE_KEY, type DrBundleJob } from './DrBundleSection';

const api = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: api.apiClient, getAccessToken: () => 'token' };
});

const JOB_ID = '11111111-1111-4111-8111-111111111111';
const PASS = 'a long enough passphrase';

function job(over: Partial<DrBundleJob>): DrBundleJob {
  return {
    jobId: JOB_ID, status: 'running', startedAt: new Date().toISOString(), finishedAt: null,
    sizeBytes: null, parts: [], error: null, ...over,
  };
}

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionStorage.clear();
  api.apiClient.mockReset();
  fetchMock = vi.fn(() => Promise.resolve(new Response(new Blob(['x']), { status: 200 })));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('DrBundleSection', () => {
  it('starts a job, shows it building, then lists the files to download', async () => {
    let status: DrBundleJob = job({});
    api.apiClient.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/backup/system/bundle-jobs' && init?.method === 'POST') {
        expect(JSON.parse(String(init.body))).toEqual({ passphrase: PASS });
        return Promise.resolve({ jobId: JOB_ID });
      }
      if (path === `/backup/system/bundle-jobs/${JOB_ID}`) return Promise.resolve(status);
      throw new Error(`unexpected ${path}`);
    });

    wrap(<DrBundleSection />);
    fireEvent.change(screen.getByPlaceholderText(/Bundle passphrase/), { target: { value: PASS } });
    fireEvent.click(screen.getByRole('button', { name: /Build DR bundle/ }));

    expect(await screen.findByText('Building the bundle…')).toBeInTheDocument();
    expect(sessionStorage.getItem(DR_JOB_STORAGE_KEY)).toBe(JOB_ID);
    expect(screen.queryByPlaceholderText(/Bundle passphrase/)).not.toBeInTheDocument();

    status = job({
      status: 'success', sizeBytes: 3 * 1024 * 1024,
      parts: [
        { fileName: 'kis-books-backup-1.part01of02.vmx', size: 2 * 1024 * 1024 },
        { fileName: 'kis-books-backup-1.part02of02.vmx', size: 1024 * 1024 },
      ],
    });
    expect(await screen.findByText(/Bundle ready: 2 files, 3.0 MB/, {}, { timeout: 6000 })).toBeInTheDocument();
    expect(screen.getByText(/a restore needs all of them/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Download all/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/api/v1/backup/system/parts/kis-books-backup-1.part01of02.vmx');
    expect((fetchMock.mock.calls[0]![1] as RequestInit).headers).toEqual({ Authorization: 'Bearer token' });
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Downloaded' })).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(sessionStorage.getItem(DR_JOB_STORAGE_KEY)).toBeNull();
    expect(screen.getByPlaceholderText(/Bundle passphrase/)).toBeInTheDocument();
  }, 15000);

  it('picks up a bundle that is already being built', async () => {
    api.apiClient.mockImplementation((path: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.reject(new ApiError('already building', 'DR_BUNDLE_RUNNING', { jobId: JOB_ID }, 409));
      }
      return Promise.resolve(job({}));
    });
    wrap(<DrBundleSection />);
    fireEvent.change(screen.getByPlaceholderText(/Bundle passphrase/), { target: { value: PASS } });
    fireEvent.click(screen.getByRole('button', { name: /Build DR bundle/ }));
    expect(await screen.findByText('Building the bundle…')).toBeInTheDocument();
    expect(screen.getByText(/uses the passphrase entered then/)).toBeInTheDocument();
  });

  it('resumes the stored job after a reload, and shows why a build failed', async () => {
    sessionStorage.setItem(DR_JOB_STORAGE_KEY, JOB_ID);
    api.apiClient.mockResolvedValue(job({ status: 'failed', error: 'disk full' }));
    wrap(<DrBundleSection />);
    expect(await screen.findByText(/could not be built: disk full/)).toBeInTheDocument();
    expect(api.apiClient).toHaveBeenCalledWith(`/backup/system/bundle-jobs/${JOB_ID}`);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByPlaceholderText(/Bundle passphrase/)).toBeInTheDocument();
  });

  it('shows the server message when the passphrase is refused', async () => {
    api.apiClient.mockRejectedValue(new ApiError('Passphrase is too weak', undefined, undefined, 400));
    wrap(<DrBundleSection />);
    fireEvent.change(screen.getByPlaceholderText(/Bundle passphrase/), { target: { value: PASS } });
    fireEvent.click(screen.getByRole('button', { name: /Build DR bundle/ }));
    expect(await screen.findByText('Passphrase is too weak')).toBeInTheDocument();
    expect(sessionStorage.getItem(DR_JOB_STORAGE_KEY)).toBeNull();
  });
});
