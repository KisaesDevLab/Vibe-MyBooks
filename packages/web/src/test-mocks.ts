// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Shared mock builders for render tests.
//
// Every page in the app reaches for 3–15 React Query hooks. Naming each
// export in every test's vi.mock factory is noisy and breaks whenever a
// new hook gets added to an existing module. This file exports helper
// factories that produce "passthrough" implementations for every hook
// name we have; tests import the factory map they need and pass it to
// vi.mock.
//
// Usage:
//   vi.mock('../../api/hooks/useBanking', () => bankingMocks());
//
// Individual tests can override a specific hook by merging:
//   vi.mock('../../api/hooks/useBanking', () => ({ ...bankingMocks(), useBankConnections: customFn }));

import { vi } from 'vitest';

export const emptyList = {
  data: { data: [], total: 0 },
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
};

export const passthroughMutation = () => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn(() => Promise.resolve()),
  isPending: false,
  isError: false,
  isSuccess: false,
  error: null,
  data: undefined,
  reset: vi.fn(),
});

export const passthroughQuery = <T>(data: T) => () => ({
  data,
  isLoading: false,
  // react-query v5 name for the same idea; components use either.
  isPending: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  isFetching: false,
});

// ─── Per-module mock maps ─────────────────────────────────────────

export const accountsMocks = () => ({
  useAccounts: () => emptyList,
  useAccount: passthroughQuery(null),
  useCreateAccount: passthroughMutation,
  useUpdateAccount: passthroughMutation,
  useDeactivateAccount: passthroughMutation,
  useMergeAccounts: passthroughMutation,
  useExportAccounts: passthroughMutation,
  useImportAccounts: passthroughMutation,
});

export const aiMocks = () => ({
  useAiConfig: passthroughQuery(null),
  useProviderModels: passthroughQuery({ models: [] }),
  useGlmOcrModels: passthroughQuery({ models: [] }),
  useAiStatus: passthroughQuery({ isEnabled: false }),
  useUpdateAiConfig: passthroughMutation,
  useTestAiProvider: passthroughMutation,
  useTestGlmOcr: passthroughMutation,
  useTestAiFunction: passthroughMutation,
  useAiCategorize: passthroughMutation,
  useAiBatchCategorize: passthroughMutation,
  useAiOcrReceipt: passthroughMutation,
  useAiParseStatement: passthroughMutation,
  useStartStatementParse: passthroughMutation,
  // Re-run only the check-image pass for one statement.
  useRereadStatementChecks: passthroughMutation,
  streamStatementProgress: async () => {},
  pollStatementProgress: async () => {},
  useAiClassify: passthroughMutation,
  useAiUsage: passthroughQuery({ rows: [] }),
  useAiPrompts: passthroughQuery({ prompts: [] }),
  useAiPromptTaskTypes: passthroughQuery({ taskTypes: [] }),
  useSystemAiDisclosure: passthroughQuery(null),
  useAcceptSystemAiDisclosure: passthroughMutation,
  useAiConsentStatus: passthroughQuery(null),
  useCompanyAiDisclosure: passthroughQuery(null),
  useAcceptCompanyAiDisclosure: passthroughMutation,
  useRevokeCompanyAiConsent: passthroughMutation,
  useSetCompanyAiTasks: passthroughMutation,
  useAiDiagnostics: passthroughQuery({ systemEnabled: false, rows: [] }),
});

export const apMocks = () => ({
  useBills: () => emptyList,
  useBill: passthroughQuery(null),
  useCreateBill: passthroughMutation,
  useUpdateBill: passthroughMutation,
  useVoidBill: passthroughMutation,
  usePayableBills: passthroughQuery({ bills: [] }),
  useVendorCredits: () => emptyList,
  useVendorCredit: passthroughQuery(null),
  useCreateVendorCredit: passthroughMutation,
  useVoidVendorCredit: passthroughMutation,
  usePayBills: passthroughMutation,
  useBillPayment: passthroughQuery(null),
  useVoidBillPayment: passthroughMutation,
});

export const authMocks = () => ({
  useLogin: passthroughMutation,
  useRegister: passthroughMutation,
  useLogout: passthroughMutation,
  useMe: passthroughQuery({
    user: { id: 'u1', email: 't@x', isSuperAdmin: false, displayPreferences: {} },
    companies: [],
    accessibleTenants: [],
    activeTenantId: 't1',
  }),
  // Clients screen reads this alongside useMe; without it the page throws.
  useClientBankingStatus: passthroughQuery({ data: [] }),
});

export const bankingMocks = () => ({
  useBankConnections: passthroughQuery({ connections: [] }),
  useCreateBankConnection: passthroughMutation,
  useDisconnectBank: passthroughMutation,
  useBankFeed: () => emptyList,
  // Posted lines whose entry was voided or changed; Undo and Review again.
  useBankFeedCounts: passthroughQuery({ waiting: 0, accepted: 0, entryVoided: 0, entryChanged: 0, excluded: 0 }),
  useUndoFeedItem: passthroughMutation,
  useReviewFeedItemAgain: passthroughMutation,
  useCategorizeFeedItem: passthroughMutation,
  // Two-phase workflow (assign → approve).
  useAssignFeedItem: passthroughMutation,
  useApproveFeedItem: passthroughMutation,
  useBulkAssign: passthroughMutation,
  // Name → account autofill in the expanded feed editor.
  useSuggestAccountForContact: passthroughMutation,
  usePayrollOverlapCheck: passthroughQuery({ overlaps: [] }),
  useMatchFeedItem: passthroughMutation,
  useMatchCandidates: passthroughQuery({ candidates: [] }),
  useExcludeFeedItem: passthroughMutation,
  useBulkApprove: passthroughMutation,
  useBulkCategorize: passthroughMutation,
  useBulkRecleanse: passthroughMutation,
  useBulkReprocessRules: passthroughMutation,
  // Fill payee + category on unposted check rows from statement lines.
  useBackfillFeedCheckPayees: passthroughMutation,
  useBulkExclude: passthroughMutation,
  useBulkUnexclude: passthroughMutation,
  // ADR 0XX §7 — bulk set-tag on already-categorized bank feed items.
  useBulkSetTag: passthroughMutation,
  useBulkSetName: passthroughMutation,
  useImportBankFile: passthroughMutation,
  useReconciliations: passthroughQuery({ reconciliations: [] }),
  useReconciliation: passthroughQuery(null),
  // Professional bank-to-books proof (Reconcile screen panel).
  useReconciliationProof: passthroughQuery(null),
  // Electronic sign-off panel (completed reconciliations).
  useReconciliationSignoffs: passthroughQuery(null),
  useSignReconciliation: passthroughMutation,
  useRemoveReconciliationSignoff: passthroughMutation,
  // Statement-driven reconciliation
  useBankStatements: passthroughQuery({ statements: [], total: 0, gaps: [] }),
  useAutoClearStatement: passthroughMutation,
  useDismissStatementGaps: passthroughMutation,
  useRestoreStatementGaps: passthroughMutation,
  // Statement Match Engine (wave 1)
  useMatchStatement: passthroughMutation,
  useStatementMatches: passthroughQuery({
    statementId: '',
    counts: { auto: 0, confirmed: 0, suggested: 0, unmatched: 0, rejected: 0 },
    suggestions: [],
    unmatchedLines: [],
    outstandingCount: 0,
  }),
  useConfirmStatementLine: passthroughMutation,
  useRejectStatementLine: passthroughMutation,
  useExcludeStatementLine: passthroughMutation,
  // Statement Match Engine (wave 2)
  useCreateFromStatementLine: passthroughMutation,
  useStartReconciliation: passthroughMutation,
  useUpdateReconciliationLines: passthroughMutation,
  useCompleteReconciliation: passthroughMutation,
  useUpdateReconciliation: passthroughMutation,
  useCancelReconciliation: passthroughMutation,
  useRefreshReconciliation: passthroughMutation,
  useUndoReconciliation: passthroughMutation,
});

export const batchMocks = () => ({
  useValidateBatch: passthroughMutation,
  useSaveBatch: passthroughMutation,
  useParseCsv: passthroughMutation,
  useSuggestAccountForContact: passthroughMutation,
});

export const chatMocks = () => ({
  useChatStatus: passthroughQuery({ available: false }),
  useChatConversations: passthroughQuery({ conversations: [] }),
  useChatConversation: passthroughQuery(null),
  useSendChatMessage: passthroughMutation,
  useDeleteChatConversation: passthroughMutation,
  useChatSuggestions: passthroughQuery({ suggestions: [] }),
});

export const checksMocks = () => ({
  useWriteCheck: passthroughMutation,
  useChecks: () => emptyList,
  usePrintQueue: passthroughQuery({ checks: [] }),
  usePrintChecks: passthroughMutation,
  useUpdateCheckMemo: passthroughMutation,
  // PrintChecksPage reads this key with useIsMutating, so the mock has to
  // carry it too or the page throws on render.
  CHECK_MEMO_MUTATION_KEY: ['check-memo'] as const,
  useCheckSettings: passthroughQuery({ checkSettings: {} }),
  useUpdateCheckSettings: passthroughMutation,
});

export const coaTemplateOptionsMocks = () => ({
  useCoaTemplateOptions: () => [],
});

// Mocks for `providers/CompanyProvider` — a context consumer pattern
// distinct from the data-hook mocks above. Many pages (banking, reports,
// settings) call `useCompanyContext()` at render time; the production
// provider runs network fetches on mount, so we supply a static context
// value instead.
export const companyProviderMocks = () => {
  const ctx = {
    activeCompanyId: 'co1',
    companies: [{ id: 'co1', businessName: 'Test Co', setupComplete: true, currency: 'USD' }],
    activeCompanyName: 'Test Co',
    setActiveCompany: () => {},
    refreshCompanies: () => {},
    clearActiveCompany: () => {},
  };
  return {
    CompanyProvider: ({ children }: { children: React.ReactNode }) => children,
    useCompanyContext: () => ctx,
  };
};

export const companyMocks = () => ({
  useCompany: passthroughQuery({
    company: {
      id: 'co1', businessName: 'Test Co', setupComplete: true,
      fiscalYearStartMonth: 1, defaultSalesTaxRate: '0',
      invoiceNextNumber: 1001, invoicePrefix: 'INV-', currency: 'USD',
      invoiceTemplate: null, checkSettings: {},
    },
  }),
  useUpdateCompany: passthroughMutation,
  useUploadLogo: passthroughMutation,
  useCompanySettings: passthroughQuery({
    defaultSalesTaxRate: '0', invoiceNextNumber: 1001, invoicePrefix: 'INV-', currency: 'USD',
  }),
  useUpdateCompanySettings: passthroughMutation,
  useMarkSetupComplete: passthroughMutation,
  useSimpleModeImpact: passthroughQuery({
    impact: { openInvoices: 0, unpaidBills: 0, activeItems: 0, inventoryItemsOnHand: 0 },
  }),
});

export const contactsMocks = () => ({
  useContacts: () => emptyList,
  useContact: passthroughQuery(null),
  useCreateContact: passthroughMutation,
  useUpdateContact: passthroughMutation,
  useDeactivateContact: passthroughMutation,
  useMergeContacts: passthroughMutation,
  useExportContacts: passthroughMutation,
  useImportContacts: passthroughMutation,
  useContactTransactions: passthroughQuery({ transactions: [] }),
});

export const invoicesMocks = () => ({
  useInvoices: () => emptyList,
  useInvoice: passthroughQuery(null),
  useCreateInvoice: passthroughMutation,
  useEmailInvoice: passthroughMutation,
  useRecordPayment: passthroughMutation,
  useVoidInvoice: passthroughMutation,
  useDuplicateInvoice: passthroughMutation,
});

export const itemsMocks = () => ({
  useItems: () => emptyList,
  useItem: passthroughQuery(null),
  useCreateItem: passthroughMutation,
  useUpdateItem: passthroughMutation,
  useDeactivateItem: passthroughMutation,
  useExportItems: passthroughMutation,
});

export const paymentsMocks = () => ({
  useReceivePayment: passthroughMutation,
  useOpenInvoices: passthroughQuery({ invoices: [] }),
  useCustomerCredits: passthroughQuery({ data: [], total: 0 }),
  useApplyCredit: passthroughMutation,
  usePaymentsForInvoice: passthroughQuery({ payments: [] }),
  usePendingDeposits: passthroughQuery({ deposits: [] }),
  useDeposits: passthroughQuery({ deposits: [] }),
  useCreateDeposit: passthroughMutation,
  useVoidDeposit: passthroughMutation,
  usePendingCustomerPayments: passthroughQuery({ payments: [] }),
  useUndepositedPayments: passthroughQuery({ payments: [] }),
});

export const payrollImportMocks = () => ({
  usePayrollSessions: passthroughQuery({ sessions: [] }),
  usePayrollSession: passthroughQuery(null),
  usePayrollPreview: passthroughQuery(null),
  usePayrollUpload: passthroughMutation,
  useApplyMapping: passthroughMutation,
  useDescriptionMap: passthroughQuery({ mappings: [] }),
  useSaveDescriptionMap: passthroughMutation,
  useValidateSession: passthroughMutation,
  useGenerateJE: passthroughMutation,
  usePostJE: passthroughMutation,
  useReversePayroll: passthroughMutation,
  useDeletePayrollSession: passthroughMutation,
  usePayrollTemplates: passthroughQuery({ templates: [] }),
  usePayrollChecks: passthroughQuery({ checks: [] }),
  usePostChecks: passthroughMutation,
  usePayrollAccountMappings: passthroughQuery({ mappings: [] }),
  useSavePayrollAccountMappings: passthroughMutation,
  useAutoMapPayrollAccounts: passthroughMutation,
});

export const plaidMocks = () => ({
  usePlaidItems: passthroughQuery({ items: [] }),
  usePlaidItemDetail: passthroughQuery(null),
  useCreateLinkToken: passthroughMutation,
  useExchangeToken: passthroughMutation,
  useCheckInstitution: passthroughMutation,
  useUnmapCompany: passthroughMutation,
  useRemovePlaidItem: passthroughMutation,
  useAssignPlaidAccount: passthroughMutation,
  useMapPlaidAccount: passthroughMutation,
  useUnmapPlaidAccount: passthroughMutation,
  useRemapPlaidAccount: passthroughMutation,
  useUpdateSyncDate: passthroughMutation,
  useTogglePlaidSync: passthroughMutation,
  usePlaidAccountSuggestions: passthroughQuery({ suggestions: [] }),
  useSyncPlaidItem: passthroughMutation,
  useResyncPlaidItem: passthroughMutation,
  useCreateUpdateLinkToken: passthroughMutation,
  useSendRepairInvite: passthroughMutation,
  usePlaidActivity: passthroughQuery({ activity: [] }),
});

export const registerMocks = () => ({
  useRegister: passthroughQuery({
    account: { id: 'acc', name: 'Acc', accountType: 'asset', detailType: 'checking', accountNumber: '1000' },
    lines: [],
    balanceForward: '0.00',
    endingBalance: '0.00',
    pagination: { page: 1, pageSize: 50, totalPages: 1 },
    allowedEntryTypes: ['deposit', 'expense'],
  }),
  useRegisterSummary: passthroughQuery({ openingBalance: '0.00', endingBalance: '0.00' }),
});

export const tagsMocks = () => ({
  useTags: passthroughQuery({ tags: [] }),
  useTagGroups: passthroughQuery({ groups: [] }),
  useCreateTag: passthroughMutation,
  useUpdateTag: passthroughMutation,
  useDeleteTag: passthroughMutation,
  useMergeTags: passthroughMutation,
  useCreateTagGroup: passthroughMutation,
  useDeleteTagGroup: passthroughMutation,
  useAddTransactionTags: passthroughMutation,
  useReplaceTransactionTags: passthroughMutation,
  useBulkTag: passthroughMutation,
  useSavedFilters: passthroughQuery([]),
  useSaveFilter: passthroughMutation,
});

export const tailscaleMocks = () => ({
  // Tailscale status shape: StatusCard reads currentTailscaleIPs[0] and a
  // state-keyed color lookup; HealthPanel reads health.overall to look up
  // a banner icon. Supply a realistic empty-but-structured value so the
  // smoke test doesn't crash on deep indexing.
  useTailscaleStatus: passthroughQuery({
    state: 'not-running', backendState: 'NoState',
    currentTailscaleIPs: [], peers: [], self: null, health: [],
  }),
  // HealthPanel looks up OVERALL_BANNER[health.overall]; 'healthy' is one
  // of the defined keys. Must match or the page crashes on .icon access.
  // It also maps over health.checks and renders health.lastCheckAt.
  useTailscaleHealth: passthroughQuery({
    overall: 'healthy', checks: [], lastCheckAt: new Date().toISOString(),
    warnings: [], items: [],
  }),
  useTailscaleUpdateCheck: passthroughQuery({ updateAvailable: false }),
  useTailscaleServe: passthroughQuery({ enabled: false, config: null }),
  useTailscaleAudit: passthroughQuery({ entries: [] }),
  useTailscaleConnect: passthroughMutation,
  useTailscaleDisconnect: passthroughMutation,
  useTailscaleReauth: passthroughMutation,
  useTailscaleEnableServe: passthroughMutation,
  useTailscaleDisableServe: passthroughMutation,
});

export const transactionsMocks = () => ({
  useTransactions: () => emptyList,
  useTransaction: passthroughQuery(null),
  useRelatedTransactions: passthroughQuery({ related: [], truncated: false }),
  useTransactionActivity: passthroughQuery({ events: [] }),
  useCreateTransaction: passthroughMutation,
  useUpdateTransaction: passthroughMutation,
  useVoidTransaction: passthroughMutation,
  useDuplicateTransaction: passthroughMutation,
  useBulkUpdateTransactions: passthroughMutation,
});

export const jeTemplatesMocks = () => ({
  useJeTemplates: () => ({ data: { templates: [] }, isLoading: false }),
  useJeTemplate: () => ({ data: undefined, isLoading: false }),
  useCreateJeTemplate: passthroughMutation,
  useUpdateJeTemplate: passthroughMutation,
  useDeleteJeTemplate: passthroughMutation,
  useReplaceJeTemplateLines: passthroughMutation,
});
