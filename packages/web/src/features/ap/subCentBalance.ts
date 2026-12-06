// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { formatMoneyWith } from '../../utils/money';

// Balances saved before the engine's whole-cent rule can carry a fraction of
// a cent (a bill of 100.005). Payments must be whole cents, so Pay Bills
// offers the whole-cent part (rounding up would pay more than is owed and be
// refused), and the engine writes the last fraction off to the bill discount
// account. String arithmetic only: parseFloat('100.005').toFixed(2) can go
// either way.

const DECIMAL = /^(-?)(\d+)(?:\.(\d*))?$/;

/** The amount cut down to whole cents: '100.0050' -> '100.00'. Unparseable text gives '0.00'. */
export function wholeCentsDown(text: string): string {
  const m = DECIMAL.exec(text.trim());
  if (!m) return '0.00';
  const [, sign, whole, frac = ''] = m;
  const cents = (frac + '00').slice(0, 2);
  const out = `${whole!.replace(/^0+(?=\d)/, '')}.${cents}`;
  return sign && out !== '0.00' ? `-${out}` : out;
}

/** The part past whole cents, e.g. '0.005' for '100.0050'; null when there is none. */
export function subCentPart(text: string): string | null {
  const m = DECIMAL.exec(text.trim());
  if (!m) return null;
  const rest = (m[3] ?? '').slice(2).replace(/0+$/, '');
  return rest ? `0.00${rest}` : null;
}

/** The stored balance as shown: two places, or every place when it has a fraction of a cent. */
export function displayBalance(text: string): string {
  const part = subCentPart(text);
  if (!part) return wholeCentsDown(text);
  const m = DECIMAL.exec(text.trim())!;
  const frac = (m[3] ?? '').replace(/0+$/, '');
  return `${m[1]}${m[2]!.replace(/^0+(?=\d)/, '')}.${frac}`;
}

/**
 * The stored balance as money text: '$1,450.00', or every place when it
 * has a fraction of a cent ('$1,450.005'), so nothing is hidden.
 */
export function displayBalanceMoney(text: string): string {
  const shown = displayBalance(text);
  const places = shown.split('.')[1]?.length ?? 2;
  return formatMoneyWith(shown, { decimals: Math.max(2, places) });
}
