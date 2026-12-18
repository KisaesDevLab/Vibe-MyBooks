// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Suggested Global rules (engine #152): how the firm's clients code the same
// bank payee, run on demand from Firm → Rules. Firm staff read; firm admins
// change the thresholds and dismiss.
//
// The wire types are declared here, not imported from the shared package: an
// engine without the endpoints answers 404 and the tab says so, so the web
// builds against either engine. (Not the per-client rule suggestions of
// useRuleSuggestions, which read one client's categorization history.)

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, isApiError } from '../client';

export interface GlobalSuggestionSettings {
  minClients: number;
  months: number;
  minLines: number;
  agreementPct: number;
  nameMatchPct: number;
  /** Dollar amount as a string, e.g. "5.00". */
  minAmount: string;
}

export const GLOBAL_SUGGESTION_BOUNDS: Record<Exclude<keyof GlobalSuggestionSettings, 'minAmount'>, { min: number; max: number }> = {
  minClients: { min: 2, max: 50 },
  months: { min: 1, max: 36 },
  minLines: { min: 1, max: 50 },
  agreementPct: { min: 50, max: 100 },
  nameMatchPct: { min: 50, max: 100 },
};

export interface GlobalSuggestionClient {
  tenantId: string;
  tenantName: string;
  accountId: string;
  accountName: string;
  accountNumber: string | null;
  matchedBy: 'tag' | 'name' | 'reference';
  namePercent: number | null;
  matchingLines: number;
  agreeingLines: number;
  agreementPct: number;
  candidateLines: number;
  hasRule: boolean;
}

export interface GlobalSuggestion {
  id: string;
  keyText: string;
  condition: { type: 'leaf'; field: 'descriptor'; operator: 'contains'; value: string };
  accountKey: string;
  accountType: string;
  tag: { kind: 'system' | 'standard'; key: string } | null;
  referenceName: string;
  clientCount: number;
  lineCount: number;
  otherClients: number;
  otherLines: number;
  clients: GlobalSuggestionClient[];
}

export interface GlobalSuggestionsResponse {
  settings: GlobalSuggestionSettings;
  settingsSaved: boolean;
  canEdit: boolean;
  clientsAnalysed: number;
  truncated: boolean;
  dismissedCount: number;
  suggestions: GlobalSuggestion[];
  total: number;
  limit: number;
  offset: number;
}

export const SUGGESTIONS_PAGE_SIZE = 25;

export function isSuggestionsUnavailable(err: unknown): boolean {
  return isApiError(err) && err.status === 404;
}

const key = (firmId: string | null) => ['firms', firmId, 'rule-suggestions'] as const;

/** The analysis runs only once `run` is true (it reads every client's bank lines). */
export function useGlobalRuleSuggestions(firmId: string | null, limit: number, run: boolean) {
  return useQuery({
    queryKey: [...key(firmId), limit],
    enabled: !!firmId && run,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: (count, err) => !isSuggestionsUnavailable(err) && count < 2,
    queryFn: () => apiClient<GlobalSuggestionsResponse>(`/firms/${firmId}/rule-suggestions?limit=${limit}&offset=0`),
  });
}

export function useSaveSuggestionSettings(firmId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: GlobalSuggestionSettings) =>
      apiClient<{ settings: GlobalSuggestionSettings }>(`/firms/${firmId}/rule-suggestions/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(firmId) }),
  });
}

export function useDismissGlobalSuggestion(firmId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Pick<GlobalSuggestion, 'keyText' | 'accountKey'>) =>
      apiClient<{ dismissed: true }>(`/firms/${firmId}/rule-suggestions/dismiss`, {
        method: 'POST',
        body: JSON.stringify({ keyText: s.keyText, accountKey: s.accountKey }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(firmId) }),
  });
}

export function useRestoreGlobalSuggestions(firmId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient<{ restored: number }>(`/firms/${firmId}/rule-suggestions/dismissals`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(firmId) }),
  });
}

// ─── Handing a suggestion to the rule builder ─────────────────
// Creating a rule from a suggestion may switch client (a full page load), so
// the per-client accounts for the match step travel in sessionStorage; the
// payee text and the base client's account travel in the URL.

const HANDOFF_KEY = 'kis.globalRuleSuggestion';

export interface SuggestionHandoff {
  keyText: string;
  /** tenantId → the account the suggestion found there. */
  accounts: Record<string, { id: string; name: string }>;
}

export function saveSuggestionHandoff(s: GlobalSuggestion): void {
  const handoff: SuggestionHandoff = {
    keyText: s.keyText,
    accounts: Object.fromEntries(s.clients.map((c) => [c.tenantId, { id: c.accountId, name: c.accountName }])),
  };
  try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff)); } catch { /* storage off: no pre-selection */ }
}

/** The hand-off for this payee text, read once (it is removed). */
export function takeSuggestionHandoff(keyText: string): SuggestionHandoff | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HANDOFF_KEY);
    const parsed = JSON.parse(raw) as SuggestionHandoff;
    return parsed && parsed.keyText === keyText && parsed.accounts && typeof parsed.accounts === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** The rule builder's path for a suggestion, at the client it is written on. */
export function suggestionBuilderPath(s: GlobalSuggestion, tenantId: string): string {
  const account = s.clients.find((c) => c.tenantId === tenantId)?.accountId ?? '';
  const q = new URLSearchParams({ new: 'global', contains: s.keyText, account });
  return `/practice/rules?${q.toString()}`;
}
