// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm → Rules → Suggested: bank payees that several of the firm's clients
// code to the same account, each a candidate Global rule. Run on demand (it
// reads every client's bank lines). Firm admins change the thresholds (saved
// for the firm; saving runs it again), create a rule from a suggestion, or
// dismiss one; staff see the same list read-only.

import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronRight, Lightbulb, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import {
  GLOBAL_SUGGESTION_BOUNDS,
  SUGGESTIONS_PAGE_SIZE,
  isSuggestionsUnavailable,
  useDismissGlobalSuggestion,
  useGlobalRuleSuggestions,
  useRestoreGlobalSuggestions,
  useSaveSuggestionSettings,
  type GlobalSuggestion,
  type GlobalSuggestionSettings,
} from '../../api/hooks/useGlobalRuleSuggestions';

type NumberKey = keyof typeof GLOBAL_SUGGESTION_BOUNDS;

const FIELDS: Array<{ key: NumberKey; label: string; suffix?: string; help: string }> = [
  { key: 'minClients', label: 'Clients', help: 'How many clients must code the payee to the same account' },
  { key: 'months', label: 'Months', help: 'How far back to read posted bank lines' },
  { key: 'minLines', label: 'Lines per client', help: 'Posted lines a client needs (a client with its own rule needs none)' },
  { key: 'agreementPct', label: 'Agreement', suffix: '%', help: "Share of a client's lines for the payee coded to that one account" },
  { key: 'nameMatchPct', label: 'Name match', suffix: '%', help: 'How close two untagged account names must be to count as the same account' },
];

const MIN_AMOUNT_RE = /^\d{1,7}(\.\d{1,2})?$/;

/** A message for each invalid setting; empty when all are valid. */
export function settingsErrors(s: GlobalSuggestionSettings): Partial<Record<keyof GlobalSuggestionSettings, string>> {
  const out: Partial<Record<keyof GlobalSuggestionSettings, string>> = {};
  for (const f of FIELDS) {
    const { min, max } = GLOBAL_SUGGESTION_BOUNDS[f.key];
    const v = s[f.key];
    if (!Number.isInteger(v) || v < min || v > max) out[f.key] = `${min}–${max}`;
  }
  if (!MIN_AMOUNT_RE.test(s.minAmount) || Number(s.minAmount) > 1_000_000) out.minAmount = '0–1,000,000.00';
  return out;
}

const sameSettings = (a: GlobalSuggestionSettings, b: GlobalSuggestionSettings) =>
  FIELDS.every((f) => a[f.key] === b[f.key]) && Number(a.minAmount) === Number(b.minAmount);

export function GlobalRuleSuggestionsPanel({ firmId, onCreate }: {
  firmId: string;
  /** Start a Global rule from a suggestion (firm admins). */
  onCreate: (s: GlobalSuggestion) => void;
}) {
  const [run, setRun] = useState(false);
  const [limit, setLimit] = useState(SUGGESTIONS_PAGE_SIZE);
  const q = useGlobalRuleSuggestions(firmId, limit, run);
  const dismiss = useDismissGlobalSuggestion(firmId);
  const restore = useRestoreGlobalSuggestions(firmId);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!run) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 flex flex-col items-center gap-3 text-center">
        <Lightbulb className="h-8 w-8 text-amber-500" />
        <p className="text-sm text-gray-700 max-w-xl">
          Find bank payees that several of your clients already code to the same account, so one Global
          rule could code them for every client. It reads the bank lines a person categorized at each client
          you work.
        </p>
        <Button onClick={() => setRun(true)}>Find suggestions</Button>
      </div>
    );
  }

  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-2" data-testid="suggestions-loading" aria-busy="true">
        <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
        <div className="h-24 animate-pulse rounded-lg bg-gray-100" />
        <div className="h-24 animate-pulse rounded-lg bg-gray-100" />
      </div>
    );
  }
  if (q.error && isSuggestionsUnavailable(q.error)) {
    return (
      <p className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600" data-testid="suggestions-unavailable">
        Suggested Global rules need a newer version of the accounting engine than this server runs.
      </p>
    );
  }
  if (q.error || !q.data) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center justify-between gap-2">
        <span>Could not load the suggestions: {q.error instanceof Error ? q.error.message : 'unknown error'}</span>
        <Button variant="secondary" size="sm" onClick={() => void q.refetch()}>
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Retry
        </Button>
      </div>
    );
  }

  const d = q.data;
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try { await fn(); } catch (err) { setActionError(err instanceof Error ? err.message : 'Not saved'); }
  };

  return (
    <div className="flex flex-col gap-3">
      <SettingsRow firmId={firmId} settings={d.settings} canEdit={d.canEdit} fetching={q.isFetching} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
        <span>
          {d.total} suggestion{d.total === 1 ? '' : 's'} from {d.clientsAnalysed} client{d.clientsAnalysed === 1 ? '' : 's'} you work
          {q.isFetching ? ' · updating…' : ''}
        </span>
        <span className="flex items-center gap-2">
          {d.dismissedCount > 0 && (
            <>
              <span>{d.dismissedCount} dismissed</span>
              {d.canEdit && (
                <Button variant="secondary" size="sm" disabled={restore.isPending} onClick={() => void act(() => restore.mutateAsync())}>
                  Show dismissed again
                </Button>
              )}
            </>
          )}
          <Button variant="secondary" size="sm" disabled={q.isFetching} onClick={() => void q.refetch()}>
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Run again
          </Button>
        </span>
      </div>
      {d.truncated && (
        <p className="text-xs text-amber-700">
          A client has more bank lines in the window than are read; its oldest lines were left out.
        </p>
      )}
      {actionError && <p className="text-xs text-rose-700" role="alert">{actionError}</p>}

      {d.suggestions.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-500" data-testid="suggestions-empty">
          No payee reaches {d.settings.minClients} clients with these settings.
          {d.canEdit ? ' Lower the client or line minimum to see more.' : ''}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {d.suggestions.map((s) => (
            <SuggestionRow
              key={s.id}
              s={s}
              canEdit={d.canEdit}
              onCreate={() => onCreate(s)}
              onDismiss={() => void act(() => dismiss.mutateAsync(s))}
              dismissing={dismiss.isPending}
            />
          ))}
        </ul>
      )}
      {d.suggestions.length < d.total && (
        <div className="flex justify-center">
          <Button variant="secondary" size="sm" onClick={() => setLimit((l) => Math.min(l + SUGGESTIONS_PAGE_SIZE, 100))} disabled={limit >= 100}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

function SettingsRow({ firmId, settings, canEdit, fetching }: {
  firmId: string; settings: GlobalSuggestionSettings; canEdit: boolean; fetching: boolean;
}) {
  const save = useSaveSuggestionSettings(firmId);
  const [draft, setDraft] = useState<GlobalSuggestionSettings>(settings);
  const [error, setError] = useState<string | null>(null);
  // Follow the server's values when they change and nothing is being edited.
  const [base, setBase] = useState(settings);
  useEffect(() => {
    if (!sameSettings(base, settings)) {
      setBase(settings);
      setDraft(settings);
    }
  }, [settings, base]);

  const errors = settingsErrors(draft);
  const invalid = Object.keys(errors).length > 0;
  const dirty = !sameSettings(draft, settings);

  if (!canEdit) {
    return (
      <p className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-600" data-testid="suggestion-settings-readonly">
        {settings.minClients}+ clients · last {settings.months} months · {settings.minLines}+ lines per client ·
        {' '}{settings.agreementPct}% agreement · names {settings.nameMatchPct}% alike · lines of ${settings.minAmount}+.
        {' '}A firm admin can change these.
      </p>
    );
  }

  const handleSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({ ...draft, minAmount: Number(draft.minAmount).toFixed(2) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settings not saved');
    }
  };

  return (
    <form
      className="rounded-lg border border-gray-200 bg-white px-4 py-3 flex flex-wrap items-end gap-3"
      onSubmit={(e) => { e.preventDefault(); if (dirty && !invalid) void handleSave(); }}
      aria-label="Suggestion settings"
    >
      {FIELDS.map((f) => (
        <label key={f.key} className="flex flex-col gap-0.5 text-xs text-gray-600" title={f.help}>
          <span>{f.label}</span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              inputMode="numeric"
              min={GLOBAL_SUGGESTION_BOUNDS[f.key].min}
              max={GLOBAL_SUGGESTION_BOUNDS[f.key].max}
              value={Number.isNaN(draft[f.key]) ? '' : draft[f.key]}
              onChange={(e) => setDraft((p) => ({ ...p, [f.key]: e.target.value === '' ? Number.NaN : Number(e.target.value) }))}
              aria-label={f.label}
              aria-invalid={!!errors[f.key]}
              className={'w-16 rounded-md border px-2 py-1 text-sm ' + (errors[f.key] ? 'border-rose-400' : 'border-gray-300')}
            />
            {f.suffix}
          </span>
          {errors[f.key] && <span className="text-rose-600">{errors[f.key]}</span>}
        </label>
      ))}
      <label className="flex flex-col gap-0.5 text-xs text-gray-600" title="Lines smaller than this are left out">
        <span>Minimum amount</span>
        <span className="flex items-center gap-1">
          $<input
            type="text"
            inputMode="decimal"
            value={draft.minAmount}
            onChange={(e) => setDraft((p) => ({ ...p, minAmount: e.target.value.trim() }))}
            aria-label="Minimum amount"
            aria-invalid={!!errors.minAmount}
            className={'w-20 rounded-md border px-2 py-1 text-sm ' + (errors.minAmount ? 'border-rose-400' : 'border-gray-300')}
          />
        </span>
        {errors.minAmount && <span className="text-rose-600">{errors.minAmount}</span>}
      </label>
      <div className="flex items-center gap-2 ml-auto">
        {dirty && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setDraft(settings)}>Reset</Button>
        )}
        <Button type="submit" size="sm" disabled={!dirty || invalid || save.isPending || fetching}>
          {save.isPending ? 'Saving…' : 'Save and run again'}
        </Button>
      </div>
      {error && <p className="w-full text-xs text-rose-700" role="alert">{error}</p>}
    </form>
  );
}

function accountLabel(s: GlobalSuggestion): string {
  if (s.tag) return `${s.referenceName} (${s.tag.kind === 'system' ? 'system' : 'standard'} tag ${s.tag.key})`;
  return s.referenceName;
}

function SuggestionRow({ s, canEdit, onCreate, onDismiss, dismissing }: {
  s: GlobalSuggestion; canEdit: boolean; onCreate: () => void; onDismiss: () => void; dismissing: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-lg border border-gray-200 bg-white" data-testid="suggestion">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`Clients for "${s.keyText}"`}
          className="rounded p-0.5 text-gray-400 hover:bg-gray-100"
        >
          <ChevronRight className={'h-4 w-4 transition-transform ' + (open ? 'rotate-90' : '')} />
        </button>
        <div className="flex-1 min-w-[16rem] text-sm">
          <p className="text-gray-900">
            Description contains <span className="font-mono font-medium">&ldquo;{s.keyText}&rdquo;</span>
            {' '}&rarr; <span className="font-medium">{accountLabel(s)}</span>
          </p>
          <p className="text-xs text-gray-500">
            {s.clientCount} clients · {s.lineCount} lines · {s.accountType}
          </p>
          {s.otherClients > 0 && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Also fires at {s.otherClients} client{s.otherClients === 1 ? '' : 's'} that code{s.otherClients === 1 ? 's' : ''} it
              differently ({s.otherLines} line{s.otherLines === 1 ? '' : 's'}); a Global rule would code those too.
            </p>
          )}
        </div>
        {canEdit && (
          <span className="flex items-center gap-2">
            <Button size="sm" onClick={onCreate}>Create global rule</Button>
            <Button size="sm" variant="secondary" onClick={onDismiss} disabled={dismissing}>Dismiss</Button>
          </span>
        )}
      </div>
      {open && (
        <div className="border-t border-gray-100 px-4 py-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-1 pr-2 font-medium">Client</th>
                <th className="py-1 pr-2 font-medium">Account</th>
                <th className="py-1 pr-2 font-medium">Same account by</th>
                <th className="py-1 pr-2 font-medium text-right">Lines</th>
                <th className="py-1 font-medium text-right">Agreement</th>
              </tr>
            </thead>
            <tbody>
              {s.clients.map((c) => (
                <tr key={c.tenantId} className="border-b border-gray-50">
                  <td className="py-1 pr-2 text-gray-900">
                    {c.tenantName}
                    {c.hasRule && <span className="ml-1 rounded bg-sky-50 px-1 text-sky-700">has a rule</span>}
                  </td>
                  <td className="py-1 pr-2">{c.accountName}{c.accountNumber ? ` · ${c.accountNumber}` : ''}</td>
                  <td className="py-1 pr-2 text-gray-600">
                    {c.matchedBy === 'tag' ? 'Tag' : c.matchedBy === 'name' ? `Name ${c.namePercent ?? 0}%` : 'Reference'}
                  </td>
                  <td className="py-1 pr-2 text-right">{c.agreeingLines} of {c.matchingLines}</td>
                  <td className="py-1 text-right">{c.matchingLines ? `${c.agreementPct}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}
