// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Global-rule ranked matching (engine #146). Before a Firm rule goes Global,
// a firm admin sees, for each client the firm manages that they work, that
// client's accounts and vendors ranked by a fuzzy match (with a %) against
// each account and vendor the rule sets, and confirms which one to use.
//
// The wire types are declared here, not imported from the shared package:
// an engine without the endpoints answers 404 and the Promote dialog falls
// back to its plain warning, so the web builds against either engine.

import { keepPreviousData, useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { apiClient, isApiError } from '../client';

export type MatchKind = 'account' | 'vendor';

export interface MatchCandidate {
  id: string;
  name: string;
  accountNumber: string | null;
  /** 0–100. */
  percent: number;
}

export type MatchCurrent =
  | { via: 'mapping' | 'tag' | 'name'; id: string; name: string }
  | { via: 'create' }
  | { via: 'none' };

export interface MatchClientTarget {
  kind: MatchKind;
  sourceId: string;
  current: MatchCurrent;
  candidates: MatchCandidate[];
}

export interface MatchClient {
  tenantId: string;
  tenantName: string;
  canSave: boolean;
  targets: MatchClientTarget[];
}

export interface MatchSource {
  kind: MatchKind;
  sourceId: string;
  tenantId: string;
  name: string;
  accountNumber: string | null;
  accountType: string | null;
  matchText: string;
}

export interface MatchPreview {
  ruleId: string;
  sources: MatchSource[];
  clients: MatchClient[];
  total: number;
  limit: number;
  offset: number;
}

export interface MatchTargetInput {
  kind: MatchKind;
  sourceId: string;
  matchText?: string;
}

export interface MatchChoice {
  tenantId: string;
  kind: MatchKind;
  sourceId: string;
  targetId: string;
}

export const MATCH_PAGE_SIZE = 25;
const SAVE_CHUNK = 500;

/** True when the engine has no ranked matching (older engine, or the tiered-rules flag off). */
export function isMatchUnavailable(err: unknown): boolean {
  return isApiError(err) && err.status === 404;
}

/** One preview query per page of clients (`pages` pages of MATCH_PAGE_SIZE). */
export function useGlobalMatchPreview(ruleId: string, targets: MatchTargetInput[] | undefined, pages: number, enabled: boolean) {
  return useQueries({
    queries: Array.from({ length: pages }, (_, i) => ({
      queryKey: ['practice', 'conditional-rules', ruleId, 'global-match', targets ?? null, i],
      queryFn: () =>
        apiClient<MatchPreview>(`/practice/conditional-rules/${ruleId}/global-match/preview`, {
          method: 'POST',
          body: JSON.stringify({ targets, limit: MATCH_PAGE_SIZE, offset: i * MATCH_PAGE_SIZE }),
        }),
      enabled,
      retry: false,
      staleTime: 0,
      // Re-ranking keeps the table on screen until the new ranks arrive.
      placeholderData: keepPreviousData,
    })),
  });
}

export function useSaveGlobalMatches() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { ruleId: string; choices: MatchChoice[] }) => {
      let saved = 0;
      for (let i = 0; i < input.choices.length; i += SAVE_CHUNK) {
        const out = await apiClient<{ saved: number }>(`/practice/conditional-rules/${input.ruleId}/global-match`, {
          method: 'POST',
          body: JSON.stringify({ choices: input.choices.slice(i, i + SAVE_CHUNK) }),
        });
        saved += out.saved;
      }
      return { saved };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['practice'] }),
  });
}
