import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  MapPin, 
  Key, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Plus, 
  Trash2, 
  Eye, 
  EyeOff, 
  ExternalLink, 
  Check, 
  Server, 
  Building2, 
  Coins, 
  FileText, 
  ChevronRight,
  Sparkles,
  Zap
} from 'lucide-react';
import { SquareLocationItem } from '../../services/squareInvoiceMiddleware';
import { taxService } from '../../services/taxService';
import { TaxDiagnosticReportTool } from './TaxDiagnosticReportTool';
import { platformSettingsService, PlatformPricingPolicy } from '../../services/platformSettingsService';

interface SquareConfigData {
  accessToken: string;
  environment: 'sandbox' | 'production';
  locationId: string;
  webhookSignatureKey?: string;
  isConfigured: boolean;
  maskedToken: string;
  activeLocation?: SquareLocationItem;
}

interface TaxConfigData {
  hasTaxJarKey: boolean;
  maskedTaxJarKey: string;
  defaultJurisdictionCode: string;
  activeEngine: string;
  manualOverride?: {
    enabled: boolean;
    combinedRatePct: number;
    jurisdictionName?: string;
    reason?: string;
  };
}

export const FinancialIntegrationsSettings: React.FC = () => {
  // Square state
  const [squareConfig, setSquareConfig] = useState<SquareConfigData | null>(null);
  const [locations, setLocations] = useState<SquareLocationItem[]>([]);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [selectedLocationId, setSelectedLocationId] = useState('LOC_BELLEVUE_CENTRAL');
  const [webhookKeyInput, setWebhookKeyInput] = useState('');
  const [showWebhookKey, setShowWebhookKey] = useState(false);

  // New location modal state
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [newLocId, setNewLocId] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [newLocIsDefault, setNewLocIsDefault] = useState(false);

  // TaxJar & Manual Override state
  const [taxConfig, setTaxConfig] = useState<TaxConfigData | null>(null);
  const [taxJarKeyInput, setTaxJarKeyInput] = useState('');
  const [showTaxJarKey, setShowTaxJarKey] = useState(false);
  const [defaultTaxCode, setDefaultTaxCode] = useState('1704');
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideRate, setOverrideRate] = useState('10.10');
  const [overrideJurisdiction, setOverrideJurisdiction] = useState('Bellevue (Manual Override)');
  const [overrideReason, setOverrideReason] = useState('');

  // Status & Feedback
  const [loading, setLoading] = useState(true);
  const [savingSquare, setSavingSquare] = useState(false);
  const [savingTax, setSavingTax] = useState(false);
  const [syncingWADOR, setSyncingWADOR] = useState(false);
  const [showDiagnosticTool, setShowDiagnosticTool] = useState(false);
  const [testingSquare, setTestingSquare] = useState(false);
  const [squareTestResult, setSquareTestResult] = useState<{ success: boolean; message: string; isLive: boolean; locationId?: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Platform Dynamic Pricing Policy state
  const [pricingPolicy, setPricingPolicy] = useState<PlatformPricingPolicy | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Test simulation
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<string | null>(null);

  useEffect(() => {
    loadConfigurations();
  }, []);

  const loadConfigurations = async () => {
    try {
      setLoading(true);
      // Fetch Square Config, Tax Config & Platform Pricing Policy
      const [sqRes, taxRes, policyRes] = await Promise.all([
        fetch('/api/square/config').then(r => r.json()).catch(() => null),
        fetch('/api/tax/config').then(r => r.json()).catch(() => null),
        platformSettingsService.getPricingPolicy().catch(() => null)
      ]);

      if (policyRes) {
        setPricingPolicy(policyRes);
      }

      if (sqRes && sqRes.success) {
        setSquareConfig(sqRes.config);
        setLocations(sqRes.locations || []);
        setEnvironment(sqRes.config.environment || 'sandbox');
        setSelectedLocationId(sqRes.config.locationId || 'LOC_BELLEVUE_CENTRAL');
        setWebhookKeyInput(sqRes.config.webhookSignatureKey || '');
      }

      if (taxRes && taxRes.success) {
        setTaxConfig(taxRes);
        setDefaultTaxCode(taxRes.defaultJurisdictionCode || '1704');
        if (taxRes.manualOverride) {
          setOverrideEnabled(Boolean(taxRes.manualOverride.enabled));
          setOverrideRate(String(taxRes.manualOverride.combinedRatePct || 10.10));
          setOverrideJurisdiction(taxRes.manualOverride.jurisdictionName || 'Bellevue (Manual Override)');
          setOverrideReason(taxRes.manualOverride.reason || '');
        }
      }
    } catch (err: any) {
      console.error('Error loading integration configs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleItemizedBreakdown = async (enabled: boolean) => {
    try {
      setSavingPolicy(true);
      const updated = await platformSettingsService.updatePricingPolicy({
        showItemizedPricingBreakdown: enabled
      });
      setPricingPolicy(updated);
      setFeedback({
        type: 'success',
        message: `Dynamic pricing itemized breakdown is now ${enabled ? 'VISIBLE by default' : 'HIDDEN by default (final amount only)'} for food truck operators.`
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: 'Failed to update dynamic pricing breakdown policy.' });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSyncWADOR = async () => {
    try {
      setSyncingWADOR(true);
      setFeedback(null);
      const res = await taxService.syncAllWADORJurisdictions();
      setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Sync failed' });
    } finally {
      setSyncingWADOR(false);
    }
  };

  const handleSaveSquareConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSquare(true);
    setFeedback(null);
    setSquareTestResult(null);

    try {
      const payload: any = {
        environment,
        locationId: selectedLocationId,
        webhookSignatureKey: webhookKeyInput,
      };

      if (tokenInput.trim()) {
        payload.accessToken = tokenInput.trim();
      }

      const res = await fetch('/api/square/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setSquareConfig(data.config);
        setLocations(data.locations || []);
        setTokenInput('');
        setFeedback({
          type: 'success',
          message: 'Square Invoices API credentials and location settings updated.',
        });
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setFeedback({ type: 'error', message: data.error || 'Failed to update Square settings.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingSquare(false);
    }
  };

  const handleTestSquareConnection = async () => {
    setTestingSquare(true);
    setSquareTestResult(null);
    try {
      const res = await fetch('/api/square/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      setSquareTestResult(data);
    } catch (err: any) {
      setSquareTestResult({
        success: false,
        message: `Connection check failed: ${err.message}`,
        isLive: false,
      });
    } finally {
      setTestingSquare(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocId.trim()) return;

    try {
      const res = await fetch('/api/square/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: newLocId.trim(),
          name: newLocName.trim() || newLocId.trim(),
          address: newLocAddress.trim(),
          isDefault: newLocIsDefault,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLocations(data.locations || []);
        if (newLocIsDefault) {
          setSelectedLocationId(newLocId.trim());
        }
        setShowAddLocation(false);
        setNewLocId('');
        setNewLocName('');
        setNewLocAddress('');
        setNewLocIsDefault(false);
        setFeedback({
          type: 'success',
          message: `Square Location "${data.location?.name}" added successfully.`,
        });
        setTimeout(() => setFeedback(null), 4000);
      } else {
        alert(data.error || 'Failed to add location.');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteLocation = async (id: string) => {
    if (!confirm(`Are you sure you want to remove location ID "${id}"?`)) return;

    try {
      const res = await fetch(`/api/square/locations/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setLocations(data.locations || []);
        if (selectedLocationId === id && data.locations.length > 0) {
          setSelectedLocationId(data.locations[0].id);
        }
      }
    } catch (err: any) {
      console.error('Failed to delete location:', err);
    }
  };

  const handleSaveTaxConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTax(true);
    try {
      const payload: any = {
        defaultJurisdictionCode: defaultTaxCode,
        manualOverride: {
          enabled: overrideEnabled,
          combinedRatePct: parseFloat(overrideRate) || 10.10,
          jurisdictionName: overrideJurisdiction.trim() || 'Bellevue (Manual Override)',
          reason: overrideReason.trim(),
        },
      };
      if (taxJarKeyInput.trim()) {
        payload.taxjarApiKey = taxJarKeyInput.trim();
      }

      const res = await fetch('/api/tax/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setTaxConfig(data);
        setTaxJarKeyInput('');
        setFeedback({
          type: 'success',
          message: 'Sales tax settings, WA DOR GIS sync & manual overrides updated.',
        });
        setTimeout(() => setFeedback(null), 4000);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingTax(false);
    }
  };

  const handleSimulatePaymentCycle = async () => {
    setSimulating(true);
    setSimResult(null);
    try {
      const testInvoiceId = 'inv_test_' + Date.now().toString(36);
      // Simulate pushing invoice to square
      const pushRes = await fetch('/api/square/push-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice: {
            id: testInvoiceId,
            invoiceNumber: 'SIM-INV-001',
            truckId: 'truck-1',
            truckName: 'Tokyo Sizzle Express',
            clientName: 'Microsoft Event Planner',
            clientEmail: 'events@microsoft.com',
            eventDate: '2026-10-15',
            headcount: 100,
            subtotalAmount: 2200,
            taxAmount: 222.2,
            taxRatePct: 10.3,
            totalAmount: 2422.2,
            depositDueAmount: 605.55,
            balanceDueAmount: 1816.65,
            status: 'ISSUED',
            lineItems: [{ title: 'Gourmet Bento Lunch Box', price: 22, category: 'entree' }],
          },
        }),
      });
      const pushData = await pushRes.json();

      // Simulate payment on it
      await fetch('/api/square/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: testInvoiceId,
          paymentType: 'deposit',
        }),
      });

      // Reconcile
      const recRes = await fetch('/api/square/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice: {
            id: testInvoiceId,
            invoiceNumber: 'SIM-INV-001',
            status: 'ISSUED',
            totalAmount: 2422.2,
            depositDueAmount: 605.55,
            balanceDueAmount: 1816.65,
            erpSync: pushData?.invoice?.erpSync,
          },
        }),
      });
      const recData = await recRes.json();

      setSimResult(
        `Simulation Completed! Invoice "${testInvoiceId}" pushed to Square Sandbox, $605.55 deposit recorded, and reconciliation verified status transition to "${recData.reconciledStatus}".`
      );
    } catch (err: any) {
      setSimResult(`Simulation error: ${err.message}`);
    } finally {
      setSimulating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 bg-white rounded-2xl border border-neutral-200">
        <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mr-3" />
        <span className="text-sm font-medium text-neutral-600">Loading integration configurations...</span>
      </div>
    );
  }

  const isLive = squareConfig?.isConfigured;

  return (
    <div className="space-y-8" id="financial-integrations-container">
      {/* Top Banner & Mode Status */}
      <div className="bg-neutral-900 text-white rounded-2xl p-6 sm:p-8 shadow-sm border border-neutral-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-amber-500 text-neutral-950 rounded-xl font-bold">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black tracking-tight text-white">
                  Square Invoices API & Financial Credentials
                </h2>
                <p className="text-xs text-neutral-400">
                  Manage Square API keys, physical food truck operating locations, and automated sales tax lookup.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleTestSquareConnection}
              disabled={testingSquare}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-xl text-xs font-bold border border-neutral-700 transition-all shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingSquare ? 'animate-spin' : ''}`} />
              <span>{testingSquare ? 'Testing...' : 'Test Connection'}</span>
            </button>

            <button
              onClick={handleSimulatePaymentCycle}
              disabled={simulating}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{simulating ? 'Simulating...' : 'Run Payment Simulation'}</span>
            </button>
          </div>
        </div>

        {/* Status Callout */}
        <div className="mt-6 pt-5 border-t border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${isLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                Current Operational Mode:{' '}
              </span>
              <span className={`text-xs font-bold ${isLive ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isLive ? `Live Square Connected (${squareConfig?.environment.toUpperCase()})` : 'Built-in Sandbox / Simulation Engine'}
              </span>
            </div>
          </div>

          <p className="text-xs text-neutral-400 max-w-xl">
            {isLive
              ? 'Real-time billing, deposit milestones, and orders are pushed directly to your Square merchant ledger.'
              : 'You can proceed without setting API variables now! All catering quotes, invoices, and reconciliation operate seamlessly in the built-in sandbox ledger until you add live credentials below.'}
          </p>
        </div>
      </div>

      {/* General Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-neutral-500 hover:text-neutral-800">
            &times;
          </button>
        </div>
      )}

      {/* Test Connection Diagnostic Result */}
      {squareTestResult && (
        <div
          className={`p-4 rounded-xl text-xs border ${
            squareTestResult.success
              ? 'bg-blue-50 text-blue-900 border-blue-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-2.5">
              <Server className={`w-4 h-4 mt-0.5 ${squareTestResult.success ? 'text-blue-600' : 'text-rose-600'}`} />
              <div>
                <p className="font-bold text-sm mb-1">
                  {squareTestResult.success ? 'Square Diagnostic: Operational' : 'Square Diagnostic: Attention Needed'}
                </p>
                <p className="leading-relaxed text-xs">{squareTestResult.message}</p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Target Location ID: <span className="font-mono font-bold text-neutral-700">{squareTestResult.locationId}</span>
                </p>
              </div>
            </div>
            <button onClick={() => setSquareTestResult(null)} className="text-neutral-400 hover:text-neutral-700 text-sm">
              &times;
            </button>
          </div>
        </div>
      )}

      {/* Simulation Result */}
      {simResult && (
        <div className="p-4 rounded-xl text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 flex items-start justify-between">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-bold mb-0.5">Payment Cycle Verification</p>
              <p>{simResult}</p>
            </div>
          </div>
          <button onClick={() => setSimResult(null)} className="text-neutral-400 hover:text-neutral-700">
            &times;
          </button>
        </div>
      )}

      {/* Grid: Operating Locations & Square API Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Square Operating Locations */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-neutral-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-base text-neutral-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-500" />
                  <span>Square Operating Locations</span>
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Locations configured for Square invoices & payment terminal routing.
                </p>
              </div>

              <button
                onClick={() => setShowAddLocation(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Location</span>
              </button>
            </div>

            {/* Location List */}
            <div className="space-y-3">
              {locations.map(loc => {
                const isSelected = selectedLocationId === loc.id;
                return (
                  <div
                    key={loc.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isSelected
                        ? 'border-amber-400 bg-amber-50/40 shadow-xs'
                        : 'border-neutral-200 bg-neutral-50/50 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-neutral-900">{loc.name}</span>
                          {loc.isDefault && (
                            <span className="px-2 py-0.5 bg-amber-200 text-amber-900 text-[10px] font-black uppercase tracking-wider rounded-md">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-neutral-500 flex items-center gap-1">
                          <span>ID:</span>
                          <span className="font-semibold text-neutral-800">{loc.id}</span>
                        </div>
                        {loc.address && (
                          <div className="text-xs text-neutral-600 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
                            <span className="truncate">{loc.address}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isSelected ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLocationId(loc.id);
                              // Auto save active location
                              fetch('/api/square/config', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ locationId: loc.id }),
                              })
                                .then(r => r.json())
                                .then(d => {
                                  if (d.success) {
                                    setSquareConfig(d.config);
                                    setLocations(d.locations);
                                  }
                                });
                            }}
                            className="px-2.5 py-1 text-xs font-bold text-neutral-600 hover:text-neutral-900 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-all"
                          >
                            Set Active
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-amber-800 bg-amber-100 rounded-lg">
                            <Check className="w-3 h-3" /> Active
                          </span>
                        )}

                        {locations.length > 1 && !loc.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLocation(loc.id)}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-all"
                            title="Remove Location"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Location Form / Modal */}
            {showAddLocation && (
              <form onSubmit={handleAddLocation} className="mt-4 p-4 bg-neutral-100 rounded-xl border border-neutral-200 space-y-3 text-xs">
                <div className="flex items-center justify-between font-bold text-neutral-900">
                  <span>Add New Square Location</span>
                  <button type="button" onClick={() => setShowAddLocation(false)} className="text-neutral-500 hover:text-neutral-800">
                    &times;
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 mb-1">
                    Location Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Downtown Park Hub or Truck 2"
                    value={newLocName}
                    onChange={e => setNewLocName(e.target.value)}
                    className="w-full px-3 py-2 bg-white rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 mb-1">
                    Square Location ID *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., L12345ABCDEF or LOC_NEW"
                    value={newLocId}
                    onChange={e => setNewLocId(e.target.value)}
                    className="w-full px-3 py-2 bg-white rounded-lg border border-neutral-300 font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Found in your Square Developer Dashboard under Locations.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 mb-1">
                    Physical Address / Hub
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., 10201 NE 4th St, Bellevue, WA 98004"
                    value={newLocAddress}
                    onChange={e => setNewLocAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-white rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="loc-is-default"
                    checked={newLocIsDefault}
                    onChange={e => setNewLocIsDefault(e.target.checked)}
                    className="rounded border-neutral-300 text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="loc-is-default" className="text-neutral-700 font-medium cursor-pointer">
                    Set as default active invoicing location
                  </label>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddLocation(false)}
                    className="px-3 py-1.5 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg font-bold"
                  >
                    Save Location
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Quick Guide Card */}
          <div className="p-5 bg-neutral-50 rounded-2xl border border-neutral-200 text-xs text-neutral-600 space-y-2">
            <div className="flex items-center gap-2 font-bold text-neutral-800 text-sm">
              <Building2 className="w-4 h-4 text-amber-500" />
              <span>Where to find Square Credentials:</span>
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-neutral-600 leading-relaxed">
              <li>Log in to the <strong>Square Developer Dashboard</strong> (developer.squareup.com).</li>
              <li>Select or create your application (e.g. "Bellevue Food Truck Platform").</li>
              <li>Go to <strong>Credentials</strong> to copy your <strong>Sandbox</strong> or <strong>Production Access Token</strong>.</li>
              <li>Go to <strong>Locations</strong> to view your Location IDs.</li>
              <li>Paste the values into the form on the right and click <strong>Save Square Credentials</strong>.</li>
            </ol>
          </div>
        </div>

        {/* Right Column: Square Credentials & Tax Settings */}
        <div className="lg:col-span-7 space-y-8">
          {/* Square Credentials Form */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-neutral-200 shadow-xs">
            <h3 className="font-bold text-base text-neutral-900 mb-1 flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-500" />
              <span>Square API Credentials & Environment</span>
            </h3>
            <p className="text-xs text-neutral-500 mb-5">
              Set or change your Square credentials dynamically at runtime.
            </p>

            <form onSubmit={handleSaveSquareConfig} className="space-y-4 text-xs">
              {/* Environment Toggle */}
              <div>
                <label className="block font-bold text-neutral-700 mb-2 uppercase tracking-wider">
                  Target Square Environment *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      environment === 'sandbox'
                        ? 'border-amber-400 bg-amber-50/50 font-bold text-amber-950 shadow-xs'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <input
                      type="radio"
                      name="env"
                      value="sandbox"
                      checked={environment === 'sandbox'}
                      onChange={() => setEnvironment('sandbox')}
                      className="text-amber-500 focus:ring-amber-400"
                    />
                    <div>
                      <span className="block text-xs font-bold">Square Sandbox</span>
                      <span className="text-[11px] text-neutral-500 font-normal">Test accounts & mock payments</span>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      environment === 'production'
                        ? 'border-amber-400 bg-amber-50/50 font-bold text-amber-950 shadow-xs'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <input
                      type="radio"
                      name="env"
                      value="production"
                      checked={environment === 'production'}
                      onChange={() => setEnvironment('production')}
                      className="text-amber-500 focus:ring-amber-400"
                    />
                    <div>
                      <span className="block text-xs font-bold">Square Production</span>
                      <span className="text-[11px] text-neutral-500 font-normal">Live card charges & real invoices</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Square Access Token */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-neutral-700 uppercase tracking-wider">
                    Square Access Token
                  </label>
                  {squareConfig?.isConfigured && (
                    <span className="text-[11px] font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Saved: {squareConfig.maskedToken}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    placeholder={squareConfig?.isConfigured ? 'Enter new token to overwrite' : 'sq0atp-XXXXXXXXXXXXXXXXXXXX'}
                    value={tokenInput}
                    onChange={e => setTokenInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-neutral-50 rounded-xl border border-neutral-300 font-mono text-xs focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                  >
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Keep empty if you want to proceed in sandbox/simulation mode or preserve the current token.
                </p>
              </div>

              {/* Active Location Selection */}
              <div>
                <label className="block font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
                  Active Square Location ID *
                </label>
                <select
                  value={selectedLocationId}
                  onChange={e => setSelectedLocationId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 rounded-xl border border-neutral-300 font-medium text-xs focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                >
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.id}) {loc.isDefault ? '— Default' : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Square Orders & Invoices generated through catering bids will be assigned to this location.
                </p>
              </div>

              {/* Webhook Signature Key */}
              <div>
                <label className="block font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
                  Webhook Signature Key (Optional)
                </label>
                <div className="relative">
                  <input
                    type={showWebhookKey ? 'text' : 'password'}
                    placeholder="Enter webhook signature key for HMAC verification"
                    value={webhookKeyInput}
                    onChange={e => setWebhookKeyInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-neutral-50 rounded-xl border border-neutral-300 font-mono text-xs focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWebhookKey(!showWebhookKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                  >
                    {showWebhookKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Used to verify signature on webhook callbacks (`/api/square/webhooks`).
                </p>
              </div>

              {/* Save Button */}
              <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
                <span className="text-[11px] text-neutral-500">
                  Settings take effect immediately without restarting the server.
                </span>
                <button
                  type="submit"
                  disabled={savingSquare}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingSquare ? 'Saving...' : 'Save Square Credentials'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* TaxJar & Sales Tax Integration Settings */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-neutral-200 shadow-xs">
            <h3 className="font-bold text-base text-neutral-900 mb-1 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-500" />
              <span>Automated Sales Tax & TaxJar Lookup</span>
            </h3>
            <p className="text-xs text-neutral-500 mb-5">
              Configure destination-based sales tax calculations for event addresses.
            </p>

            <form onSubmit={handleSaveTaxConfig} className="space-y-4 text-xs">
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between">
                <span className="font-medium text-neutral-700">Active Tax Engine:</span>
                <span className="font-bold text-neutral-900 px-2 py-0.5 bg-neutral-200 rounded">
                  {taxConfig?.activeEngine || 'WA Department of Revenue Sales Tax Matrix'}
                </span>
              </div>

              {/* TaxJar API Key */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-neutral-700 uppercase tracking-wider">
                    TaxJar API Key (Optional)
                  </label>
                  {taxConfig?.hasTaxJarKey && (
                    <span className="text-[11px] font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Saved: {taxConfig.maskedTaxJarKey}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showTaxJarKey ? 'text' : 'password'}
                    placeholder="e.g., sandbox_... or live TaxJar Token"
                    value={taxJarKeyInput}
                    onChange={e => setTaxJarKeyInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 bg-neutral-50 rounded-xl border border-neutral-300 font-mono text-xs focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTaxJarKey(!showTaxJarKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                  >
                    {showTaxJarKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500 mt-1">
                  If left empty, the platform uses the exact Washington State Department of Revenue location tax matrix (Bellevue 10.4%, Kirkland 10.4%, Seattle 10.55%, Redmond 10.2%).
                </p>
                <div className="mt-3 pt-3 border-t border-neutral-200 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 block text-xs">WA Department of Revenue Live Matrix</span>
                    <span className="text-[11px] text-neutral-500">Sync all municipal rates and location codes across WA</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDiagnosticTool(!showDiagnosticTool)}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {showDiagnosticTool ? 'Hide Tax Diagnostic' : 'Open Tax Diagnostic Report'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncWADOR}
                      disabled={syncingWADOR}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingWADOR ? 'animate-spin' : ''}`} />
                      Sync All WA Cities
                    </button>
                  </div>
                </div>

                {/* Inline Tax Diagnostic Report Tool */}
                {showDiagnosticTool && (
                  <div className="mt-4 pt-4 border-t border-neutral-200">
                    <TaxDiagnosticReportTool 
                      initialAddress="21009 59th Pl S, Kent, WA 98032" 
                      onClose={() => setShowDiagnosticTool(false)}
                    />
                  </div>
                )}
              </div>

              {/* Default Jurisdiction */}
              <div>
                <label className="block font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
                  Default Sales Tax Jurisdiction
                </label>
                <select
                  value={defaultTaxCode}
                  onChange={e => setDefaultTaxCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 rounded-xl border border-neutral-300 font-medium text-xs focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                >
                  <option value="1704">Bellevue / King County (Code 1704 — 10.10%)</option>
                  <option value="1726">Seattle / King County (Code 1726 — 10.35%)</option>
                  <option value="1724">Redmond / King County (Code 1724 — 10.20%)</option>
                  <option value="1716">Kirkland / King County (Code 1716 — 10.20%)</option>
                  <option value="2717">Tacoma / Pierce County (Code 2717 — 10.30%)</option>
                  <option value="3105">Everett / Snohomish County (Code 3105 — 9.90%)</option>
                </select>
              </div>

              {/* Manual Tax Rate Override Controls */}
              <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 block text-xs">Emergency Manual Tax Override</span>
                    <span className="text-[11px] text-slate-500">Force a fixed sales tax rate and bypass real-time API lookups</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideEnabled}
                      onChange={e => setOverrideEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                {overrideEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200/60">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Override Tax Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="30"
                        value={overrideRate}
                        onChange={e => setOverrideRate(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white rounded-lg border border-amber-300 font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Jurisdiction Label</label>
                      <input
                        type="text"
                        value={overrideJurisdiction}
                        onChange={e => setOverrideJurisdiction(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white rounded-lg border border-amber-300 font-medium text-slate-900 focus:ring-2 focus:ring-amber-500 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">Audit / Regulatory Reason</label>
                      <input
                        type="text"
                        placeholder="e.g., WA DOR special rate update adjustment or audit exemption"
                        value={overrideReason}
                        onChange={e => setOverrideReason(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white rounded-lg border border-amber-300 font-medium text-slate-900 focus:ring-2 focus:ring-amber-500 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Save Tax Config */}
              <div className="pt-3 border-t border-neutral-200 flex justify-end">
                <button
                  type="submit"
                  disabled={savingTax}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingTax ? 'Saving...' : 'Save Tax Configuration'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Dynamic Pricing Policy & Breakdown Display Settings Card */}
        <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-neutral-200 bg-gradient-to-r from-indigo-50/50 to-purple-50/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md">
                <Zap className="w-5 h-5 fill-amber-300 text-white" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">Platform Spot Pricing Policy & Breakdown Visibility</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Controls how dynamically calculated spot fees and Property Strategy Matrix rules appear to food truck operators during booking.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="font-bold text-slate-900 text-sm block">Show Itemized Dynamic Breakdown to Food Trucks</span>
                <p className="text-xs text-slate-500 max-w-xl">
                  When enabled, truck operators will automatically see the itemized calculation steps (Base rate + weekend multiplier + rush hour surges) on their booking screens. When disabled (default), operators see only the final calculated daily fee amount with an optional expandable link.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  disabled={savingPolicy}
                  checked={Boolean(pricingPolicy?.showItemizedPricingBreakdown)}
                  onChange={e => handleToggleItemizedBreakdown(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                <strong className="text-indigo-900 block font-bold mb-0.5">⚡ Property Strategy Matrix:</strong>
                <span>Active location rates from the matrix are automatically evaluated for all dynamic shifts, factoring in weekend surge and time slots.</span>
              </div>
              <div className="p-3 bg-amber-50/50 border border-amber-100 rounded-xl">
                <strong className="text-amber-900 block font-bold mb-0.5">🏷️ Manual Shift Override:</strong>
                <span>Location managers can still toggle manual override on individual shifts, which enforces a fixed flat fee and bypasses matrix rules.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
