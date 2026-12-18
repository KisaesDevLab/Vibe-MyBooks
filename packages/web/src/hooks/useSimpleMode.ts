// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode for the active company and the signed-in user
// (features/simple-mode/MODULE.md D5). `restricted` is the API's answer
// (GET /company → company.simpleModeRestricted): true only when the company
// uses Simple Mode and this user is not exempt (firm staff of the company's
// firm, super admin). Until the company loads nothing is hidden.

import { useCompany } from '../api/hooks/useCompany';

export interface SimpleModeState {
  /** The company has Simple Mode on. */
  simpleMode: boolean;
  /** Simple Mode limits this user here (hide what the server refuses). */
  restricted: boolean;
  ready: boolean;
}

export function useSimpleMode(): SimpleModeState {
  const { data, isSuccess } = useCompany();
  const company = data?.company;
  return {
    simpleMode: company?.simpleMode === true,
    restricted: company?.simpleModeRestricted === true,
    ready: isSuccess,
  };
}
