// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useImportBankFile } from '../../api/hooks/useBanking';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toaster';
import { X } from 'lucide-react';
import { parseCsvAmount, parseBankCsv } from './bankCsvAmount';

interface BankImportModalProps { onClose: () => void }

/** "Column 2 — Description", or "Column 2" when the header cell is blank. */
export function columnLabel(header: string, i: number): string {
  return header ? `Column ${i + 1} — ${header}` : `Column ${i + 1}`;
}

/**
 * Pick the date, description and amount columns from the header row by
 * name; any not found keep the usual first-three-columns layout.
 */
export function guessCsvMapping(headers: string[]): { date: number; description: number; amount: number } {
  const find = (re: RegExp, fallback: number) => {
    const i = headers.findIndex((h) => re.test(h.trim()));
    return i >= 0 ? i : fallback;
  };
  return {
    date: find(/^(posting |transaction |trans\.? )?date$/i, 0),
    description: find(/^(description|memo|payee|name|details)$/i, 1),
    amount: find(/^amount$/i, 2),
  };
}

export type MoneyOutSign = 'negative' | 'positive';

/**
 * Whether a CSV amount is money in or out, given how the file writes money
 * out. Null for a blank, zero or unreadable amount: the import skips it. The
 * cell is read as the engine reads it ("$1,234.50", "(12.50)", "12.50-" are
 * numbers; a DR / CR marker decides the direction by itself).
 */
export function flowOf(amountText: string | undefined, moneyOut: MoneyOutSign): 'In' | 'Out' | null {
  const parsed = parseCsvAmount(amountText);
  if (!parsed) return null;
  const n = Number(parsed.value);
  if (!Number.isFinite(n) || n === 0) return null;
  if (parsed.direction) return parsed.direction === 'out' ? 'Out' : 'In';
  return (n < 0) === (moneyOut === 'negative') ? 'Out' : 'In';
}

/** The first rows of a bank CSV for the preview: quoted fields may hold
 *  commas and line breaks (a naive split on commas shifted the columns). */
export function previewCsvRows(text: string, max = 6): string[][] {
  return parseBankCsv(text).slice(0, max);
}

export function BankImportModal({ onClose }: BankImportModalProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState('');
  const [preview, setPreview] = useState<string[][]>([]);
  const [mapping, setMapping] = useState({ date: 0, description: 1, amount: 2 });
  // How the file writes money out; most banks use a negative amount.
  const [moneyOut, setMoneyOut] = useState<MoneyOutSign>('negative');
  // Optional import window — only transactions in [startDate, endDate] are imported.
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const importFile = useImportBankFile();
  // The server's refusal, shown in the window (it used to vanish).
  const [importError, setImportError] = useState<string | null>(null);
  const dateRangeInvalid = !!startDate && !!endDate && startDate > endDate;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setImportError(null);

    if (f.name.toLowerCase().endsWith('.csv')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rows = previewCsvRows((ev.target?.result as string) ?? '');
        setPreview(rows);
        setMapping(guessCsvMapping(rows[0] ?? []));
      };
      reader.readAsText(f);
    } else {
      setPreview([]);
    }
  };

  const handleImport = () => {
    if (!file || !accountId || dateRangeInvalid) return;
    setImportError(null);
    importFile.mutate(
      {
        file, accountId, mapping, startDate: startDate || undefined, endDate: endDate || undefined,
        ...(file.name.toLowerCase().endsWith('.csv') ? { moneyOut } : {}),
      },
      {
        onSuccess: (data) => {
          // Subtle degradation warning: the rows imported fine, but the AI
          // description cleanup failed and regex-only cleaning was used.
          if ((data.cleansing?.aiFailed ?? 0) > 0) {
            const n = data.cleansing!.aiFailed;
            toast.info(
              `AI cleanup unavailable — ${n} description${n === 1 ? '' : 's'} kept regex-only cleaning.`,
              { detail: data.cleansing!.firstError },
            );
          }
          // An OFX file reused a bank transaction id: every line imported,
          // but one may be a line the bank listed twice.
          if (data.warning) toast.info(data.warning);
          // Rows the engine could not read (bad date or amount) are counted, not hidden.
          if ((data.skippedRows ?? 0) > 0) {
            const n = data.skippedRows!;
            toast.info(`${n} row${n === 1 ? '' : 's'} could not be read (no date, or an amount that is blank, zero or not a number) and ${n === 1 ? 'was' : 'were'} skipped.`, { durationMs: 9000 });
          }
          onClose();
          navigate('/banking/feed');
        },
        onError: (err) => setImportError(err instanceof Error && err.message ? err.message : 'The file could not be imported.'),
      },
    );
  };

  const isCsv = file?.name.toLowerCase().endsWith('.csv');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold">Import Bank Transactions</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-auto flex-1">
          <AccountSelector label="Bank Account" value={accountId} onChange={setAccountId} accountTypeFilter={['asset', 'liability']} required />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">File (CSV, OFX, QFX)</label>
            <input type="file" accept=".csv,.ofx,.qfx" onChange={handleFileChange} className="text-sm" />
          </div>

          {/* Optional import date range — limits which transactions are imported. */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Import date range <span className="font-normal text-gray-400">(optional)</span></label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">From</label>
                <input type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">To</label>
                <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" />
              </div>
            </div>
            {dateRangeInvalid
              ? <p className="text-xs text-red-600 mt-1">From date must be on or before the To date.</p>
              : <p className="text-xs text-gray-400 mt-1">Leave blank to import all transactions in the file.</p>}
          </div>

          {isCsv && preview.length > 0 && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Date Column</label>
                  <select value={mapping.date} onChange={(e) => setMapping((m) => ({ ...m, date: +e.target.value }))}
                    className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm">
                    {preview[0]?.map((h, i) => <option key={i} value={i}>{columnLabel(h, i)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Description Column</label>
                  <select value={mapping.description} onChange={(e) => setMapping((m) => ({ ...m, description: +e.target.value }))}
                    className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm">
                    {preview[0]?.map((h, i) => <option key={i} value={i}>{columnLabel(h, i)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Amount Column</label>
                  <select value={mapping.amount} onChange={(e) => setMapping((m) => ({ ...m, amount: +e.target.value }))}
                    className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm">
                    {preview[0]?.map((h, i) => <option key={i} value={i}>{columnLabel(h, i)}</option>)}
                  </select>
                </div>
              </div>
              <fieldset>
                <legend className="block text-xs font-medium text-gray-500 mb-1">Money out in this file is</legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="money-out" value="negative" checked={moneyOut === 'negative'} onChange={() => setMoneyOut('negative')} />
                    Negative <span className="text-gray-500">(most banks)</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="money-out" value="positive" checked={moneyOut === 'positive'} onChange={() => setMoneyOut('positive')} />
                    Positive
                  </label>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Check the In / Out column below: a payment or fee should read Out, a deposit In.
                </p>
              </fieldset>
              <div className="border rounded-lg overflow-auto max-h-40">
                <table className="min-w-full text-xs">
                  <tbody className="divide-y divide-gray-200">
                    {preview.map((row, i) => {
                      const flow = i === 0 ? null : flowOf(row[mapping.amount], moneyOut);
                      return (
                        <tr key={i} className={i === 0 ? 'bg-gray-50 font-medium' : ''}>
                          {row.map((cell, j) => <td key={j} className="px-3 py-1">{cell}</td>)}
                          <td className={'px-3 py-1 ' + (flow === 'Out' ? 'text-red-600' : flow === 'In' ? 'text-green-700' : '')} data-testid={i === 0 ? undefined : 'flow'}>
                            {i === 0 ? 'In / Out' : flow ?? 'skipped'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {importError && (
          <p role="alert" className="mx-6 mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            Nothing was imported. {importError}
          </p>
        )}

        <div className="flex justify-end gap-3 px-6 py-4 border-t">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleImport} disabled={!file || !accountId || dateRangeInvalid} loading={importFile.isPending}>Import</Button>
        </div>
      </div>
    </div>
  );
}
