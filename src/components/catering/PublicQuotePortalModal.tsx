import React, { useState, useEffect, useMemo } from 'react';
import { X, CheckCircle2, XCircle, Clock, Calendar, MapPin, Users, DollarSign, FileText, Utensils, ShieldCheck, Sparkles, Package, Layers } from 'lucide-react';
import { ManualQuote, CateringInvoice } from '../../types';
import { cateringService } from '../../services/cateringService';
import { CateringInvoiceModal } from './CateringInvoiceModal';

interface PublicQuotePortalModalProps {
  quoteUuid: string;
  isOpen: boolean;
  onClose: () => void;
}

export function PublicQuotePortalModal({ quoteUuid, isOpen, onClose }: PublicQuotePortalModalProps) {
  const [quote, setQuote] = useState<ManualQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [declineReason, setDeclineReason] = useState('Price higher than budget');
  const [customDeclineNotes, setCustomDeclineNotes] = useState('');
  const [processingAction, setProcessingAction] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [generatedInvoice, setGeneratedInvoice] = useState<CateringInvoice | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  // Interactive Client Customization State (Package Tier + Optional Add-On Upsells)
  const [selectedTierId, setSelectedTierId] = useState<string>('');
  const [selectedUpsellIds, setSelectedUpsellIds] = useState<string[]>([]);

  useEffect(() => {
    async function loadQuote() {
      if (!quoteUuid) return;
      setLoading(true);
      setError('');
      try {
        const q = await cateringService.getManualQuoteByPublicUuid(quoteUuid);
        if (q) {
          setQuote(q);
          const defaultTier =
            q.packageOptions?.find(opt => opt.id === q.selectedPackageOptionId) ||
            q.packageOptions?.find(opt => opt.isRecommended) ||
            q.packageOptions?.[0];
          setSelectedTierId(defaultTier?.id || '');
          setSelectedUpsellIds(
            q.selectedUpsellIds ||
            (q.selectedExtras || [])
              .filter(e => e.clientSelected || (e.selected && e.inclusionMode === 'OPTIONAL_UPSELL'))
              .map(e => e.id)
          );

          // Log opened timestamp if not set
          if (!q.openedAt && q.status === 'QUOTE_SENT') {
            await cateringService.updateQuoteStatus(q.id, 'REVIEWS', { openedAt: new Date().toISOString() });
          }
        } else {
          setError('Quote proposal not found or link has expired.');
        }
      } catch (err) {
        console.error('Failed to load public quote:', err);
        setError('Unable to retrieve catering proposal.');
      } finally {
        setLoading(false);
      }
    }
    if (isOpen) {
      loadQuote();
    }
  }, [quoteUuid, isOpen]);

  const isLocked = quote?.status === 'ACCEPTED' || quote?.status === 'DECLINED';

  const toggleUpsellSelection = (extraId: string) => {
    if (isLocked) return;
    setSelectedUpsellIds(prev =>
      prev.includes(extraId) ? prev.filter(id => id !== extraId) : [...prev, extraId]
    );
  };

  // Dynamically compute live breakdown based on chosen package tier & toggled optional upgrades
  const liveCalculation = useMemo(() => {
    if (!quote) return null;
    const guestCount = Math.max(1, Number(quote.guestCount) || 1);
    const activeTier =
      quote.packageOptions?.find(opt => opt.id === selectedTierId) ||
      quote.packageOptions?.find(opt => opt.id === quote.selectedPackageOptionId) ||
      quote.packageOptions?.[0];

    const baseRate = activeTier ? Number(activeTier.basePricePerPerson) : Number(quote.basePerHeadRate || 0);
    const packageDisplayName = activeTier
      ? (activeTier.tierName && (quote.packageOptions?.length || 0) > 1
          ? `${activeTier.tierName} — ${activeTier.packageName}`
          : activeTier.packageName)
      : quote.packageNameSnapshot;
    const baseTotal = Number((baseRate * guestCount).toFixed(2));

    const allExtras = quote.selectedExtras || [];
    const preIncludedExtras = allExtras.filter(e => e.inclusionMode === 'INCLUDED' || (e.selected && !e.inclusionMode));
    const optionalUpsellExtras = allExtras.filter(e => e.inclusionMode === 'OPTIONAL_UPSELL' || (!e.selected && !e.inclusionMode));

    const chosenUpsellExtras = optionalUpsellExtras.filter(e => selectedUpsellIds.includes(e.id));

    const computeExtraTotal = (e: typeof allExtras[0]) => {
      const isFlat = e.calculation_type === 'flat_fee' || (e.unitLabel || '').toLowerCase().includes('flat');
      const unitPrice = Number(e.unit_price ?? e.pricePerUnit ?? 0);
      return Number((isFlat ? unitPrice : unitPrice * guestCount).toFixed(2));
    };

    const includedExtrasTotal = preIncludedExtras.reduce((acc, e) => acc + computeExtraTotal(e), 0);
    const upsellsTotal = chosenUpsellExtras.reduce((acc, e) => acc + computeExtraTotal(e), 0);
    const subtotalAmount = Number((baseTotal + includedExtrasTotal + upsellsTotal).toFixed(2));

    const evaluatedAdjusters = (quote.adjusters || []).map(adj => {
      if (adj.calculationType === 'percentage' && adj.rate !== undefined) {
        const rawAmt = Math.round(subtotalAmount * (adj.rate / 100) * 100) / 100;
        const amt = adj.type === 'DISCOUNT' ? -Math.abs(rawAmt) : Math.abs(rawAmt);
        return {
          ...adj,
          amount: amt,
          description: `${adj.rate}% of $${subtotalAmount.toFixed(2)} subtotal`,
        };
      }
      return adj;
    });

    const adjustmentsAmount = Number(
      evaluatedAdjusters.reduce((acc, a) => acc + Number(a.amount || 0), 0).toFixed(2)
    );
    const preTaxTotal = Math.max(0, subtotalAmount + adjustmentsAmount);
    const taxRatePct = quote.taxRatePct ?? (quote.subtotalAmount > 0 ? Number(((quote.taxAmount / quote.subtotalAmount) * 100).toFixed(2)) : 10.4);
    const taxAmount = Number((preTaxTotal * (taxRatePct / 100)).toFixed(2));
    const totalAmount = Number((preTaxTotal + taxAmount).toFixed(2));
    const depositDueAmount = Number((totalAmount * 0.5).toFixed(2));

    return {
      guestCount,
      activeTier,
      baseRate,
      packageDisplayName,
      baseTotal,
      preIncludedExtras,
      optionalUpsellExtras,
      chosenUpsellExtras,
      computeExtraTotal,
      subtotalAmount,
      evaluatedAdjusters,
      adjustmentsAmount,
      taxRatePct,
      taxAmount,
      totalAmount,
      depositDueAmount,
    };
  }, [quote, selectedTierId, selectedUpsellIds]);

  if (!isOpen) return null;

  const handleAcceptQuote = async () => {
    if (!quote) return;
    setProcessingAction(true);
    setError('');

    try {
      const res = await cateringService.acceptManualQuote(quote.id, {
        selectedPackageOptionId: selectedTierId || undefined,
        selectedExtraIds: selectedUpsellIds,
      });
      if (res.success) {
        setQuote(res.quote);
        if (res.invoice) {
          setGeneratedInvoice(res.invoice);
        }
        setSuccessMessage('Quote proposal accepted! Your selected package tier and upgrades have been locked into your official catering invoice.');
      }
    } catch (err: any) {
      console.error('Accept quote error:', err);
      setError(err.message || 'Failed to accept quote.');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleDeclineQuote = async () => {
    if (!quote) return;
    setProcessingAction(true);
    setError('');

    try {
      const fullReason = `${declineReason}${customDeclineNotes ? `: ${customDeclineNotes}` : ''}`;
      const updated = await cateringService.updateQuoteStatus(quote.id, 'DECLINED', { declineReason: fullReason });
      if (updated) {
        setQuote(updated);
        setShowDeclineForm(false);
      }
    } catch (err: any) {
      console.error('Decline quote error:', err);
      setError(err.message || 'Failed to decline proposal.');
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fadeIn overflow-y-auto">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="bg-slate-950 text-white p-6 flex items-center justify-between shrink-0 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-500 text-slate-950 rounded-2xl font-black">
                <Utensils className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-xl leading-tight">Catering Service Proposal</h3>
                  <span className="px-2.5 py-0.5 text-[10px] bg-amber-400 text-slate-950 font-black rounded-full uppercase">
                    Interactive Quote
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Prepared for <span className="text-amber-400 font-semibold">{quote?.clientName || 'Valued Client'}</span>
                </p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Main Body */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {loading ? (
              <div className="py-12 text-center space-y-2">
                <Clock className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
                <p className="text-xs font-semibold text-slate-500">Loading itemized catering proposal...</p>
              </div>
            ) : error ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium text-center">
                {error}
              </div>
            ) : quote && liveCalculation ? (
              <>
                {/* Success Notification */}
                {successMessage && (
                  <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-900 text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                      <div>
                        <p className="font-black text-sm text-emerald-950">{successMessage}</p>
                        <p className="text-[11px] text-emerald-800 font-medium">
                          The vendor has been notified and a 50% deposit link will be sent to {quote.clientEmail}.
                        </p>
                      </div>
                    </div>
                    {generatedInvoice && (
                      <button
                        type="button"
                        onClick={() => setShowInvoiceModal(true)}
                        className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shrink-0 flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View Official Invoice</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Status Header Badge */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Proposal Status</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`px-3 py-1 text-xs font-black rounded-full uppercase ${
                        quote.status === 'ACCEPTED'
                          ? 'bg-emerald-500 text-white'
                          : quote.status === 'DECLINED'
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-400 text-slate-950'
                      }`}>
                        {quote.status === 'ACCEPTED' ? '✓ Accepted & Booked' : quote.status === 'DECLINED' ? 'Declined' : 'Active Proposal'}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        Valid through {quote.validUntil}
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <p className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-wider">Total Investment</p>
                    <p className="text-2xl font-black text-slate-950">${liveCalculation.totalAmount.toFixed(2)}</p>
                  </div>
                </div>

                {/* Logistics Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Event Date</p>
                      <p className="text-xs font-bold text-slate-900">{quote.eventDate}</p>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Headcount</p>
                      <p className="text-xs font-bold text-slate-900">{quote.guestCount} Guests ({quote.eventType})</p>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Location</p>
                      <p className="text-xs font-bold text-slate-900 truncate">{quote.eventLocation}</p>
                    </div>
                  </div>
                </div>

                {/* Interactive Multi-Package Tier Selector */}
                {quote.packageOptions && quote.packageOptions.length > 1 && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Package className="w-4 h-4 text-amber-500" />
                          Step 1: Choose Your Catering Package Tier
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {isLocked ? 'Locked package tier for your event:' : 'Select one primary package tier below to customize your quote.'}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                        {quote.packageOptions.length} Tiers Available
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {quote.packageOptions.map((tier, idx) => {
                        const isSelected = tier.id === (liveCalculation.activeTier?.id || selectedTierId);
                        const tierTotal = Number(tier.basePricePerPerson || 0) * liveCalculation.guestCount;

                        return (
                          <button
                            key={tier.id}
                            type="button"
                            disabled={isLocked}
                            onClick={() => setSelectedTierId(tier.id)}
                            className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                              isSelected
                                ? 'bg-white border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                                : 'bg-white/80 border-slate-200 hover:border-amber-400'
                            } ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${
                                  isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-amber-400'
                                }`}>
                                  {tier.tierName || `Option ${idx + 1}`}
                                </span>
                                {tier.isRecommended && (
                                  <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                                    ★ Vendor Recommended
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-black text-slate-900">{tier.packageName}</p>
                              {tier.description && (
                                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{tier.description}</p>
                              )}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-baseline justify-between font-mono tabular-nums">
                              <div>
                                <span className="text-sm font-black text-slate-950">${Number(tier.basePricePerPerson || 0).toFixed(2)}</span>
                                <span className="text-[11px] font-sans text-slate-500"> / guest</span>
                              </div>
                              <div className="text-right">
                                <span className="text-xs font-bold text-emerald-700">${tierTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                <span className="block text-[10px] font-sans text-slate-400">for {liveCalculation.guestCount} guests</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Interactive Optional Add-On Upgrades Checklist */}
                {liveCalculation.optionalUpsellExtras.length > 0 && (
                  <div className="p-4 bg-amber-50/50 border border-amber-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-500" />
                          Optional Upgrades & Add-Ons
                        </h4>
                        <p className="text-[11px] text-slate-600">
                          {isLocked
                            ? 'Optional upgrades selected for your event:'
                            : 'Check any optional menu upgrades below to include them in your catering package.'}
                        </p>
                      </div>
                      {selectedUpsellIds.length > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                          {selectedUpsellIds.length} Upgrade{selectedUpsellIds.length === 1 ? '' : 's'} Added
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {liveCalculation.optionalUpsellExtras.map(extra => {
                        const isChecked = selectedUpsellIds.includes(extra.id);
                        const isFlat = extra.calculation_type === 'flat_fee' || (extra.unitLabel || '').toLowerCase().includes('flat');
                        const unitPrice = Number(extra.unit_price ?? extra.pricePerUnit ?? 0);
                        const totalImpact = liveCalculation.computeExtraTotal(extra);

                        return (
                          <label
                            key={extra.id}
                            className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                              isChecked
                                ? 'bg-white border-emerald-500 ring-1 ring-emerald-500/30 shadow-2xs'
                                : 'bg-white/80 border-slate-200 hover:border-amber-300'
                            } ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <input
                                type="checkbox"
                                disabled={isLocked}
                                checked={isChecked}
                                onChange={() => toggleUpsellSelection(extra.id)}
                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-slate-900">{extra.name}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums bg-amber-100 text-amber-900 border border-amber-300">
                                    +${unitPrice.toFixed(2)} {isFlat ? 'flat fee' : '/ guest'}
                                  </span>
                                </div>
                                {extra.description && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">{extra.description}</p>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 font-mono tabular-nums">
                              <p className={`text-xs font-black ${isChecked ? 'text-emerald-700' : 'text-slate-700'}`}>
                                +${totalImpact.toFixed(2)}
                              </p>
                              <p className="text-[10px] font-sans text-slate-400">
                                {isFlat ? 'Flat fee' : `${liveCalculation.guestCount} guests`}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Itemized Line Items Breakdown Table (Shows Base Tier + Included Add-Ons + Chosen Upgrades + Adjusters) */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="bg-slate-900 text-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                    <span>Itemized Breakdown (Invoice Preview)</span>
                    <span>Subtotal</span>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs">
                    {/* Base Package Row */}
                    <div className="p-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                      <div>
                        <p className="font-bold text-slate-900">{liveCalculation.packageDisplayName}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {liveCalculation.guestCount} guests × ${liveCalculation.baseRate.toFixed(2)} / guest
                        </p>
                        {liveCalculation.activeTier?.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{liveCalculation.activeTier.description}</p>
                        )}
                      </div>
                      <span className="font-bold text-slate-900 font-mono tabular-nums">
                        ${liveCalculation.baseTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* Pre-Included Add-Ons */}
                    {liveCalculation.preIncludedExtras.map(extra => {
                      const isFlat = extra.calculation_type === 'flat_fee' || (extra.unitLabel || '').toLowerCase().includes('flat');
                      const unitPrice = Number(extra.unit_price ?? extra.pricePerUnit ?? 0);
                      const lineTot = liveCalculation.computeExtraTotal(extra);
                      return (
                        <div key={extra.id} className="p-3.5 flex items-center justify-between bg-slate-50/50">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-900">Included Add-On: {extra.name}</p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700 font-mono tabular-nums">
                                +${unitPrice.toFixed(2)} {isFlat ? 'flat fee' : '/ guest'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {isFlat ? '1 flat fee' : `${liveCalculation.guestCount} guests × +$${unitPrice.toFixed(2)} / guest`}
                            </p>
                          </div>
                          <span className="font-bold text-slate-900 font-mono tabular-nums">
                            +${lineTot.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Client-Selected Optional Upgrades */}
                    {liveCalculation.chosenUpsellExtras.map(extra => {
                      const isFlat = extra.calculation_type === 'flat_fee' || (extra.unitLabel || '').toLowerCase().includes('flat');
                      const unitPrice = Number(extra.unit_price ?? extra.pricePerUnit ?? 0);
                      const lineTot = liveCalculation.computeExtraTotal(extra);
                      return (
                        <div key={extra.id} className="p-3.5 flex items-center justify-between bg-emerald-50/40">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-emerald-950">Selected Upgrade: {extra.name}</p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 font-mono tabular-nums">
                                +${unitPrice.toFixed(2)} {isFlat ? 'flat fee' : '/ guest'}
                              </span>
                            </div>
                            <p className="text-[11px] text-emerald-800 font-mono tabular-nums">
                              {isFlat ? 'Flat-rate upgrade' : `${liveCalculation.guestCount} guests × +$${unitPrice.toFixed(2)} / guest`}
                            </p>
                          </div>
                          <span className="font-bold text-emerald-700 font-mono tabular-nums">
                            +${lineTot.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Adjusters (Travel, Service Fees, Discounts) */}
                    {liveCalculation.evaluatedAdjusters.map(adj => (
                      <div key={adj.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                        <div>
                          <p className="font-bold text-slate-900">{adj.label}</p>
                          {adj.description && (
                            <p className="text-[11px] text-slate-500">{adj.description}</p>
                          )}
                        </div>
                        <span className={`font-bold font-mono tabular-nums ${adj.amount < 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                          {adj.amount < 0 ? `-$${Math.abs(adj.amount).toFixed(2)}` : `+$${Number(adj.amount).toFixed(2)}`}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Subtotal & Taxes Breakdown */}
                  <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-1.5 text-xs font-medium text-slate-700 font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="font-sans">Package & Upgrades Subtotal</span>
                      <span className="font-bold">${liveCalculation.subtotalAmount.toFixed(2)}</span>
                    </div>
                    {liveCalculation.adjustmentsAmount !== 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans">Fees & Discounts</span>
                        <span className={`font-bold ${liveCalculation.adjustmentsAmount < 0 ? 'text-emerald-600' : 'text-slate-800'}`}>
                          {liveCalculation.adjustmentsAmount >= 0 ? '+' : ''}${liveCalculation.adjustmentsAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="font-sans">
                        Estimated Sales Tax ({liveCalculation.taxRatePct}%)
                        {quote.taxJurisdictionName ? ` - ${quote.taxJurisdictionName}` : ''}
                      </span>
                      <span className="font-bold">${liveCalculation.taxAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-black text-slate-950 pt-2 border-t border-slate-200">
                      <span className="font-sans">Grand Total</span>
                      <span className="text-amber-600 font-extrabold">${liveCalculation.totalAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Deposit Terms */}
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs space-y-1">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    Deposit & Payment Terms
                  </p>
                  <p className="text-slate-700">
                    {quote.paymentTermsNotes || '50% deposit required upon quote acceptance to lock calendar date.'}
                  </p>
                  <p className="text-slate-900 font-bold pt-1 font-mono tabular-nums">
                    50% Deposit Due Upon Acceptance: ${liveCalculation.depositDueAmount.toFixed(2)}
                  </p>
                </div>

                {/* Decline Reason Form Modal state */}
                {showDeclineForm && (
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-3">
                    <h4 className="text-xs font-bold text-rose-900 uppercase">Reason for Declining Proposal</h4>
                    <select
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
                    >
                      <option value="Price higher than budget">Price higher than budget</option>
                      <option value="Event date or time changed">Event date or time changed</option>
                      <option value="Selected another catering vendor">Selected another catering vendor</option>
                      <option value="Event cancelled">Event cancelled</option>
                      <option value="Other">Other</option>
                    </select>

                    <textarea
                      rows={2}
                      placeholder="Optional feedback for vendor..."
                      value={customDeclineNotes}
                      onChange={(e) => setCustomDeclineNotes(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setShowDeclineForm(false)}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleDeclineQuote}
                        disabled={processingAction}
                        className="px-4 py-1.5 bg-rose-600 text-white font-bold text-xs rounded-xl hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm Decline
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Action Footer */}
          {quote && quote.status !== 'ACCEPTED' && quote.status !== 'DECLINED' && !showDeclineForm && (
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                onClick={() => setShowDeclineForm(true)}
                className="px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
              >
                Decline Proposal
              </button>

              <button
                disabled={processingAction}
                onClick={handleAcceptQuote}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {processingAction
                    ? 'Accepting...'
                    : `Accept Quote & Lock Booking ($${liveCalculation ? liveCalculation.totalAmount.toFixed(2) : quote.totalAmount.toFixed(2)})`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {generatedInvoice && (
        <CateringInvoiceModal
          invoice={generatedInvoice}
          isOpen={showInvoiceModal}
          onClose={() => setShowInvoiceModal(false)}
          viewerRole="CLIENT"
        />
      )}
    </>
  );
}

