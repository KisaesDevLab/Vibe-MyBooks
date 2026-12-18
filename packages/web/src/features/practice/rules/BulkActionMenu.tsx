// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, EyeOff, Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import {
  useDeleteConditionalRule,
  useUpdateConditionalRule,
} from '../../../api/hooks/useConditionalRules';

interface Props {
  selectedIds: string[];
  onClear: () => void;
}

// Same key the rule hooks invalidate (a literal, so tests that mock the hooks
// module need not provide it).
const RULES_KEY = ['practice', 'conditional-rules'] as const;

// Phase 5a §5.1 — bulk enable / disable / delete. Each action
// fans out one mutation per selected id (the existing CRUD
// endpoints are single-row only). Alternatives like a bulk
// endpoint are deferred. The per-row mutations skip their own cache
// invalidation; the rules list is invalidated once after the batch
// settles (also on partial failure), not once per row.
export function BulkActionMenu({ selectedIds, onClear }: Props) {
  const qc = useQueryClient();
  const update = useUpdateConditionalRule({ skipInvalidate: true });
  const remove = useDeleteConditionalRule({ skipInvalidate: true });
  const [busy, setBusy] = useState(false);

  if (selectedIds.length === 0) return null;

  const setActive = async (active: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const results = await Promise.allSettled(
        selectedIds.map((id) => update.mutateAsync({ id, patch: { active } })),
      );
      await qc.invalidateQueries({ queryKey: RULES_KEY });
      // Selection stays — enable/disable is in-place, and keeping the rows
      // checked lets the user follow up (e.g. re-enable or delete) without
      // re-selecting.
      if (results.some((r) => r.status === 'rejected')) {
        window.alert('Some rules could not be updated — check the list and retry.');
      }
    } finally {
      setBusy(false);
    }
  };

  const removeAll = async () => {
    if (busy) return;
    if (!window.confirm(`Delete ${selectedIds.length} rule(s)? This removes their audit history too.`)) return;
    setBusy(true);
    try {
      const results = await Promise.allSettled(selectedIds.map((id) => remove.mutateAsync(id)));
      await qc.invalidateQueries({ queryKey: RULES_KEY });
      if (results.some((r) => r.status === 'rejected')) {
        window.alert('Some rules could not be deleted — check the list and retry.');
      } else {
        onClear();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2">
      <span className="text-xs font-medium text-indigo-700">
        {selectedIds.length} selected
      </span>
      <Button variant="secondary" onClick={() => setActive(true)} disabled={busy}>
        <Check className="h-3.5 w-3.5 mr-1" />
        Enable
      </Button>
      <Button variant="secondary" onClick={() => setActive(false)} disabled={busy}>
        <EyeOff className="h-3.5 w-3.5 mr-1" />
        Disable
      </Button>
      <Button variant="danger" onClick={removeAll} disabled={busy}>
        <Trash2 className="h-3.5 w-3.5 mr-1" />
        Delete
      </Button>
      <Button variant="ghost" onClick={onClear}>
        Clear
      </Button>
    </div>
  );
}
