// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Settings as SettingsIcon } from 'lucide-react';
import { useCompanyContext } from '../../../providers/CompanyProvider';
import { useFeatureFlag } from '../../../api/hooks/useFeatureFlag';
import { useFeedReviewSummary } from '../../../api/hooks/useClassificationState';
import { defaultClosePeriod, ClosePeriodSelector } from './ClosePeriodSelector';
import { BucketsTab } from './BucketsTab';
import { FindingsTab } from './FindingsTab';
import { AccrualsTab } from './AccrualsTab';
import { ManualQueueTab } from './ManualQueueTab';
import { ChecklistTab } from './ChecklistTab';
import { ProgressBar } from './ProgressBar';
import { usePermissions } from '../../../api/hooks/usePermissions';

type Tab = 'checklist' | 'buckets' | 'findings' | 'accruals' | 'manual';

// Close Review is the Practice tab landing page: one client, one month.
//   - Company switcher at top (reuses the sidebar one via context)
//   - Close period picker (any month; defaults to the one that just ended)
//   - Progress bar: the month's bank transactions reviewed
//   - Tabs: Overview | Bank feed | Review | Accruals (flag) | Manual queue
//
// When AI_BUCKET_WORKFLOW_V1 is off, the Bank feed tab is disabled
// (the feature-flag switch can be flipped per tenant). The other tabs
// remain so the page isn't empty under that configuration.
export function CloseReviewPage() {
  const { activeCompanyId } = useCompanyContext();
  const bucketWorkflowEnabled = useFeatureFlag('AI_BUCKET_WORKFLOW_V1');
  // Accruals post journal entries: the server guards them with the
  // Transactions permission, so the tab is not offered without it.
  const { can } = usePermissions();
  const accrualsEnabled = useFeatureFlag('ACCRUALS_V1') === true && can('transactions');
  const [period, setPeriod] = useState(() => defaultClosePeriod());
  // Default to the Checklist — it's the workflow driver AND it's
  // flag-independent. (The previous 'buckets' default raced the
  // feature-flag query: the flag is undefined on first render, so a
  // flag-off tenant landed on a disabled tab with a blank content area.)
  const [tab, setTab] = useState<Tab>('checklist');

  // The progress bar tracks the reviewer pass: every bank-feed item dated in
  // the period, reviewed or not (uncategorized ones count as not reviewed).
  // Only fetched when the bank-feed workflow is on — the endpoint is gated.
  const { data: feedReview } = useFeedReviewSummary({
    companyId: activeCompanyId ?? null,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
  }, bucketWorkflowEnabled !== false);
  const progressTotal = feedReview?.periodTotal ?? 0;
  const progressReviewed = feedReview?.reviewed ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Close Review</h1>
          <p className="text-sm text-gray-500">
            One client, one month: clear the bank feed, work the review reports, then sign off.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ClosePeriodSelector value={period} onChange={setPeriod} />
          <Link
            to="/practice/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <SettingsIcon className="h-4 w-4" />
            Thresholds
          </Link>
        </div>
      </div>

      {progressTotal > 0 && (
        <ProgressBar
          remaining={progressTotal - progressReviewed}
          total={progressTotal}
          countAs="reviewed"
          label={`Bank transactions reviewed for ${period.label}`}
        />
      )}

      <div className="flex items-center gap-1 border-b border-gray-200">
        <TabButton
          active={tab === 'checklist'}
          onClick={() => setTab('checklist')}
          label="Overview"
        />
        <TabButton
          active={tab === 'buckets'}
          disabled={bucketWorkflowEnabled === false}
          onClick={() => setTab('buckets')}
          label="Bank feed"
        />
        <TabButton
          active={tab === 'findings'}
          onClick={() => setTab('findings')}
          label="Review"
        />
        {accrualsEnabled && (
          <TabButton
            active={tab === 'accruals'}
            onClick={() => setTab('accruals')}
            label="Accruals"
          />
        )}
        <TabButton
          active={tab === 'manual'}
          onClick={() => setTab('manual')}
          label="Manual queue"
        />
      </div>

      {tab === 'checklist' && (
        <ChecklistTab
          period={period}
          onOpenFindings={() => setTab('findings')}
          onOpenBankFeed={bucketWorkflowEnabled === false ? undefined : () => setTab('buckets')}
        />
      )}
      {tab === 'buckets' && bucketWorkflowEnabled !== false && (
        <BucketsTab
          companyId={activeCompanyId ?? null}
          period={period}
          feedReview={feedReview}
          onChangePeriod={setPeriod}
          onOpenReview={() => setTab('findings')}
        />
      )}
      {tab === 'findings' && <FindingsTab period={period} />}
      {tab === 'accruals' && accrualsEnabled && <AccrualsTab period={period} />}
      {tab === 'manual' && <ManualQueueTab period={period} />}
    </div>
  );
}

function TabButton({
  active,
  disabled,
  onClick,
  label,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        '-mb-px inline-flex items-center gap-1 border-b-2 px-4 py-2 text-sm font-medium transition-colors',
        disabled
          ? 'border-transparent cursor-not-allowed text-gray-300'
          : active
            ? 'border-indigo-600 text-indigo-700'
            : 'border-transparent text-gray-500 hover:text-gray-700',
      )}
      title={disabled ? 'Enable AI_BUCKET_WORKFLOW_V1 to access the Bank feed tab' : undefined}
    >
      {label}
    </button>
  );
}
