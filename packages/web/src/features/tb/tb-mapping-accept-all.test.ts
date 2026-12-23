// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Tax Mapping, AI suggestions, "Accept all": the result line counted rows
// that failed to save as accepted.

import { describe, it, expect } from 'vitest';
import { acceptAllMessage } from './TbMappingPage';

describe('acceptAllMessage', () => {
  it('counts only the suggestions that were saved', () => {
    expect(acceptAllMessage(3, 3)).toBe('Accepted 3 suggestions');
    expect(acceptAllMessage(1, 1)).toBe('Accepted 1 suggestion');
    expect(acceptAllMessage(2, 5)).toBe('Accepted 2 of 5 suggestions. 3 could not be saved and are still listed.');
    expect(acceptAllMessage(0, 4)).toContain('None of the 4 suggestions');
    expect(acceptAllMessage(0, 0)).toBe('');
  });
});
