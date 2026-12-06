// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The Vibe Appliance's break-glass command for MyBooks (console manifest
// sso.breakglassCommand). MyBooks keeps its own sign-in as the backup to
// single sign-on (owner 2026-12-05), so it has no break-glass account and
// never runs in oidc_only. This answers the Appliance honestly, offline:
//   ensure | rotate  → exit 1 (nothing to provision; registration still stands)
//   status           → exit 0 with JSON saying there is no such account
//   verify           → exit 0, nothing checked
// Plain Node, no dependencies, so it runs in the API image as is.

const verb = process.argv[2] === 'breakglass' ? process.argv[3] : process.argv[2];
const why = 'MyBooks has no break-glass account: it keeps its own sign-in (password, passkey, magic link) as the backup to single sign-on, so oidc_only is not offered.';

if (verb === 'status') {
  console.log(JSON.stringify({ exists: false, active: false, admin: null, ready: false, problems: [why] }));
  process.exit(0);
}
if (verb === 'verify') {
  console.log(JSON.stringify({ checked: false, matches: null }));
  process.exit(0);
}
console.error(why);
process.exit(1);
