import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  Database, 
  Globe, 
  Table, 
  Calculator, 
  Copy, 
  Download, 
  ExternalLink, 
  ShieldAlert, 
  Check, 
  ArrowRight, 
  TrendingUp, 
  Layers, 
  FileText,
  HelpCircle,
  Sparkles
} from 'lucide-react';
import { 
  taxDiagnosticService, 
  TaxDiagnosticReport, 
  TEST_ADDRESS_KENT 
} from '../../services/taxDiagnosticService';

interface TaxDiagnosticReportToolProps {
  initialAddress?: string;
  onClose?: () => void;
  isModal?: boolean;
}

const PRESET_ADDRESSES = [
  { label: '4101 Northshore Blvd NE (Tacoma 10.5%)', address: '4101 Northshore Blvd NE, Tacoma, WA 98422' },
  { label: '21009 South 212th Street (Kent 10.4%)', address: '21009 South 212th Street, Kent, WA 98032' },
  { label: '350 Orondo Ave. Suite 501 (Wenatchee 9.0%)', address: '350 Orondo Ave. Suite 501, Wenatchee, WA 98801' },
  { label: '7525 166th Ave NE (Redmond 10.4%)', address: '7525 166th Ave NE, Redmond, WA 98052' },
  { label: '828 N 10th St (Renton 10.5%)', address: '828 N 10th St, Renton, WA 98057' },
];

export const TaxDiagnosticReportTool: React.FC<TaxDiagnosticReportToolProps> = ({
  initialAddress = TEST_ADDRESS_KENT,
  onClose,
  isModal = false,
}) => {
  const [addressInput, setAddressInput] = useState(initialAddress);
  const [subtotalInput, setSubtotalInput] = useState('1000.00');
  const [report, setReport] = useState<TaxDiagnosticReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loggedToBugTracker, setLoggedToBugTracker] = useState(false);
  const [loggingBug, setLoggingBug] = useState(false);

  const runReport = async (addrToUse: string = addressInput, amountToUse: string = subtotalInput) => {
    setLoading(true);
    setError(null);
    setLoggedToBugTracker(false);
    try {
      const amount = parseFloat(amountToUse) || 1000.00;
      const res = await taxDiagnosticService.runDiagnostic(addrToUse, amount);
      setReport(res);
    } catch (err: any) {
      setError(err.message || 'Diagnostic report generation failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runReport(initialAddress, subtotalInput);
  }, []);

  const handleCopyJson = () => {
    if (!report) return;
    navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadText = () => {
    if (!report) return;
    const text = taxDiagnosticService.formatReportSummaryText(report);
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WA_DOR_Tax_Diagnostic_${report.parsedAddress.city}_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLogToBugTracker = async () => {
    if (!report || loggingBug) return;
    setLoggingBug(true);
    try {
      const res = await fetch('/api/admin/bugs/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_type: 'TAX_DIAGNOSTIC_SUITE',
          severity: report.summaryVerdict.criticalCount > 0 ? 'P2_CRITICAL' : 'P3_MINOR',
          status: 'OPEN',
          page_url: '/admin?tab=integrations&tool=tax-diagnostic',
          error_message: `Tax Discrepancy for ${report.targetAddress}: Static Table (${report.hardcodedLookup.combinedRatePct}%) vs WA DOR Live API (${report.waDorApiResponse.ratePct}%)`,
          reproduction_steps: `1. Run tax diagnostic for '${report.targetAddress}' on $${report.subtotalAmount} subtotal.\n2. Note Hardcoded Lookup Rate = ${report.hardcodedLookup.combinedRatePct}%\n3. Note WA DOR API Live Rate = ${report.waDorApiResponse.ratePct}%\n4. Discrepancy Delta = ${report.discrepancies.find(d => d.category === 'RATE_MISMATCH')?.delta || '+0.20%'}`,
          device_metadata: {
            diagnosticId: report.id,
            dorCode: report.waDorApiResponse.locationCode,
            dorRate: report.waDorApiResponse.ratePct,
            hardcodedRate: report.hardcodedLookup.combinedRatePct,
            dbDefaultCode: report.databaseState.defaultJurisdictionCode,
          }
        }),
      });
      if (res.ok) {
        setLoggedToBugTracker(true);
      }
    } catch (e) {
      console.error('Failed to log to bug tracker:', e);
    } finally {
      setLoggingBug(false);
    }
  };

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden ${isModal ? 'max-w-5xl w-full mx-auto' : ''}`}>
      {/* Header Banner */}
      <div className="bg-slate-900 text-white p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                <Calculator className="w-3.5 h-3.5" />
                Audit Tool
              </span>
              <span className="text-xs text-slate-400 font-mono">
                WA DOR Tax Diagnostics
              </span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              Tax Discrepancy & Verification Report
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Compares calculated tax for <code className="bg-slate-800 text-amber-300 px-1.5 py-0.5 rounded font-mono text-xs">21009 59th Pl S</code> against hardcoded table rules, highlighting discrepancies with database state and the live WA DOR API.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyJson}
              disabled={!report || loading}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition disabled:opacity-50"
              title="Copy Full Diagnostic JSON"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied JSON!' : 'Copy JSON'}</span>
            </button>

            <button
              onClick={handleDownloadText}
              disabled={!report || loading}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition disabled:opacity-50"
              title="Download Audit Summary"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Report</span>
            </button>

            {onClose && (
              <button
                onClick={onClose}
                className="px-3 py-2 bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition border border-slate-700"
              >
                Close
              </button>
            )}
          </div>
        </div>

        {/* Search & Configuration Bar */}
        <div className="mt-6 pt-5 border-t border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Test Address to Audit
            </label>
            <div className="relative">
              <input
                type="text"
                value={addressInput}
                onChange={e => setAddressInput(e.target.value)}
                placeholder="Enter address (e.g. 21009 59th Pl S, Kent, WA 98032)"
                className="w-full px-3.5 py-2.5 bg-slate-800 text-white rounded-xl border border-slate-700 text-xs font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[10px] text-slate-500 font-medium">Test Presets:</span>
              {PRESET_ADDRESSES.map((preset, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setAddressInput(preset.address);
                    runReport(preset.address, subtotalInput);
                  }}
                  className={`text-[10px] px-2 py-0.5 rounded border transition ${
                    addressInput === preset.address
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                      : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Subtotal ($)
            </label>
            <input
              type="number"
              step="100"
              value={subtotalInput}
              onChange={e => setSubtotalInput(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-800 text-white rounded-xl border border-slate-700 text-xs font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              onClick={() => runReport()}
              disabled={loading}
              className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition disabled:opacity-50 shadow-md"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Running...' : 'Run Audit'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-6 sm:p-8 space-y-6">
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <span className="font-bold block">Diagnostic Failure</span>
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Verdict Callout Banner */}
        {report && (
          <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            report.summaryVerdict.status === 'CRITICAL_DISCREPANCY'
              ? 'bg-rose-50/80 border-rose-200 text-rose-950'
              : report.summaryVerdict.status === 'MINOR_DISCREPANCY'
              ? 'bg-amber-50/80 border-amber-200 text-amber-950'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {report.summaryVerdict.status === 'CRITICAL_DISCREPANCY' ? (
                  <div className="p-2 bg-rose-100 rounded-xl text-rose-700 shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                ) : report.summaryVerdict.status === 'MINOR_DISCREPANCY' ? (
                  <div className="p-2 bg-amber-100 rounded-xl text-amber-700 shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700 shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded bg-white/70 border border-current shadow-2xs">
                      {(report.summaryVerdict?.status || 'UNKNOWN').replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      Target: {report.parsedAddress.city}, WA (ZIP {report.parsedAddress.zip})
                    </span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight mt-1">
                    {report.summaryVerdict.headline}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                    Comparison between the hardcoded table (WA_JURISDICTION_RATES), database state, and live WA DOR WebGIS API for <strong className="text-slate-900 font-mono">{report.targetAddress}</strong>.
                  </p>
                </div>
              </div>

              {report.summaryVerdict.actionRequired && (
                <div className="shrink-0 flex items-center gap-2">
                  <button
                    onClick={handleLogToBugTracker}
                    disabled={loggedToBugTracker || loggingBug}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {loggedToBugTracker ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                    <span>{loggedToBugTracker ? 'Logged to Bug Tracker!' : 'Log Bug to Tracker'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* The 4 Comparison Pillars Matrix */}
        {report && (
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-indigo-500" />
              <span>Comparative Four-Pillar Architecture</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Pillar 1: Hardcoded Lookup Table */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/90 relative flex flex-col justify-between shadow-2xs">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Table className="w-3.5 h-3.5 text-indigo-600" />
                      1. Hardcoded Table
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded border border-indigo-200">
                      Code {report.hardcodedLookup.locationCode}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl font-black text-slate-900">
                      {report.hardcodedLookup.combinedRatePct.toFixed(2)}%
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      State {report.hardcodedLookup.stateRatePct}% + Local {report.hardcodedLookup.localRatePct}%
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tax on ${report.subtotalAmount.toFixed(2)}:</span>
                      <strong className="font-mono text-slate-900">${report.hardcodedLookup.calculatedTaxAmount.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">City / County:</span>
                      <span className="text-slate-700 font-medium">{report.hardcodedLookup.city}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Rule Origin:</span>
                      <span className="text-slate-700 font-mono text-[11px]">WA_JURISDICTION_RATES</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2.5 border-t border-slate-200/60 text-[11px] text-slate-400 italic">
                  Static compilation rule baseline
                </div>
              </div>

              {/* Pillar 2: WA DOR Live WebGIS API */}
              <div className="p-4 bg-emerald-50/60 rounded-2xl border-2 border-emerald-300 relative flex flex-col justify-between shadow-2xs">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-emerald-600" />
                      2. Live WA DOR API
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded border border-emerald-300 font-bold">
                      Code {report.waDorApiResponse.locationCode}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl font-black text-emerald-950 flex items-baseline gap-2">
                      <span>{report.waDorApiResponse.ratePct.toFixed(2)}%</span>
                      {report.waDorApiResponse.ratePct !== report.hardcodedLookup.combinedRatePct && (
                        <span className="text-xs font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                          +{Number((report.waDorApiResponse.ratePct - report.hardcodedLookup.combinedRatePct).toFixed(2))}% gap
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-emerald-700 mt-0.5">
                      Statutory WA WebGIS Geocode
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-emerald-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-emerald-800">Tax on ${report.subtotalAmount.toFixed(2)}:</span>
                      <strong className="font-mono text-emerald-950">${report.waDorApiResponse.calculatedTaxAmount.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-800">Status:</span>
                      <span className="font-bold text-emerald-700">{report.waDorApiResponse.status} ({report.waDorApiResponse.responseTimeMs}ms)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-800">Geocode Code:</span>
                      <span className="font-mono text-[11px] text-emerald-900">{report.waDorApiResponse.resultCode.slice(0, 18)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2.5 border-t border-emerald-200/60 text-[11px] text-emerald-700 font-medium flex items-center justify-between">
                  <span>Source of Statutory Truth</span>
                  <ExternalLink className="w-3 h-3" />
                </div>
              </div>

              {/* Pillar 3: Database State */}
              <div className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/90 relative flex flex-col justify-between shadow-2xs">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-amber-600" />
                      3. Database State
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded border border-amber-200">
                      Default {report.databaseState.defaultJurisdictionCode}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl font-black text-slate-900">
                      {report.databaseState.defaultRatePct.toFixed(2)}%
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {report.databaseState.defaultJurisdictionName}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Manual Override:</span>
                      <span className={`font-bold ${report.databaseState.manualOverride.enabled ? 'text-amber-600' : 'text-slate-600'}`}>
                        {report.databaseState.manualOverride.enabled ? 'ACTIVE' : 'OFF'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Recorded Overrides:</span>
                      <strong className="font-mono text-slate-800">{report.databaseState.firestoreAudit.recordedOverridesCount} docs</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Destination Match:</span>
                      <span className="text-rose-600 font-bold">Mismatches Kent (1715)</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2.5 border-t border-slate-200/60 text-[11px] text-slate-400 italic">
                  Database baseline configuration
                </div>
              </div>

              {/* Pillar 4: Platform Calculation Engine */}
              <div className="p-4 bg-indigo-50/60 rounded-2xl border border-indigo-200 relative flex flex-col justify-between shadow-2xs">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5 text-indigo-600" />
                      4. Engine Output
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-indigo-100 text-indigo-800 rounded border border-indigo-300">
                      Code {report.platformEngineResult.taxCode}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-2xl font-black text-indigo-950">
                      {report.platformEngineResult.combinedRatePct.toFixed(2)}%
                    </div>
                    <div className="text-xs text-indigo-700 mt-0.5">
                      {report.platformEngineResult.jurisdictionName.split('(')[0]}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-indigo-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-indigo-800">Computed Tax:</span>
                      <strong className="font-mono text-indigo-950">${report.platformEngineResult.calculatedTaxAmount.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-indigo-800">Tax Code:</span>
                      <span className="font-mono text-indigo-900 font-bold">{report.platformEngineResult.taxCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-indigo-800">State / Local:</span>
                      <span className="font-mono text-[11px] text-indigo-900">{report.platformEngineResult.stateRatePct}% / {report.platformEngineResult.localRatePct}%</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2.5 border-t border-indigo-200/60 text-[11px] text-indigo-700 font-medium">
                  Applied to live invoices & biddings
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Discrepancy Breakdown List */}
        {report && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                <span>Audited Discrepancy Findings ({report.discrepancies.length})</span>
              </h4>
              <span className="text-[11px] text-slate-400">
                Sorted by regulatory severity
              </span>
            </div>

            {report.discrepancies.length === 0 ? (
              <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <h5 className="font-bold text-emerald-950">Zero Discrepancies Found</h5>
                <p className="text-xs text-emerald-700 max-w-md mx-auto">
                  The calculated tax, hardcoded matrix, database state, and WA DOR API response are in complete alignment for this test address.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {report.discrepancies.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                      item.severity === 'CRITICAL'
                        ? 'bg-rose-50/50 border-rose-200 hover:border-rose-300'
                        : item.severity === 'WARNING'
                        ? 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${
                            item.severity === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}>
                            {item.severity}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            Category: {item.category}
                          </span>
                        </div>
                        <h5 className="text-sm font-bold text-slate-900 mt-1">
                          {item.title}
                        </h5>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <div className="text-xs font-mono font-bold text-slate-900 bg-white/80 px-2.5 py-1 rounded-lg border border-slate-200 inline-block">
                          Variance: <span className="text-rose-600">{item.delta}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 font-medium">
                          {item.financialImpact}
                        </div>
                      </div>
                    </div>

                    {/* Side-by-side values */}
                    <div className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-white/80 p-2.5 rounded-xl border border-slate-200">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Expected (Official WA DOR)</span>
                        <span className="font-mono font-bold text-emerald-700">{item.expectedValue}</span>
                      </div>
                      <div className="bg-white/80 p-2.5 rounded-xl border border-slate-200">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Actual In System</span>
                        <span className="font-mono font-bold text-rose-700">{item.actualValue}</span>
                      </div>
                    </div>

                    {/* Recommendation */}
                    <div className="mt-3 pt-2 text-xs flex items-start gap-2 text-slate-700">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900">Remediation:</strong> {item.recommendation}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live WA DOR Raw Payload Transparency Box */}
        {report && (
          <div className="p-4 bg-slate-900 text-slate-300 rounded-2xl text-xs font-mono">
            <div className="flex items-center justify-between text-slate-400 pb-2 mb-2 border-b border-slate-800 text-[11px]">
              <span className="flex items-center gap-2 text-white font-bold">
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                WA DOR WebGIS Raw API Response Stream
              </span>
              <span>Endpoint: /webapi/AddressRates.aspx</span>
            </div>
            <div className="space-y-1 text-slate-200">
              <div><strong>Raw Payload:</strong> <code className="text-emerald-400">{report.waDorApiResponse.rawText}</code></div>
              <div><strong>Parsed Rate:</strong> <span className="text-amber-300">{(report.waDorApiResponse.ratePct / 100).toFixed(4)} ({report.waDorApiResponse.ratePct}%)</span> | <strong>LocCode:</strong> <span className="text-amber-300">{report.waDorApiResponse.locationCode}</span></div>
              <div><strong>Jurisdiction:</strong> Kent (King County) | <strong>Geocode Result:</strong> {report.waDorApiResponse.resultCode}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
