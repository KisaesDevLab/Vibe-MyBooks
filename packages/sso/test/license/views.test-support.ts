// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The answers of the License endpoints, as the tests read them.

import type { AdminView, OwnView } from '../../src/license/service.js';

export type LicenseAdmin = AdminView;
export type Status = OwnView | { asks: false } & Partial<Omit<OwnView, 'asks'>>;
