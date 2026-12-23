// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ContactType, ContactSortKey } from '@kis-books/shared';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { booleanSetToParam } from '../../utils/columnView';
import { useContacts, useDeactivateContact, useExportContacts, useBulkUpdateContactType, useUpdateContact } from '../../api/hooks/useContacts';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { useToast } from '../../components/ui/Toaster';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { ContactImportModal } from './ContactImportModal';
import { MergeContactsModal } from './MergeContactsModal';
import { Plus, Upload, Download, Merge, Search, X } from 'lucide-react';
import { CommitInput } from '../../components/forms/CommitInput';
import { STICKY_TABLE_CARD, STICKY_THEAD } from '../../components/ui/stickyTable';

const PAGE_SIZE = 100;
const SORT_KEYS: readonly ContactSortKey[] = ['name', 'type', 'email', 'phone', 'status'];
const STATUS_OPTIONS = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];

const tabs: { label: string; value: ContactType | '' }[] = [
  { label: 'All', value: '' },
  { label: 'Customers', value: 'customer' },
  { label: 'Vendors', value: 'vendor' },
];

export function ContactsListPage() {
  const navigate = useNavigate();
  const [typeTab, setTypeTabRaw] = useState<ContactType | ''>('');
  const [search, setSearchRaw] = useState('');
  // Sort + the Status value filter live in one persisted view; the Status
  // select below and the header popover read and write the same entry.
  const view = useColumnView<ContactSortKey>('vibe:contacts:view', {
    sortKeys: SORT_KEYS, defaultFilters: { status: ['active'] },
  });
  const activeFilter = booleanSetToParam(view.filterFor('status'), { trueValue: 'active', falseValue: 'inactive' });
  const [offset, setOffset] = useState(0);
  const [showImport, setShowImport] = useState(false);
  const [showMerge, setShowMerge] = useState(false);
  // Bulk-select for changing customer/vendor/both type on many contacts at once.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Contact whose Default category cell is showing the inline picker.
  // Picking saves straight away (one field, reversible by picking again);
  // the row's click-to-open must not fire underneath it.
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const toast = useToast();

  // Reset offset on any filter change so the user isn't stranded on a page
  // that no longer exists in the filtered set. Also clear the selection so a
  // bulk action can't hit rows the user can no longer see.
  const setTypeTab = (v: ContactType | '') => { setTypeTabRaw(v); setOffset(0); setSelected(new Set()); };
  const setSearch = (v: string) => { setSearchRaw(v); setOffset(0); setSelected(new Set()); };
  const setActiveFilter = (v: boolean | undefined) =>
    view.setFilter('status', new Set(v === undefined ? [] : [v ? 'active' : 'inactive']));
  // Any sort or column-filter change: back to page 1, nothing selected.
  useEffect(() => { setOffset(0); setSelected(new Set()); }, [view.signature]);

  // Typing stays responsive; the query fires only once the search text
  // is stable for ~400ms instead of on every keystroke.
  const debouncedSearch = search;

  const filters = {
    contactType: typeTab || undefined,
    isActive: activeFilter,
    search: debouncedSearch || undefined,
    sortBy: view.sortCol || undefined,
    sortDir: view.sortCol ? view.sortDir : undefined,
    limit: PAGE_SIZE,
    offset,
  };

  const { data, isLoading, isError, refetch } = useContacts(filters);
  const deactivateContact = useDeactivateContact();
  const exportContacts = useExportContacts();
  const bulkType = useBulkUpdateContactType();
  const updateContact = useUpdateContact();

  // Only vendors (and vendor+customer contacts) carry a default expense
  // category — it seeds bills, checks and bank-feed picks for that payee.
  const hasDefaultCategory = (contactType: ContactType) => contactType === 'vendor' || contactType === 'both';
  const saveDefaultCategory = (contactId: string, accountId: string) => {
    updateContact.mutate(
      { id: contactId, defaultExpenseAccountId: accountId || null },
      {
        onSuccess: () => { setEditingCategoryId(null); toast.success(accountId ? 'Default category saved.' : 'Default category cleared.'); },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save the default category.'),
      },
    );
  };

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage onRetry={() => refetch()} />;

  const contacts = data?.data || [];
  const allOnPageSelected = contacts.length > 0 && contacts.every((c) => selected.has(c.id));
  const toggleOne = (id: string) => setSelected((s) => {
    const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n;
  });
  const toggleAllOnPage = () => setSelected((s) => {
    const n = new Set(s);
    if (allOnPageSelected) contacts.forEach((c) => n.delete(c.id));
    else contacts.forEach((c) => n.add(c.id));
    return n;
  });
  const applyBulkType = (contactType: ContactType) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    bulkType.mutate({ ids, contactType }, { onSuccess: () => setSelected(new Set()) });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Contacts</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowImport(true)}>
            <Upload className="h-4 w-4 mr-1" /> Import
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportContacts.mutate(typeTab || undefined)}
            disabled={exportContacts.isPending}
          >
            <Download className="h-4 w-4 mr-1" /> {exportContacts.isPending ? 'Exporting…' : 'Export'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setShowMerge(true)}>
            <Merge className="h-4 w-4 mr-1" /> Merge
          </Button>
          <Button size="sm" onClick={() => navigate('/contacts/new')}>
            <Plus className="h-4 w-4 mr-1" /> New Contact
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setTypeTab(tab.value)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              typeTab === tab.value
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-4 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <CommitInput
            placeholder="Search contacts..."
            value={search}
            onCommit={setSearch}
            className="block w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={activeFilter === undefined ? 'all' : activeFilter ? 'active' : 'inactive'}
          onChange={(e) => setActiveFilter(e.target.value === 'all' ? undefined : e.target.value === 'active')}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </select>
      </div>

      {/* Bulk action bar — change customer/vendor/both on the selected rows. */}
      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary-200 bg-primary-50 px-4 py-2">
          <span className="text-sm font-medium text-gray-700">{selected.size} selected</span>
          <span className="text-sm text-gray-500">— set type to:</span>
          <Button size="sm" variant="secondary" disabled={bulkType.isPending} onClick={() => applyBulkType('customer')}>Customer</Button>
          <Button size="sm" variant="secondary" disabled={bulkType.isPending} onClick={() => applyBulkType('vendor')}>Vendor</Button>
          <Button size="sm" variant="secondary" disabled={bulkType.isPending} onClick={() => applyBulkType('both')}>Both</Button>
          {bulkType.isPending && <span className="text-sm text-gray-500">Saving…</span>}
          <button type="button" className="ml-auto text-sm text-gray-500 hover:text-gray-700" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {/* Table */}
      {contacts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          No contacts found. Add your first customer or vendor.
        </div>
      ) : (
        <div className={`bg-white rounded-lg border border-gray-200 shadow-sm ${STICKY_TABLE_CARD}`}>
          <table className="min-w-full divide-y divide-gray-200">
            <thead className={`bg-gray-50 text-xs font-medium uppercase text-gray-500 ${STICKY_THEAD}`}>
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    className="rounded border-gray-300"
                  />
                </th>
                <SortableTh padding="px-6 py-3" label="Name" {...view.thProps('name')} />
                <SortableTh padding="px-6 py-3" label="Type" {...view.thProps('type')} />
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase min-w-[14rem]">Default category</th>
                <SortableTh padding="px-6 py-3" label="Email" {...view.thProps('email')} />
                <SortableTh padding="px-6 py-3" label="Phone" {...view.thProps('phone')} />
                <SortableTh padding="px-6 py-3" label="Status" align="center" {...view.thProps('status')} filter={view.filterProps('status', STATUS_OPTIONS, { ariaLabel: 'Filter Status' })} />
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {contacts.map((contact) => (
                <tr
                  key={contact.id}
                  className={`hover:bg-gray-50 cursor-pointer ${selected.has(contact.id) ? 'bg-primary-50' : ''}`}
                  onClick={() => navigate(`/contacts/${contact.id}`)}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${contact.displayName}`}
                      checked={selected.has(contact.id)}
                      onChange={() => toggleOne(contact.id)}
                      className="rounded border-gray-300"
                    />
                  </td>
                  <td className="px-6 py-3 text-sm font-medium text-gray-900">{contact.displayName}</td>
                  <td className="px-6 py-3 text-sm text-gray-500 capitalize">{contact.contactType}</td>
                  <td className="px-6 py-3 text-sm" onClick={(e) => e.stopPropagation()}>
                    {!hasDefaultCategory(contact.contactType) ? (
                      <span className="text-gray-400" title="Only vendors carry a default expense category">—</span>
                    ) : editingCategoryId === contact.id ? (
                      <div
                        className="flex items-center gap-1"
                        onKeyDown={(e) => { if (e.key === 'Escape') setEditingCategoryId(null); }}
                      >
                        <div className="min-w-[12rem] flex-1">
                          <AccountSelector
                            value={contact.defaultExpenseAccountId ?? ''}
                            onChange={(v) => saveDefaultCategory(contact.id, v)}
                            accountTypeFilter="expense"
                            compact
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingCategoryId(null)}
                          aria-label="Cancel default category edit"
                          className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCategoryId(contact.id)}
                        title="Click to change the default expense category"
                        aria-label={`Default category for ${contact.displayName}: ${contact.defaultExpenseAccountName ?? 'none'}`}
                        className="text-left rounded px-1 -mx-1 hover:bg-gray-100 hover:text-primary-700"
                      >
                        {contact.defaultExpenseAccountName
                          ? <span className="text-gray-900">{contact.defaultExpenseAccountNumber ? `${contact.defaultExpenseAccountNumber} · ` : ''}{contact.defaultExpenseAccountName}</span>
                          : <span className="text-gray-400">Set category…</span>}
                      </button>
                    )}
                  </td>
                  <td className="px-6 py-3 text-sm text-gray-500">{contact.email || '—'}</td>
                  <td className="px-6 py-3 text-sm text-gray-500">{contact.phone || '—'}</td>
                  <td className="px-6 py-3 text-center">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${contact.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {contact.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right">
                    {contact.isActive ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deactivateContact.mutate(contact.id, {
                            onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not deactivate the contact.'),
                          });
                        }}
                        disabled={deactivateContact.isPending && deactivateContact.variables === contact.id}
                        className="text-xs text-red-600 hover:text-red-800 disabled:text-gray-400 disabled:cursor-not-allowed"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateContact.mutate({ id: contact.id, isActive: true }, {
                            onSuccess: () => toast.success(`${contact.displayName} is active again.`),
                            onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not reactivate the contact.'),
                          });
                        }}
                        disabled={updateContact.isPending && updateContact.variables?.id === contact.id}
                        className="text-xs text-primary-600 hover:text-primary-800 disabled:text-gray-400 disabled:cursor-not-allowed"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        total={data?.total ?? 0}
        limit={PAGE_SIZE}
        offset={offset}
        onChange={setOffset}
        unit="contacts"
      />

      {showImport && <ContactImportModal defaultType={typeTab === 'vendor' ? 'vendor' : 'customer'} onClose={() => setShowImport(false)} />}
      {showMerge && <MergeContactsModal contacts={contacts} onClose={() => setShowMerge(false)} />}
    </div>
  );
}
