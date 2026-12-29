// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import type { TaxpayerDTO } from '@kis-books/shared';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderRoute } from '../../../test-utils';

const mutate = vi.fn();
vi.mock('../../../api/hooks/useTaxEstimatorTaxpayers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/hooks/useTaxEstimatorTaxpayers')>()),
  useUpdateTaxpayer: () => ({ mutate, isPending: false, isError: false, isSuccess: false }),
}));

import { CoreForm } from './TaxpayerDetailPage';

const taxpayer = {
  id: 'tp', displayName: 'Rivera', filingStatus: 'single', residentState: 'MO', safeHarborOverride: null, portalShows: 'live',
} as TaxpayerDTO;
const button = () => screen.getByRole('button', { name: 'Save details' });

beforeEach(() => { mutate.mockReset(); });

it('sends "Client portal shows" on its own', () => {
  renderRoute(<CoreForm taxpayer={taxpayer} canWrite />);
  expect(button()).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Client portal shows'), { target: { value: 'snapshot' } });
  fireEvent.click(button());
  expect(mutate).toHaveBeenCalledWith({ portalShows: 'snapshot' });
});

it('sends every field that changed, and clears one with null', () => {
  renderRoute(<CoreForm taxpayer={taxpayer} canWrite />);
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: ' Rivera, Ana ' } });
  fireEvent.change(screen.getByLabelText('Client portal shows'), { target: { value: '' } });
  fireEvent.click(button());
  expect(mutate).toHaveBeenCalledWith({ displayName: 'Rivera, Ana', portalShows: null });
});
