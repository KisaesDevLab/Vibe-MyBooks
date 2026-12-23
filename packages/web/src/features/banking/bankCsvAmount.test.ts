// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The import preview must read a bank CSV the way the server does
// (engine/packages/api/src/utils/bank-csv.ts has the same cases).

import { describe, it, expect } from 'vitest';
import { parseBankCsv, parseCsvAmount } from './bankCsvAmount';

describe('parseBankCsv', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks', () => {
    expect(parseBankCsv('Date,Description,Amount\n2026-06-01,"ACME, INC.","1,234.50"\n2026-06-02,"SAYS ""HI""",2\n2026-06-03,"TWO\nLINES",3\n')).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-06-01', 'ACME, INC.', '1,234.50'],
      ['2026-06-02', 'SAYS "HI"', '2'],
      ['2026-06-03', 'TWO\nLINES', '3'],
    ]);
  });

  it('a quote inside an unquoted field is an ordinary character (inch marks)', () => {
    expect(parseBankCsv('Date,Description,Amount\n2026-06-01,HOME DEPOT 2" PVC,1.00\n2026-06-02,LOWES 3" ELBOW,2.00\n2026-06-03,ODD ONE 1" PIPE,3.00\n')).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-06-01', 'HOME DEPOT 2" PVC', '1.00'],
      ['2026-06-02', 'LOWES 3" ELBOW', '2.00'],
      ['2026-06-03', 'ODD ONE 1" PIPE', '3.00'],
    ]);
  });

  it('drops the byte order mark and blank lines, reads CRLF and CR, trims fields', () => {
    expect(parseBankCsv('\uFEFFDate, Description ,Amount\r\n\r\n2026-06-01, A ,1.00\r\n,,\r\n2026-06-02,B,2.00\r\r\n')).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-06-01', 'A', '1.00'],
      ['2026-06-02', 'B', '2.00'],
    ]);
  });

  it('uses a tab when the header line has one', () => {
    expect(parseBankCsv('Date\tDescription\tAmount\n2026-06-01\tA, B\t1.00')).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-06-01', 'A, B', '1.00'],
    ]);
  });

  it('keeps empty cells, an empty quoted cell and text after a closing quote', () => {
    expect(parseBankCsv('a,b,c\n1,,3\n"",x,"y" z\n')).toEqual([['a', 'b', 'c'], ['1', '', '3'], ['', 'x', 'y z']]);
  });
});

describe('parseCsvAmount', () => {
  it.each([
    ['1,234.50', '1234.50'], ['$12.50', '12.50'], ['-$12.50', '-12.50'], ['(12.50)', '-12.50'],
    ['12.50-', '-12.50'], ['.5', '0.5'], ['-0.00', '0.00'], ['999999999999.99', '999999999999.99'],
  ])('%s reads as %s', (raw, value) => {
    expect(parseCsvAmount(raw)).toEqual({ value });
  });

  it('reads the DR / CR marker as the direction', () => {
    expect(parseCsvAmount('12.50 DR')).toEqual({ value: '12.50', direction: 'out' });
    expect(parseCsvAmount('1,200.00 CR')).toEqual({ value: '1200.00', direction: 'in' });
  });

  it.each(['', 'n/a', '12.50.1', '$', null, undefined])('%s is not an amount', (raw) => {
    expect(parseCsvAmount(raw)).toBeNull();
  });
});
