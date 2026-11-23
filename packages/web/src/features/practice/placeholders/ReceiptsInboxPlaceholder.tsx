// Copyright 2026 Kisaes LLC
// Licensed under the VibeMyFirm Community License 1.0.
// See LICENSE.md for terms.

import { ComingSoonCard } from '../ComingSoonCard';

export function ReceiptsInboxPlaceholder() {
  return (
    <ComingSoonCard
      feature="Receipts Inbox"
      description="Bookkeeper-facing queue of unmatched receipts captured from the mobile PWA, email forwarding, and storage providers. Match receipts to transactions or create new ones from the receipt data."
      buildPhase="Phase 15 (Receipt PWA companion surface)"
    />
  );
}
