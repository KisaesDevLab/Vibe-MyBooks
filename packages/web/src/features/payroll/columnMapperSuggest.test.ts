// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { suggestColumnMappings } from './ColumnMapper';

describe('suggestColumnMappings', () => {
  it('does not give the 401(k) column to Roth 401(k) as well', () => {
    const m = suggestColumnMappings(['Employee Name', 'Check Date', '401(k) (Employee)', 'Net Pay']);
    expect(m['retirement_401k_ee']).toBe('401(k) (Employee)');
    expect(m['roth_401k_ee']).toBeUndefined();
  });

  it('maps each column to one field at most', () => {
    const headers = ['Employee Name', 'Gross Pay', 'Health Insurance (Employee)', 'Health Insurance (Employer)', 'Net Pay', 'Memo'];
    const m = suggestColumnMappings(headers);
    const cols = Object.values(m);
    expect(new Set(cols).size).toBe(cols.length);
    expect(m['health_insurance_ee']).toBe('Health Insurance (Employee)');
    expect(m['health_insurance_er']).toBe('Health Insurance (Employer)');
  });

  it('still matches field keys and loose names', () => {
    const m = suggestColumnMappings(['employee_name', 'CHECK DATE', 'Total Net Pay']);
    expect(m['employee_name']).toBe('employee_name');
    expect(m['check_date']).toBe('CHECK DATE');
    expect(m['net_pay']).toBe('Total Net Pay');
  });
});
