// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { SimpleModeOutlet } from '../../simple-mode/SimpleModeOutlet';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { GetHelpPanel } from '../../features/live-help/GetHelpPanel';
import { TbFocusBridge } from '../../features/tb/TbFocusBridge';
import { ImpersonationBanner } from './ImpersonationBanner';
import { LicenseNotice } from './LicenseNotice';
import { RefreshButton } from './RefreshButton';
import { LayoutDashboard, Menu } from 'lucide-react';
import { ChatFab } from '../../features/chat/ChatFab';
import { ChatProvider } from '../../features/chat/ChatController';
import { useMe } from '../../api/hooks/useAuth';
import { useBranding } from '../../api/hooks/useBranding';
import { useLedgerFreshness } from '../../hooks/useLedgerFreshness';

// Desktop sidebar collapse preference — survives sessions. '1' means
// collapsed to the icons-only rail; anything else (including absent)
// means expanded, so the default stays expanded.
const SIDEBAR_COLLAPSED_KEY = 'vibe:sidebar-collapsed';

const DESKTOP_QUERY = '(min-width: 1024px)'; // Tailwind lg breakpoint

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

// Track the lg breakpoint so ONE hamburger can drive both behaviors:
// mobile → slide-in drawer overlay, desktop → collapse to an icon rail.
function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

export function AppShell() {
  // One cheap "did the books change?" check for the whole app. Mounted here
  // rather than per screen so every view stays current, including the ones
  // nobody thought to wire up. See the hook for why this is not polling.
  useLedgerFreshness();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const isDesktop = useIsDesktop();
  const { appName } = useBranding();

  // Active tenant (organization) name for the header bar. `activeTenantId`
  // falls back to the user's home tenant; the matching accessibleTenants
  // entry carries the display name.
  const { data: me } = useMe();
  const activeTenantId = me?.activeTenantId ?? me?.user.tenantId;
  const tenantName = me?.accessibleTenants?.find((t) => t.tenantId === activeTenantId)?.tenantName ?? '';

  const toggleSidebar = () => {
    if (isDesktop) {
      setCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
        } catch {
          // ignore quota / privacy-mode errors
        }
        return next;
      });
    } else {
      setSidebarOpen((o) => !o);
    }
  };

  // aria-expanded reflects whatever the button controls on the current
  // breakpoint: the drawer on mobile, the expanded rail on desktop.
  const menuExpanded = isDesktop ? !collapsed : sidebarOpen;

  return (
    <ChatProvider>
    <ImpersonationBanner />
    <div className="flex min-h-screen bg-gray-50">
      {/* Mobile overlay — clickable backdrop closes the sidebar.
          Native <button> gives free keyboard support (Enter/Space)
          plus correct focus-ring behavior so the close action is
          reachable without a mouse. aria-label communicates intent
          to screen readers. */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden cursor-default"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — always visible on desktop (full width or icon rail),
          slide-in drawer on mobile. On desktop it is viewport-high and
          sticky, so it stays put while the page scrolls and its nav
          scrolls on its own (Sidebar is h-full with an overflow-y-auto nav). The drawer always shows the FULL
          sidebar (collapsed only applies from lg up), so the width
          classes and the `collapsed` prop are both breakpoint-gated. */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-64 transform transition-[transform,width] duration-200 ease-in-out
        lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:z-auto
        ${collapsed ? 'lg:w-16' : 'lg:w-64'}
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <Sidebar onNavigate={() => setSidebarOpen(false)} collapsed={isDesktop && collapsed} />
      </div>

      {/* Main content. The window is the scroller: <main> must NOT be a
          scroll container (no overflow-*), or it becomes the sticky
          container for everything inside it while never scrolling itself,
          and neither this header nor any page's sticky table header ever
          sticks. Wide content falls back to document-level horizontal
          scroll, which only affects tables outside an overflow-x-auto card. */}
      <main className="flex-1 min-w-0">
        {/* Header with the hamburger at the top left. On mobile it opens
            the drawer; on desktop it collapses/expands the icon rail.
            Fixed height (theme spacing `app-header`) so pages can stick
            things directly beneath it with `top-app-header`. */}
        <div className="sticky top-0 z-30 flex h-app-header items-center gap-3 px-4 bg-white border-b border-gray-200">
          <button
            type="button"
            aria-label="Toggle menu"
            aria-expanded={menuExpanded}
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          {/* App name shows on mobile (drawer closed) and on desktop when
              the rail hides the sidebar's own title — never twice. */}
          <span className={`text-sm font-semibold text-gray-900 ${collapsed ? '' : 'lg:hidden'}`}>
            {appName}
          </span>
          {/* Active tenant (organization) name, shown in the header on every
              breakpoint. A divider separates it from the app name when both
              are visible. */}
          {tenantName && (
            <span className="flex items-center gap-3 min-w-0">
              <span className={`h-4 w-px bg-gray-300 ${collapsed ? '' : 'lg:hidden'}`} aria-hidden="true" />
              <span className="truncate text-sm font-semibold text-gray-900" title={tenantName}>
                {tenantName}
              </span>
            </span>
          )}
          <span className="flex-1" />
          {/* Live Help: Get help, shown only while the company's firm has
              Help on and open; the banner and capture live here so a
              session survives navigation. */}
          <GetHelpPanel />
          {/* Manual refresh — refetches the data behind the current screen
              without a browser reload. See RefreshButton for why the
              ledger freshness watcher alone is not enough. */}
          <RefreshButton />
          {/* Dashboard shortcut — mirrors the sidebar's Dashboard entry so
              the user can get home from anywhere, even with the rail
              collapsed or the drawer closed. */}
          <Link
            to="/"
            aria-label="Go to dashboard"
            title="Dashboard"
            className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100"
          >
            <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
        <div className="p-4 lg:p-6">
          <LicenseNotice />
          <SimpleModeOutlet />
        </div>
      </main>

      {/* TB popout drill-down bridge (TB module 6B.6): renders nothing;
          listens for focus-account messages from the popout window. */}
      <TbFocusBridge />

      {/* AI chat assistant — only renders if chat is enabled at both
          the system and company level (handled inside ChatFab). */}
      <ChatFab />
    </div>
    </ChatProvider>
  );
}
