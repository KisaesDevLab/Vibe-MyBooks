// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// React Query hooks for the bulk-import endpoints. Mirrors the
// payroll-import + bank-feed-import patterns: upload returns a session
// row + preview + validation errors; the page polls /imports/:id while
// the operator reviews; commit triggers the actual write.
//
// We use direct fetch (not apiClient) so we can preserve the API's
// `error.code` and `error.details` envelope all the way to the UI.
// apiClient throws a plain Error with only the message, which loses the
// machine-readable code (e.g. IMPORT_UNKNOWN_ACCOUNT) and the structured
// details (e.g. the offending account numbers) that the page renders
// in its friendly-error mapping.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, refreshAccessToken } from '../client';
import type {
  ImportCommitResult,
  ImportKind,
  ImportPreview,
  ImportSession,
  ImportStatus,
  ImportUploadOptions,
  ImportValidationError,
  SourceSystem,
} from '@kis-books/shared';

// ── Error envelope ────────────────────────────────────────────────

/**
 * Carries the API's full `{ message, code, details }` error envelope so
 * the page can render code-specific copy (e.g., "Unknown accounts: …")
 * instead of just dumping the message string.
 */
export class ImportApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ImportApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function buildHeaders(init: RequestInit): Promise<Record<string, string>> {
  const token = localStorage.getItem('accessToken');
  return {
    ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...((init.headers as Record<string, string>) ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function importsFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: await buildHeaders(init),
    credentials: 'include',
  });

  // Token-refresh handling for long-running requests. A 30-second
  // commit can outlive the access token; without this, the operator
  // would see a 401 after the partial commit had already posted some
  // rows. apiClient does the same dance for its JSON path; we replicate
  // here so multipart and structured-error paths get the same
  // reliability. Single retry — if refresh itself returns null, the
  // session is dead and the user is bounced to /login by the broader
  // app-level guard.
  if (res.status === 401) {
    const tokens = await refreshAccessToken();
    if (tokens) {
      // Re-build the body for FormData isn't possible (consumed). The
      // raw fetch body for non-multipart is a string and re-usable
      // because we always call init.body as a serialized blob. For
      // FormData the request body is already streamed; in practice
      // FormData calls go through useUploadImport which is a single
      // request and short enough to almost never hit 401 mid-flight.
      // If it does, the operator gets a clear error and re-uploads.
      if (!(init.body instanceof FormData)) {
        res = await fetch(`${API_BASE}${path}`, {
          ...init,
          headers: await buildHeaders(init),
          credentials: 'include',
        });
      }
    }
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as
      | { error?: { message?: string; code?: string; details?: Record<string, unknown> } }
      | null;
    const message = body?.error?.message ?? `Request failed (HTTP ${res.status}).`;
    throw new ImportApiError(res.status, message, body?.error?.code, body?.error?.details);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

/**
 * Download a blank Generic import template (.xlsx) for a kind and save it via
 * a synthetic anchor. Separate from importsFetch because that helper parses
 * JSON; this one streams a binary blob. Uses the same auth header so the
 * staff-write-gated route accepts it.
 */
export async function downloadSampleTemplate(kind: ImportKind): Promise<void> {
  const res = await fetch(`${API_BASE}/imports/sample/${kind}`, {
    headers: await buildHeaders({}),
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ImportApiError(res.status, `Could not download the template (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? `vibe-mybooks-${kind}-template.xlsx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── Hooks ─────────────────────────────────────────────────────────

export interface UploadInput {
  file: File;
  kind: ImportKind;
  sourceSystem: SourceSystem;
  options?: ImportUploadOptions;
}

export interface SessionEnvelope {
  session: ImportSession;
  preview: ImportPreview;
  validationErrors: ImportValidationError[];
}

export function useUploadImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UploadInput): Promise<SessionEnvelope> => {
      const fd = new FormData();
      fd.append('file', input.file);
      fd.append('kind', input.kind);
      fd.append('sourceSystem', input.sourceSystem);
      if (input.options) fd.append('options', JSON.stringify(input.options));
      return importsFetch<SessionEnvelope>('/imports/upload', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['imports'] });
    },
  });
}

export function useImportSession(id: string | null) {
  return useQuery<SessionEnvelope, ImportApiError>({
    queryKey: ['imports', 'session', id],
    enabled: !!id,
    queryFn: () => importsFetch<SessionEnvelope>(`/imports/${id}`),
    // Don't retry on 404 — the session simply doesn't exist.
    // Guard the .status access in case the failure was a generic Error
    // (e.g. the JSON parse threw before importsFetch could throw an
    // ImportApiError) — without this, `err.status` would be undefined
    // and the comparison would always be true, hammering the server.
    retry: (failureCount, err) => {
      if (err instanceof ImportApiError && err.status === 404) return false;
      return failureCount < 2;
    },
  });
}

export function useCommitImport() {
  const qc = useQueryClient();
  return useMutation<{ session: ImportSession; result: ImportCommitResult }, ImportApiError, { id: string; dryRun?: boolean }>({
    mutationFn: ({ id, dryRun }) =>
      importsFetch(`/imports/${id}/commit`, {
        method: 'POST',
        body: JSON.stringify({ dryRun: dryRun ?? false }),
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['imports'] });
      qc.invalidateQueries({ queryKey: ['imports', 'session', vars.id] });
      // Bust caches whose data the commit may have moved.
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

/** An import batch as GET /imports/batches/:id answers it (the fields the page reads). */
export interface ImportBatchEnvelope {
  batch: { id: string; status: string; kind?: string };
  progress: { step: string; done: number; total: number } | null;
  error?: { code: string; message: string; status?: number };
}

/**
 * The batch behind a committed import. Polled every 2 s while it is being
 * undone (the undo runs in the background on the server).
 */
export function useImportBatch(batchId: string | null | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery<ImportBatchEnvelope, ImportApiError>({
    queryKey: ['imports', 'batch', batchId],
    enabled: !!batchId && (opts.enabled ?? true),
    queryFn: () => importsFetch<ImportBatchEnvelope>(`/imports/batches/${batchId}`),
    refetchInterval: (query) => (query.state.data?.batch.status === 'undoing' ? 2000 : false),
    retry: (failureCount, err) => {
      if (err instanceof ImportApiError && err.status === 404) return false;
      return failureCount < 2;
    },
  });
}

/**
 * Undo a committed import: POST /imports/batches/:id/undo. The server
 * answers 202 and removes, in the background, everything the import created.
 */
export function useUndoImportBatch() {
  const qc = useQueryClient();
  return useMutation<{ batchId: string }, ImportApiError, { batchId: string }>({
    mutationFn: ({ batchId }) =>
      importsFetch(`/imports/batches/${batchId}/undo`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['imports', 'batch', vars.batchId] });
    },
  });
}

/** The lists an import (or its undo) changes. */
export function invalidateImportedData(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['imports'] });
  qc.invalidateQueries({ queryKey: ['accounts'] });
  qc.invalidateQueries({ queryKey: ['contacts'] });
  qc.invalidateQueries({ queryKey: ['transactions'] });
  qc.invalidateQueries({ queryKey: ['items'] });
  qc.invalidateQueries({ queryKey: ['tags'] });
}

export function useDeleteImport() {
  const qc = useQueryClient();
  return useMutation<void, ImportApiError, string>({
    mutationFn: (id: string) => importsFetch<void>(`/imports/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['imports'] });
    },
  });
}

export function useImportSessions(filters?: {
  kind?: ImportKind;
  sourceSystem?: SourceSystem;
  status?: ImportStatus;
  limit?: number;
  offset?: number;
}) {
  const params = new URLSearchParams();
  if (filters?.kind) params.set('kind', filters.kind);
  if (filters?.sourceSystem) params.set('sourceSystem', filters.sourceSystem);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.limit !== undefined) params.set('limit', String(filters.limit));
  if (filters?.offset !== undefined) params.set('offset', String(filters.offset));
  const qs = params.toString();
  return useQuery<{ sessions: ImportSession[]; total: number }, ImportApiError>({
    // limit/offset ride in the filters object, so each page is its own
    // cache entry and page changes refetch.
    queryKey: ['imports', filters ?? {}],
    queryFn: () => importsFetch(`/imports${qs ? `?${qs}` : ''}`),
    // Keep the previous page on screen while the next one loads so the
    // list doesn't collapse to a spinner on every page/size change.
    placeholderData: keepPreviousData,
  });
}
