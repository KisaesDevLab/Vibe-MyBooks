// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Ranked matches for a rule going Global: for every account and vendor the
// rule sets, each other client's accounts / vendors ranked by how closely
// their name matches some text (the source's name unless edited), with a %.
// An existing mapping is kept and an exact (100%) match is pre-selected;
// anything else waits for an explicit pick. A rule made from a suggested
// Global rule pre-selects, for its account, the account each client already
// codes the payee to (not over an existing mapping). Only rows that change
// what the client uses today are saved.

import { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CommitInput } from '../../../components/forms/CommitInput';
import type { MatchPreselect } from './suggestionDraft';
import { Button } from '../../../components/ui/Button';
import {
  isMatchUnavailable,
  useGlobalMatchPreview,
  type MatchChoice,
  type MatchClient,
  type MatchClientTarget,
  type MatchCurrent,
  type MatchSource,
  type MatchTargetInput,
} from '../../../api/hooks/useGlobalRuleMatch';

const sourceKey = (s: { kind: string; sourceId: string }) => `${s.kind}:${s.sourceId}`;
const rowKey = (tenantId: string, t: { kind: string; sourceId: string }) => `${tenantId}|${sourceKey(t)}`;

/** The suggestion's account for this client and target, when the target is the account it was built on. */
export function preselectFor(preselect: MatchPreselect | undefined, tenantId: string, t: MatchClientTarget) {
  if (!preselect || t.kind !== 'account' || t.sourceId !== preselect.sourceId) return undefined;
  return preselect.accounts[tenantId];
}

/**
 * '' keeps what the client uses today; otherwise the pre-selected id: the
 * suggestion's account (`pre`) where the client has nothing yet, else an
 * exact match. A mapping, tag or name the client already resolves by is
 * kept: a mapping is per account, so it would redirect the client's other
 * Global rules that set the same account (the suggested account is still
 * offered in the list).
 */
export function defaultChoice(t: MatchClientTarget, pre?: { id: string }): string {
  if (t.current.via === 'mapping') return '';
  if (pre) return t.current.via === 'create' || t.current.via === 'none' ? pre.id : '';
  const top = t.candidates[0];
  if (!top || top.percent < 100) return '';
  if ('id' in t.current && t.current.id === top.id) return '';
  return top.id;
}

/** The rows to save: a pick that differs from today, at a client the caller may change. */
export function changedChoices(clients: MatchClient[], explicit: Record<string, string>, preselect?: MatchPreselect): MatchChoice[] {
  const out: MatchChoice[] = [];
  for (const c of clients) {
    if (!c.canSave) continue;
    for (const t of c.targets) {
      const v = explicit[rowKey(c.tenantId, t)] ?? defaultChoice(t, preselectFor(preselect, c.tenantId, t));
      if (!v) continue;
      if ('id' in t.current && t.current.id === v) continue;
      out.push({ tenantId: c.tenantId, kind: t.kind, sourceId: t.sourceId, targetId: v });
    }
  }
  return out;
}

export function describeCurrent(current: MatchCurrent, source: MatchSource): string {
  switch (current.via) {
    case 'mapping': return `Mapped to ${current.name}`;
    case 'tag': return `Standard tag: ${current.name}`;
    case 'name': return `Same name: ${current.name}`;
    case 'create': return `Creates "${source.name}" at this client`;
    case 'none': return 'Skipped (not mapped)';
  }
}

export function useGlobalMatch(ruleId: string, enabled: boolean, preselect?: MatchPreselect) {
  const [pages, setPages] = useState(1);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [explicit, setExplicit] = useState<Record<string, string>>({});
  const sourcesRef = useRef<MatchSource[]>([]);

  const targets: MatchTargetInput[] | undefined = Object.keys(texts).length === 0
    ? undefined
    : sourcesRef.current.map((s) => ({ kind: s.kind, sourceId: s.sourceId, matchText: texts[sourceKey(s)] || undefined }));
  const queries = useGlobalMatchPreview(ruleId, targets, pages, enabled);
  const first = queries[0];
  if (first?.data) sourcesRef.current = first.data.sources;

  const firstError = queries.find((q) => q.error)?.error ?? null;
  const unavailable = !!first?.error && isMatchUnavailable(first.error);
  const clients = queries.flatMap((q) => q.data?.clients ?? []);
  const total = first?.data?.total ?? 0;

  return {
    enabled,
    unavailable,
    loading: !!first?.isLoading,
    fetching: queries.some((q) => q.isFetching),
    error: unavailable ? null : firstError,
    retry: () => { for (const q of queries) void q.refetch(); },
    sources: first?.data?.sources ?? sourcesRef.current,
    clients,
    total,
    hasMore: clients.length < total && queries.every((q) => q.data),
    loadMore: () => setPages((p) => p + 1),
    texts,
    setText: (s: MatchSource, text: string) => {
      const k = sourceKey(s);
      setTexts((prev) => ({ ...prev, [k]: text }));
      // Re-ranked: earlier picks for this source may no longer be listed.
      setExplicit((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !key.endsWith(`|${k}`))));
    },
    preselect,
    valueFor: (tenantId: string, t: MatchClientTarget) => explicit[rowKey(tenantId, t)] ?? defaultChoice(t, preselectFor(preselect, tenantId, t)),
    setValue: (tenantId: string, t: MatchClientTarget, v: string) =>
      setExplicit((prev) => ({ ...prev, [rowKey(tenantId, t)]: v })),
    choices: changedChoices(clients, explicit, preselect),
  };
}

export type GlobalMatchState = ReturnType<typeof useGlobalMatch>;

function candidateLabel(c: { name: string; accountNumber: string | null; percent: number }): string {
  return `${c.name}${c.accountNumber ? ` · ${c.accountNumber}` : ''} — ${c.percent}%`;
}

/** `saveVerb` names the dialog's button: "promote" (Promote to Global) or "save". */
export function GlobalMatchPanel({ state, saveVerb = 'promote' }: { state: GlobalMatchState; saveVerb?: 'promote' | 'save' }) {
  if (!state.enabled || state.unavailable) return null;
  if (state.loading) {
    return (
      <div className="flex flex-col gap-2" data-testid="global-match-loading" aria-busy="true">
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
        <div className="h-16 animate-pulse rounded bg-gray-100" />
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center justify-between gap-2">
        <span>Could not load the matches at your other clients: {state.error instanceof Error ? state.error.message : 'unknown error'}</span>
        <Button variant="secondary" size="sm" onClick={state.retry}>
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Retry
        </Button>
      </div>
    );
  }
  if (state.sources.length === 0) return null;
  if (state.total === 0) {
    return (
      <p className="text-xs text-gray-600" data-testid="global-match-empty">
        There is no other client your firm manages that you work, so there is nothing to match yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="global-match-panel">
      <div className="text-xs text-gray-600 flex flex-col gap-1">
        <p className="font-medium text-gray-800">Match at your other clients</p>
        <p>
          Each client&apos;s accounts and vendors are ranked by how closely their name matches the text
          (100% is exact). Exact matches are pre-selected; anything else is kept as it is today until you
          pick one. Nothing is saved until you {saveVerb}.
        </p>
        {state.preselect && (
          <p data-testid="global-match-suggested">
            From the suggestion: the account each client already codes this payee to is pre-selected where
            the client has none yet; a client that already uses an account (mapping, tag or name) keeps it, with
            the suggested one offered in the list.
          </p>
        )}
        <p>A pick applies at that client to every Firm or Global rule that sets the same account or vendor.</p>
      </div>
      <div className="max-h-[45vh] overflow-auto flex flex-col gap-4 pr-1">
        {state.sources.map((s) => (
          <section key={sourceKey(s)} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-500">{s.kind === 'account' ? 'Account' : 'Vendor'}</span>
              <span className="font-medium text-gray-900">
                {s.name}{s.accountNumber ? ` · ${s.accountNumber}` : ''}
              </span>
              <label className="ml-auto flex items-center gap-1 text-xs text-gray-600">
                Match text
                <CommitInput
                  value={state.texts[sourceKey(s)] ?? s.matchText}
                  onCommit={(v) => state.setText(s, v)}
                  aria-label={`Match text for ${s.name}`}
                  className="w-44 rounded-md border border-gray-300 px-2 py-1 text-xs"
                />
              </label>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-1 pr-2 font-medium">Client</th>
                  <th className="py-1 pr-2 font-medium">Today</th>
                  <th className="py-1 font-medium">Use at this client</th>
                </tr>
              </thead>
              <tbody>
                {state.clients.map((c) => {
                  const t = c.targets.find((x) => x.kind === s.kind && x.sourceId === s.sourceId);
                  if (!t) return null;
                  const today = describeCurrent(t.current, s);
                  // The suggestion's account may rank below the list's floor: offer it anyway.
                  const pre = preselectFor(state.preselect, c.tenantId, t);
                  const extra = pre && !t.candidates.some((cand) => cand.id === pre.id) ? pre : null;
                  return (
                    <tr key={c.tenantId} className="border-b border-gray-100 align-top">
                      <td className="py-1.5 pr-2 text-gray-900">{c.tenantName}</td>
                      <td className="py-1.5 pr-2 text-gray-600">{today}</td>
                      <td className="py-1.5">
                        <select
                          aria-label={`${c.tenantName}: ${s.name}`}
                          value={state.valueFor(c.tenantId, t)}
                          onChange={(e) => state.setValue(c.tenantId, t, e.target.value)}
                          disabled={!c.canSave}
                          className="w-full rounded-md border border-gray-300 px-1.5 py-1 text-xs disabled:bg-gray-50"
                        >
                          <option value="">Keep: {today}</option>
                          {extra && <option value={extra.id}>Suggested: {extra.name}</option>}
                          {t.candidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {candidateLabel(cand)}{pre?.id === cand.id ? ' (suggested)' : ''}
                            </option>
                          ))}
                        </select>
                        {!c.canSave && <p className="mt-0.5 text-gray-500">You do not have banking permission at this client.</p>}
                        {c.canSave && t.candidates.length === 0 && <p className="mt-0.5 text-gray-500">No close match; try other text.</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-gray-600">
        <span>
          {state.clients.length} of {state.total} clients{state.fetching ? ' · updating…' : ''}
        </span>
        {state.hasMore && (
          <Button variant="secondary" size="sm" onClick={state.loadMore}>Show more clients</Button>
        )}
      </div>
    </div>
  );
}
