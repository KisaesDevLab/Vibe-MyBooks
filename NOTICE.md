# Vibe MyBooks — notice

Copyright 2026 Kisaes LLC, Monett, Missouri, USA

Vibe MyBooks is a self-hosted bookkeeping application published by Kisaes
LLC. It is made of parts under different licences.

## 1. The app (this repository, excluding `engine/`)

Licensed under the **VibeMyFirm Community License 1.0** (`LICENSE.md`,
https://vibemyfirm.com/licenses/community-1.0), effective for versions built from this change on (the first tagged release after
v0.9.241, and the `:latest` and `main-*` images built after it).

In short (not part of the licence): use it free to keep the books of
entities you own, control or work for. Keeping the books of clients who pay
you is Professional Use and needs a Pro License Key. Distributing the
software, changed or not, needs a Developer License Key. Read `LICENSE.md`
for the terms.

For Vibe MyBooks, Kisaes's Commercial Terms set the Pro fee for a firm's
internal use at $0: the free registration key is the Pro key. Letting your
clients log in (the client portal) needs the Portal pack; under Section 18 of
the licence, hosting the portal for your own clients is not Distribution
while you hold that pack. Advisory features need the Advisory pack. Packs are
annual subscriptions under the Commercial Terms at
https://licensing.kisaes.com.

Until keys: Kisaes LLC does not issue registration keys or packs yet, and
this version of Vibe MyBooks checks no key. Until Kisaes announces
registration keys, Kisaes permits Professional Use for a firm's internal work
without a key. This permission does not cover the client portal: letting
clients log in still needs a commercial licence from Kisaes
(licensing@kisaes.com), and existing commercial licences continue.

Earlier terms: versions published before this change, including v0.9.241
and the `:latest` and `main-*` images built before it, were published under
the PolyForm Small Business License 1.0.0 (or, before that, the terms they
shipped with). Copies of those versions keep those terms.

## 2. The Kisaes GL Engine (`engine/`, the `kisaes-gl-engine` submodule)

The engine is a separate work with its own terms: `engine/LICENSE` (the
PolyForm Internal Use License 1.0.0), `engine/NOTICE.md` (the Kisaes Engine
Notice) and `engine/ENGINE-GRANT.md` (the Kisaes Engine Product Grant).
Vibe MyBooks is a Grantee Product under that grant. The engine inside an
**Official Build** of Vibe MyBooks (the container images Kisaes LLC builds,
signs and publishes) is licensed to you under the VibeMyFirm Community
License 1.0; you may run it only unmodified, as Kisaes shipped it. An image
built by anyone else, including from a copy of this source, gets no rights
in the engine from the grant; `engine/LICENSE` and `engine/NOTICE.md` apply
to it.

Required Notice: Copyright © 2026 Kisaes LLC. Licensed under the VibeMyFirm
Community License 1.0, https://vibemyfirm.com/licenses/community-1.0

## 3. Third-party software

Vibe MyBooks includes software by third parties under their own licences.
`package.json` and `package-lock.json` list every npm dependency;
`npm run license:sbom` writes a CycloneDX SBOM and licence inventory, and
`npm run license:audit` checks them against `scripts/license-policy.json`.
The client portal's screen share bundles rrweb (MIT, © rrweb contributors)
and ws (MIT); their notices ship with the packages.
