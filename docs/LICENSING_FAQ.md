# Vibe MyBooks — Licensing FAQ

These answers are a plain-language guide, not part of the licence. The terms
are in [`LICENSE.md`](../LICENSE.md) and [`NOTICE.md`](../NOTICE.md).

## General

**Q: What license is Vibe MyBooks under?**
A: The VibeMyFirm Community License 1.0 (`LICENSE.md`,
https://vibemyfirm.com/licenses/community-1.0), for versions built from this change on (the first tagged release after
v0.9.241, and the `:latest` and `main-*` images built after it). It is the licence ClientLedger and ClientLedger Trial Balance use.

**Q: What about the versions I already have?**
A: Versions published before this change, including v0.9.241 and the
`:latest` images built before it, were under the PolyForm Small Business
License 1.0.0. Copies of those versions keep those terms.

**Q: Is this open source?**
A: No. The Community License is a source-available licence, not an
OSI-approved open source licence.

## Your own books

**Q: Can I use it free for my own business?**
A: Yes. Keeping the books of entities you own, control or work for
(Own-Entity Use) is free, with no limit on users or entities. That includes a
parent company keeping its subsidiaries' books.

## Accounting firms

**Q: Do I pay to keep my clients' books in Vibe MyBooks?**
A: No. Keeping clients' books for pay is Professional Use, which needs a Pro
License Key, but for Vibe MyBooks the Pro fee for a firm's internal use is
$0: the free registration key is the Pro key. Every internal feature
(multi-entity dashboard, staff roles, internal report packs, imports, AI
categorization and the rest) is included.

**Q: I don't have a registration key. Can I still do client work?**
A: Yes, for now. Kisaes does not issue registration keys yet, and this
version checks no key. Until Kisaes announces registration keys, Kisaes
permits Professional Use for a firm's internal work without one
(`NOTICE.md`).

**Q: What do I pay for?**
A: Two optional packs, annual per firm: **Portal** (client logins, document
upload, invoice and bill approval, client-side reports, screen share) and
**Advisory** (Cash Flow Containers, the Tax Estimator, client-branded report
packs, advisory dashboards). Packs are not sold yet; prices will be in the
Commercial Terms at https://licensing.kisaes.com when they are.

**Q: Can I give my clients their own login?**
A: That is the Portal pack. Under Section 18 of the licence, hosting the
portal for your own clients is not Distribution while you hold the pack.
Until packs are available, a client-facing portal needs a commercial licence
from Kisaes (licensing@kisaes.com); existing commercial licences continue.

## Changing and sharing the code

**Q: Can I modify the code for my firm?**
A: Yes, for any Permitted Purpose (`LICENSE.md` §3).

**Q: Can I share my modified version with another firm, or host it for
others?**
A: Only with a Developer License Key (`LICENSE.md` §7). Distributing the
software, changed or not, or hosting it so people outside your company use
it, is Distribution. A Developer key also does not let you distribute the
engine.

**Q: What about the engine in `engine/`?**
A: It has its own licence (`engine/LICENSE`, `engine/NOTICE.md`). Inside the
official images Kisaes builds, signs and publishes, it is licensed to you
under the Community License, to run unmodified. An image you build yourself
gets no engine rights from that grant (`NOTICE.md` §2).

**Q: Can I contribute back to the project?**
A: Yes. By contributing, you agree that your contributions are licensed
under the same VibeMyFirm Community License 1.0 terms as the project. See
`.github/CONTRIBUTING.md`.

## Notices and enforcement

**Q: Can I remove the license notices or key checks?**
A: No (`LICENSE.md` §9 and §10).

**Q: What happens if I violate the license?**
A: You have 32 days to cure after written notice (`LICENSE.md` §14). If you
come into full compliance and take practical steps to correct past
violations within that window, your licence continues. Otherwise it ends.

## Contact

Licensing questions: licensing@kisaes.com
