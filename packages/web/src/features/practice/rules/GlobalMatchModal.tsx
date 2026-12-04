// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Ranked matches for a rule that is already Global (just created as Global,
// or opened from Firm → Rules): the same table as Promote to Global, saved
// on its own. Nothing about the rule itself changes.

import { useState } from 'react';
import { Link2, X } from 'lucide-react';
import type { ConditionalRule } from '@kis-books/shared';
import { Button } from '../../../components/ui/Button';
import { useSaveGlobalMatches } from '../../../api/hooks/useGlobalRuleMatch';
import { GlobalMatchPanel, useGlobalMatch } from './GlobalMatchPanel';
import type { MatchPreselect } from './suggestionDraft';

interface Props {
  rule: Pick<ConditionalRule, 'id' | 'name'>;
  /** From a suggested Global rule: each client's account for it, pre-selected. */
  preselect?: MatchPreselect;
  onClose: () => void;
}

export function GlobalMatchModal({ rule, preselect, onClose }: Props) {
  const match = useGlobalMatch(rule.id, true, preselect);
  const save = useSaveGlobalMatches();
  const [error, setError] = useState<string | null>(null);
  const n = match.choices.length;

  const handleSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({ ruleId: rule.id, choices: match.choices });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Matches not saved');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-match-title"
    >
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-sky-600" />
            <h2 id="global-match-title" className="text-lg font-semibold text-gray-900">
              Match {rule.name} at your other clients
            </h2>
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
          {match.unavailable ? (
            <p className="text-sm text-gray-600" data-testid="global-match-unavailable">
              Ranked matching is not available here. Map this rule&apos;s accounts for each client under
              Practice → Client Rules Overview.
            </p>
          ) : (
            <GlobalMatchPanel state={match} saveVerb="save" />
          )}
          {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200">
          <Button variant="secondary" onClick={onClose}>{n > 0 ? 'Cancel' : 'Close'}</Button>
          {!match.unavailable && (
            <Button variant="primary" onClick={handleSave} disabled={n === 0 || save.isPending}>
              {save.isPending ? 'Saving…' : n > 0 ? `Save ${n} ${n === 1 ? 'match' : 'matches'}` : 'Nothing to save'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
