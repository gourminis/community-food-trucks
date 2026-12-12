import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator,
  Search,
  Copy,
  Check,
  Download,
  Trash2,
  ExternalLink,
  ShieldCheck,
  DollarSign,
  Layers,
  ArrowDownUp,
  RefreshCw,
  CheckCircle2,
  ArrowRightLeft,
  AlertTriangle,
  AlertCircle
} from 'lucide-react';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { verifyAddressTaxUnified, UnifiedTaxVerificationResult } from '../../services/unifiedTaxLookupMiddleware';
import { CassPostalStandardizer } from '../../services/cassPostalStandardizer';

interface HistoryItem {
  id: string;
  timestamp: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  ratePct: number;
  locationCode: string;
  stateRatePct: number;
  localRatePct: number;
  isVerified: boolean;
  verifiedBy: string;
}

interface BatchResultItem {
  id: string;
  rawInput: string;
  formattedAddress: string;
  city: string;
  state: string;
  zip: string;
  ratePct: number;
  locationCode: string;
  status: 'success' | 'failed' | 'processing';
  error?: string;
}

export const SalesTaxRateLookupTool: React.FC = () => {
  // Navigation & Tabs within the tool
  const [activeSubTab, setActiveSubTab] = useState<'single' | 'batch' | 'calculator'>('single');

  // Single Lookup State
  const [addressInput, setAddressInput] = useState<string>('');
  const [, setSelectedAddress] = useState<AddressSuggestion | null>(null);
  const [taxResult, setTaxResult] = useState<UnifiedTaxVerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [manualStreet, setManualStreet] = useState<string>('');
  const [manualCity, setManualCity] = useState<string>('');
  const [manualState, setManualState] = useState<string>('WA');
  const [manualZip, setManualZip] = useState<string>('');
  const [manualMode, setManualMode] = useState<boolean>(false);

  // Manual Tax Rate Override State (used when API lookup returns empty/error)
  const [manualTaxRateOverride, setManualTaxRateOverride] = useState<string>('');
  const [manualLocCodeOverride, setManualLocCodeOverride] = useState<string>('');
  const [isOverrideApplied, setIsOverrideApplied] = useState<boolean>(false);

  // Forward / Reverse Tax Calculator State
  const [calcMode, setCalcMode] = useState<'forward' | 'reverse'>('forward');
  const [calculatorRate, setCalculatorRate] = useState<number>(8.8);
  const [calcAmount, setCalcAmount] = useState<string>('1000.00');

  // Copy feedback state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // History Ledger State (stored in localStorage)
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('gourminis_tax_lookup_history');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [
      {
        id: 'hist-demo-1',
        timestamp: new Date(Date.now() - 3600000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        address: '350 Orondo Ave',
        city: 'Wenatchee',
        state: 'WA',
        zip: '98801',
        ratePct: 8.8,
        locationCode: '0405',
        stateRatePct: 6.5,
        localRatePct: 2.3,
        isVerified: true,
        verifiedBy: 'WA DOR Live GIS'
      },
      {
        id: 'hist-demo-2',
        timestamp: new Date(Date.now() - 7200000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        address: '500 108th Ave NE',
        city: 'Bellevue',
        state: 'WA',
        zip: '98004',
        ratePct: 10.1,
        locationCode: '1704',
        stateRatePct: 6.5,
        localRatePct: 3.6,
        isVerified: true,
        verifiedBy: 'WA DOR Live GIS'
      }
    ];
  });

  // Batch Lookup State
  const [batchInputText, setBatchInputText] = useState<string>(
    '350 Orondo Ave, Wenatchee, WA 98801\n500 108th Ave NE, Bellevue, WA 98004\n1305 5th Ave, Seattle, WA 98101\n400 E 4th St, Ellensburg, WA 98926'
  );
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);
  const [isProcessingBatch, setIsProcessingBatch] = useState<boolean>(false);

  // Sync history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('gourminis_tax_lookup_history', JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  // Copy helper with animated tooltip
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  // Trigger Live WA DOR Verification
  const performTaxLookup = async (
    street: string,
    city: string,
    state: string,
    zip: string,
    plus4: string = '',
    fullAddressStr: string = ''
  ) => {
    if (!street && !city && !zip) return;
    setIsVerifying(true);
    setIsOverrideApplied(false);
    setManualTaxRateOverride('');
    setManualLocCodeOverride('');

    try {
      const result = await verifyAddressTaxUnified({
        street,
        city,
        state: state || 'WA',
        zip,
        plus4,
        address: fullAddressStr || `${street}, ${city}, ${state} ${zip}`
      });

      setTaxResult(result);

      if (result.verified && result.ratePct > 0) {
        setCalculatorRate(result.ratePct);

        // Add to history
        const newHistItem: HistoryItem = {
          id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          address: result.streetLine || street,
          city: result.city || city,
          state: result.state || state || 'WA',
          zip: result.zipCode || zip,
          ratePct: result.ratePct,
          locationCode: result.locationCode,
          stateRatePct: result.stateRatePct,
          localRatePct: result.localRatePct,
          isVerified: result.verified,
          verifiedBy: result.verifiedBy === 'CASS_WA_DOR_LIVE_SYNC' ? 'WA DOR Live GIS' : result.verifiedBy
        };

        setHistory((prev) => [newHistItem, ...prev.filter((h) => h.address !== newHistItem.address).slice(0, 29)]);
      } else {
        // Disable automatic calculation on unverified lookup
        setCalculatorRate(0);
      }
    } catch (err: any) {
      setTaxResult({
        verified: false,
        ratePct: 0,
        locationCode: 'UNRESOLVED',
        jurisdictionName: 'Verification Error',
        county: '',
        city,
        state: state || 'WA',
        streetLine: street,
        zipCode: zip,
        plus4: '',
        stateRatePct: 0,
        localRatePct: 0,
        verifiedAt: new Date().toISOString(),
        verifiedBy: 'CASS_LOCAL_FALLBACK',
        error: err?.message || 'Could not verify address against WA DOR database.'
      });
      setCalculatorRate(0);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleApplyManualOverride = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsedRate = parseFloat(manualTaxRateOverride);
    if (isNaN(parsedRate) || parsedRate < 0) return;

    setCalculatorRate(parsedRate);
    setIsOverrideApplied(true);

    if (taxResult) {
      const stateRatePct = 6.5;
      const localRatePct = Number(Math.max(0, parsedRate - stateRatePct).toFixed(2));
      const codeToUse = manualLocCodeOverride.trim() || taxResult.locationCode || 'MANUAL';
      
      const updatedResult: UnifiedTaxVerificationResult = {
        ...taxResult,
        verified: true,
        ratePct: parsedRate,
        locationCode: codeToUse,
        jurisdictionName: `Manual Override Jurisdiction (${codeToUse})`,
        stateRatePct,
        localRatePct,
        verifiedBy: 'CASS_LOCAL_FALLBACK',
        verifiedAt: new Date().toISOString(),
      };
      setTaxResult(updatedResult);

      // Add manual entry to history
      const newHistItem: HistoryItem = {
        id: `hist-manual-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        address: updatedResult.streetLine || manualStreet || 'Manual Location',
        city: updatedResult.city || manualCity || '',
        state: updatedResult.state || 'WA',
        zip: updatedResult.zipCode || manualZip || '',
        ratePct: parsedRate,
        locationCode: codeToUse,
        stateRatePct,
        localRatePct,
        isVerified: true,
        verifiedBy: 'Manual Input Override'
      };
      setHistory((prev) => [newHistItem, ...prev.filter((h) => h.address !== newHistItem.address).slice(0, 29)]);
    }
  };

  // Handle Autocomplete Address Select
  const handleAddressSelect = (suggestion: AddressSuggestion) => {
    setSelectedAddress(suggestion);
    const full = suggestion.formatted || suggestion.displayLabel || '';
    setAddressInput(full);
    const street = suggestion.street_line || suggestion.street || '';
    const city = suggestion.city_line || suggestion.city || '';
    const state = suggestion.state_line || suggestion.state || 'WA';
    const zip = suggestion.zip_line || suggestion.zip || '';
    const plus4 = suggestion.plus4 || '';

    setManualStreet(street);
    setManualCity(city);
    setManualState(state);
    setManualZip(zip);

    performTaxLookup(street, city, state, zip, plus4, full);
  };

  // Handle Manual Form Lookup Click
  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    performTaxLookup(manualStreet, manualCity, manualState, manualZip);
  };

  // Process Batch Address Lookup
  const handleRunBatchLookup = async () => {
    const lines = batchInputText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    setIsProcessingBatch(true);
    const results: BatchResultItem[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      try {
        const res = await verifyAddressTaxUnified({
          address: line
        });

        results.push({
          id: `batch-${i}-${Date.now()}`,
          rawInput: line,
          formattedAddress: res.verified ? `${res.streetLine}, ${res.city}, ${res.state} ${res.zipCode}` : line,
          city: res.city,
          state: res.state,
          zip: res.zipCode,
          ratePct: res.ratePct,
          locationCode: res.locationCode,
          status: res.verified ? 'success' : 'failed',
          error: res.error
        });
      } catch (err: any) {
        results.push({
          id: `batch-${i}-${Date.now()}`,
          rawInput: line,
          formattedAddress: line,
          city: '',
          state: 'WA',
          zip: '',
          ratePct: 0,
          locationCode: 'UNRESOLVED',
          status: 'failed',
          error: err?.message || 'Lookup failed'
        });
      }
    }

    setBatchResults(results);
    setIsProcessingBatch(false);
  };

  // Export Batch or History to CSV
  const exportToCSV = (items: (HistoryItem | BatchResultItem)[], filename: string) => {
    if (items.length === 0) return;

    const headers = ['Address', 'City', 'State', 'ZIP', 'Tax Rate (%)', 'Location Code', 'State Rate (%)', 'Local Rate (%)'];
    const rows = items.map((item) => {
      const addr = 'address' in item ? item.address : item.formattedAddress;
      const stRate = 'stateRatePct' in item ? item.stateRatePct : 6.5;
      const locRate = 'localRatePct' in item ? item.localRatePct : (item.ratePct - 6.5).toFixed(2);
      return [
        `"${addr.replace(/"/g, '""')}"`,
        `"${item.city.replace(/"/g, '""')}"`,
        `"${item.state}"`,
        `"${item.zip}"`,
        item.ratePct,
        `"${item.locationCode}"`,
        stRate,
        locRate
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Forward & Reverse Tax Calculations
  const calculatedValues = useMemo(() => {
    const rawVal = parseFloat(calcAmount.replace(/[^0-9.]/g, '')) || 0;
    const rateDecimal = (calculatorRate || 0) / 100;

    if (calcMode === 'forward') {
      // Input is Subtotal (Net)
      const subtotal = rawVal;
      const taxAmount = Number((subtotal * rateDecimal).toFixed(2));
      const grandTotal = Number((subtotal + taxAmount).toFixed(2));
      return {
        inputLabel: 'Pre-Tax Subtotal (Net)',
        subtotal,
        taxAmount,
        grandTotal,
        formula: `$${subtotal.toFixed(2)} × ${calculatorRate}% = $${taxAmount.toFixed(2)} tax`
      };
    } else {
      // Input is Grand Total (Gross / Tax-Inclusive)
      // Net = Total / (1 + Rate)
      const grandTotal = rawVal;
      const subtotal = rateDecimal > 0 ? Number((grandTotal / (1 + rateDecimal)).toFixed(2)) : grandTotal;
      const taxAmount = Number((grandTotal - subtotal).toFixed(2));
      return {
        inputLabel: 'Gross Amount (Tax-Inclusive Total)',
        subtotal,
        taxAmount,
        grandTotal,
        formula: `$${grandTotal.toFixed(2)} ÷ (1 + ${(rateDecimal).toFixed(4)}) = $${subtotal.toFixed(2)} net subtotal`
      };
    }
  }, [calcAmount, calculatorRate, calcMode]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-indigo-500/10 to-transparent pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                WA Department of Revenue Live GIS
              </span>
              <span className="text-xs text-slate-400">Accounting & Bookkeeping Tool</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Calculator className="w-7 h-7 text-indigo-400" />
              Sales Tax Rate Lookup Tool
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Instant destination-based tax rate verification, WA DOR 4-digit location codes, USPS CASS standardization, and forward & reverse tax extraction calculators.
            </p>
          </div>

          {/* Quick Sub-tab Switcher */}
          <div className="flex items-center bg-slate-800/80 p-1.5 rounded-xl border border-slate-700/80 shrink-0">
            <button
              onClick={() => setActiveSubTab('single')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === 'single'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              Single Lookup
            </button>
            <button
              onClick={() => setActiveSubTab('calculator')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === 'calculator'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              Reverse Calculator
            </button>
            <button
              onClick={() => setActiveSubTab('batch')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === 'batch'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Batch Lookup
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VIEW 1: SINGLE ADDRESS LOOKUP & LIVE VERIFICATION                         */}
      {/* ========================================================================= */}
      {activeSubTab === 'single' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Address Input & Verification Form */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                    <Search className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Address Search & Auto-Standardization</h3>
                    <p className="text-xs text-slate-500">Search or paste any street address</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setManualMode(!manualMode)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100 transition-colors cursor-pointer"
                >
                  {manualMode ? 'Switch to Smart Search' : 'Manual Field Entry'}
                </button>
              </div>

              {!manualMode ? (
                <div>
                  <LiveAddressLookup
                    value={addressInput}
                    onChange={(val) => {
                      setAddressInput(val);
                      if (taxResult) setTaxResult(null);
                    }}
                    placeholder="e.g. 350 Orondo Ave, Wenatchee, WA 98801"
                    label=""
                    onAddressSelect={handleAddressSelect}
                  />
                </div>
              ) : (
                <form onSubmit={handleManualLookup} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
                    <input
                      type="text"
                      value={manualStreet}
                      onChange={(e) => setManualStreet(e.target.value)}
                      placeholder="e.g. 350 Orondo Ave"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-6 gap-2">
                    <div className="col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                      <input
                        type="text"
                        value={manualCity}
                        onChange={(e) => setManualCity(e.target.value)}
                        placeholder="Wenatchee"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-1">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                      <input
                        type="text"
                        value={manualState}
                        onChange={(e) => setManualState(e.target.value.toUpperCase())}
                        maxLength={2}
                        className="w-full px-2 py-2 text-sm text-center font-bold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ZIP Code</label>
                      <input
                        type="text"
                        value={manualZip}
                        onChange={(e) => setManualZip(e.target.value)}
                        placeholder="98801"
                        maxLength={10}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isVerifying || (!manualStreet && !manualZip)}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isVerifying ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Querying WA DOR GIS Server...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        <span>Lookup Tax Rate & Location Code</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            {/* Live Inline Tax Calculator for Currently Resolved Address */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Quick Tax Calculator ({taxResult?.ratePct || calculatorRate}% Rate)
                  </h4>
                </div>

                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setCalcMode('forward')}
                    className={`px-2 py-0.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      calcMode === 'forward' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Subtotal $\to$ Total
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalcMode('reverse')}
                    className={`px-2 py-0.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      calcMode === 'reverse' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Reverse (Total $\to$ Net)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {calculatedValues.inputLabel}
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 font-bold">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(e.target.value)}
                    className="w-full pl-7 pr-3 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    placeholder="1000.00"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="p-2.5 bg-white border border-slate-200 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Pre-Tax Net</span>
                  <span className="text-sm font-black text-slate-900">${calculatedValues.subtotal.toFixed(2)}</span>
                </div>
                <div className="p-2.5 bg-white border border-slate-200 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Sales Tax ({taxResult?.ratePct || calculatorRate}%)</span>
                  <span className="text-sm font-black text-indigo-600">${calculatedValues.taxAmount.toFixed(2)}</span>
                </div>
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">Gross Total</span>
                  <span className="text-sm font-black text-emerald-900">${calculatedValues.grandTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: High-Contrast Accounting Summary Card or Error Notification Box */}
          <div className="lg:col-span-6 space-y-6">
            {taxResult ? (
              !taxResult.verified || taxResult.ratePct === 0 ? (
                /* Explicit Error Notification & Manual Tax Rate Input Form */
                <div className="bg-amber-50/90 border-2 border-amber-500/80 rounded-2xl p-6 shadow-md space-y-5 relative">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl shrink-0 shadow-2xs">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm font-black text-amber-950 tracking-tight">
                        Cannot Auto Lookup Tax Rate
                      </h4>
                      <p className="text-xs font-semibold text-amber-900 leading-relaxed">
                        {taxResult.error || "Address could not be resolved in the WA Department of Revenue GIS database. Automatic calculation has been disabled."}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-amber-100/70 border border-amber-300/80 rounded-xl text-xs font-medium text-amber-950 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Please check street spelling, verify 5-digit ZIP code, or manually enter the tax rate below.</span>
                  </div>

                  {/* Interactive Manual Tax Rate Input Form */}
                  <form onSubmit={handleApplyManualOverride} className="bg-white p-4 rounded-xl border border-amber-300/80 space-y-3.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Calculator className="w-4 h-4 text-amber-600" />
                        <span>Manual Tax Rate & Location Code Input</span>
                      </span>
                      {isOverrideApplied && (
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-600" /> Override Active
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Manual Sales Tax Rate (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="e.g. 10.3"
                          value={manualTaxRateOverride}
                          onChange={(e) => setManualTaxRateOverride(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          WA DOR Loc Code
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 1700"
                          value={manualLocCodeOverride}
                          onChange={(e) => setManualLocCodeOverride(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!manualTaxRateOverride}
                      className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Apply Manual Tax Rate Override</span>
                    </button>
                  </form>
                </div>
              ) : (
                /* Verified WA DOR Jurisdiction Summary Card */
                <div className="bg-white border-2 border-indigo-500/40 rounded-2xl p-6 shadow-md space-y-5 relative">
                  {/* Status Header Badge */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        WA DOR Verified Jurisdiction
                      </span>
                      {isOverrideApplied && (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-amber-100 text-amber-900 border border-amber-300 rounded-full">
                          Manual Override
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const summary = `Location: ${taxResult.streetLine}, ${taxResult.city}, ${taxResult.state} ${taxResult.zipCode}\nCombined Rate: ${taxResult.ratePct}%\nWA DOR Location Code: ${taxResult.locationCode}\nState Base Rate: ${taxResult.stateRatePct}%\nLocal Rate: ${taxResult.localRatePct}%`;
                        handleCopy(summary, 'full-summary');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'full-summary' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'full-summary' ? 'Copied Summary!' : 'Copy Summary'}</span>
                    </button>
                  </div>

                  {/* Primary Metric Badges: Tax Rate & Location Code */}
                  <div className="grid grid-cols-2 gap-3">
                    {/* Combined Tax Rate Card */}
                    <div className="p-4 bg-gradient-to-br from-indigo-50 to-indigo-100/60 border border-indigo-200 rounded-2xl space-y-1 relative group">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">
                        Combined Sales Tax Rate
                      </span>
                      <div className="text-3xl font-black text-indigo-950 flex items-baseline gap-1">
                        {taxResult.ratePct.toFixed(2)}%
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(`${taxResult.ratePct}%`, 'tax-rate')}
                        className="mt-2 text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-white/90 hover:bg-white px-2.5 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                      >
                        {copiedKey === 'tax-rate' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'tax-rate' ? 'Copied Rate' : 'Copy Rate'}</span>
                      </button>
                    </div>

                    {/* WA DOR Location Code Card */}
                    <div className="p-4 bg-gradient-to-br from-amber-50 to-amber-100/60 border border-amber-200 rounded-2xl space-y-1 relative group">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">
                        WA DOR Location Code
                      </span>
                      <div className="text-3xl font-black text-amber-950 font-mono tracking-wider flex items-baseline gap-1">
                        {taxResult.locationCode}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(taxResult.locationCode, 'loc-code')}
                        className="mt-2 text-xs font-bold text-amber-800 hover:text-amber-950 bg-white/90 hover:bg-white px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                      >
                        {copiedKey === 'loc-code' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'loc-code' ? 'Copied Code' : 'Copy Code'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Standardized Address Card */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Standardized USPS Address
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const full = `${taxResult.streetLine}, ${taxResult.city}, ${taxResult.state} ${taxResult.zipCode}${taxResult.plus4 ? `-${taxResult.plus4}` : ''}`;
                          handleCopy(full, 'std-addr');
                        }}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'std-addr' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                        <span>{copiedKey === 'std-addr' ? 'Copied!' : 'Copy Address'}</span>
                      </button>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {taxResult.streetLine}, {taxResult.city}, {taxResult.state} {taxResult.zipCode}
                      {taxResult.plus4 ? `-${taxResult.plus4}` : ''}
                    </p>
                  </div>

                  {/* Detailed Tax Rate Breakdown Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs">
                    <div className="p-2.5 bg-slate-50 font-bold text-slate-700 flex justify-between">
                      <span>Tax Component</span>
                      <span>Rate Percentage</span>
                    </div>
                    <div className="p-2.5 flex justify-between items-center text-slate-600">
                      <span>Washington State Base Rate</span>
                      <span className="font-semibold text-slate-900">{taxResult.stateRatePct || 6.5}%</span>
                    </div>
                    <div className="p-2.5 flex justify-between items-center text-slate-600">
                      <span>Local City/County Jurisdiction Rate</span>
                      <span className="font-semibold text-slate-900">{taxResult.localRatePct || (taxResult.ratePct - 6.5).toFixed(2)}%</span>
                    </div>
                    <div className="p-2.5 flex justify-between items-center bg-indigo-50/50 font-bold text-indigo-950">
                      <span>Total Destination Combined Rate</span>
                      <span className="text-sm font-black text-indigo-600">{taxResult.ratePct}%</span>
                    </div>
                  </div>

                  {/* Verification Metadata Footer */}
                  <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                    <span>Verified: {new Date(taxResult.verifiedAt).toLocaleTimeString()} ({taxResult.verifiedBy})</span>
                    <a
                      href="https://dor.wa.gov/find-taxes-rates/retail-sales-tax/destination-based-sales-tax"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:text-indigo-700 font-medium inline-flex items-center gap-1"
                    >
                      <span>WA DOR Reference</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )
            ) : (
              /* Empty State Placeholder */
              <div className="h-full min-h-[340px] bg-slate-50/70 border-2 border-dashed border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Search className="w-7 h-7 text-indigo-500" />
                </div>
                <div className="max-w-xs space-y-1">
                  <h4 className="text-sm font-bold text-slate-800">No Address Queried Yet</h4>
                  <p className="text-xs text-slate-500">
                    Type or paste any Washington address on the left to immediately retrieve the official WA DOR sales tax rate and location code.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: DEDICATED REVERSE & FORWARD SALES TAX CALCULATOR PLAYGROUND       */}
      {/* ========================================================================= */}
      {activeSubTab === 'calculator' && (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <ArrowDownUp className="w-5 h-5 text-indigo-600" />
                  Forward & Reverse Sales Tax Calculator
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calculate gross totals from subtotal, or back out net revenue and tax from a tax-inclusive total.
                </p>
              </div>

              {/* Mode Toggle Switch */}
              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setCalcMode('forward')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    calcMode === 'forward'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Forward (Subtotal + Tax)
                </button>
                <button
                  type="button"
                  onClick={() => setCalcMode('reverse')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    calcMode === 'reverse'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Reverse (Extract Net from Total)
                </button>
              </div>
            </div>

            {/* Inputs: Amount and Tax Rate */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  {calcMode === 'forward' ? '1. Enter Net Pre-Tax Subtotal ($)' : '1. Enter Gross Tax-Inclusive Total ($)'}
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-base">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(e.target.value)}
                    className="w-full pl-8 pr-4 py-3 text-lg font-black text-slate-900 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    placeholder="1000.00"
                  />
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {calcMode === 'forward' ? 'Base order / catering menu total before taxes' : 'Total invoice or cash collected inclusive of tax'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  2. Sales Tax Rate (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    value={calculatorRate}
                    onChange={(e) => setCalculatorRate(parseFloat(e.target.value) || 0)}
                    className="w-full pl-4 pr-8 py-3 text-lg font-black text-indigo-700 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    placeholder="8.8"
                  />
                  <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-base">
                    %
                  </span>
                </div>
                {/* Preset Fast Buttons */}
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] text-slate-400 font-semibold">Presets:</span>
                  {[8.8, 10.1, 10.35, 9.9, 9.1, 6.5].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCalculatorRate(preset)}
                      className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Calculated Cards Display */}
            <div className="p-6 bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl shadow-md space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  {calcMode === 'forward' ? 'Forward Tax Calculation Results' : 'Reverse Tax Extraction Results'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const math = `Gross Total: $${calculatedValues.grandTotal.toFixed(2)}\nNet Subtotal: $${calculatedValues.subtotal.toFixed(2)}\nTax (${calculatorRate}%): $${calculatedValues.taxAmount.toFixed(2)}\nFormula: ${calculatedValues.formula}`;
                    handleCopy(math, 'calc-all');
                  }}
                  className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'calc-all' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'calc-all' ? 'Copied All Math!' : 'Copy Calculation Breakdown'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Net Subtotal */}
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Net Pre-Tax Subtotal
                  </span>
                  <div className="text-2xl font-black text-white flex items-center justify-between">
                    <span>${calculatedValues.subtotal.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(calculatedValues.subtotal.toFixed(2), 'subtotal-num')}
                      className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                      title="Copy subtotal"
                    >
                      {copiedKey === 'subtotal-num' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Sales Tax Amount */}
                <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-1">
                  <span className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider block">
                    Sales Tax ({calculatorRate}%)
                  </span>
                  <div className="text-2xl font-black text-indigo-400 flex items-center justify-between">
                    <span>${calculatedValues.taxAmount.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(calculatedValues.taxAmount.toFixed(2), 'tax-num')}
                      className="text-indigo-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                      title="Copy tax amount"
                    >
                      {copiedKey === 'tax-num' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Gross Total */}
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                  <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider block">
                    Gross Grand Total
                  </span>
                  <div className="text-2xl font-black text-emerald-400 flex items-center justify-between">
                    <span>${calculatedValues.grandTotal.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(calculatedValues.grandTotal.toFixed(2), 'total-num')}
                      className="text-emerald-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                      title="Copy grand total"
                    >
                      {copiedKey === 'total-num' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Mathematical Proof Explanation Box */}
              <div className="p-3.5 bg-black/40 border border-white/10 rounded-xl text-xs space-y-1">
                <span className="font-mono text-slate-300 block">
                  <strong>Math Formula:</strong> {calculatedValues.formula}
                </span>
                <p className="text-[11px] text-slate-400">
                  {calcMode === 'reverse'
                    ? `To extract net revenue from a $${calculatedValues.grandTotal.toFixed(2)} tax-inclusive charge at ${calculatorRate}%, divide by (1 + ${(calculatorRate / 100).toFixed(4)}).`
                    : `To compute grand total for $${calculatedValues.subtotal.toFixed(2)} at ${calculatorRate}%, multiply subtotal by tax rate and add.`}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 3: BATCH ADDRESS LOOKUP (PASTE MULTIPLE ADDRESSES)                   */}
      {/* ========================================================================= */}
      {activeSubTab === 'batch' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  Batch Address Sales Tax Checker
                </h3>
                <p className="text-xs text-slate-500">Paste multiple addresses (one per line) to verify rates & location codes simultaneously.</p>
              </div>

              {batchResults.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportToCSV(batchResults, 'batch_sales_tax_lookup')}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Batch to CSV</span>
                </button>
              )}
            </div>

            <textarea
              rows={5}
              value={batchInputText}
              onChange={(e) => setBatchInputText(e.target.value)}
              placeholder="Enter one address per line..."
              className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />

            <button
              type="button"
              onClick={handleRunBatchLookup}
              disabled={isProcessingBatch || !batchInputText.trim()}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
            >
              {isProcessingBatch ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying Batch Against WA DOR GIS...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Run Batch Verification</span>
                </>
              )}
            </button>
          </div>

          {/* Batch Results Table */}
          {batchResults.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Batch Results ({batchResults.length} Addresses)
                </h4>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs divide-y divide-slate-200">
                  <thead className="bg-slate-50 text-slate-600 font-bold">
                    <tr>
                      <th className="p-3">Input Address</th>
                      <th className="p-3">Verified City</th>
                      <th className="p-3">Tax Rate</th>
                      <th className="p-3">Location Code</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {batchResults.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-medium text-slate-900 max-w-xs truncate">{item.formattedAddress}</td>
                        <td className="p-3 text-slate-600">{item.city || '—'}</td>
                        <td className="p-3 font-bold text-indigo-600">{item.ratePct > 0 ? `${item.ratePct}%` : '—'}</td>
                        <td className="p-3 font-mono font-bold text-amber-800">{item.locationCode || '—'}</td>
                        <td className="p-3">
                          {item.status === 'success' ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-full">
                              Verified
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded-full">
                              Unresolved
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              const copyStr = `${item.formattedAddress} | Rate: ${item.ratePct}% | LocCode: ${item.locationCode}`;
                              handleCopy(copyStr, item.id);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedKey === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                            <span>{copiedKey === item.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* RECENT LOOKUP HISTORY LEDGER                                              */}
      {/* ========================================================================= */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-slate-500" />
            <h4 className="text-sm font-bold text-slate-900">Recent Lookups Session Ledger</h4>
            <span className="text-xs text-slate-400">({history.length} lookups recorded)</span>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => exportToCSV(history, 'wa_sales_tax_history')}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-100 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </>
            )}
          </div>
        </div>

        {history.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs divide-y divide-slate-100">
              <thead className="bg-slate-50 text-slate-500 font-bold">
                <tr>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Address</th>
                  <th className="py-2.5 px-3">City</th>
                  <th className="py-2.5 px-3">Combined Rate</th>
                  <th className="py-2.5 px-3">Location Code</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-slate-400 font-mono">{item.timestamp}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-xs truncate">{item.address}</td>
                    <td className="py-2.5 px-3 text-slate-600">{item.city}, {item.state}</td>
                    <td className="py-2.5 px-3 font-black text-indigo-600">{item.ratePct}%</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-amber-800">{item.locationCode}</td>
                    <td className="py-2.5 px-3 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCalculatorRate(item.ratePct);
                          setActiveSubTab('calculator');
                        }}
                        className="px-2 py-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                        title="Open in Calculator"
                      >
                        <Calculator className="w-3 h-3" />
                        <span>Calc</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const copyStr = `${item.address}, ${item.city}, ${item.state} ${item.zip} | Rate: ${item.ratePct}% | LocCode: ${item.locationCode}`;
                          handleCopy(copyStr, item.id);
                        }}
                        className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                        title="Copy Summary"
                      >
                        {copiedKey === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-3 text-center">No lookups in current session.</p>
        )}
      </div>
    </div>
  );
};
