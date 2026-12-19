// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Browser notifications for Firm -> Help (only while MyBooks is open; no
// other channel by decision). The staff member allows them on the Help page.

export type NotifyState = NotificationPermission | 'unsupported';

export function notificationsAllowed(): NotifyState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function askForNotifications(): Promise<NotifyState> {
  if (notificationsAllowed() === 'unsupported') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Show one notification; clicking it focuses MyBooks and opens `url`. */
export function notify(title: string, body: string, tag: string, url: string): void {
  if (notificationsAllowed() !== 'granted') return;
  try {
    const n = new Notification(title, { body, tag });
    n.onclick = () => {
      window.focus();
      window.location.assign(url);
      n.close();
    };
  } catch {
    // Some browsers allow notifications only from a service worker: the badge still shows.
  }
}
