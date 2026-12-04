// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { ArrowUp, AlertTriangle, X } from 'lucide-react';
import type { ConditionalRule, RuleScope } from '@kis-books/shared';
import { Button } from '../../../components/ui/Button';
import { usePromoteConditionalRule } from '../../../api/hooks/useConditionalRules';
import { useAccounts } from '../../../api/hooks/useAccounts';
import { useSaveGlobalMatches } from '../../../api/hooks/useGlobalRuleMatch';
import { TierBadge } from './TierBadge';
import { GlobalMatchPanel, useGlobalMatch } from './GlobalMatchPanel';

interface Props {
  rule: ConditionalRule;
  onClose: () => void;
  onSuccess?: () => void;
}

const NEXT_TIER: Record<RuleScope, RuleScope | null> = {
  tenant_user: 'tenant_firm',
  tenant_firm: 'global_firm',
  global_firm: null,
};

/** Every account a rule's actions point at (set_account, splits, if/then/else branches). */
export function ruleTargetAccountIds(actions: unknown): string[] {
  const ids = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'accountId' && typeof x === 'string' && x) ids.add(x);
        else walk(x);
      }
    }
  };
  walk(actions);
  return [...ids];
}

// 3-tier rules plan, Phase 5 — Promote modal. Walks the user
// through the tier change. The tenant_firm → global_firm step
// surfaces a warning about action-target portability (UUIDs
// stored in the rule are tenant-specific; global rules need
// system_tag rebinding via the Phase-4 resolver, and any
// account without a system_tag will be skipped at fire time).
export function PromoteRuleModal({ rule, onClose, onSuccess }: Props) {
  const next = NEXT_TIER[rule.scope];
  const [confirmActionShapes, setConfirmActionShapes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const promote = usePromoteConditionalRule();
  const isPromoteToGlobal = next === 'global_firm';
  const accounts = useAccounts({ limit: 500, offset: 0 });
  // Ranked matches at the other clients (engine #146); an older engine
  // answers 404 and the dialog keeps its plain warning.
  const match = useGlobalMatch(rule.id, isPromoteToGlobal);
  const saveMatches = useSaveGlobalMatches();
  const showMatches = isPromoteToGlobal && !match.unavailable;

  if (!next) return null;

  // Accounts this rule sets with neither a system tag nor a standard tag
  // (engine migration 0303; absent on an older engine): other clients match
  // them only through a mapping.
  const targets = ruleTargetAccountIds(rule.actions);
  const byId = new Map((accounts.data?.data ?? []).map((a) => [a.id, a]));
  const hasTag = (a: { systemTag: string | null; standardTag?: string | null }) => !!(a.systemTag || a.standardTag);
  const untagged = targets.map((id) => byId.get(id)).filter((a) => a && !hasTag(a)).map((a) => a!.name);

  const choices = isPromoteToGlobal ? match.choices : [];

  const handlePromote = async () => {
    setError(null);
    // Save the picks first; if that fails, the rule is not promoted.
    if (choices.length > 0) {
      try {
        await saveMatches.mutateAsync({ ruleId: rule.id, choices });
      } catch (err) {
        setError(`Matches not saved, so the rule was not promoted: ${err instanceof Error ? err.message : 'save failed'}`);
        return;
      }
    }
    try {
      await promote.mutateAsync({
        id: rule.id,
        confirmActionShapes: isPromoteToGlobal ? confirmActionShapes : undefined,
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Promote failed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promote-rule-title"
    >
      <div
        className={`bg-white rounded-lg shadow-xl w-full ${showMatches ? 'max-w-3xl' : 'max-w-md'} flex flex-col max-h-[90vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <ArrowUp className="h-5 w-5 text-sky-600" />
            <h2 id="promote-rule-title" className="text-lg font-semibold text-gray-900">Promote rule</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto">
          <p className="text-sm text-gray-700">
            Move <span className="font-medium">{rule.name}</span> from{' '}
            <TierBadge scope={rule.scope} /> to <TierBadge scope={next} />.
          </p>

          {isPromoteToGlobal && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 flex gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 flex flex-col gap-2">
                <p>
                  Global rules apply to every client your firm manages. Each client has its own
                  chart of accounts, so at another client an account the rule sets is matched by
                  the mapping you choose under Practice → Client Rules Overview, or else by its
                  standard account tag. Where neither applies, the action is skipped there.
                </p>
                {untagged.length > 0 && (
                  <p className="font-medium" data-testid="untagged-targets">
                    {untagged.join(', ')} {untagged.length === 1 ? 'has' : 'have'} no standard tag. This
                    rule uses {untagged.length === 1 ? 'it' : 'them'} here as is; at your other clients it
                    sets {untagged.length === 1 ? 'it' : 'them'} only once mapped in Client Rules Overview.
                  </p>
                )}
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={confirmActionShapes}
                    onChange={(e) => setConfirmActionShapes(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I understand an account is set at another client only where it is mapped
                    or has a matching standard tag.
                  </span>
                </label>
              </div>
            </div>
          )}

          {isPromoteToGlobal && <GlobalMatchPanel state={match} />}

          {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handlePromote}
            disabled={
              promote.isPending || saveMatches.isPending || (isPromoteToGlobal && !confirmActionShapes)
            }
          >
            {saveMatches.isPending
              ? 'Saving matches…'
              : promote.isPending
                ? 'Promoting…'
                : choices.length > 0
                  ? `Save ${choices.length} ${choices.length === 1 ? 'match' : 'matches'} and promote`
                  : `Promote to ${NEXT_TIER[rule.scope] === 'tenant_firm' ? 'Firm' : 'Global'}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
