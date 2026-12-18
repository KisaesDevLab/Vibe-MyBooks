// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The engine's Sales Tax Liability report (sales-tax-liability-v2) answers
// {agencies: [{name, items: [...], totals}], totals}, not a flat `data`
// list. These rows are that answer as one table: a row per tax item under
// its agency, then a total row.

type Amount = string | number | null | undefined;

interface LiabilityFigures {
  taxableSales?: Amount; collected?: Amount; adjustments?: Amount; paid?: Amount; owedAtEnd?: Amount;
}
interface LiabilityItem extends LiabilityFigures { name?: string | null; rate?: Amount }
interface LiabilityAgency { name?: string | null; items?: LiabilityItem[] }

export interface SalesTaxLiabilityRow {
  [key: string]: unknown;
  agency: string; item: string; rate: string;
  taxableSales: Amount; collected: Amount; adjustments: Amount; paid: Amount; owedAtEnd: Amount;
}

function ratePercent(rate: Amount): string {
  if (rate === null || rate === undefined || rate === '') return '';
  const n = Number(rate);
  if (!Number.isFinite(n)) return '';
  // Stored as a fraction (0.0825) to 6 places; shown as a percent without trailing zeros.
  return `${Number((n * 100).toFixed(4))}%`;
}

const figures = (f: LiabilityFigures | undefined) => ({
  taxableSales: f?.taxableSales ?? 0, collected: f?.collected ?? 0, adjustments: f?.adjustments ?? 0,
  paid: f?.paid ?? 0, owedAtEnd: f?.owedAtEnd ?? 0,
});

export function salesTaxLiabilityRows(data: unknown): SalesTaxLiabilityRow[] {
  if (!data || typeof data !== 'object') return [];
  const d = data as { agencies?: LiabilityAgency[]; totals?: LiabilityFigures };
  const rows: SalesTaxLiabilityRow[] = [];
  for (const agency of d.agencies ?? []) {
    for (const item of agency.items ?? []) {
      rows.push({ agency: agency.name ?? 'No agency', item: item.name ?? '', rate: ratePercent(item.rate), ...figures(item) });
    }
  }
  if (rows.length === 0) return [];
  rows.push({ agency: 'Total', item: '', rate: '', ...figures(d.totals) });
  return rows;
}
