// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// How a bank CSV's amount cell is read for the import preview. This MUST
// stay in step with the engine's parseCsvAmount
// (engine/packages/api/src/utils/bank-csv.ts): the preview's In / Out /
// skipped column is only honest while both read a cell the same way.

export interface CsvAmount {
  /** The number as the file writes it: a plain signed decimal string. */
  value: string;
  /** Set when the cell itself says which way the money went (DR / CR). */
  direction?: 'in' | 'out';
}

/**
 * Reads "1,234.50", "$12.50", "(12.50)", "12.50-", "12.50 DR", "12.50 CR".
 * Parentheses and a trailing minus mean negative. DR is money out of the
 * account, CR is money in, whatever sign convention the file uses. Null
 * when the cell is not a number.
 */
export function parseCsvAmount(raw: string | undefined | null): CsvAmount | null {
  let s = (raw ?? '').trim();
  if (!s) return null;
  let direction: 'in' | 'out' | undefined;
  const marker = /^(CR|DR)\b\.?\s*|\s*\b(CR|DR)\.?$/i.exec(s);
  if (marker) {
    direction = (marker[1] ?? marker[2])!.toUpperCase() === 'DR' ? 'out' : 'in';
    s = s.replace(marker[0], '').trim();
  }
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1).trim(); }
  if (s.endsWith('-')) { negative = !negative; s = s.slice(0, -1).trim(); }
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1).trim(); } else if (s.startsWith('+')) s = s.slice(1).trim();
  // Currency sign, spaces and thousands commas.
  s = s.replace(/[$€£\s]/g, '');
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1); }
  s = s.replace(/,/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  if (s.startsWith('.')) s = `0${s}`;
  if (s.endsWith('.')) s = s.slice(0, -1);
  const isZero = /^0*(\.0*)?$/.test(s);
  return { value: `${negative && !isZero ? '-' : ''}${s}`, ...(direction ? { direction } : {}) };
}

/**
 * Splits a bank CSV into records for the preview, exactly as the engine's
 * parseBankCsv does (engine/packages/api/src/utils/bank-csv.ts; keep both in
 * step). A field that STARTS with a quote may hold commas, doubled quotes
 * and line breaks; a quote in the middle of an unquoted field is an ordinary
 * character (HOME DEPOT 2" PVC). Blank records are skipped and fields are
 * trimmed. A quoted field that never ends is read to the end of the file
 * here; the server refuses such a file with a clear message.
 */
export function parseBankCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstBreak = src.search(/[\r\n]/);
  const delim = (firstBreak === -1 ? src : src.slice(0, firstBreak)).includes('\t') ? '\t' : ',';

  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;
  // True once the field's quoted part has closed: later quotes are ordinary.
  let quoted = false;
  let quoteStartRecord = 0;
  const endField = (): void => { record.push(field.trim()); field = ''; quoted = false; };
  const endRecord = (): void => {
    endField();
    if (record.some((c) => c !== '')) records.push(record);
    record = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (inQuotes) {
      if (ch !== '"') field += ch;
      else if (src[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; quoted = true; }
      continue;
    }
    if (ch === '"' && !quoted && field.trim() === '') {
      inQuotes = true;
      field = '';
      quoteStartRecord = records.length + 1;
    } else if (ch === delim) endField();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      endRecord();
    } else field += ch;
  }
  void quoteStartRecord;
  if (field !== '' || record.length > 0) endRecord();
  return records;
}
