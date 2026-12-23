// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Shown when an invite was created but nothing could be sent (no mail server
// / text provider on this server): a bank connection invite, or a client
// portal contact invitation (`kind: 'portal'`). The server hands the
// client's link back ONCE, to the person who made the invite; this box lets
// them copy it and send it themselves. The link is kept only in the state of
// the screen that opened this box and is gone when the box is closed: the
// server does not store it, so it cannot be shown again (Resend makes a new
// one). It never says the invite was emailed.

import { useRef, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Button } from '../../components/ui/Button';

/** What the invite routes answer when nothing was delivered. */
export interface UndeliveredInvite {
  link: string;
  recipientName: string;
  notConfigured?: Array<'email' | 'sms'>;
  /** True when this link replaced an earlier one (Resend). */
  replaced?: boolean;
  /** Which invite this is; only the closing notes differ. Default: a bank connection invite. */
  kind?: 'bank' | 'portal';
}

/** "Email is not set up." / "Text messaging is not set up." / both. */
export function notSetUpSentence(notConfigured?: Array<'email' | 'sms'>): string {
  const email = !notConfigured || notConfigured.length === 0 || notConfigured.includes('email');
  const sms = !!notConfigured?.includes('sms');
  if (email && sms) return 'Email and text messaging are not set up.';
  return sms ? 'Text messaging is not set up.' : 'Email is not set up.';
}

/** The link an invite answer carries when nothing was sent, or null. */
export function undeliveredLink(res: { channels: string[]; link?: string }): string | null {
  return res.channels.length === 0 && typeof res.link === 'string' && res.link.length > 0 ? res.link : null;
}

export function InviteLinkBox({ invite, onClose }: { invite: UndeliveredInvite; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);

  const copy = async () => {
    // navigator.clipboard needs HTTPS; an appliance on plain HTTP falls back
    // to selecting the field and the old copy command.
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(invite.link);
      } else {
        field.current?.focus();
        field.current?.select();
        if (!document.execCommand('copy')) throw new Error('copy refused');
      }
      setCopied('yes');
    } catch {
      field.current?.focus();
      field.current?.select();
      setCopied('no');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-labelledby="invite-link-title">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 space-y-4">
        <h2 id="invite-link-title" className="text-lg font-semibold">Invite created. It was not sent.</h2>
        <p className="text-sm text-gray-700">
          {notSetUpSentence(invite.notConfigured)} Copy this link and send it to {invite.recipientName} yourself.
        </p>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="invite-link-field" className="block text-sm font-medium text-gray-700 mb-1">Link for the client</label>
            <input
              id="invite-link-field"
              ref={field}
              readOnly
              value={invite.link}
              onFocus={(e) => e.currentTarget.select()}
              autoComplete="off"
              spellCheck={false}
              className="block w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm font-mono text-gray-900"
            />
          </div>
          <Button type="button" variant="secondary" onClick={copy}>
            {copied === 'yes' ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
            {copied === 'yes' ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        <p role="status" className="text-xs text-gray-600 min-h-[1rem]">
          {copied === 'yes' && 'Link copied.'}
          {copied === 'no' && 'Could not copy. The link is selected: press Ctrl+C (Cmd+C on a Mac).'}
        </p>
        <ul className="list-disc pl-5 text-xs text-gray-600 space-y-1">
          <li>This link is shown only once. After you close this box it cannot be shown again.</li>
          <li>Anyone who has the link can use it. Send it only to the client.</li>
          <li>
            {invite.kind === 'portal' ? 'It works for 7 days and can be used once.' : 'It works for 7 days.'}
            {invite.replaced ? ' The link made before no longer works.' : ''}
            {invite.kind === 'portal' ? ' If it is lost, use Resend invite to make a new one.' : ' If it is lost, use Resend to make a new one.'}
          </li>
        </ul>
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  );
}
