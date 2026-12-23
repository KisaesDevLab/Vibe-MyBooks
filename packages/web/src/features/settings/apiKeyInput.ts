// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

export interface CreateApiKeyInput {
  name: string;
  scopes?: string;
  expiresAt?: string;
}

/**
 * What the API Keys screen sends to create a key.
 *
 * Never a role: the server takes it from the session, which is the person's
 * role in the company being worked in. Scopes only when something narrower
 * than Full Access was chosen; with none the server gives the role's full set.
 */
export function buildCreateKeyInput(name: string, selectedScopes: string[], expiresAt?: string): CreateApiKeyInput {
  const narrowed = selectedScopes.length > 0 && !selectedScopes.includes('all');
  return {
    name,
    ...(narrowed ? { scopes: selectedScopes.join(',') } : {}),
    ...(expiresAt ? { expiresAt } : {}),
  };
}
