// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { usePayrollUpload, usePayrollTemplates, usePayrollSession, usePayrollPreview } from '../../api/hooks/usePayrollImport';
import { ColumnMapper } from './ColumnMapper';
import { DescriptionMapper } from './DescriptionMapper';
import { ValidationResults } from './ValidationResults';
import { JEPreview } from './JEPreview';
import { ProviderGuide } from './ProviderGuide';
import { CheckRegisterImport } from './CheckRegisterImport';

type Step = 'upload' | 'mapping' | 'validation' | 'preview' | 'done';

/** Provider layouts withdrawn from the screen until they work (Toast long format). */
const WITHDRAWN_PROVIDER_KEYS: ReadonlySet<string> = new Set(['toast_payroll_detail']);

/** Payroll Relief's checks register: header row has Payee Name + Cash Account. */
async function looksLikeChecksFile(file: File): Promise<boolean> {
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) return false;
  try {
    const head = (await file.slice(0, 2048).text()).toLowerCase();
    return head.includes('payee name') && head.includes('cash account');
  } catch {
    return false;
  }
}

export function PayrollImportPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('upload');
  const [sessionId, setSessionId] = useState<string>('');
  const [importMode, setImportMode] = useState<string>('');
  // The payroll upload response is a thick, evolving shape (session +
  // detected format + preview + provider hints + warnings + sample
  // rows). Typing it fully would require a Zod schema across both
  // sides; for now `any` matches the rest of the payroll-import code's
  // approach. Audit follow-up: tighten via shared Zod when the payroll
  // pipeline stabilizes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [uploadResult, setUploadResult] = useState<any>(null);

  const uploadMutation = usePayrollUpload();
  const { data: templateData } = usePayrollTemplates();
  // The Toast "Custom Reports" long layout is not supported yet, so its
  // template is not offered (WITHDRAWN_PROVIDER_KEYS).
  const templates = (templateData?.templates || []).filter((t) => !WITHDRAWN_PROVIDER_KEYS.has(t.providerKey));

  const [mainFile, setMainFile] = useState<File | null>(null);
  // Said when a second file was dropped: one file is imported at a time.
  const [extraFileNote, setExtraFileNote] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Resume an in-progress import opened from the history page
  // (/payroll/import?session=<id>). Fetch the session to restore the wizard at
  // the right step; the step components (mapper/validation/preview) load their
  // own data by sessionId. Preview is fetched to rehydrate the column mapper's
  // headers/sample rows (needed for Mode A, which isn't backed by sessionId).
  const [searchParams] = useSearchParams();
  const resumeId = searchParams.get('session') || '';
  const { data: resumeSession } = usePayrollSession(resumeId);
  const { data: resumePreview } = usePayrollPreview(resumeId);

  useEffect(() => {
    const sess = resumeSession?.session;
    if (!sess || sessionId) return;
    setSessionId(sess.id);
    setImportMode(sess.importMode || '');
    // uploaded → still needs mapping; mapped/validated → jump to validation
    // (from which the user can proceed to preview/post). A check register has
    // a single review-and-post screen, shown on the mapping step.
    setStep(sess.importMode === 'check_register' || sess.status === 'uploaded' ? 'mapping' : 'validation');
  }, [resumeSession, sessionId]);

  useEffect(() => {
    if (!resumePreview) return;
    setUploadResult((prev: unknown) => prev ?? {
      preview: {
        headers: resumePreview.headers,
        sampleRows: resumePreview.rows?.map((r) => r.rawData) ?? [],
        rowCount: resumePreview.session?.rowCount,
        importMode: resumePreview.session?.importMode,
      },
    });
  }, [resumePreview]);

  // One file per import. A checks register dropped together with the main
  // file is left out and named, whichever order the OS hands them over in:
  // it is uploaded afterwards on its own (it imports as a check register).
  const setFiles = useCallback(async (files: File[]) => {
    setExtraFileNote(null);
    if (files.length === 0) return;
    let main = files[0]!;
    if (files.length >= 2 && await looksLikeChecksFile(main) && !(await looksLikeChecksFile(files[1]!))) {
      main = files[1]!;
    }
    setMainFile(main);
    const left = files.filter((f) => f !== main);
    if (left.length > 0) {
      setExtraFileNote(
        `Only one file is imported at a time. Not included: ${left.map((f) => f.name).join(', ')}. `
        + 'Finish this import, then upload a checks file on its own.',
      );
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    void setFiles(Array.from(e.dataTransfer.files));
  }, [setFiles]);

  const handleUpload = async () => {
    if (!mainFile) return;
    const result = await uploadMutation.mutateAsync({
      file: mainFile,
      templateId: selectedTemplate || undefined,
    });
    setSessionId(result.session.id);
    setImportMode(result.preview.importMode);
    setUploadResult(result);
    setStep('mapping');
  };

  const handleMappingComplete = () => setStep('validation');
  const handleValidationComplete = () => setStep('preview');
  const handlePostComplete = () => setStep('done');

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Import Payroll</h1>
        <Button variant="secondary" onClick={() => navigate('/payroll/imports')}>
          Import History
        </Button>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-6">
        {(['upload', 'mapping', 'validation', 'preview'] as Step[]).map((s, i) => (
          <div key={s} className="flex items-center">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              step === s ? 'bg-primary-600 text-white' :
              (['upload', 'mapping', 'validation', 'preview'].indexOf(step) > i) ? 'bg-green-500 text-white' :
              'bg-gray-200 text-gray-500'
            }`}>
              {i + 1}
            </div>
            <span className={`ml-2 text-sm ${step === s ? 'font-medium text-gray-900' : 'text-gray-500'}`}>
              {s === 'upload' ? 'Upload' : s === 'mapping' ? 'Map' : s === 'validation' ? 'Validate' : 'Preview & Post'}
            </span>
            {i < 3 && <div className="w-8 h-px bg-gray-300 mx-2" />}
          </div>
        ))}
      </div>

      {/* Step content */}
      {step === 'upload' && (<>
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          {/* Dropzone */}
          <div
            className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
              dragActive ? 'border-primary-500 bg-primary-50' : 'border-gray-300 hover:border-gray-400'
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => document.getElementById('payroll-file-input')?.click()}
          >
            <input
              id="payroll-file-input"
              type="file"
              className="hidden"
              accept=".csv,.tsv,.xls,.xlsx,.txt"
              onChange={(e) => { void setFiles(Array.from(e.target.files || [])); }}
            />
            <div className="text-gray-500">
              <p className="text-lg font-medium">Drop your payroll file here</p>
              <p className="mt-1 text-sm">or click to browse. Supports CSV, TSV, XLS, XLSX, TXT</p>
              <p className="mt-1 text-xs text-gray-400">
                One file per import. A Payroll Relief Checks file is uploaded on its own, as a separate import.
              </p>
            </div>
          </div>

          {/* File info */}
          {mainFile && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium text-sm">{mainFile.name}</p>
                  <p className="text-xs text-gray-500">{(mainFile.size / 1024).toFixed(1)} KB</p>
                </div>
                <button onClick={() => { setMainFile(null); setExtraFileNote(null); }} className="text-sm text-red-600 hover:text-red-700">Remove</button>
              </div>
            </div>
          )}
          {extraFileNote && (
            <p role="status" className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">{extraFileNote}</p>
          )}

          {/* Template selector */}
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Provider Template (optional)
            </label>
            <select
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
            >
              <option value="">Auto-detect</option>
              {(() => {
                // Group templates by provider display name
                const groups = new Map<string, typeof templates>();
                for (const t of templates) {
                  const groupName = t.name.split(' — ')[0] || 'Other';
                  if (!groups.has(groupName)) groups.set(groupName, []);
                  groups.get(groupName)!.push(t);
                }
                return Array.from(groups.entries()).map(([group, tpls]) =>
                  tpls.length > 1 ? (
                    <optgroup key={group} label={group}>
                      {tpls.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={tpls[0]!.id} value={tpls[0]!.id}>{tpls[0]!.name}</option>
                  )
                );
              })()}
            </select>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            Importing employee-level payroll (Mode A)?{' '}
            <Link to="/settings/payroll-accounts" className="text-primary-600 hover:text-primary-700 underline">
              Set up the payroll accounts first
            </Link>
            .
          </p>

          <div className="mt-6 flex justify-end">
            <Button
              onClick={handleUpload}
              loading={uploadMutation.isPending}
              disabled={!mainFile}
            >
              Upload & Analyze
            </Button>
          </div>

          {uploadMutation.isError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {(uploadMutation.error as Error).message}
            </div>
          )}
        </div>

        {/* Provider export instructions — separate card */}
        <div className="mt-4 bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <ProviderGuide />
        </div>
      </>)}

      {step === 'mapping' && sessionId && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          {/* Auto-detection result */}
          {uploadResult?.preview && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-center gap-3">
                {uploadResult.preview.detectedProvider && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                    Provider: {uploadResult.preview.detectedProvider} ({uploadResult.preview.detectedConfidence}%)
                  </span>
                )}
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  importMode === 'prebuilt_je' ? 'bg-purple-100 text-purple-800'
                    : importMode === 'check_register' ? 'bg-amber-100 text-amber-800'
                    : 'bg-green-100 text-green-800'
                }`}>
                  {importMode === 'prebuilt_je' ? 'Mode B: Pre-Built JE Import'
                    : importMode === 'check_register' ? 'Check Register Import'
                    : 'Mode A: Employee-Level Import'}
                </span>
                <span className="text-sm text-gray-600">
                  {uploadResult.preview.rowCount} rows
                </span>
                {uploadResult.preview.isDuplicate && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    Duplicate file detected
                  </span>
                )}
                {uploadResult.preview.isDuplicateByKey && !uploadResult.preview.isDuplicate && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                    Matching payroll data already posted
                  </span>
                )}
              </div>
            </div>
          )}

          {/* The Toast "Custom Reports" long layout is detected but cannot
              be imported: say so before the user maps columns for nothing. */}
          {WITHDRAWN_PROVIDER_KEYS.has(uploadResult?.preview?.detectedProvider ?? '') && (
            <div role="alert" className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              This looks like a Toast Custom Reports export, with one row for each earning or tax. That layout is not
              supported yet, so this file will not import correctly. Use the Toast JE Report, or reshape the report to
              one row per employee and upload it again.
            </div>
          )}

          {/* Dual-mode hint: suggest Mode B when Mode A detected for dual-mode providers */}
          {importMode === 'employee_level' && uploadResult?.preview?.detectedProvider &&
            ['adp_run', 'paychex_flex'].includes(uploadResult.preview.detectedProvider) && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
              We detected {uploadResult.preview.detectedProvider === 'adp_run' ? 'ADP Run' : 'Paychex Flex'} employee-level data.
              If you have the {uploadResult.preview.detectedProvider === 'adp_run'
                ? 'GL Interface "Other" export' : 'GLS (General Ledger Summary) export'}, that format is recommended for a faster, more accurate import.
            </div>
          )}

          {importMode === 'check_register' ? (
            <CheckRegisterImport sessionId={sessionId} onComplete={handlePostComplete} />
          ) : importMode === 'prebuilt_je' ? (
            <DescriptionMapper
              sessionId={sessionId}
              providerKey={uploadResult?.preview?.detectedProvider || 'payroll_relief_gl'}
              onComplete={handleMappingComplete}
            />
          ) : (
            <ColumnMapper
              sessionId={sessionId}
              headers={uploadResult?.preview?.headers || []}
              sampleRows={uploadResult?.preview?.sampleRows || []}
              onComplete={handleMappingComplete}
            />
          )}
        </div>
      )}

      {step === 'validation' && sessionId && (
        <ValidationResults sessionId={sessionId} importMode={importMode} onComplete={handleValidationComplete} onBack={() => setStep('mapping')} />
      )}

      {step === 'preview' && sessionId && (
        <JEPreview sessionId={sessionId} importMode={importMode} onComplete={handlePostComplete} />
      )}

      {step === 'done' && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-8 text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-900">Payroll Posted Successfully</h2>
          <p className="mt-2 text-gray-600">
            {importMode === 'check_register' ? 'The checks have' : 'Journal entries have'} been posted to the general ledger.
          </p>
          <div className="mt-6 flex gap-3 justify-center">
            <Button onClick={() => navigate('/payroll/imports')}>View Import History</Button>
            <Button variant="secondary" onClick={() => { setStep('upload'); setSessionId(''); setMainFile(null); setExtraFileNote(null); }}>
              Import Another
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
