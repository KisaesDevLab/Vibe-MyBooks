// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// A suggested Global rule (Firm → Rules → Suggested) opens the rule builder
// with its condition and this client's account filled in.

import type { ActionsField, ConditionAST } from '@kis-books/shared';

export interface NewRuleDraft { name: string; conditions: ConditionAST; actions: ActionsField }

/** tenantId → the account a suggestion found at that client (pre-selected in the match step). */
export type MatchPreselect = Record<string, { id: string; name: string }>;

/** "City Power & Light" from "city power & light", for the rule's name. */
function titleCase(text: string): string {
  return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export function suggestionDraft(containsText: string, accountId: string): NewRuleDraft {
  return {
    name: titleCase(containsText),
    conditions: { type: 'group', op: 'AND', children: [{ type: 'leaf', field: 'descriptor', operator: 'contains', value: containsText }] },
    actions: [{ type: 'set_account', accountId }],
  };
}
