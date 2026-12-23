// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useCallback, useState } from 'react';
import { useCompanySettings } from '../../api/hooks/useCompany';

export type ReportBasis = 'accrual' | 'cash';

function readStored(key: string): ReportBasis | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return null;
    const v: unknown = JSON.parse(raw);
    return v === 'cash' || v === 'accrual' ? v : null;
  } catch {
    return null;
  }
}

/**
 * The Basis control of a report.
 *
 * Reports used to open on Accrual whatever the company's accounting method
 * was. Now, in this order:
 *   1. the choice already made in this tab for this report (session storage,
 *      same key and format the reports used before), else
 *   2. the company's accounting method (Settings > Preferences), else
 *   3. accrual.
 *
 * Nothing is written to session storage until the user changes the control,
 * so a remembered choice always wins and a late-loading setting can never
 * overwrite it. `ready` is false only while there is no remembered choice
 * and the company setting has not answered yet: hold the report's first
 * fetch until then, so it is not fetched on accrual and again on cash.
 */
export function useReportBasis(key: string): { basis: ReportBasis; setBasis: (next: ReportBasis) => void; ready: boolean } {
  const [chosen, setChosen] = useState<ReportBasis | null>(() => readStored(key));
  const settings = useCompanySettings();

  const setBasis = useCallback((next: ReportBasis) => {
    setChosen(next);
    try {
      window.sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage full or switched off: the choice still holds in memory */
    }
  }, [key]);

  const companyDefault: ReportBasis = settings.data?.settings?.accountingMethod === 'cash' ? 'cash' : 'accrual';
  // Only a first load that is really under way holds the report back: not a
  // settings call that is failing and retrying, and not one that is not running.
  const settingsAnswered = !settings.isLoading || settings.failureCount > 0;

  return {
    basis: chosen ?? companyDefault,
    setBasis,
    ready: chosen !== null || settingsAnswered,
  };
}
