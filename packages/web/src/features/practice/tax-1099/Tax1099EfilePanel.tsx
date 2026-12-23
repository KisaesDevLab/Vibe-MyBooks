// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// E-file panel for the 1099 Center. Submits the selected year's
// above-threshold, eligible, non-excluded vendors to Tax1099.com using
// the managing firm's credentials. The server enforces the submitter
// rule (super-admin / firm admin / accountant); this panel also hides
// the button when the context says the caller can't submit.

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, isApiError } from '../../../api/client';
import { Button } from '../../../components/ui/Button';
import { Send, CheckCircle, AlertTriangle } from 'lucide-react';

import { formatMoney } from '../../../utils/money';
interface EfileContext {
  available: boolean;
  reason: string | null;
  canSubmit: boolean;
  isEnabled: boolean;
  environment: string | null;
  firmName: string | null;
}

interface SubmitResult {
  filingId: string;
  providerReference: string;
  vendorCount: number;
  totalAmount: number;
  skipped: string[];
  environment: string;
}

// An earlier e-filing that is still live (not rejected, not failed).
interface PriorFiling {
  id: string;
  submittedAt: string | null;
  submissionStatus: string | null;
  providerReference: string | null;
  vendorCount: number;
  overlapCount: number;
}

// GET /practice/1099/efile/preview: what a submit would send right now.
interface EfilePreview {
  environment: string;
  vendorCount: number;
  totalAmount: number;
  skipped: string[];
  priorFilings: PriorFiling[];
  overlapCount: number;
  overlapVendors: string[];
}

// What the server says when it refuses a second filing (409 TAX1099_ALREADY_SUBMITTED).
interface AlreadySubmitted {
  vendorCount: number;
  priorFilings: PriorFiling[];
  overlapCount: number;
  overlapVendors: string[];
}

function alreadySubmittedFrom(e: unknown): AlreadySubmitted | null {
  if (!isApiError(e) || e.code !== 'TAX1099_ALREADY_SUBMITTED') return null;
  const d = (e.details ?? {}) as Partial<AlreadySubmitted>;
  return {
    vendorCount: typeof d.vendorCount === 'number' ? d.vendorCount : 0,
    priorFilings: Array.isArray(d.priorFilings) ? d.priorFilings : [],
    overlapCount: typeof d.overlapCount === 'number' ? d.overlapCount : 0,
    overlapVendors: Array.isArray(d.overlapVendors) ? d.overlapVendors : [],
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Tax1099EfilePanel({ taxYear, formType }: { taxYear: number; formType: '1099-NEC' | '1099-MISC' }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [fileAgain, setFileAgain] = useState(false);
  // Set when the server refused the submit because the vendors were filed
  // before (the preview was out of date, or was never loaded).
  const [refused, setRefused] = useState<AlreadySubmitted | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  // Year and form of the last success: no second submit until the page is reloaded.
  const [submittedFor, setSubmittedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filingKey = `${taxYear}:${formType}`;

  const { data: ctx } = useQuery({
    queryKey: ['practice', '1099', 'efile-context'],
    queryFn: () => apiClient<EfileContext>('/practice/1099/efile/context'),
  });

  // Loaded each time the confirmation opens: how many vendors, how much, and
  // whether any of them is already in an earlier filing.
  const preview = useQuery({
    queryKey: ['practice', '1099', 'efile-preview', taxYear, formType],
    queryFn: () => apiClient<EfilePreview>(`/practice/1099/efile/preview?taxYear=${taxYear}&formType=${encodeURIComponent(formType)}`),
    enabled: confirming,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const submit = useMutation({
    mutationFn: (allowResubmit: boolean) => apiClient<SubmitResult>('/practice/1099/efile/submit', {
      method: 'POST',
      body: JSON.stringify({ taxYear, formType, ...(allowResubmit ? { allowResubmit: true } : {}) }),
    }),
    onSuccess: (r) => {
      setResult(r);
      setSubmittedFor(filingKey);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['practice', '1099'] });
    },
    onError: (e) => {
      const again = alreadySubmittedFrom(e);
      if (again) {
        // Nothing was sent. Show what was filed before and ask.
        setRefused(again);
        setFileAgain(false);
        setConfirming(true);
        setError(null);
        return;
      }
      setError(isApiError(e) ? e.message : 'Submission failed');
    },
  });

  const closeDialog = () => { setConfirming(false); setFileAgain(false); setRefused(null); };
  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setConfirming(false); setFileAgain(false); setRefused(null); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirming]);

  if (!ctx?.available) return null;

  const production = ctx.environment === 'production';
  const p = preview.data;
  // The server's refusal is newer than any preview.
  const prior = refused?.priorFilings ?? p?.priorFilings ?? [];
  const overlapCount = refused?.overlapCount ?? p?.overlapCount ?? 0;
  const overlapVendors = refused?.overlapVendors ?? p?.overlapVendors ?? [];
  const vendorCount = refused?.vendorCount ?? p?.vendorCount ?? 0;
  const filedBefore = overlapCount > 0;
  const loadingPreview = !refused && preview.isLoading;
  const previewFailed = !refused && preview.isError;
  const nothingToSend = !refused && !!p && p.vendorCount === 0;
  const canConfirm = !loadingPreview && !previewFailed && !nothingToSend && (!filedBefore || fileAgain);
  const alreadyDone = submittedFor === filingKey;

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 mb-4">
      {confirming && (
        <div role="dialog" aria-modal="true" aria-labelledby="efile-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 id="efile-confirm-title" className="text-lg font-semibold text-gray-900">
                {filedBefore ? `File ${taxYear} ${formType} again?` : `Submit ${formType} filings to Tax1099?`}
              </h3>
            </div>
            <div className="px-6 py-4 text-sm text-gray-600 space-y-3">
              {loadingPreview && <p role="status">Checking what will be sent…</p>}
              {previewFailed && (
                <p role="alert" className="text-red-600">
                  {isApiError(preview.error) ? preview.error.message : 'Could not check what will be sent.'} Nothing was sent.{' '}
                  <button type="button" className="underline font-medium" onClick={() => preview.refetch()}>Try again</button>
                </p>
              )}
              {nothingToSend && (
                <p>
                  No vendor can be submitted for {taxYear} {formType}.
                  {p && p.skipped.length > 0 ? ' Every candidate is missing a TIN or an address.' : ' No eligible vendor is above the threshold.'}
                </p>
              )}
              {!loadingPreview && !previewFailed && !nothingToSend && (
                <p>
                  {refused
                    ? `This would submit ${plural(vendorCount, 'vendor', 'vendors')} for ${taxYear} ${formType}`
                    : `This submits ${plural(vendorCount, 'vendor', 'vendors')}, ${formatMoney(p?.totalAmount ?? 0)}, for ${taxYear} ${formType}`}
                  {' '}through {ctx.firmName || 'your firm'}&rsquo;s Tax1099 account ({ctx.environment}).{' '}
                  {production ? 'These are REAL IRS filings.' : 'Sandbox: no real filings are made.'}
                </p>
              )}
              {!refused && p && p.skipped.length > 0 && (
                <p className="text-amber-700 text-xs">Left out (incomplete): {p.skipped.join('; ')}</p>
              )}
              {filedBefore && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800 space-y-2">
                  <p className="font-medium flex items-center gap-1"><AlertTriangle className="h-4 w-4 shrink-0" />Already submitted</p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {prior.map((f) => (
                      <li key={f.id}>
                        {f.submittedAt ? new Date(f.submittedAt).toLocaleDateString() : 'Earlier'}
                        {f.providerReference ? `, ref ${f.providerReference}` : ''}, status {f.submissionStatus ?? 'unknown'}, {plural(f.vendorCount, 'vendor', 'vendors')}
                      </li>
                    ))}
                  </ul>
                  <p>
                    {overlapCount} of the {plural(vendorCount, 'vendor', 'vendors')} {overlapCount === 1 ? 'was' : 'were'} in an earlier submission
                    {overlapVendors.length > 0 ? `: ${overlapVendors.slice(0, 8).join(', ')}${overlapCount > 8 ? ', …' : ''}` : ''}.
                    Submitting again files {overlapCount === 1 ? 'that vendor' : 'them'} a second time. To change a filed amount, use a correction instead.
                  </p>
                  <label className="flex items-start gap-2 font-medium">
                    <input type="checkbox" className="mt-0.5" checked={fileAgain} onChange={(e) => setFileAgain(e.target.checked)} />
                    I want to file these vendors again
                  </label>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200">
              <Button variant="secondary" onClick={closeDialog}>Cancel</Button>
              <Button variant={production || filedBefore ? 'danger' : 'primary'} disabled={!canConfirm}
                onClick={() => { const again = filedBefore; closeDialog(); submit.mutate(again); }}>
                {filedBefore ? 'File again' : 'Submit filings'}
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-4">
        <div className="text-sm">
          <p className="font-medium text-gray-900">E-file with Tax1099</p>
          {ctx.isEnabled ? (
            <p className="text-gray-500">
              Files through {ctx.firmName || 'your firm'} ({ctx.environment}). Submits every eligible,
              above-threshold vendor for {taxYear}; vendors with missing TIN or address are skipped and reported.
            </p>
          ) : (
            <p className="text-gray-500">{ctx.reason}</p>
          )}
          {error && <p className="text-red-600 mt-1 flex items-center gap-1"><AlertTriangle className="h-4 w-4 shrink-0" />{error}</p>}
          {result && (
            <div className="text-green-700 mt-1">
              <p className="flex items-center gap-1">
                <CheckCircle className="h-4 w-4" /> Submitted {result.vendorCount} vendor(s), {formatMoney(result.totalAmount)} — ref {result.providerReference}
              </p>
              {result.skipped.length > 0 && (
                <p className="text-amber-700 text-xs mt-0.5">Skipped: {result.skipped.join('; ')}</p>
              )}
            </div>
          )}
          {alreadyDone && (
            <p className="text-gray-500 text-xs mt-1">Submitted just now. Reload the page if you really need to submit {taxYear} {formType} again.</p>
          )}
        </div>
        {ctx.canSubmit && ctx.isEnabled && (
          <Button onClick={() => { setRefused(null); setFileAgain(false); setConfirming(true); }} loading={submit.isPending} disabled={alreadyDone} className="whitespace-nowrap">
            <Send className="h-4 w-4 mr-1" /> Submit to Tax1099
          </Button>
        )}
      </div>
    </div>
  );
}
