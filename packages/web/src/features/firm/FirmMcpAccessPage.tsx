// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm -> MCP access: which managed clients AI assistants may reach over
// MCP, switched for several clients at once. AI consent is shown with a way
// to the client's own AI settings; it is never accepted from here.

import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle, ExternalLink, Search, XCircle } from 'lucide-react';
import { isApiError } from '../../api/client';
import { useFirm } from '../../api/hooks/useFirms';
import {
  useFirmMcpAccess, useSetFirmMcpAccess, type ClientMcpState, type FirmMcpClient, type McpChangeResult,
} from '../../api/hooks/useMcpAccess';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Pagination } from '../../components/ui/Pagination';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useSwitchAndOpen } from '../../hooks/useSwitchAndOpen';
import { FirmTabs } from './FirmTabs';

const PAGE_SIZE = 25;
/** The server takes at most this many clients in one change. */
const MAX_SELECTED = 100;

const STATE: Record<ClientMcpState, { label: string; className: string }> = {
  on: { label: 'On', className: 'bg-green-100 text-green-800' },
  off: { label: 'Off', className: 'bg-gray-100 text-gray-700' },
  partly: { label: 'Partly on', className: 'bg-amber-100 text-amber-800' },
  no_company: { label: 'No company', className: 'bg-gray-100 text-gray-500' },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Selected = Pick<FirmMcpClient, 'name' | 'mcp'>;

function confirmMessage(selected: Selected[], enabled: boolean): string {
  const names = selected.slice(0, 5).map((c) => c.name).join(', ') + (selected.length > 5 ? ` and ${selected.length - 5} more` : '');
  const count = (s: ClientMcpState) => selected.filter((c) => c.mcp === s).length;
  const now = (['on', 'partly', 'off'] as const).filter((s) => count(s) > 0).map((s) => `${count(s)} ${STATE[s].label.toLowerCase()}`).join(', ');
  return `${names}. Now: ${now}. Every company in each client file is switched ${enabled ? 'on' : 'off'}. ` + (enabled
    ? 'People who connect an AI assistant can then work in these clients with the rights they already have there. '
      + 'This does not accept AI consent: Practice tools stay refused in a company until its AI consent is accepted. '
      + "A client's owner can switch MCP off again in Company Profile."
    : 'AI assistants connected through MCP are refused in these clients from their next request. AI consent does not change.');
}

export function FirmMcpAccessPage() {
  const { firmId = '' } = useParams<{ firmId: string }>();
  const firm = useFirm(firmId || null);
  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText, 300);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<ReadonlyMap<string, Selected>>(new Map());
  const [confirming, setConfirming] = useState<boolean | null>(null);
  const [outcome, setOutcome] = useState<{ enabled: boolean; results: McpChangeResult[]; names: ReadonlyMap<string, Selected> } | null>(null);
  const list = useFirmMcpAccess(firmId, { search, limit: PAGE_SIZE, offset });
  const change = useSetFirmMcpAccess(firmId);
  const switchAndOpen = useSwitchAndOpen();

  if (!firmId) return null;
  const clients = list.data?.clients ?? [];
  const selectable = clients.filter((c) => !c.blocked);
  const allOnPage = selectable.length > 0 && selectable.every((c) => selected.has(c.tenantId));
  const someOnPage = selectable.some((c) => selected.has(c.tenantId));

  const toggle = (rows: FirmMcpClient[], on: boolean) => {
    const next = new Map(selected);
    for (const c of rows) {
      if (on) next.set(c.tenantId, { name: c.name, mcp: c.mcp });
      else next.delete(c.tenantId);
    }
    setSelected(next);
  };

  const apply = (enabled: boolean) => {
    const names = selected;
    setConfirming(null);
    setOutcome(null);
    change.mutate({ tenantIds: [...names.keys()], enabled }, {
      onSuccess: ({ results }) => {
        setOutcome({ enabled, results, names });
        setSelected(new Map());
      },
    });
  };

  const forbidden = isApiError(list.error) && list.error.status === 403;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold text-gray-900">{firm.data?.name ?? 'Firm'}</h1>
        <FirmTabs firmId={firmId} active="mcp" />
      </header>

      <div>
        <h2 className="text-base font-semibold text-gray-900">MCP access</h2>
        <p className="text-sm text-gray-600">
          Choose which clients AI assistants such as Claude can work in. A client counts as on only when every company in its file is on.{' '}
          <Link to="/help/firm-mcp-access" className="text-primary-600 hover:text-primary-700">How this works</Link>
        </p>
      </div>

      {forbidden ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {isApiError(list.error) && list.error.code === 'FIRM_SUPER_ADMIN_MANAGED'
            ? 'This firm is managed by the system administrator. Only a super admin can manage MCP access for its clients.'
            : 'Only a firm admin or a super admin can manage MCP access. Ask a firm admin.'}
        </div>
      ) : (
        <>
          {list.data && !list.data.systemMcpEnabled && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              MCP is off for the whole system, so no client can be reached yet. A super admin can turn it on under Admin &gt; MCP / API.
            </div>
          )}

          {outcome && <Outcome {...outcome} onClose={() => setOutcome(null)} />}
          {change.isError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              The change did not finish: {change.error.message} Some clients may already be changed. The list below shows how they are now.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                aria-label="Search clients"
                placeholder="Search clients or companies"
                value={searchText}
                onChange={(e) => { setSearchText(e.target.value); setOffset(0); }}
                className="w-full rounded-md border border-gray-300 bg-white py-1.5 pl-8 pr-2 text-sm"
              />
            </div>
            <span className="text-sm text-gray-600" aria-live="polite">{selected.size} selected</span>
            {selected.size > 0 && (
              <button type="button" className="text-sm text-primary-600 hover:text-primary-700" onClick={() => setSelected(new Map())}>Clear</button>
            )}
            <div className="flex gap-2 sm:ml-auto">
              <Button size="sm" disabled={selected.size === 0 || selected.size > MAX_SELECTED} loading={change.isPending} onClick={() => setConfirming(true)}>
                Switch MCP on
              </Button>
              <Button size="sm" variant="secondary" disabled={selected.size === 0 || selected.size > MAX_SELECTED} loading={change.isPending} onClick={() => setConfirming(false)}>
                Switch MCP off
              </Button>
            </div>
          </div>
          {selected.size > MAX_SELECTED && (
            <p role="alert" className="text-sm text-amber-800">Select at most {MAX_SELECTED} clients at a time.</p>
          )}

          {list.isLoading ? (
            <LoadingSpinner className="py-12" />
          ) : list.isError ? (
            <ErrorMessage message="Could not load the clients." onRetry={() => void list.refetch()} />
          ) : clients.length === 0 ? (
            <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-sm text-gray-500">
              {search.trim() ? `No client matches "${search.trim()}".`
                : offset > 0 ? <button type="button" className="text-primary-600" onClick={() => setOffset(0)}>Nothing on this page. Go to the first page.</button>
                : 'This firm manages no clients yet. Assign them under Managed tenants.'}
            </div>
          ) : (
            <div className={`overflow-x-auto rounded-lg border border-gray-200 bg-white ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-left text-xs uppercase tracking-wider text-gray-500">
                    <th className="w-10 px-3 py-2">
                      <PageCheckbox checked={allOnPage} partly={someOnPage && !allOnPage} disabled={selectable.length === 0} onChange={(on) => toggle(selectable, on)} />
                    </th>
                    <th className="px-3 py-2">Client</th>
                    <th className="px-3 py-2">MCP</th>
                    <th className="px-3 py-2">AI consent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {clients.map((c) => (
                    <tr key={c.tenantId} className="align-top">
                      <td className="px-3 py-2">
                        <input
                          type="checkbox" aria-label={`Select ${c.name}`} checked={selected.has(c.tenantId)} disabled={!!c.blocked}
                          onChange={(e) => toggle([c], e.target.checked)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-medium text-gray-900">{c.name}</p>
                        {c.companyCount > 1 && (
                          <p className="text-xs text-gray-500">
                            {c.companies.map((x) => `${x.name} (${x.mcpEnabled ? 'on' : 'off'})`).join(', ')}
                            {c.hiddenCompanies > 0 && `${c.companies.length > 0 ? ', and ' : ''}${plural(c.hiddenCompanies, 'company', 'companies')} you cannot open`}
                          </p>
                        )}
                        {c.blocked && <p className="text-xs text-amber-700">{c.blocked.message}</p>}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATE[c.mcp].className}`}>{STATE[c.mcp].label}</span>
                      </td>
                      <td className="px-3 py-2">
                        <ConsentCell client={c} onOpen={() => void switchAndOpen(c.tenantId, '/settings/ai')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pagination total={list.data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} unit="clients" />}
          <p className="text-xs text-gray-500">
            AI consent is accepted one company at a time, in the client&apos;s own AI settings. It cannot be accepted from this page.
          </p>
        </>
      )}

      <ConfirmDialog
        open={confirming !== null}
        title={`Switch MCP ${confirming ? 'on' : 'off'} for ${plural(selected.size, 'client')}?`}
        message={confirmMessage([...selected.values()], confirming === true)}
        confirmLabel={`Switch ${confirming ? 'on' : 'off'}`}
        variant={confirming ? 'primary' : 'danger'}
        onCancel={() => setConfirming(null)}
        onConfirm={() => apply(confirming === true)}
      />
    </div>
  );
}

function PageCheckbox({ checked, partly, disabled, onChange }: { checked: boolean; partly: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = partly; }, [partly]);
  return <input ref={ref} type="checkbox" aria-label="Select all on this page" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}

function ConsentCell({ client, onOpen }: { client: FirmMcpClient; onOpen: () => void }) {
  if (client.companyCount === 0) return <span className="text-gray-400">-</span>;
  const reasons = client.companies.map((c) => c.aiConsent);
  const label = client.aiConsentOk === client.companyCount ? 'Accepted'
    : client.aiConsentOk > 0 ? `Accepted by ${client.aiConsentOk} of ${client.companyCount} companies`
    : reasons.includes('system_disabled') ? 'AI is off for the whole system'
    : reasons.includes('system_disclosure_not_accepted') ? 'Waiting for the system AI disclosure'
    : reasons.length > 0 && reasons.every((r) => r === 'consent_stale') ? 'Has to be accepted again'
    : 'Not accepted';
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className={client.aiConsentOk === client.companyCount ? 'text-green-700' : 'text-gray-700'}>{label}</span>
      {client.canOpen && (
        <button type="button" onClick={onOpen} aria-label={`Open AI settings of ${client.name}`} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700">
          Open AI settings <ExternalLink className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function Outcome({ enabled, results, names, onClose }: {
  enabled: boolean; results: McpChangeResult[]; names: ReadonlyMap<string, Selected>; onClose: () => void;
}) {
  const failed = results.filter((r) => r.status === 'failed');
  const changed = results.filter((r) => r.status === 'changed').length;
  const unchanged = results.filter((r) => r.status === 'unchanged').length;
  const state = enabled ? 'on' : 'off';
  return (
    <section role="status" aria-label="Result" className={`rounded-lg border p-3 text-sm ${failed.length > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-green-200 bg-green-50 text-green-800'}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          MCP switched {state} for {plural(changed, 'client')}.
          {unchanged > 0 && ` ${plural(unchanged, 'client was', 'clients were')} already ${state}.`}
          {failed.length > 0 && ` ${plural(failed.length, 'client was', 'clients were')} not changed.`}
        </p>
        <button type="button" onClick={onClose} className="shrink-0 text-xs underline">Dismiss</button>
      </div>
      <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
        {[...failed, ...results.filter((r) => r.status !== 'failed')].map((r) => (
          <li key={r.tenantId} className="flex items-start gap-1.5">
            {r.status === 'failed' ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" /> : <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />}
            <span>
              {r.name ?? names.get(r.tenantId)?.name ?? 'Client'}:{' '}
              {r.status === 'failed' ? r.message ?? 'not changed' : r.status === 'changed' ? `switched ${state}` : `already ${state}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
