// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// A suggested Global rule (Firm → Rules → Suggested) opens the rule builder
// with its condition and this client's account filled in.

import type { ActionsField, ConditionAST } from '@kis-books/shared';

export interface NewRuleDraft { name: string; conditions: ConditionAST; actions: ActionsField }

/**
 * From a suggestion: for the rule's account `sourceId` (the base client's
 * account it was built on), the account each other client already codes the
 * payee to (tenantId → account), pre-selected in the match step.
 */
export interface MatchPreselect {
  sourceId: string;
  accounts: Record<string, { id: string; name: string }>;
}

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
