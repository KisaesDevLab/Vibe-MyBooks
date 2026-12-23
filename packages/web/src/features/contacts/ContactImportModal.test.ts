// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { parseContactCsv } from './ContactImportModal';

describe('parseContactCsv', () => {
  it('keeps a quoted name with a comma in one column', () => {
    const rows = parseContactCsv('Name,Email,Phone,Company\n"Smith, John",a@b.c,555-0100,"Smith, Jones & Co"\n');
    expect(rows).toEqual([
      { displayName: 'Smith, John', email: 'a@b.c', phone: '555-0100', companyName: 'Smith, Jones & Co' },
    ]);
  });

  it('reads plain rows, CRLF line ends, doubled quotes and a quoted line break', () => {
    const rows = parseContactCsv('Name,Email,Phone,Company\r\nAcme, x@y.z ,,\r\n"The ""Best"" Shop",,,\r\n"Two\nLines",t@l.co,,\r\n');
    expect(rows).toEqual([
      { displayName: 'Acme', email: 'x@y.z', phone: '', companyName: '' },
      { displayName: 'The "Best" Shop', email: '', phone: '', companyName: '' },
      { displayName: 'Two\nLines', email: 't@l.co', phone: '', companyName: '' },
    ]);
  });

  it('skips rows with no name and reports a file with no data row', () => {
    expect(parseContactCsv('Name,Email\n,no-name@x.y\nPat,p@x.y\n')).toEqual([
      { displayName: 'Pat', email: 'p@x.y', phone: '', companyName: '' },
    ]);
    expect(parseContactCsv('Name,Email,Phone,Company\n')).toBeNull();
    expect(parseContactCsv('')).toBeNull();
  });
});
