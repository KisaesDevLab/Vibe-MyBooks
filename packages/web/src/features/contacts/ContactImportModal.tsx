// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, type ChangeEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { useImportContacts } from '../../api/hooks/useContacts';
import { X } from 'lucide-react';
import { parseCsv } from '../accounts/AccountImportModal';

interface ContactImportModalProps {
  defaultType: string;
  onClose: () => void;
}

export interface ParsedRow {
  displayName: string;
  email: string;
  phone: string;
  companyName: string;
}

/**
 * The contacts in a CSV file with columns Name, Email, Phone, Company and a
 * header row. Quoted fields may hold commas ("Smith, John"), doubled quotes
 * and line breaks. Rows with no name are skipped. Null when the file has no
 * data row.
 */
export function parseContactCsv(text: string): ParsedRow[] | null {
  const records = parseCsv(text);
  if (records.length < 2) return null;
  const parsed: ParsedRow[] = [];
  for (const cols of records.slice(1)) {
    const cell = (n: number) => (cols[n] ?? '').trim();
    if (cell(0)) parsed.push({ displayName: cell(0), email: cell(1), phone: cell(2), companyName: cell(3) });
  }
  return parsed;
}

export function ContactImportModal({ defaultType, onClose }: ContactImportModalProps) {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [error, setError] = useState('');
  const importContacts = useImportContacts();

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseContactCsv(text);
      if (parsed === null) {
        setRows([]);
        setError('CSV must have a header row and at least one data row');
        return;
      }
      setRows(parsed);
      setError('');
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    importContacts.mutate(
      { contacts: rows, contactType: defaultType },
      { onSuccess: onClose },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Import Contacts from CSV</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-auto flex-1">
          <p className="text-sm text-gray-600">
            Upload a CSV with columns: Name, Email, Phone, Company
          </p>
          <input type="file" accept=".csv" onChange={handleFileChange} className="text-sm" />

          {error && <p className="text-sm text-red-600">{error}</p>}

          {rows.length > 0 && (
            <div className="border rounded-lg overflow-auto max-h-64">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left">Name</th>
                    <th className="px-4 py-2 text-left">Email</th>
                    <th className="px-4 py-2 text-left">Phone</th>
                    <th className="px-4 py-2 text-left">Company</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2">{r.displayName}</td>
                      <td className="px-4 py-2">{r.email}</td>
                      <td className="px-4 py-2">{r.phone}</td>
                      <td className="px-4 py-2">{r.companyName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {importContacts.error && (
            <p role="alert" className="text-sm text-red-600">
              The contacts were not imported. {importContacts.error.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleImport} disabled={rows.length === 0} loading={importContacts.isPending}>
            Import {rows.length} contacts
          </Button>
        </div>
      </div>
    </div>
  );
}
