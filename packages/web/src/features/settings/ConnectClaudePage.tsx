// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Settings -> Connect to Claude, for staff: the connector address, what
// blocks a connection now and who can fix it, the person's own connections,
// and the steps in Claude. Claude's menus change, so the steps use the same
// careful wording as the help article (help/articles.ts, mcp-server).

import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle, Copy, Info, Plug, XCircle } from 'lucide-react';
import { isApiError } from '../../api/client';
import type { OAuthApp } from '../../api/oauthApps';
import {
  useDisconnectOAuthApp, useMcpConnection, useOAuthApps, type McpCheckCode, type McpConnection,
} from '../../api/hooks/useMcpAccess';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Pagination } from '../../components/ui/Pagination';
import { useToast } from '../../components/ui/Toaster';

const PAGE_SIZE = 10;
const linkClass = 'text-primary-600 hover:text-primary-700 underline';
const AnthropicAddresses = () => (
  <a className={linkClass} href="https://platform.claude.com/docs/en/api/ip-addresses" target="_blank" rel="noopener noreferrer">Anthropic&apos;s published addresses</a>
);

const CHECKS: Record<McpCheckCode, { title: string; fix: ReactNode }> = {
  mcp_off: { title: 'MCP is off for the whole system.', fix: 'A super admin can turn it on under Admin > MCP / API.' },
  oauth_off: { title: 'Signing in from Claude (OAuth) is off.', fix: 'A super admin can turn on OAuth sign-in under Admin > MCP / API.' },
  address_not_public: {
    title: 'The address above is not a public HTTPS address.',
    fix: <>Claude connects from Anthropic&apos;s servers, so it cannot reach it. The person who runs your server has to publish MyBooks and set PUBLIC_URL to the public address. See <a className={linkClass} href="#private-network">Office on a private network</a>.</>,
  },
  address_tailnet: {
    title: 'The address above is a Tailscale address.',
    fix: 'It is private unless the person who runs your server publishes it to the internet. Ask them before you connect.',
  },
  no_clients: { title: 'You have no client to work in.', fix: 'A firm admin can give you access under Firm > Staff > Tenant access.' },
  mcp_off_every_client: {
    title: 'MCP is off for every client you can open.',
    fix: "A firm admin can switch it on under Firm > MCP access, or the client's owner under Settings > Company Profile > API & MCP Access.",
  },
  no_client_opens: { title: 'None of your clients can be opened through MCP.', fix: 'The list of clients below gives the reason for each one.' },
  ai_system_off: { title: 'AI is off for the whole system.', fix: 'A super admin can turn it on under Admin > AI Processing.' },
  ai_disclosure: { title: 'The AI disclosure for this system is not accepted yet.', fix: 'A super admin can accept it under Admin > AI Processing.' },
  ai_consent_every_client: {
    title: 'No client you can reach has accepted AI consent.',
    fix: "The client's owner, or a firm member with the Integrations & payments right, can accept it in that client under Settings > AI Processing.",
  },
  staff_ip_allowlist: {
    title: 'Staff access is limited to listed IP addresses.',
    fix: <>Claude&apos;s calls are refused unless <AnthropicAddresses /> are on the list. MyBooks cannot check this for you. Ask the person who runs your server.</>,
  },
};

export function ConnectClaudePage() {
  const [offset, setOffset] = useState(0);
  const status = useMcpConnection({ limit: PAGE_SIZE, offset });

  if (status.isLoading) return <LoadingSpinner className="py-12" />;
  if (status.isError) {
    if (isApiError(status.error) && status.error.status === 403) {
      return <Page><p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{status.error.message}.</p></Page>;
    }
    return <Page><ErrorMessage message="Could not check your connection." onRetry={() => void status.refetch()} /></Page>;
  }
  const data = status.data;
  if (!data) return null;

  return (
    <Page>
      <AddressCard address={data.address} />
      <ReadinessCard data={data} checking={status.isFetching} onCheck={() => void status.refetch()} />
      <ConnectionsCard blocked={data.checks.some((c) => c.severity === 'blocks')} />
      <ClientsCard data={data} offset={offset} onOffset={setOffset} />
      <Guides />
      <PrivateNetwork />
      <Card title="Before you use the Practice tools">
        <ul className="list-disc space-y-1 pl-5">
          <li>Some tools show a preview and then ask for a one-time code. The code only shows that the same request was sent twice. It does not prove that a person approved it.</li>
          <li>Do not switch on automatic approval in Claude for these tools. Read each request before you allow it.</li>
        </ul>
        <p><Link className={linkClass} to="/help/mcp-practice-tools">What the Practice tools can and cannot do</Link></p>
      </Card>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Plug className="h-6 w-6 text-gray-700" /> Connect to Claude</h1>
        <p className="mt-1 text-sm text-gray-600">
          Connect once, as yourself. Claude can then work in every client you can open here, with the rights you have there.{' '}
          <Link className={linkClass} to="/help/connect-to-claude">Help</Link>
        </p>
      </div>
      {children}
    </div>
  );
}

function Card({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-gray-800">{title}</h2>
      {children}
    </section>
  );
}

function AddressCard({ address }: { address: string }) {
  const [copied, setCopied] = useState<'yes' | 'by_hand' | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied('yes');
    } catch {
      // No clipboard on a plain http page: select it for the person instead.
      ref.current?.select();
      setCopied('by_hand');
    }
  };
  return (
    <Card title="Connector address">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input ref={ref} readOnly aria-label="Connector address" value={address} onFocus={(e) => e.target.select()}
          className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-sm" />
        <Button variant="secondary" onClick={() => void copy()}><Copy className="mr-1 h-4 w-4" /> Copy</Button>
      </div>
      <p aria-live="polite" className="text-xs text-gray-500">
        {copied === 'yes' ? 'Copied.' : copied === 'by_hand' ? 'The address is selected. Press Ctrl+C (Cmd+C on a Mac) to copy it.' : 'Paste this into Claude when it asks for the address of the connector.'}
      </p>
    </Card>
  );
}

function ReadinessCard({ data, checking, onCheck }: { data: McpConnection; checking: boolean; onCheck: () => void }) {
  const groups = [
    { severity: 'blocks', heading: 'Fix these first. Claude cannot connect or work until they are done.', Icon: XCircle, color: 'text-red-600' },
    { severity: 'practice', heading: 'Practice tools do not work yet. The other tools do not need this.', Icon: AlertTriangle, color: 'text-amber-600' },
    { severity: 'check', heading: 'Check this yourself. MyBooks cannot tell.', Icon: Info, color: 'text-blue-600' },
  ] as const;
  const blocked = data.checks.some((c) => c.severity === 'blocks');
  return (
    <Card title="Ready to connect?">
      {!blocked && (
        <p className="flex items-start gap-2">
          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
          <span>Nothing on this server blocks a connection. MyBooks cannot test from here whether the address answers from the internet; Claude tells you when you connect.</span>
        </p>
      )}
      {groups.map(({ severity, heading, Icon, color }) => {
        const checks = data.checks.filter((c) => c.severity === severity);
        if (checks.length === 0) return null;
        return (
          <div key={severity}>
            <p className="font-medium text-gray-900">{heading}</p>
            <ul className="mt-2 space-y-2">
              {checks.map((c) => (
                <li key={c.code} className="flex items-start gap-2">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
                  <span><strong className="font-medium">{CHECKS[c.code]?.title ?? c.code}</strong> {CHECKS[c.code]?.fix}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <Button variant="secondary" size="sm" onClick={onCheck} loading={checking}>Check again</Button>
    </Card>
  );
}

function practiceNote(scopes: string): string {
  const held = scopes.split(',').map((s) => s.trim());
  if (held.includes('practice')) return 'Practice: view and changes';
  if (held.includes('practice_read')) return 'Practice: view only';
  return 'Practice: not approved. To add it, disconnect and connect again';
}

function ConnectionsCard({ blocked }: { blocked: boolean }) {
  const toast = useToast();
  const apps = useOAuthApps();
  const disconnect = useDisconnectOAuthApp();
  const [target, setTarget] = useState<OAuthApp | null>(null);
  const rows = apps.data?.apps ?? [];
  const live = rows.some((a) => a.active !== false);
  return (
    <Card title="Your connections">
      {apps.isLoading ? <LoadingSpinner className="py-4" />
        : apps.isError ? <ErrorMessage message="Could not load your connections." onRetry={() => void apps.refetch()} />
        : rows.length === 0 ? <p>You have not connected an app yet. Follow the steps below; it then appears here.</p>
        : (
          <>
            {live && blocked && <p className="text-amber-800">You are connected, but requests are refused until the points above are fixed.</p>}
            <ul className="divide-y divide-gray-100">
              {rows.map((app) => (
                <li key={app.clientId} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <div>
                    <p className="font-medium text-gray-900">
                      {app.name}{' '}
                      <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${app.active === false ? 'bg-gray-100 text-gray-700' : 'bg-green-100 text-green-800'}`}>
                        {app.active === false ? 'No longer works' : 'Connected'}
                      </span>
                    </p>
                    <p className="text-xs text-gray-500">
                      {app.active === false ? 'Connect again from the app to use it' : practiceNote(app.scopes)} · Signed in {new Date(app.authorizedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Button size="sm" variant="danger" aria-label={`Disconnect ${app.name}`} loading={disconnect.isPending} onClick={() => setTarget(app)}>Disconnect</Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-gray-500">These are the names the apps gave themselves, and only your own connections.</p>
          </>
        )}
      <ConfirmDialog
        open={!!target}
        title={`Disconnect ${target?.name ?? ''}?`}
        message="It can no longer work in your clients, from its next request. Your colleagues' connections are not affected. You can connect again later."
        confirmLabel="Disconnect"
        variant="danger"
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          if (target) {
            disconnect.mutate(target, {
              onSuccess: () => toast.success(`${target.name} is disconnected`),
              onError: (e) => toast.error(`Could not disconnect ${target.name}`, { detail: e.message }),
            });
          }
          setTarget(null);
        }}
      />
    </Card>
  );
}

function ClientsCard({ data, offset, onOffset }: { data: McpConnection; offset: number; onOffset: (n: number) => void }) {
  return (
    <Card title="Clients Claude can reach as you">
      {data.clients.length === 0 ? <p>No clients to show.</p> : (
        <ul className="divide-y divide-gray-100">
          {data.clients.map((c) => (
            <li key={c.id} className="flex items-start gap-2 py-2">
              {c.reachable ? <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />}
              <div>
                <p className="text-gray-900">{c.name} <span className="text-xs text-gray-500">({c.role})</span></p>
                <p className="text-xs text-gray-500">
                  {!c.reachable ? `Not reachable. ${c.reason ?? ''}`
                    : c.practice ? 'Reachable. Practice tools are open here too.' : `Reachable, without Practice tools. ${c.practiceReason ?? ''}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination total={data.total} limit={PAGE_SIZE} offset={offset} onChange={onOffset} unit="companies" />
    </Card>
  );
}

function Guides() {
  const approve = (
    <li>Claude sends you to MyBooks. Sign in, check the app name and the address your sign-in is sent to, choose whether to allow Practice, and click <strong>Authorize</strong>.</li>
  );
  return (
    <Card title="Steps in Claude">
      <p className="text-gray-600">Claude&apos;s menus change. If a name differs, look for <strong>Connectors</strong> in Claude&apos;s settings.</p>
      <Guide title="1. Claude Team or Enterprise: the Claude owner, once">
        <li>Copy the connector address above.</li>
        <li>In Claude, open <strong>Organization settings &gt; Connectors</strong> and add a custom connector.</li>
        <li>Paste the address and save. This makes the connector available; it signs nobody in.</li>
        <li>Tell your staff to connect with their own MyBooks sign-in.</li>
      </Guide>
      <Guide title="2. Claude Team or Enterprise: each staff member">
        <li>In Claude, open your <strong>Connectors</strong> settings and click <strong>Connect</strong> beside the MyBooks connector.</li>
        {approve}
      </Guide>
      <Guide title="3. Individual Claude plans">
        <li>Copy the connector address above.</li>
        <li>In Claude, open your <strong>Connectors</strong> settings (on claude.ai: <strong>Customize &gt; Connectors &gt; Add</strong>) and add a custom connector.</li>
        <li>Paste the address and connect.</li>
        {approve}
      </Guide>
    </Card>
  );
}

function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-semibold text-gray-900">{title}</h3>
      <ol className="mt-1 list-decimal space-y-1 pl-5">{children}</ol>
    </div>
  );
}

function PrivateNetwork() {
  return (
    <Card title="Office on a private network" id="private-network">
      <p>Claude connects from Anthropic&apos;s servers, so MyBooks needs a public HTTPS address. If yours is open only inside the office, publish it through a secure tunnel. Do these in order:</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Set up two-factor sign-in (2FA) for everyone. Yours is under <Link className={linkClass} to="/settings/security">Settings &gt; Security (2FA)</Link>.</li>
        <li>Set up the staff IP allowlist (Admin &gt; Staff IP Allowlist) with your office addresses. Add <AnthropicAddresses /> too, or Claude&apos;s calls are refused.</li>
        <li>Then have the person who runs your server follow the tunnel guide, <code>docs/cloudflare-tunnel-onboarding.md</code>, and set PUBLIC_URL to the new address.</li>
      </ol>
    </Card>
  );
}
