// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { Suspense, lazy } from 'react';
import { salesTaxLiabilityRows } from './features/reports/salesTaxLiabilityRows';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AR_KIND_LABELS, ArAgingNote, CustomerBalanceNote } from './features/reports/arReconcileNotes';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { noteOwnMutationResponse } from './hooks/useLedgerFreshness';
import { useDocumentTitleBranding } from './api/hooks/useBranding';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AdminRoute, AdminIndexRoute } from './components/layout/AdminRoute';
import { StaffWriteRoute } from './components/layout/StaffWriteRoute';
import { RequirePermission } from './components/layout/RequirePermission';
import { LoadingSpinner } from './components/ui/LoadingSpinner';
import { ToastProvider } from './components/ui/Toaster';

// Eager-load only what the cold-start login path actually paints on
// first render. Everything else — including the less-trafficked auth
// screens (register, forgot/reset password, magic-link verify, OAuth
// consent) — is route-lazy so the main bundle stays under the 500 KB
// Vite warning threshold. Named exports are mapped onto `default` in
// the lazy wrapper because React.lazy only accepts default-exporting
// modules.

import { LoginPage } from './features/auth/LoginPage';
import { FirmLoginPage } from './features/auth/FirmLoginPage';
import { CompanyProvider } from './providers/CompanyProvider';
import { DiagnosticRouter } from './features/diagnostics/DiagnosticRouter';
import { NotFoundPage } from './features/NotFoundPage';

// Helper to lazy-load a named export. React.lazy expects `default`, so we
// shim the named export onto it. Each call produces a separately chunked
// bundle unless the file is already bundled into a manualChunk.
const lazyNamed = <T extends string>(
  loader: () => Promise<Record<T, React.ComponentType<any>>>,
  name: T,
) => lazy(async () => ({ default: (await loader())[name] }));

// The dashboard is the post-login landing page, but it pulls in the chart
// library; loading it lazily keeps recharts off the login page's first load.
const DashboardPage = lazyNamed(() => import('./features/dashboard/DashboardPage'), 'DashboardPage');

// QuickZoom helper for GenericReport columns whose rows carry an account
// identifier. Builds the /transactions URL filtered by that account and
// the report's current date range. Returns null when either piece is
// missing so the cell renders as plain text (e.g. the Retained Earnings
// row on the trial balance has no source account).
const drillByAccount =
  (idKey: string) =>
  (row: Record<string, unknown>, ctx: { startDate?: string; endDate?: string }) => {
    const id = row[idKey];
    if (!id || typeof id !== 'string' || !ctx.startDate || !ctx.endDate) return null;
    const qs = new URLSearchParams({ account: id, from: ctx.startDate, to: ctx.endDate });
    return `/transactions?${qs.toString()}`;
  };

// As-of variant of drillByAccount for reports whose only date criterion is
// an as-of date (e.g. Bank Account Balances). The balance is cumulative
// from inception, so the drill filters the transactions list up TO the
// as-of date with no lower bound.
const drillByAccountAsOf =
  (idKey: string) =>
  (row: Record<string, unknown>, ctx: { asOfDate?: string }) => {
    const id = row[idKey];
    if (!id || typeof id !== 'string' || !ctx.asOfDate) return null;
    const qs = new URLSearchParams({ account: id, to: ctx.asOfDate });
    return `/transactions?${qs.toString()}`;
  };

// Contact-scoped drill (customer/vendor balance, aging summaries, 1099).
// Date range is optional — some of these reports are as-of-now rather than
// bound to a period, and an empty from/to produces "all time" on the
// transactions list, which matches the aggregation in the source report.
const drillByContact =
  (idKey: string) =>
  (row: Record<string, unknown>, ctx: { startDate?: string; endDate?: string }) => {
    const id = row[idKey];
    if (!id || typeof id !== 'string') return null;
    const qs = new URLSearchParams({ contact: id });
    if (ctx.startDate) qs.set('from', ctx.startDate);
    if (ctx.endDate) qs.set('to', ctx.endDate);
    return `/transactions?${qs.toString()}`;
  };

// Record-level drill: rows that already represent individual transactions
// (invoice list, unpaid bills, aging detail, check register, etc.) jump
// straight to TransactionDetail, which renders the same record regardless
// of whether it's an invoice, bill, or journal entry. Going via
// /transactions/:id keeps the back-to-report breadcrumb working in one
// place instead of wiring returnTo into every record-type detail page.
const drillToTxn =
  (idKey: string) =>
  (row: Record<string, unknown>) => {
    const id = row[idKey];
    if (!id || typeof id !== 'string') return null;
    return `/transactions/${id}`;
  };

// ─── Settings / company ────────────────────────────────────────
const CompanyProfilePage = lazyNamed(() => import('./features/company/CompanyProfilePage'), 'CompanyProfilePage');
const SettingsPage = lazyNamed(() => import('./features/settings/SettingsPage'), 'SettingsPage');
const ClientSwitcherPage = lazyNamed(() => import('./features/tenants/ClientSwitcherPage'), 'ClientSwitcherPage');
const SetupWizard = lazyNamed(() => import('./features/company/SetupWizard'), 'SetupWizard');
const BackupRestorePage = lazyNamed(() => import('./features/settings/BackupRestorePage'), 'BackupRestorePage');
const AuditLogPage = lazyNamed(() => import('./features/settings/AuditLogPage'), 'AuditLogPage');
const DataExportPage = lazyNamed(() => import('./features/settings/DataExportPage'), 'DataExportPage');
const TenantExportPage = lazyNamed(() => import('./features/settings/TenantExportPage'), 'TenantExportPage');
const TenantImportPage = lazyNamed(() => import('./features/settings/TenantImportPage'), 'TenantImportPage');
const RemoteBackupSettingsPage = lazyNamed(() => import('./features/settings/RemoteBackupSettingsPage'), 'RemoteBackupSettingsPage');
const OpeningBalancesPage = lazyNamed(() => import('./features/settings/OpeningBalancesPage'), 'OpeningBalancesPage');
const PreferencesPage = lazyNamed(() => import('./features/settings/PreferencesPage'), 'PreferencesPage');
const EmailSettingsPage = lazyNamed(() => import('./features/settings/EmailSettingsPage'), 'EmailSettingsPage');
const CompanyAiSettingsPage = lazyNamed(() => import('./features/settings/CompanyAiSettingsPage'), 'CompanyAiSettingsPage');
const AiDiagnosticsPage = lazyNamed(() => import('./features/settings/AiDiagnosticsPage'), 'AiDiagnosticsPage');
const ReportLabelsPage = lazyNamed(() => import('./features/settings/ReportLabelsPage'), 'ReportLabelsPage');
const DetailTypesPage = lazyNamed(() => import('./features/settings/DetailTypesPage'), 'DetailTypesPage');
const TeamPage = lazyNamed(() => import('./features/settings/TeamPage'), 'TeamPage');
const ApiKeysPage = lazyNamed(() => import('./features/settings/ApiKeysPage'), 'ApiKeysPage');
const TfaSettingsPage = lazyNamed(() => import('./features/settings/TfaSettingsPage'), 'TfaSettingsPage');
const ConnectedAppsPage = lazyNamed(() => import('./features/settings/ConnectedAppsPage'), 'ConnectedAppsPage');
const ConnectClaudePage = lazyNamed(() => import('./features/settings/ConnectClaudePage'), 'ConnectClaudePage');
const StorageSettingsPage = lazyNamed(() => import('./features/settings/StorageSettingsPage'), 'StorageSettingsPage');
const StripeSettingsPage = lazyNamed(() => import('./features/settings/StripeSettingsPage'), 'StripeSettingsPage');
const CheckPrintSettingsPage = lazyNamed(() => import('./features/settings/CheckPrintSettingsPage'), 'CheckPrintSettingsPage');
const SystemSettingsPage = lazyNamed(() => import('./features/settings/SystemSettingsPage'), 'SystemSettingsPage');
const PayrollAccountMappingPage = lazyNamed(() => import('./features/payroll/PayrollAccountMappingPage'), 'PayrollAccountMappingPage');

// ─── Accounts ────────────────────────────────────────────────
const AccountsListPage = lazyNamed(() => import('./features/accounts/AccountsListPage'), 'AccountsListPage');
const AccountRegisterPage = lazyNamed(() => import('./features/accounts/RegisterPage'), 'RegisterPage');
const RegistersPage = lazyNamed(() => import('./features/accounts/RegistersPage'), 'RegistersPage');

// ─── Contacts ────────────────────────────────────────────────
const ContactsListPage = lazyNamed(() => import('./features/contacts/ContactsListPage'), 'ContactsListPage');
const ContactFormPage = lazyNamed(() => import('./features/contacts/ContactFormPage'), 'ContactFormPage');
const ContactDetailPage = lazyNamed(() => import('./features/contacts/ContactDetailPage'), 'ContactDetailPage');

// ─── Transactions ────────────────────────────────────────────
const TransactionListPage = lazyNamed(() => import('./features/transactions/TransactionListPage'), 'TransactionListPage');
const TransactionDetail = lazyNamed(() => import('./features/transactions/TransactionDetail'), 'TransactionDetail');
const JournalEntryForm = lazyNamed(() => import('./features/transactions/JournalEntryForm'), 'JournalEntryForm');
const ExpenseForm = lazyNamed(() => import('./features/transactions/ExpenseForm'), 'ExpenseForm');
const TransferForm = lazyNamed(() => import('./features/transactions/TransferForm'), 'TransferForm');
const DepositForm = lazyNamed(() => import('./features/transactions/DepositForm'), 'DepositForm');
const CashSaleForm = lazyNamed(() => import('./features/transactions/CashSaleForm'), 'CashSaleForm');
const BatchEntryPage = lazyNamed(() => import('./features/transactions/BatchEntryPage'), 'BatchEntryPage');
const DuplicateReviewPage = lazyNamed(() => import('./features/transactions/DuplicateReviewPage'), 'DuplicateReviewPage');
const RecurringListPage = lazyNamed(() => import('./features/transactions/RecurringListPage'), 'RecurringListPage');

// ─── Tags / items ────────────────────────────────────────────
const TagManagerPage = lazyNamed(() => import('./features/tags/TagManagerPage'), 'TagManagerPage');
const ItemsListPage = lazyNamed(() => import('./features/items/ItemsListPage'), 'ItemsListPage');

// ─── Banking / checks ────────────────────────────────────────
const WriteCheckPage = lazyNamed(() => import('./features/checks/WriteCheckPage'), 'WriteCheckPage');
const PrintChecksPage = lazyNamed(() => import('./features/checks/PrintChecksPage'), 'PrintChecksPage');
const PrintedChecksPage = lazyNamed(() => import('./features/checks/PrintedChecksPage'), 'PrintedChecksPage');
const BankConnectionsPage = lazyNamed(() => import('./features/banking/BankConnectionsPage'), 'BankConnectionsPage');
const BankFeedPage = lazyNamed(() => import('./features/banking/BankFeedPage'), 'BankFeedPage');
const ReconciliationPage = lazyNamed(() => import('./features/banking/ReconciliationPage'), 'ReconciliationPage');
const ReconciliationHistoryPage = lazyNamed(() => import('./features/banking/ReconciliationHistoryPage'), 'ReconciliationHistoryPage');
const BankReconciliationSummaryReport = lazyNamed(() => import('./features/reports/BankReconciliationSummaryReport'), 'BankReconciliationSummaryReport');
const ReconciliationDetailReport = lazyNamed(() => import('./features/reports/ReconciliationDetailReport'), 'ReconciliationDetailReport');
const BankDepositPage = lazyNamed(() => import('./features/banking/BankDepositPage'), 'BankDepositPage');
const StatementUploadPage = lazyNamed(() => import('./features/banking/StatementUploadPage'), 'StatementUploadPage');
const StatementImportsPage = lazyNamed(() => import('./features/banking/StatementImportsPage'), 'StatementImportsPage');
const ShareAdminPage = lazyNamed(() => import('./features/share/ShareAdminPage'), 'ShareAdminPage');
const DailySalesEntriesPage = lazyNamed(() => import('./features/daily-sales/DailySalesEntriesPage'), 'DailySalesEntriesPage');
const DailySalesEntryPage = lazyNamed(() => import('./features/daily-sales/DailySalesEntryPage'), 'DailySalesEntryPage');
const DailySalesTemplatesPage = lazyNamed(() => import('./features/daily-sales/DailySalesTemplatesPage'), 'DailySalesTemplatesPage');
const JournalTemplatesPage = lazyNamed(() => import('./features/transactions/JournalTemplatesPage'), 'JournalTemplatesPage');
const JournalTemplateEntryPage = lazyNamed(() => import('./features/transactions/JournalTemplateEntryPage'), 'JournalTemplateEntryPage');

// ─── Attachments ─────────────────────────────────────────────
const AttachmentLibraryPage = lazyNamed(() => import('./features/attachments/AttachmentLibraryPage'), 'AttachmentLibraryPage');

// ─── Invoicing / AP / payments ───────────────────────────────
const ReceivePaymentPage = lazyNamed(() => import('./features/invoicing/ReceivePaymentPage'), 'ReceivePaymentPage');
const InvoiceListPage = lazyNamed(() => import('./features/invoicing/InvoiceListPage'), 'InvoiceListPage');
const InvoiceForm = lazyNamed(() => import('./features/invoicing/InvoiceForm'), 'InvoiceForm');
const InvoiceDetailPage = lazyNamed(() => import('./features/invoicing/InvoiceDetailPage'), 'InvoiceDetailPage');
const InvoiceTemplateEditor = lazyNamed(() => import('./features/invoicing/InvoiceTemplateEditor'), 'InvoiceTemplateEditor');
const BillListPage = lazyNamed(() => import('./features/ap/BillListPage'), 'BillListPage');
const EnterBillPage = lazyNamed(() => import('./features/ap/EnterBillPage'), 'EnterBillPage');
const BillDetailPage = lazyNamed(() => import('./features/ap/BillDetailPage'), 'BillDetailPage');
const EnterVendorCreditPage = lazyNamed(() => import('./features/ap/EnterVendorCreditPage'), 'EnterVendorCreditPage');
const VendorCreditListPage = lazyNamed(() => import('./features/ap/VendorCreditListPage'), 'VendorCreditListPage');
const PayBillsPage = lazyNamed(() => import('./features/ap/PayBillsPage'), 'PayBillsPage');
const BillCapturePage = lazyNamed(() => import('./features/ap/capture/BillCapturePage'), 'BillCapturePage');
const BillCaptureReviewPage = lazyNamed(() => import('./features/ap/capture/BillCaptureReviewPage'), 'BillCaptureReviewPage');

// ─── Budgets ─────────────────────────────────────────────────
const BudgetEditorPage = lazyNamed(() => import('./features/budgets/BudgetEditorPage'), 'BudgetEditorPage');
const BudgetVsActualsPage = lazyNamed(() => import('./features/budgets/BudgetVsActualsPage'), 'BudgetVsActualsPage');

// ─── Reports (heavy: ships charts + pdf libs) ────────────────
const ReportsPage = lazyNamed(() => import('./features/reports/ReportsPage'), 'ReportsPage');
const ProfitAndLossReport = lazyNamed(() => import('./features/reports/ProfitAndLossReport'), 'ProfitAndLossReport');
const BalanceSheetReport = lazyNamed(() => import('./features/reports/BalanceSheetReport'), 'BalanceSheetReport');
const CashFlowReport = lazyNamed(() => import('./features/reports/CashFlowReport'), 'CashFlowReport');
const GeneralLedgerReport = lazyNamed(() => import('./features/reports/GeneralLedgerReport'), 'GeneralLedgerReport');
const TransactionRangeReport = lazyNamed(() => import('./features/reports/TransactionRangeReport'), 'TransactionRangeReport');
const ExpensesByCategoryReport = lazyNamed(() => import('./features/reports/ExpensesByCategoryReport'), 'ExpensesByCategoryReport');
const ExpensesByVendorReport = lazyNamed(() => import('./features/reports/ExpensesByVendorReport'), 'ExpensesByVendorReport');
const RevenuesByCategoryReport = lazyNamed(() => import('./features/reports/AccountDetailReport'), 'RevenuesByCategoryReport');
const AssetsByAccountReport = lazyNamed(() => import('./features/reports/AccountDetailReport'), 'AssetsByAccountReport');
const LiabilitiesByAccountReport = lazyNamed(() => import('./features/reports/AccountDetailReport'), 'LiabilitiesByAccountReport');
const EquityByAccountReport = lazyNamed(() => import('./features/reports/AccountDetailReport'), 'EquityByAccountReport');
const GenericReport = lazyNamed(() => import('./features/reports/GenericReport'), 'GenericReport');
const BudgetVsActualReport = lazyNamed(() => import('./features/reports/BudgetVsActualReport'), 'BudgetVsActualReport');
const BudgetOverviewReport = lazyNamed(() => import('./features/reports/BudgetOverviewReport'), 'BudgetOverviewReport');
const ReportPacksListPage = lazyNamed(() => import('./features/reports/packs/ReportPacksListPage'), 'ReportPacksListPage');
const ReportPackBuilderPage = lazyNamed(() => import('./features/reports/packs/ReportPackBuilderPage'), 'ReportPackBuilderPage');
const ReportPackRunPage = lazyNamed(() => import('./features/reports/packs/ReportPackRunPage'), 'ReportPackRunPage');

// ─── Admin (super-admin only; rarely loaded) ─────────────────
const AdminDashboard = lazyNamed(() => import('./features/admin/AdminDashboard'), 'AdminDashboard');
const TenantListPage = lazyNamed(() => import('./features/admin/TenantListPage'), 'TenantListPage');
const TenantDetailPage = lazyNamed(() => import('./features/admin/TenantDetailPage'), 'TenantDetailPage');
const UserListPage = lazyNamed(() => import('./features/admin/UserListPage'), 'UserListPage');
const FirmsAdminPage = lazyNamed(() => import('./features/admin/FirmsAdminPage'), 'FirmsAdminPage');
const TfaConfigPage = lazyNamed(() => import('./features/admin/TfaConfigPage'), 'TfaConfigPage');
// Bulk import lives under /imports (not /admin/import) because it's
// a staff-write feature, not a super-admin one. Keeping the file
// path under features/admin for now to avoid churn — the path is
// historical, the gate isn't.
const BulkImportPage = lazyNamed(() => import('./features/admin/BulkImportPage'), 'BulkImportPage');
const InstallationSecurityPage = lazyNamed(() => import('./features/admin/InstallationSecurityPage'), 'InstallationSecurityPage');
const PlaidConfigPage = lazyNamed(() => import('./features/admin/PlaidConfigPage'), 'PlaidConfigPage');
const PlaidConnectionsMonitorPage = lazyNamed(() => import('./features/admin/PlaidConnectionsMonitorPage'), 'PlaidConnectionsMonitorPage');
const AiConfigPage = lazyNamed(() => import('./features/admin/AiConfigPage'), 'AiConfigPage');
const McpConfigPage = lazyNamed(() => import('./features/admin/McpConfigPage'), 'McpConfigPage');
const CoaTemplatesPage = lazyNamed(() => import('./features/admin/CoaTemplatesPage'), 'CoaTemplatesPage');
const CpaLettersPage = lazyNamed(() => import('./features/admin/CpaLettersPage'), 'CpaLettersPage');
const TailscaleAdminPage = lazyNamed(() => import('./features/admin/TailscaleAdminPage'), 'TailscaleAdminPage');
const StaffIpAllowlistPage = lazyNamed(() => import('./features/admin/StaffIpAllowlistPage'), 'StaffIpAllowlistPage');
const LicensePage = lazyNamed(() => import('./features/admin/LicensePage'), 'LicensePage');
const TunnelConfigPage = lazyNamed(() => import('./features/admin/TunnelConfigPage'), 'TunnelConfigPage');

// ─── Payroll / help ──────────────────────────────────────────
const PayrollImportPage = lazyNamed(() => import('./features/payroll/PayrollImportPage'), 'PayrollImportPage');
const PayrollHistoryPage = lazyNamed(() => import('./features/payroll/PayrollHistoryPage'), 'PayrollHistoryPage');
const KnowledgeBasePage = lazyNamed(() => import('./features/help/KnowledgeBasePage'), 'KnowledgeBasePage');
const ArticlePage = lazyNamed(() => import('./features/help/ArticlePage'), 'ArticlePage');

// ─── Practice Management ─────────────────────────────────────
const PracticeLayout = lazyNamed(() => import('./features/practice/PracticeLayout'), 'PracticeLayout');
const CloseReviewPage = lazyNamed(() => import('./features/practice/close-review/CloseReviewPage'), 'CloseReviewPage');
const SuspenseAccountPage = lazyNamed(() => import('./features/settings/SuspenseAccountPage'), 'SuspenseAccountPage');
const UncategorizedPage = lazyNamed(() => import('./features/practice/uncategorized/UncategorizedPage'), 'UncategorizedPage');
const PracticeSettingsPage = lazyNamed(() => import('./features/practice/settings/PracticeSettingsPage'), 'PracticeSettingsPage');
const RulesPage = lazyNamed(() => import('./features/practice/rules/RulesPage'), 'RulesPage');
const ClientRulesOverviewPage = lazyNamed(() => import('./features/practice/client-rules/ClientRulesOverviewPage'), 'ClientRulesOverviewPage');
const BankingRulesRoute = lazyNamed(() => import('./features/practice/rules/BankingRulesRoute'), 'BankingRulesRoute');
const BankingUncategorizedRoute = lazyNamed(() => import('./features/banking/uncategorized/BankingUncategorizedRoute'), 'BankingUncategorizedRoute');
const ReceiptsInboxPage = lazyNamed(() => import('./features/practice/receipts/ReceiptsInboxPage'), 'ReceiptsInboxPage');
const Tax1099Page = lazyNamed(() => import('./features/practice/tax-1099/Tax1099Page'), 'Tax1099Page');
const ClientPortalAdminPage = lazyNamed(() => import('./features/practice/client-portal/ClientPortalAdminPage'), 'ClientPortalAdminPage');
const PortalLayout = lazyNamed(() => import('./features/portal/PortalLayout'), 'PortalLayout');
const PortalLoginPage = lazyNamed(() => import('./features/portal/PortalLoginPage'), 'PortalLoginPage');
const PortalVerifyPage = lazyNamed(() => import('./features/portal/PortalVerifyPage'), 'PortalVerifyPage');
const PortalDashboardPage = lazyNamed(() => import('./features/portal/PortalDashboardPage'), 'PortalDashboardPage');
const PortalQuestionsListPage = lazyNamed(() => import('./features/portal/PortalQuestionsPage'), 'PortalQuestionsListPage');
const PortalQuestionDetailPage = lazyNamed(() => import('./features/portal/PortalQuestionsPage'), 'PortalQuestionDetailPage');
const PortalCapturePage = lazyNamed(() => import('./features/portal/PortalCapturePage'), 'PortalCapturePage');
const PortalFinancialsPage = lazyNamed(() => import('./features/portal/PortalFinancialsPage'), 'PortalFinancialsPage');
const PortalBankingPage = lazyNamed(() => import('./features/portal/PortalBankingPage'), 'PortalBankingPage');
const PortalBankingRegisterPage = lazyNamed(() => import('./features/portal/PortalBankingRegisterPage'), 'PortalBankingRegisterPage');
const PortalBillsPage = lazyNamed(() => import('./features/portal/PortalBillsPage'), 'PortalBillsPage');
const PortalCategorizePage = lazyNamed(() => import('./features/portal/PortalCategorizePage'), 'PortalCategorizePage');
const PortalBillUploadPage = lazyNamed(() => import('./features/portal/PortalBillUploadPage'), 'PortalBillUploadPage');
const PortalTaxEstimatesPage = lazyNamed(() => import('./features/portal/PortalTaxEstimatesPage'), 'PortalTaxEstimatesPage');
const PortalProfitLossPage = lazyNamed(() => import('./features/portal/PortalProfitLossPage'), 'PortalProfitLossPage');
const RemindersPage = lazyNamed(() => import('./features/practice/reminders/RemindersPage'), 'RemindersPage');
const ReportBuilderPage = lazyNamed(() => import('./features/practice/report-builder/ReportBuilderPage'), 'ReportBuilderPage');
// 3-tier rules plan, Phase 1 — firm admin pages.
const FirmListPage = lazyNamed(() => import('./features/firm/FirmListPage'), 'FirmListPage');
const FirmStaffPage = lazyNamed(() => import('./features/firm/FirmStaffPage'), 'FirmStaffPage');
const FirmJoinPage = lazyNamed(() => import('./features/firm/FirmJoinPage'), 'FirmJoinPage');
const AcceptFirmInvitePage = lazyNamed(() => import('./features/firm/AcceptFirmInvitePage'), 'AcceptFirmInvitePage');
const FirmTenantsPage = lazyNamed(() => import('./features/firm/FirmTenantsPage'), 'FirmTenantsPage');
const FirmRulesPage = lazyNamed(() => import('./features/firm/FirmRulesPage'), 'FirmRulesPage');
const FirmSettingsPage = lazyNamed(() => import('./features/firm/FirmSettingsPage'), 'FirmSettingsPage');
const FirmMcpAccessPage = lazyNamed(() => import('./features/firm/FirmMcpAccessPage'), 'FirmMcpAccessPage');
const FirmHelpPage = lazyNamed(() => import('./features/live-help/FirmHelpPage'), 'FirmHelpPage');
const HelpViewerPage = lazyNamed(() => import('./features/live-help/HelpViewerPage'), 'HelpViewerPage');
const TaxCodeAdminPage = lazyNamed(() => import('./features/admin/TaxCodeAdminPage'), 'TaxCodeAdminPage');
const TaxParametersPage = lazyNamed(() => import('./features/tax-estimator/admin/TaxParametersPage'), 'TaxParametersPage');
const TaxEstimatorLayout = lazyNamed(() => import('./features/tax-estimator/TaxEstimatorLayout'), 'TaxEstimatorLayout');
const TaxpayerListPage = lazyNamed(() => import('./features/tax-estimator/taxpayers/TaxpayerListPage'), 'TaxpayerListPage');
const TaxpayerDetailPage = lazyNamed(() => import('./features/tax-estimator/taxpayers/TaxpayerDetailPage'), 'TaxpayerDetailPage');
const EntityTaxSetupPage = lazyNamed(() => import('./features/tax-estimator/entities/EntityTaxSetupPage'), 'EntityTaxSetupPage');
const AnnualSettingsPage = lazyNamed(() => import('./features/tax-estimator/years/AnnualSettingsPage'), 'AnnualSettingsPage');
const EstimateSummaryPage = lazyNamed(() => import('./features/tax-estimator/estimate/EstimateSummaryPage'), 'EstimateSummaryPage');
const ScenarioComparePage = lazyNamed(() => import('./features/tax-estimator/estimate/ScenarioComparePage'), 'ScenarioComparePage');
const SnapshotViewPage = lazyNamed(() => import('./features/tax-estimator/snapshots/SnapshotViewPage'), 'SnapshotViewPage');
const TbLayout = lazyNamed(() => import('./features/tb/TbLayout'), 'TbLayout');
const TbSettingsPage = lazyNamed(() => import('./features/tb/TbSettingsPage'), 'TbSettingsPage');
const AjeListPage = lazyNamed(() => import('./features/tb/AjeListPage'), 'AjeListPage');
const AjeFormPage = lazyNamed(() => import('./features/tb/AjeFormPage'), 'AjeFormPage');
const TbWorkpaperPage = lazyNamed(() => import('./features/tb/TbWorkpaperPage'), 'TbWorkpaperPage');
const TbMappingPage = lazyNamed(() => import('./features/tb/TbMappingPage'), 'TbMappingPage');
const TbPopoutPage = lazyNamed(() => import('./features/tb/TbPopoutPage'), 'TbPopoutPage');
const TbLeadsheetsPage = lazyNamed(() => import('./features/tb/TbLeadsheetsPage'), 'TbLeadsheetsPage');
const TbTaxEntriesPage = lazyNamed(() => import('./features/tb/TbTaxEntriesPage'), 'TbTaxEntriesPage');
const TbM1Page = lazyNamed(() => import('./features/tb/TbM1Page'), 'TbM1Page');
const TbExportsPage = lazyNamed(() => import('./features/tb/TbExportsPage'), 'TbExportsPage');
const TbReportsPage = lazyNamed(() => import('./features/tb/TbReportsPage'), 'TbReportsPage');
const FsReportListPage = lazyNamed(() => import('./features/tb/fs/FsReportListPage'), 'FsReportListPage');
const FsEditorPage = lazyNamed(() => import('./features/tb/fs/FsEditorPage'), 'FsEditorPage');
const FsLibraryPage = lazyNamed(() => import('./features/tb/fs/FsLibraryPage'), 'FsLibraryPage');
const FsRouteGuard = lazyNamed(() => import('./features/tb/fs/FsRouteGuard'), 'FsRouteGuard');

// ─── Auth (cold-path + one-time setup) — kept out of the main bundle ─
const RegisterPage = lazyNamed(() => import('./features/auth/RegisterPage'), 'RegisterPage');
const ForgotPasswordPage = lazyNamed(() => import('./features/auth/ForgotPasswordPage'), 'ForgotPasswordPage');
const ResetPasswordPage = lazyNamed(() => import('./features/auth/ResetPasswordPage'), 'ResetPasswordPage');
const MagicLinkVerifyPage = lazyNamed(() => import('./features/auth/MagicLinkVerifyPage'), 'MagicLinkVerifyPage');
const OAuthConsentPage = lazyNamed(() => import('./features/auth/OAuthConsentPage'), 'OAuthConsentPage');
const FirstRunSetupWizard = lazyNamed(() => import('./features/setup/FirstRunSetupWizard'), 'FirstRunSetupWizard');
const PublicInvoicePage = lazyNamed(() => import('./features/public/PublicInvoicePage'), 'PublicInvoicePage');
const PublicReportPage = lazyNamed(() => import('./features/reports/PublicReportPage'), 'PublicReportPage');
const W9SubmitPage = lazyNamed(() => import('./features/public/W9SubmitPage'), 'W9SubmitPage');
const BankConnectPage = lazyNamed(() => import('./features/public/BankConnectPage'), 'BankConnectPage');
const BankConnectOAuthReturnPage = lazyNamed(() => import('./features/public/BankConnectOAuthReturnPage'), 'BankConnectOAuthReturnPage');
const SplitRowV2GalleryPage = lazyNamed(() => import('./features/__dev__/SplitRowV2Gallery'), 'SplitRowV2GalleryPage');

const queryClient = new QueryClient({
  // Tells useLedgerFreshness when this tab's own writes land, so a stamp
  // change it caused does not refetch what the mutation already refetched.
  mutationCache: new MutationCache({ onSuccess: noteOwnMutationResponse }),
  defaultOptions: {
    queries: {
      // Refetch when the user comes back to the tab.
      //
      // This was false, which made staleness one-sided: navigating to a screen
      // always refetched (staleTime was 0), but a screen left sitting open
      // never did. Anything written elsewhere — another user, an approval in a
      // second tab, the bank sync running in the worker — stayed invisible
      // until the page was reloaded. Nothing caches at the HTTP layer, so a
      // reload was the only thing clearing it.
      refetchOnWindowFocus: true,
      // Paired with the line above, and load-bearing. On its own, focus
      // refetching would refire EVERY mounted query on every alt-tab, which is
      // the lag this is meant to avoid. Thirty seconds bounds it to at most
      // one refetch per query per window while still feeling live.
      //
      // It does not delay your own edits: invalidateQueries marks a query
      // stale regardless of staleTime, so every mutation still refetches at
      // once. The ~50 per-query staleTime overrides in the app still win.
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <LoadingSpinner size="lg" />
    </div>
  );
}

/** Syncs the browser tab title to the white-label app name (pre- and post-login). */
function BrandingTitleSync() {
  useDocumentTitleBranding();
  return null;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrandingTitleSync />
      <ToastProvider>
      <DiagnosticRouter>
      <CompanyProvider>
      {/* Vite's `base` option populates import.meta.env.BASE_URL with a
          trailing-slash path (e.g. '/mb/'). Threading it through
          BrowserRouter's basename keeps in-SPA navigation, <Navigate>,
          and <Link> generating prefixed URLs automatically under a
          subpath deployment. Raw window.location.href assignments still
          need to use BASE_URL explicitly. */}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/firm" element={<FirmLoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/auth/magic" element={<MagicLinkVerifyPage />} />
          <Route path="/oauth/consent" element={<OAuthConsentPage />} />
          <Route path="/first-run-setup" element={<FirstRunSetupWizard />} />
          <Route path="/pay/:token" element={<PublicInvoicePage />} />
          {/* Anonymous share link for a published financial report.
              Backed by /api/reports/public/:token (rate-limited public
              router). Public — outside the auth guard. */}
          <Route path="/reports/view/:token" element={<PublicReportPage />} />
          {/* Public W-9 collection — magic-link in URL is the auth.
              Backed by /api/w9/* (rate-limited public router). */}
          <Route path="/w9/:token" element={<W9SubmitPage />} />
          {/* Public bank-connect invite (client runs Plaid Link, no login).
              /connect/oauth-return is the FIXED Plaid-registered OAuth
              redirect URI — static segment outranks the :token param. */}
          <Route path="/connect/oauth-return" element={<BankConnectOAuthReturnPage />} />
          <Route path="/connect/:token" element={<BankConnectPage />} />

          {/* Client portal — distinct namespace, magic-link cookie auth */}
          <Route path="/portal/login" element={<PortalLoginPage />} />
          <Route path="/portal/auth/verify" element={<PortalVerifyPage />} />
          <Route path="/portal" element={<PortalLayout />}>
            <Route index element={<PortalDashboardPage />} />
            <Route path="questions" element={<PortalQuestionsListPage />} />
            <Route path="questions/:id" element={<PortalQuestionDetailPage />} />
            <Route path="capture" element={<PortalCapturePage />} />
            <Route path="financials" element={<PortalFinancialsPage />} />
            <Route path="banking" element={<PortalBankingPage />} />
            <Route path="banking/:accountId" element={<PortalBankingRegisterPage />} />
            <Route path="bills" element={<PortalBillsPage />} />
            <Route path="categorize" element={<PortalCategorizePage />} />
            <Route path="bill-upload" element={<PortalBillUploadPage />} />
            <Route path="tax-estimates" element={<PortalTaxEstimatesPage />} />
            <Route path="profit-loss" element={<PortalProfitLossPage />} />
          </Route>

          {/* Setup wizard */}
          <Route
            path="/setup"
            element={
              <ProtectedRoute>
                <SetupWizard />
              </ProtectedRoute>
            }
          />

          {/* TB popout (TB module 6B): authenticated but minimal-chrome —
              deliberately OUTSIDE AppShell so the live view has no
              sidebar/header. Needs CompanyProvider for the api client's
              company header only via localStorage, not the provider. */}
          <Route
            path="/tb/popout"
            element={
              <ProtectedRoute>
                <TbPopoutPage />
              </ProtectedRoute>
            }
          />

          {/* Protected routes */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            {/* Delegated firm members (Firm → Staff → Access rights) may enter the
                routes annotated with a capability; everything else stays super-admin only. */}
            <Route path="/admin" element={<AdminIndexRoute><AdminRoute><AdminDashboard /></AdminRoute></AdminIndexRoute>} />
            <Route path="/admin/tenants" element={<AdminRoute capability="admin_tenant_ops"><TenantListPage /></AdminRoute>} />
            {/* Feature flags moved to each tenant's detail page — keep old bookmarks working. */}
            <Route path="/admin/feature-flags" element={<AdminRoute capability="admin_tenant_ops"><Navigate to="/admin/tenants" replace /></AdminRoute>} />
            <Route path="/admin/tenants/:id" element={<AdminRoute capability="admin_tenant_ops"><TenantDetailPage /></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute capability="admin_user_support"><UserListPage /></AdminRoute>} />
            <Route path="/admin/firms" element={<AdminRoute><FirmsAdminPage /></AdminRoute>} />
            <Route path="/admin/system" element={<AdminRoute><SystemSettingsPage /></AdminRoute>} />
            <Route path="/admin/coa-templates" element={<AdminRoute><CoaTemplatesPage /></AdminRoute>} />
            <Route path="/admin/report-letters" element={<AdminRoute><CpaLettersPage /></AdminRoute>} />
            <Route path="/" element={<DashboardPage />} />
            <Route path="/clients" element={<ClientSwitcherPage />} />
            <Route path="/accounts" element={<AccountsListPage />} />
            <Route path="/accounts/:id/register" element={<AccountRegisterPage />} />
            <Route path="/registers" element={<RegistersPage />} />
            <Route path="/contacts" element={<ContactsListPage />} />
            <Route path="/contacts/new" element={<ContactFormPage />} />
            <Route path="/contacts/:id" element={<ContactDetailPage />} />
            <Route path="/contacts/:id/edit" element={<ContactFormPage />} />
            <Route path="/transactions" element={<TransactionListPage />} />
            <Route path="/transactions/:id" element={<TransactionDetail />} />
            <Route path="/transactions/new/journal-entry" element={<JournalEntryForm />} />
            <Route path="/transactions/new/expense" element={<ExpenseForm />} />
            <Route path="/transactions/new/transfer" element={<TransferForm />} />
            <Route path="/transactions/new/deposit" element={<DepositForm />} />
            <Route path="/transactions/new/cash-sale" element={<CashSaleForm />} />
            <Route path="/transactions/:id/edit/expense" element={<ExpenseForm />} />
            <Route path="/transactions/:id/edit/transfer" element={<TransferForm />} />
            <Route path="/transactions/:id/edit/deposit" element={<DepositForm />} />
            <Route path="/transactions/:id/edit/cash-sale" element={<CashSaleForm />} />
            <Route path="/transactions/:id/edit/journal-entry" element={<JournalEntryForm />} />
            <Route path="/transactions/batch" element={<BatchEntryPage />} />
            <Route path="/transactions/journal-templates" element={<JournalTemplatesPage />} />
            <Route path="/transactions/journal-templates/enter" element={<JournalTemplateEntryPage />} />
            <Route path="/checks/write" element={<RequirePermission resource="checks" action="create"><WriteCheckPage /></RequirePermission>} />
            <Route path="/checks/print" element={<RequirePermission resource="checks" action="update"><PrintChecksPage /></RequirePermission>} />
            <Route path="/checks/printed" element={<RequirePermission resource="checks" action="update"><PrintedChecksPage /></RequirePermission>} />
            <Route path="/settings/check-printing" element={<RequirePermission resource="checks" action="update"><CheckPrintSettingsPage /></RequirePermission>} />
            <Route path="/banking" element={<BankConnectionsPage />} />
            <Route path="/banking/feed" element={<BankFeedPage />} />
            <Route path="/banking/statement-upload" element={<StatementUploadPage />} />
            <Route path="/banking/statement-imports" element={<StatementImportsPage />} />
            <Route path="/settings/screen-share" element={<ShareAdminPage />} />
            <Route path="/daily-sales" element={<DailySalesEntriesPage />} />
            <Route path="/daily-sales/templates" element={<DailySalesTemplatesPage />} />
            <Route path="/daily-sales/new" element={<DailySalesEntryPage />} />
            <Route path="/daily-sales/entries/:id" element={<DailySalesEntryPage />} />
            <Route path="/banking/reconcile" element={<ReconciliationPage />} />
            <Route path="/banking/reconciliation-history" element={<ReconciliationHistoryPage />} />
            <Route path="/banking/rules" element={<BankingRulesRoute />} />
            {/* Team members (not firm staff) suggest categories here; firm staff are
                redirected to Practice → Uncategorized. */}
            <Route path="/banking/uncategorized" element={<BankingUncategorizedRoute />} />
            <Route path="/duplicates" element={<DuplicateReviewPage />} />
            <Route path="/items" element={<ItemsListPage />} />
            <Route path="/receive-payment" element={<RequirePermission resource="receive_payment"><ReceivePaymentPage /></RequirePermission>} />
            <Route path="/banking/deposit" element={<BankDepositPage />} />
            <Route path="/invoices" element={<RequirePermission resource="invoices"><InvoiceListPage /></RequirePermission>} />
            <Route path="/invoices/new" element={<RequirePermission resource="invoices" action="create"><InvoiceForm /></RequirePermission>} />
            <Route path="/invoices/:id" element={<RequirePermission resource="invoices"><InvoiceDetailPage /></RequirePermission>} />
            <Route path="/invoices/:id/edit" element={<RequirePermission resource="invoices" action="update"><InvoiceForm /></RequirePermission>} />
            <Route path="/settings/invoice-template" element={<InvoiceTemplateEditor />} />
            <Route path="/bills" element={<RequirePermission resource="bills"><BillListPage /></RequirePermission>} />
            <Route path="/bills/new" element={<RequirePermission resource="bills" action="create"><EnterBillPage /></RequirePermission>} />
            {/* Bill Capture (AP_BILL_CAPTURE_V1) — static paths before /bills/:id. */}
            <Route path="/bills/capture" element={<RequirePermission resource="bills"><BillCapturePage /></RequirePermission>} />
            <Route path="/bills/capture/:captureId" element={<RequirePermission resource="bills"><BillCaptureReviewPage /></RequirePermission>} />
            <Route path="/bills/:id" element={<RequirePermission resource="bills"><BillDetailPage /></RequirePermission>} />
            <Route path="/bills/:id/edit" element={<RequirePermission resource="bills" action="update"><EnterBillPage /></RequirePermission>} />
            <Route path="/vendor-credits" element={<RequirePermission resource="vendor_credits"><VendorCreditListPage /></RequirePermission>} />
            <Route path="/vendor-credits/new" element={<RequirePermission resource="vendor_credits" action="create"><EnterVendorCreditPage /></RequirePermission>} />
            <Route path="/pay-bills" element={<RequirePermission resource="pay_bills" action="create"><PayBillsPage /></RequirePermission>} />
            <Route path="/attachments" element={<AttachmentLibraryPage />} />
            <Route path="/recurring" element={<RecurringListPage />} />
            <Route path="/settings/tags" element={<TagManagerPage />} />
            <Route path="/budgets" element={<BudgetEditorPage />} />
            <Route path="/budgets/vs-actuals" element={<BudgetVsActualsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/reports/packs" element={<ReportPacksListPage />} />
            <Route path="/reports/packs/new" element={<ReportPackBuilderPage />} />
            <Route path="/reports/packs/:id/edit" element={<ReportPackBuilderPage />} />
            <Route path="/reports/packs/runs/:runId" element={<ReportPackRunPage />} />
            <Route path="/reports/profit-loss" element={<ProfitAndLossReport />} />
            <Route path="/reports/balance-sheet" element={<BalanceSheetReport />} />
            <Route path="/reports/cash-flow" element={<CashFlowReport />} />
            <Route path="/reports/ar-aging-summary" element={<GenericReport title="AR Aging Summary" endpoint="ar-aging-summary" useDateRange={false} useAsOfDate useTagFilter columns={[{key:'customer_name',label:'Customer'},{key:'kind',label:'Type'},{key:'bucket',label:'Bucket'},{key:'balance',label:'Amount',align:'right',format:'money',drillDown:drillByContact('contact_id')}]} dataKey="details" note={<ArAgingNote />} valueLabels={{ kind: AR_KIND_LABELS }} />} />
            <Route path="/reports/ar-aging-detail" element={<GenericReport title="AR Aging Detail" endpoint="ar-aging-detail" useDateRange={false} useAsOfDate useTagFilter columns={[{key:'txn_number',label:'Invoice',drillDown:drillToTxn('id')},{key:'kind',label:'Type'},{key:'customer_name',label:'Customer'},{key:'txn_date',label:'Date'},{key:'due_date',label:'Due'},{key:'balance',label:'Balance',align:'right',format:'money'}]} dataKey="details" note={<ArAgingNote />} valueLabels={{ kind: AR_KIND_LABELS }} />} />
            <Route path="/reports/customer-balance-summary" element={<GenericReport title="Customer Balance Summary" endpoint="customer-balance-summary" useDateRange={false} useTagFilter columns={[{key:'display_name',label:'Customer'},{key:'balance',label:'Balance',align:'right',format:'money',drillDown:drillByContact('id')}]} note={<CustomerBalanceNote />} />} />
            <Route path="/reports/customer-balance-detail" element={<GenericReport title="Customer Balance Detail" endpoint="customer-balance-detail" useDateRange={false} useTagFilter columns={[{key:'display_name',label:'Customer'},{key:'balance',label:'Balance',align:'right',format:'money',drillDown:drillByContact('id')}]} note={<CustomerBalanceNote />} />} />
            <Route path="/reports/invoice-list" element={<GenericReport title="Invoice List" endpoint="invoice-list" useTagFilter columns={[{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'customer_name',label:'Customer'},{key:'txn_date',label:'Date'},{key:'invoice_status',label:'Status'},{key:'total',label:'Total',align:'right',format:'money'},{key:'balance_due',label:'Balance',align:'right',format:'money'}]} />} />
            <Route path="/reports/expense-by-vendor" element={<ExpensesByVendorReport />} />
            <Route path="/reports/expense-by-category" element={<ExpensesByCategoryReport />} />
            <Route path="/reports/revenue-by-category" element={<RevenuesByCategoryReport />} />
            <Route path="/reports/assets-by-account" element={<AssetsByAccountReport />} />
            <Route path="/reports/liabilities-by-account" element={<LiabilitiesByAccountReport />} />
            <Route path="/reports/equity-by-account" element={<EquityByAccountReport />} />
            <Route path="/reports/vendor-balance-summary" element={<GenericReport title="Vendor Balance Summary" endpoint="vendor-balance-summary" useDateRange={false} columns={[{key:'display_name',label:'Vendor'},{key:'total_spent',label:'Total Spent',align:'right',format:'money',drillDown:drillByContact('id')}]} />} />
            <Route path="/reports/sales-by-customer" element={<GenericReport title="Sales by Customer" endpoint="sales-by-customer" useTagFilter useBasis columns={[{key:'customer_name',label:'Customer'},{key:'total',label:'Total',align:'right',format:'money',drillDown:drillByContact('contact_id')}]} />} />
            <Route path="/reports/sales-by-item" element={<GenericReport title="Sales by Item" endpoint="sales-by-item" useTagFilter useBasis columns={[{key:'item_sku',label:'SKU'},{key:'item_name',label:'Item'},{key:'txn_count',label:'Txns',align:'right'},{key:'total',label:'Total',align:'right',format:'money'}]} />} />
            {/* Dev-only visual gallery for <SplitRowV2> states (build-plan Phase 6). */}
            {import.meta.env.DEV && (
              <Route path="/__dev/split-row-v2" element={<SplitRowV2GalleryPage />} />
            )}
            <Route path="/reports/ap-aging-summary" element={<GenericReport title="AP Aging Summary" endpoint="ap-aging-summary" useDateRange={false} useAsOfDate useTagFilter columns={[{key:'vendor_name',label:'Vendor'},{key:'current',label:'Current',align:'right',format:'money'},{key:'bucket1to30',label:'1-30',align:'right',format:'money'},{key:'bucket31to60',label:'31-60',align:'right',format:'money'},{key:'bucket61to90',label:'61-90',align:'right',format:'money'},{key:'bucketOver90',label:'90+',align:'right',format:'money'},{key:'total',label:'Total',align:'right',format:'money',drillDown:drillByContact('contact_id')}]} dataKey="vendors" />} />
            <Route path="/reports/ap-aging-detail" element={<GenericReport title="AP Aging Detail" endpoint="ap-aging-detail" useDateRange={false} useAsOfDate useTagFilter columns={[{key:'txn_number',label:'Bill #',drillDown:drillToTxn('id')},{key:'vendor_name',label:'Vendor'},{key:'vendor_invoice_number',label:'Vendor Inv #'},{key:'txn_date',label:'Date'},{key:'due_date',label:'Due'},{key:'days_overdue',label:'Days Overdue',align:'right'},{key:'balance',label:'Balance',align:'right',format:'money'}]} dataKey="details" />} />
            <Route path="/reports/unpaid-bills" element={<GenericReport title="Unpaid Bills" endpoint="unpaid-bills" useDateRange={false} columns={[{key:'vendor_name',label:'Vendor'},{key:'txn_number',label:'Bill #',drillDown:drillToTxn('id')},{key:'vendor_invoice_number',label:'Vendor Inv #'},{key:'txn_date',label:'Date'},{key:'due_date',label:'Due'},{key:'total',label:'Total',align:'right',format:'money'},{key:'balance_due',label:'Balance',align:'right',format:'money'}]} />} />
            <Route path="/reports/bill-payment-history" element={<GenericReport title="Bill Payment History" endpoint="bill-payment-history" columns={[{key:'txn_date',label:'Date'},{key:'txn_number',label:'Payment #',drillDown:drillToTxn('id')},{key:'vendor_name',label:'Vendor'},{key:'check_number',label:'Check #'},{key:'bill_count',label:'# Bills',align:'right'},{key:'total',label:'Amount',align:'right',format:'money'}]} />} />
            <Route path="/reports/ap-1099-prep" element={<GenericReport title="1099 Preparation" endpoint="ap-1099-prep" useDateRange={false} columns={[{key:'vendor_name',label:'Vendor'},{key:'address',label:'Address'},{key:'tax_id',label:'TIN (last 4)'},{key:'total_paid',label:'Total Paid',align:'right',format:'money'}]} />} />
            <Route path="/reports/transaction-list-by-vendor" element={<GenericReport title="Transactions by Vendor" endpoint="transaction-list-by-vendor" requires={{ param: 'vendor_id', kind: 'vendor', label: 'Vendor' }} columns={[{key:'txn_date',label:'Date'},{key:'txn_type',label:'Type'},{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'total',label:'Amount',align:'right',format:'money'}]} />} />
            <Route path="/reports/bank-balances" element={<GenericReport title="Bank Account Balances" endpoint="bank-balances" useDateRange={false} useAsOfDate columns={[{key:'accountNumber',label:'#'},{key:'name',label:'Account'},{key:'balance',label:'Balance',align:'right',format:'money',drillDown:drillByAccountAsOf('accountId')}]} dataKey="accounts" totalsFrom={{balance:'totalBalance'}} />} />
            <Route path="/reports/bank-reconciliation-summary" element={<BankReconciliationSummaryReport />} />
            <Route path="/reports/reconciliation-detail" element={<ReconciliationDetailReport />} />
            <Route path="/reports/deposit-detail" element={<GenericReport title="Deposit Detail" endpoint="deposit-detail" columns={[{key:'txn_date',label:'Date'},{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'total',label:'Amount',align:'right',format:'money'},{key:'memo',label:'Memo'}]} />} />
            <Route path="/reports/check-register" element={<GenericReport title="Check Register" endpoint="check-register" requires={{ param: 'account_id', kind: 'bank', label: 'Bank Account' }} useTagFilter columns={[{key:'txn_date',label:'Date'},{key:'txn_type',label:'Type'},{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'debit',label:'Debit',align:'right',format:'money'},{key:'credit',label:'Credit',align:'right',format:'money'}]} />} />
            <Route path="/reports/sales-tax-liability" element={<GenericReport title="Sales Tax Liability" endpoint="sales-tax-liability" rowsFrom={salesTaxLiabilityRows} columns={[{key:'agency',label:'Agency'},{key:'item',label:'Tax item'},{key:'rate',label:'Rate',align:'right'},{key:'taxableSales',label:'Taxable sales',align:'right',format:'money'},{key:'collected',label:'Tax collected',align:'right',format:'money'},{key:'adjustments',label:'Adjustments',align:'right',format:'money'},{key:'paid',label:'Paid',align:'right',format:'money'},{key:'owedAtEnd',label:'Owed at end',align:'right',format:'money'}]} />} />
            <Route path="/reports/taxable-sales-summary" element={<GenericReport title="Taxable Sales Summary" endpoint="taxable-sales-summary" columns={[{key:'item',label:'Item'},{key:'amount',label:'Amount',align:'right',format:'money'}]} />} />
            <Route path="/reports/sales-tax-payments" element={<GenericReport title="Sales Tax Payments" endpoint="sales-tax-payments" columns={[{key:'txn_date',label:'Date'},{key:'total',label:'Amount',align:'right',format:'money'}]} />} />
            <Route path="/reports/vendor-1099-summary" element={<GenericReport title="1099 Vendor Summary" endpoint="vendor-1099-summary" useDateRange={false} columns={[{key:'display_name',label:'Vendor'},{key:'tax_id',label:'TIN (last 4)'},{key:'total_paid',label:'Total Paid',align:'right',format:'money',drillDown:drillByContact('id')}]} />} />
            <Route path="/reports/general-ledger" element={<GeneralLedgerReport />} />
            <Route path="/reports/transaction-report" element={<TransactionRangeReport />} />
            <Route path="/reports/trial-balance" element={<GenericReport title="Trial Balance" endpoint="trial-balance" useDateRange={true} useTagFilter useBasis columns={[{key:'account_number',label:'#'},{key:'name',label:'Account'},{key:'account_type',label:'Type'},{key:'debit',label:'Debit',align:'right',format:'money',drillDown:drillByAccount('id')},{key:'credit',label:'Credit',align:'right',format:'money',drillDown:drillByAccount('id')}]} totalsFrom={{debit:'totalDebits',credit:'totalCredits'}} />} />
            <Route path="/reports/account-activity-summary" element={<GenericReport title="Account Activity Summary" endpoint="account-activity-summary" useDateRange={true} useTagFilter columns={[{key:'account_number',label:'#'},{key:'name',label:'Account'},{key:'account_type',label:'Type'},{key:'total_debit',label:'Total Debits',align:'right',format:'money',drillDown:drillByAccount('id')},{key:'total_credit',label:'Total Credits',align:'right',format:'money',drillDown:drillByAccount('id')},{key:'net',label:'Net',align:'right',format:'money'}]} totalsFrom={{total_debit:'totalDebits',total_credit:'totalCredits',net:'totalNet'}} />} />
            <Route path="/reports/transaction-list" element={<GenericReport title="Transaction List" endpoint="transaction-list" useTagFilter useBasis columns={[{key:'txn_date',label:'Date'},{key:'txn_type',label:'Type'},{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'contact_name',label:'Contact'},{key:'account',label:'Account'},{key:'amount',label:'Amount',align:'right',format:'money'},{key:'memo',label:'Memo'}]} />} />
            <Route path="/reports/journal-entry-report" element={<GenericReport title="Journal Entries" endpoint="journal-entry-report" useTagFilter columns={[{key:'txn_date',label:'Date'},{key:'txn_number',label:'Number',drillDown:drillToTxn('id')},{key:'account',label:'Account'},{key:'debit',label:'Debit',align:'right',format:'money'},{key:'credit',label:'Credit',align:'right',format:'money'},{key:'memo',label:'Memo'}]} />} />
            <Route path="/reports/budget-vs-actual" element={<BudgetVsActualReport />} />
            <Route path="/reports/budget-overview" element={<BudgetOverviewReport />} />
            <Route path="/settings/company" element={<CompanyProfilePage />} />
            <Route path="/settings/backup" element={<RequirePermission resource="company_settings" action="update"><BackupRestorePage /></RequirePermission>} />
            <Route path="/settings/audit-log" element={<AuditLogPage />} />
            <Route path="/settings/export" element={<RequirePermission resource="company_settings" action="update"><DataExportPage /></RequirePermission>} />
            <Route path="/settings/tenant-export" element={<RequirePermission resource="company_settings" action="update"><TenantExportPage /></RequirePermission>} />
            <Route path="/settings/tenant-import" element={<RequirePermission resource="company_settings" action="update"><TenantImportPage /></RequirePermission>} />
            <Route path="/settings/remote-backup" element={<RequirePermission resource="company_settings" action="update"><RemoteBackupSettingsPage /></RequirePermission>} />
            <Route path="/settings/opening-balances" element={<RequirePermission resource="company_settings" action="update"><OpeningBalancesPage /></RequirePermission>} />
            <Route path="/settings/preferences" element={<PreferencesPage />} />
            <Route path="/settings/email" element={<EmailSettingsPage />} />
            <Route path="/settings/ai" element={<CompanyAiSettingsPage />} />
            <Route path="/settings/ai/diagnostics" element={<AiDiagnosticsPage />} />
            <Route path="/settings/report-labels" element={<ReportLabelsPage />} />
            <Route path="/settings/detail-types" element={<DetailTypesPage />} />
            <Route path="/settings/online-payments" element={<StripeSettingsPage />} />
            <Route path="/settings/team" element={<TeamPage />} />
            <Route path="/settings/api-keys" element={<ApiKeysPage />} />
            <Route path="/settings/security" element={<TfaSettingsPage />} />
            <Route path="/settings/connected-apps" element={<ConnectedAppsPage />} />
            <Route path="/settings/connect-claude" element={<ConnectClaudePage />} />
            <Route path="/settings/storage" element={<RequirePermission resource="company_settings" action="update"><StorageSettingsPage /></RequirePermission>} />
            <Route path="/admin/tfa" element={<AdminRoute><TfaConfigPage /></AdminRoute>} />
            <Route path="/imports" element={<StaffWriteRoute><BulkImportPage /></StaffWriteRoute>} />
            <Route path="/imports/:sessionId" element={<StaffWriteRoute><BulkImportPage /></StaffWriteRoute>} />
            <Route path="/admin/security" element={<AdminRoute><InstallationSecurityPage /></AdminRoute>} />
            <Route path="/admin/plaid" element={<AdminRoute><PlaidConfigPage /></AdminRoute>} />
            <Route path="/admin/plaid/connections" element={<AdminRoute><PlaidConnectionsMonitorPage /></AdminRoute>} />
            <Route path="/admin/ai" element={<AdminRoute><AiConfigPage /></AdminRoute>} />
            <Route path="/admin/mcp" element={<AdminRoute><McpConfigPage /></AdminRoute>} />
            <Route path="/admin/tailscale" element={<AdminRoute><TailscaleAdminPage /></AdminRoute>} />
            <Route path="/admin/ip-allowlist" element={<AdminRoute><StaffIpAllowlistPage /></AdminRoute>} />
            <Route path="/admin/license" element={<AdminRoute><LicensePage /></AdminRoute>} />
            <Route path="/admin/tunnel" element={<AdminRoute><TunnelConfigPage /></AdminRoute>} />
            <Route path="/payroll/import" element={<RequirePermission resource="payroll_import" action="create"><PayrollImportPage /></RequirePermission>} />
            <Route path="/payroll/imports" element={<RequirePermission resource="payroll_import"><PayrollHistoryPage /></RequirePermission>} />
            <Route path="/settings/payroll-accounts" element={<RequirePermission resource="payroll_import" action="update"><PayrollAccountMappingPage /></RequirePermission>} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/suspense-account" element={
              <RequirePermission resource="company_settings"><SuspenseAccountPage /></RequirePermission>
            } />
            <Route path="/help" element={<KnowledgeBasePage />} />
            <Route path="/help/:id" element={<ArticlePage />} />
            {/* Practice Management — VIBE_MYBOOKS_PRACTICE_BUILD_PLAN.
                Each route wraps its page in PracticeLayout with the
                owning feature flag + minimum role. The layout handles
                client-user redirect, role gate, and flag gate so
                routes don't repeat the logic. */}
            <Route path="/practice" element={<Navigate to="/practice/close-review" replace />} />
            <Route path="/practice/close-review" element={
              <PracticeLayout flag="CLOSE_REVIEW_V1" minRole="bookkeeper"><CloseReviewPage /></PracticeLayout>
            } />
            <Route path="/practice/uncategorized" element={
              <PracticeLayout flag="UNCATEGORIZED_REVIEW_V1" minRole="bookkeeper" firmOnly><UncategorizedPage /></PracticeLayout>
            } />
            <Route path="/practice/settings" element={
              <PracticeLayout flag="AI_BUCKET_WORKFLOW_V1" minRole="bookkeeper"><PracticeSettingsPage /></PracticeLayout>
            } />
            <Route path="/practice/rules" element={
              <PracticeLayout flag="CONDITIONAL_RULES_V1" minRole="bookkeeper"><RulesPage /></PracticeLayout>
            } />
            <Route path="/practice/client-rules" element={
              <PracticeLayout flag="CONDITIONAL_RULES_V1" minRole="bookkeeper"><ClientRulesOverviewPage /></PracticeLayout>
            } />
            <Route path="/practice/receipts-inbox" element={
              <PracticeLayout flag="RECEIPT_PWA_V1" minRole="bookkeeper"><ReceiptsInboxPage /></PracticeLayout>
            } />
            <Route path="/practice/1099" element={
              <PracticeLayout flag="TAX_1099_V1" minRole="bookkeeper"><Tax1099Page /></PracticeLayout>
            } />
            <Route path="/practice/client-portal" element={
              <PracticeLayout flag="CLIENT_PORTAL_V1" minRole="bookkeeper"><ClientPortalAdminPage /></PracticeLayout>
            } />
            <Route path="/practice/reminders" element={
              <PracticeLayout flag="REMINDERS_V1" minRole="bookkeeper"><RemindersPage /></PracticeLayout>
            } />
            <Route path="/practice/report-builder" element={
              <PracticeLayout flag="REPORT_BUILDER_V1" minRole="bookkeeper"><ReportBuilderPage /></PracticeLayout>
            } />
            {/* 3-tier rules plan, Phase 1 — firm admin pages.
                Visible to any user with firm_users membership.
                Server-side gates handle authorization; the routes
                here just need a logged-in session, which the
                ProtectedRoute wrapper above already enforces. */}
            <Route path="/firm" element={<FirmListPage />} />
            {/* "Invite my accountant" acceptance — static segment declared
                before the :firmId param so it can never be shadowed. */}
            <Route path="/firm/join" element={<FirmJoinPage />} />
            <Route path="/accept-firm-invite/:token" element={<AcceptFirmInvitePage />} />
            <Route path="/firm/:firmId" element={<Navigate to="staff" replace />} />
            <Route path="/firm/:firmId/staff" element={<FirmStaffPage />} />
            <Route path="/firm/:firmId/tenants" element={<FirmTenantsPage />} />
            <Route path="/firm/:firmId/rules" element={<FirmRulesPage />} />
            <Route path="/firm/:firmId/mcp" element={<FirmMcpAccessPage />} />
            <Route path="/firm/:firmId/help" element={<FirmHelpPage />} />
            <Route path="/firm/:firmId/help/session/:requestId" element={<HelpViewerPage />} />
            <Route path="/firm/:firmId/settings" element={<FirmSettingsPage />} />
            <Route path="/admin/tax-codes" element={<AdminRoute><TaxCodeAdminPage /></AdminRoute>} />
            <Route path="/admin/tax-parameters" element={<AdminRoute><TaxParametersPage /></AdminRoute>} />
            {/* Tax Estimator (features/tax-estimator) — TaxEstimatorLayout guards on
                TAX_ESTIMATOR_V1 + firm staff + tax_estimator read. */}
            <Route path="/tax-estimator" element={<TaxEstimatorLayout />}>
              <Route index element={<Navigate to="taxpayers" replace />} />
              <Route path="taxpayers" element={<TaxpayerListPage />} />
              <Route path="taxpayers/:id" element={<TaxpayerDetailPage />} />
              <Route path="taxpayers/:id/annual-settings" element={<AnnualSettingsPage />} />
              <Route path="taxpayers/:id/estimate" element={<EstimateSummaryPage />} />
              <Route path="taxpayers/:id/scenarios" element={<ScenarioComparePage />} />
              <Route path="taxpayers/:id/snapshots/:snapshotId" element={<SnapshotViewPage />} />
              <Route path="entities/:tenantId/:companyId" element={<EntityTaxSetupPage />} />
            </Route>
            {/* Trial Balance module (docs/tb/BUILD_PLAN.md) — TbLayout
                guards on TRIAL_BALANCE_V1 + staff role. */}
            <Route path="/tb" element={<TbLayout />}>
              <Route path="workpaper" element={<TbWorkpaperPage />} />
              <Route path="mapping" element={<TbMappingPage />} />
              <Route path="ajes" element={<AjeListPage />} />
              <Route path="ajes/new" element={<AjeFormPage />} />
              <Route path="ajes/:id/edit" element={<AjeFormPage />} />
              <Route path="leadsheets" element={<TbLeadsheetsPage />} />
              <Route path="financial-statements" element={<FsRouteGuard />}>
                <Route index element={<FsReportListPage />} />
                <Route path="library" element={<FsLibraryPage />} />
                <Route path=":reportId" element={<FsEditorPage />} />
              </Route>
              <Route path="tax-entries" element={<TbTaxEntriesPage />} />
              <Route path="m1" element={<TbM1Page />} />
              <Route path="reports" element={<TbReportsPage />} />
              <Route path="exports" element={<TbExportsPage />} />
              <Route path="settings" element={<TbSettingsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
      </CompanyProvider>
      </DiagnosticRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
