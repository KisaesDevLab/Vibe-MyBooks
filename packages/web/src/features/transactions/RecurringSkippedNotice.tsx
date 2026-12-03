// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Recurring entries the scheduler could not enter. The engine records each
// one with a reason (GET /recurring/attention) and moves on to the next
// date; without this notice a missed entry was invisible.

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { apiClient } from '../../api/client';

interface SkippedOccurrence {
  templateId: string;
  templateName: string;
  occurrenceDate: string;
  reason: string;
}

interface AttentionResponse {
  skipped?: SkippedOccurrence[];
  skippedTotal?: number;
}

const REASONS: Record<string, string> = {
  CLOSED_PERIOD: 'the date is in a closed period',
  INVALID_ACCOUNT: 'an account it uses is inactive or missing',
  INVALID_CONTACT: 'a customer or vendor it uses is inactive or missing',
  INVALID_TAG: 'a tag it uses is inactive or missing',
  TEMPLATE_SOURCE_MISSING: 'the original transaction was voided or deleted',
  CHECK_NUMBER: 'its check number could not be assigned',
  VALIDATION: 'the entry was refused (for example an amount with a fraction of a cent, or an entry that no longer balances)',
  AUTO_UNSUPPORTED: 'this kind of entry is not entered automatically',
  NEEDS_CHECK: 'it may have been entered just before an interruption; check the register for that date',
  PERMISSION: 'its owner no longer has the right to post it',
};

export function skippedReasonText(reason: string): string {
  return REASONS[reason] ?? 'it could not be entered';
}

export function RecurringSkippedNotice() {
  const { data } = useQuery({
    queryKey: ['recurring', 'attention'],
    queryFn: () => apiClient<AttentionResponse>('/recurring/attention'),
    // The notice is extra information: a failure here must not break the page.
    retry: false,
  });
  const skipped = data?.skipped ?? [];
  if (skipped.length === 0) return null;
  const more = (data?.skippedTotal ?? skipped.length) - skipped.length;
  return (
    <div role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" />
        {skipped.length === 1 ? '1 recurring entry was not entered' : `${skipped.length} recurring entries were not entered`}
      </p>
      <ul className="mt-2 space-y-1">
        {skipped.map((s) => (
          <li key={`${s.templateId}-${s.occurrenceDate}`}>
            <span className="font-medium">{s.templateName}</span>, {s.occurrenceDate}: {skippedReasonText(s.reason)}.
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-2">And {more} more.</p>}
      <p className="mt-2 text-amber-800">Fix the cause, then enter the transaction for that date by hand. The schedule has moved on to its next date.</p>
    </div>
  );
}
