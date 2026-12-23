// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// What to tell staff after "Send W-9 request". The server saves the request
// either way; whether anything reached the vendor depends on a mail service
// and an SMS provider being set up. The screen used to say "Sent via email"
// even when the email was only written to the server log.

export interface W9RequestResponse {
  requestId: string;
  channels: Array<'email' | 'sms'>;
  /** Channels handed to a real mail / SMS service. Absent on an older server. */
  delivered?: Array<'email' | 'sms'>;
  viaEmailStub?: boolean;
  viaSmsStub?: boolean;
  smsError?: string;
}

export interface W9RequestOutcome {
  /** True when at least one message really went out. */
  sent: boolean;
  /** Sent, but one of the channels asked for did not go out. */
  partial: boolean;
  message: string;
}

const NO_MAIL = 'SMTP is not configured, so no email was sent (it was only logged on the server).';
const NO_SMS = 'No SMS provider is set up, so no text was sent (it was only logged on the server).';

export function describeW9Request(r: W9RequestResponse): W9RequestOutcome {
  const delivered = r.delivered ?? r.channels;
  const problems: string[] = [];
  if (r.viaEmailStub) problems.push(NO_MAIL);
  if (r.viaSmsStub) problems.push(NO_SMS);
  if (r.smsError) problems.push(`The text failed: ${r.smsError}`);

  if (delivered.length === 0) {
    return {
      sent: false,
      partial: false,
      message: ['The request was saved, but nothing was sent.', ...problems,
        'Set the service up under System Settings, then send the request again.'].join(' '),
    };
  }
  const how = delivered.map((c) => (c === 'sms' ? 'text' : 'email')).join(' and ');
  return { sent: true, partial: problems.length > 0, message: [`Sent by ${how}.`, ...problems].join(' ') };
}
