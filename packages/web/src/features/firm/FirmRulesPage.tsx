// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Scale, ChevronRight, Link2, Plus, X } from 'lucide-react';
import type { ConditionalRule } from '@kis-books/shared';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useFirm, useFirmTenants } from '../../api/hooks/useFirms';
import { useMe } from '../../api/hooks/useAuth';
import { useSwitchAndOpen } from '../../hooks/useSwitchAndOpen';
import { GlobalMatchModal } from '../practice/rules/GlobalMatchModal';
import {
  useConditionalRules,
  useTenantOverrides,
} from '../../api/hooks/useConditionalRules';
import { TierBadge } from '../practice/rules/TierBadge';
import { FirmTabs } from './FirmTabs';
import { GlobalRuleSuggestionsPanel } from './GlobalRuleSuggestionsPanel';
import {
  saveSuggestionHandoff,
  suggestionBuilderPath,
  type GlobalSuggestion,
} from '../../api/hooks/useGlobalRuleSuggestions';

// 3-tier rules plan, Phase 5 — firm-admin rules page. Lists the
// firm's global rules with a per-rule "tenant overrides" panel
// that exposes the forks pointing back at each global. Editing a
// global navigates to the practice rules surface (where the
// existing builder modal handles authoring).
export function FirmRulesPage() {
  const { firmId } = useParams<{ firmId: string }>();
  const firm = useFirm(firmId ?? null);
  // The /practice/conditional-rules listing returns this firm's
  // globals via ?scope=global_firm when called from any tenant
  // managed by the firm. The page itself is firm-scoped, so we
  // rely on the user being on a managed tenant; if they're on a
  // solo book tab this returns empty and the empty state surfaces.
  const { data, isLoading } = useConditionalRules({ scope: 'global_firm' });
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);
  const [choosingClient, setChoosingClient] = useState(false);
  // Global rules, or the suggested ones (how clients already code a payee).
  const [view, setView] = useState<'rules' | 'suggested'>('rules');
  const [fromSuggestion, setFromSuggestion] = useState<GlobalSuggestion | null>(null);
  const [matchingRule, setMatchingRule] = useState<ConditionalRule | null>(null);
  const tenants = useFirmTenants(firmId ?? null);
  const nameByTenant = new Map((tenants.data?.assignments ?? []).map((a) => [a.tenantId, a.tenantName]));
  // The caller's role in THIS firm (GET /firms/:id), not the active
  // client's firm: the New global rule picker exists to reach this firm's
  // clients from anywhere.
  const isFirmAdmin = firm.data?.myRole === 'firm_admin';

  if (!firmId) return null;

  const globals = (data?.rules ?? []).filter((r) => r.scope === 'global_firm');

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold text-gray-900">{firm.data?.name ?? 'Firm'}</h1>
        <FirmTabs firmId={firmId} active="rules" />
      </header>

      <div role="tablist" aria-label="Firm rules" className="flex gap-1 border-b border-gray-200">
        {([['rules', 'Global rules'], ['suggested', 'Suggested']] as const).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={
              '-mb-px border-b-2 px-3 py-1.5 text-sm ' +
              (view === v ? 'border-sky-600 font-medium text-sky-700' : 'border-transparent text-gray-600 hover:text-gray-900')
            }
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'suggested' ? (
        <GlobalRuleSuggestionsPanel firmId={firmId} onCreate={(s) => setFromSuggestion(s)} />
      ) : (
      <>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Global rules</h2>
          <p className="text-xs text-gray-500">
            Applied to every client your firm manages. A client that needs a variation can fork a
            Global rule for its own books.
          </p>
        </div>
        {isFirmAdmin && (
          <Button onClick={() => setChoosingClient(true)}>
            <Plus className="h-4 w-4 mr-1" /> New global rule
          </Button>
        )}
      </div>

      {isLoading ? (
        <LoadingSpinner size="md" />
      ) : globals.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center">
          <Scale className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-2 text-sm text-gray-500">
            No Global rules yet.{isFirmAdmin ? ' Click New global rule, or promote' : ' A firm admin can create one, or promote'} a
            Firm rule from Practice &rarr; Rules at one of your clients.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {globals.map((r) => (
            <GlobalRuleRow
              key={r.id}
              rule={r}
              expanded={expandedRuleId === r.id}
              onToggle={() => setExpandedRuleId((prev) => (prev === r.id ? null : r.id))}
              // Matching runs in the active client's firm: offer it for this firm's rules only.
              onMatch={isFirmAdmin && r.ownerFirmId === firmId ? () => setMatchingRule(r) : undefined}
              nameByTenant={nameByTenant}
            />
          ))}
        </ul>
      )}
      </>
      )}

      {choosingClient && (
        <ChooseBaseClientDialog firmId={firmId} onClose={() => setChoosingClient(false)} />
      )}
      {fromSuggestion && (
        <ChooseBaseClientDialog firmId={firmId} suggestion={fromSuggestion} onClose={() => setFromSuggestion(null)} />
      )}
      {matchingRule && <GlobalMatchModal rule={matchingRule} onClose={() => setMatchingRule(null)} />}
    </div>
  );
}

// A rule's accounts and vendors are one client's, so a new Global rule is
// written on a client: pick it, then the rule builder opens there on the
// Global tier. Another client means switching to it first. From a suggestion,
// only its clients are offered and the builder opens filled in with its
// payee text and that client's account.
function ChooseBaseClientDialog({ firmId, suggestion, onClose }: {
  firmId: string;
  suggestion?: GlobalSuggestion;
  onClose: () => void;
}) {
  const tenants = useFirmTenants(firmId);
  const me = useMe();
  const navigate = useNavigate();
  const switchAndOpen = useSwitchAndOpen();
  const accessible = new Set((me.data?.accessibleTenants ?? []).map((t) => t.tenantId));
  const activeTenantId = me.data?.activeTenantId ?? me.data?.user.tenantId ?? null;
  const inSuggestion = suggestion ? new Set(suggestion.clients.map((c) => c.tenantId)) : null;
  const clients = (tenants.data?.assignments ?? [])
    .filter((a) => a.isActive && accessible.has(a.tenantId) && (!inSuggestion || inSuggestion.has(a.tenantId)))
    .sort((a, b) => a.tenantName.localeCompare(b.tenantName));
  const [chosen, setChosen] = useState<string>('');
  const value = chosen || (clients.some((c) => c.tenantId === activeTenantId) ? activeTenantId ?? '' : '');

  const handleContinue = () => {
    if (!value) return;
    const path = suggestion ? suggestionBuilderPath(suggestion, value) : '/practice/rules?new=global';
    if (suggestion) saveSuggestionHandoff(suggestion);
    if (value === activeTenantId) navigate(path);
    else void switchAndOpen(value, path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-global-rule-title"
    >
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <h2 id="new-global-rule-title" className="text-lg font-semibold text-gray-900">New global rule</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 text-sm">
          {suggestion && (
            <p className="rounded-md bg-sky-50 px-2 py-1.5 text-sky-900">
              Description contains <span className="font-mono">&ldquo;{suggestion.keyText}&rdquo;</span> &rarr; {suggestion.referenceName}
            </p>
          )}
          <p className="text-gray-700">
            Write the rule at one of your clients: it uses that client&apos;s accounts and vendors. After you
            create it, you choose which accounts and vendors to use at each other client
            {suggestion ? ' (the account each client already uses for this payee is pre-selected)' : ''}.
          </p>
          {tenants.isLoading || me.isLoading ? (
            <div className="h-9 animate-pulse rounded bg-gray-100" />
          ) : tenants.isError ? (
            <p className="text-rose-700">Could not load the firm&apos;s clients.</p>
          ) : clients.length === 0 ? (
            <p className="text-gray-500">You do not work any client this firm manages.</p>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-gray-700">Write it at</span>
              <select
                aria-label="Client to write the rule at"
                value={value}
                onChange={(e) => setChosen(e.target.value)}
                className="rounded-md border border-gray-300 px-2 py-1.5"
              >
                <option value="" disabled>Choose a client…</option>
                {clients.map((c) => (
                  <option key={c.tenantId} value={c.tenantId}>
                    {c.tenantName}{c.tenantId === activeTenantId ? ' (current)' : ''}
                  </option>
                ))}
              </select>
              {value && value !== activeTenantId && (
                <span className="text-xs text-gray-500">You will switch to this client.</span>
              )}
            </label>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleContinue} disabled={!value}>Continue</Button>
        </div>
      </div>
    </div>
  );
}

function GlobalRuleRow({
  rule,
  expanded,
  onToggle,
  onMatch,
  nameByTenant,
}: {
  rule: ConditionalRule;
  expanded: boolean;
  onToggle: () => void;
  onMatch?: () => void;
  nameByTenant: Map<string, string>;
}) {
  return (
    <li className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center">
      <button
        type="button"
        onClick={onToggle}
        className="flex-1 flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50"
      >
        <div className="flex items-center gap-3">
          <ChevronRight
            className={
              'h-4 w-4 text-gray-400 transition-transform ' + (expanded ? 'rotate-90' : '')
            }
          />
          <span className="font-medium text-gray-900">{rule.name}</span>
          <TierBadge scope={rule.scope} />
        </div>
        <span className="text-xs text-gray-500 font-mono">priority {rule.priority}</span>
      </button>
      {onMatch && (
        <button
          type="button"
          onClick={onMatch}
          aria-label={`Match ${rule.name} at clients`}
          className="mx-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-sky-700 hover:bg-sky-50"
        >
          <Link2 className="h-3.5 w-3.5" /> Match at clients
        </button>
      )}
      </div>
      {expanded && <TenantOverridesPanel ruleId={rule.id} nameByTenant={nameByTenant} />}
    </li>
  );
}

function TenantOverridesPanel({ ruleId, nameByTenant }: { ruleId: string; nameByTenant: Map<string, string> }) {
  const { data, isLoading } = useTenantOverrides(ruleId);
  if (isLoading) {
    return (
      <div className="px-4 py-3 border-t border-gray-100">
        <LoadingSpinner size="sm" />
      </div>
    );
  }
  const overrides = data?.overrides ?? [];
  return (
    <div className="px-4 py-3 border-t border-gray-100 flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-600">
        Client forks ({overrides.length})
      </h3>
      {overrides.length === 0 ? (
        <p className="text-xs italic text-gray-500">
          No client has forked this rule. Every client your firm manages uses it as written.
        </p>
      ) : (
        <ul className="text-xs text-gray-700 flex flex-col gap-1">
          {overrides.map((o) => (
            <li key={o.ruleId} className="flex items-center gap-2">
              <TierBadge scope="tenant_firm" forked />
              <span>{nameByTenant.get(o.tenantId) ?? <span className="font-mono">{o.tenantId.slice(0, 8)}…</span>}</span>
              <span className="text-gray-500">
                — last edited {new Date(o.updatedAt).toLocaleDateString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
