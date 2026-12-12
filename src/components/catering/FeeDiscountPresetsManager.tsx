import React, { useState, useEffect } from 'react';
import { 
  Plus, Edit3, Trash2, Save, MapPin, DollarSign, Percent, Navigation, 
  Users, CheckCircle2, AlertCircle, RefreshCw, X, Shield, Sparkles, 
  HelpCircle, Check, ArrowRight, Truck, Info, Settings2
} from 'lucide-react';
import { FeeDiscountPreset, TruckHomeBaseConfig, AdjusterCategory, AdjusterCalculationType } from '../../types';
import { cateringService, DEFAULT_TRUCK_HOME_BASE } from '../../services/cateringService';

interface FeeDiscountPresetsManagerProps {
  truckId: string;
  onPresetsChanged?: () => void;
}

export function FeeDiscountPresetsManager({ truckId, onPresetsChanged }: FeeDiscountPresetsManagerProps) {
  const [presets, setPresets] = useState<FeeDiscountPreset[]>([]);
  const [homeBase, setHomeBase] = useState<TruckHomeBaseConfig>(DEFAULT_TRUCK_HOME_BASE);
  const [loading, setLoading] = useState(true);
  const [savingBase, setSavingBase] = useState(false);
  const [baseSaveSuccess, setBaseSaveSuccess] = useState(false);
  
  // Category Filter
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'ALL' | AdjusterCategory>('ALL');

  // Modal State for Preset Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<FeeDiscountPreset | null>(null);
  
  // Form State
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<AdjusterCategory>('surcharge');
  const [formType, setFormType] = useState<'DISCOUNT' | 'SURCHARGE' | 'TRAVEL_FEE' | 'SERVICE_FEE'>('SURCHARGE');
  const [formCalculationType, setFormCalculationType] = useState<AdjusterCalculationType>('flat');
  const [formRate, setFormRate] = useState<string | number>(25);
  const [formDescription, setFormDescription] = useState('');
  const [formFreeRadius, setFormFreeRadius] = useState<number>(15);
  const [formIsRoundTrip, setFormIsRoundTrip] = useState<boolean>(true);
  const [formMinAmount, setFormMinAmount] = useState<number>(0);
  const [formIsDefault, setFormIsDefault] = useState<boolean>(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete Confirmation State
  const [presetToDeleteId, setPresetToDeleteId] = useState<string | null>(null);

  // Simulation Sandbox State
  const [simSubtotal, setSimSubtotal] = useState(1500);
  const [simGuestCount, setSimGuestCount] = useState(75);
  const [simDistanceMiles, setSimDistanceMiles] = useState(25);

  const loadData = async () => {
    setLoading(true);
    try {
      const [fetchedBase, fetchedPresets] = await Promise.all([
        cateringService.getTruckHomeBase(truckId),
        cateringService.getFeeDiscountPresets(truckId)
      ]);
      setHomeBase(fetchedBase);
      setPresets(fetchedPresets);
    } catch (err) {
      console.error('Failed to load presets or home base:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (truckId) {
      loadData();
    }
  }, [truckId]);

  const handleSaveHomeBase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBase(true);
    try {
      await cateringService.updateTruckHomeBase(truckId, homeBase);
      setBaseSaveSuccess(true);
      setTimeout(() => setBaseSaveSuccess(false), 3000);
      onPresetsChanged?.();
    } catch (err) {
      console.error('Failed to save home base:', err);
    } finally {
      setSavingBase(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingPreset(null);
    setFormName('');
    setFormCategory('surcharge');
    setFormType('SURCHARGE');
    setFormCalculationType('flat');
    setFormRate(50);
    setFormDescription('');
    setFormFreeRadius(15);
    setFormIsRoundTrip(true);
    setFormMinAmount(0);
    setFormIsDefault(false);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (preset: FeeDiscountPreset) => {
    setEditingPreset(preset);
    setFormName(preset.name);
    setFormCategory(preset.category);
    setFormType(preset.type);
    setFormCalculationType(preset.calculationType);
    setFormRate(preset.rate);
    setFormDescription(preset.description || '');
    setFormFreeRadius(preset.freeRadiusMiles ?? 15);
    setFormIsRoundTrip(preset.isRoundTrip ?? true);
    setFormMinAmount(preset.minAmount ?? 0);
    setFormIsDefault(preset.isDefaultSelected ?? false);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Preset name is required');
      return;
    }

    const rateNum = typeof formRate === 'string' ? parseFloat(formRate) || 0 : formRate;
    if (rateNum < 0 && formType !== 'DISCOUNT') {
      setFormError('Rate must be positive (discounts are automatically formatted as deductions)');
      return;
    }

    setSavingPreset(true);
    setFormError('');

    try {
      const payload: Omit<FeeDiscountPreset, 'id'> & { id?: string } = {
        id: editingPreset?.id,
        truckId,
        name: formName.trim(),
        category: formCategory,
        type: formType,
        calculationType: formCalculationType,
        rate: Math.abs(rateNum),
        description: formDescription.trim(),
        freeRadiusMiles: formCalculationType === 'per_mile' ? formFreeRadius : undefined,
        isRoundTrip: formCalculationType === 'per_mile' ? formIsRoundTrip : undefined,
        minAmount: formMinAmount > 0 ? formMinAmount : undefined,
        isDefaultSelected: formIsDefault,
      };

      const saved = await cateringService.saveFeeDiscountPreset(payload);
      setPresets(prev => [saved, ...prev.filter(p => p.id !== saved.id)]);
      setIsModalOpen(false);
      onPresetsChanged?.();
    } catch (err: any) {
      console.error('Failed to save preset:', err);
      setFormError(err.message || 'Failed to save preset');
    } finally {
      setSavingPreset(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!presetToDeleteId) return;
    const targetId = presetToDeleteId;
    setPresetToDeleteId(null);
    try {
      await cateringService.deleteFeeDiscountPreset(targetId, truckId);
      setPresets(prev => prev.filter(p => p.id !== targetId));
      onPresetsChanged?.();
    } catch (err) {
      console.error('Failed to delete preset:', err);
    }
  };

  // Helper to compute live preview in form
  const getSimulatedAmount = () => {
    const rateNum = typeof formRate === 'string' ? parseFloat(formRate) || 0 : formRate;
    if (formCalculationType === 'flat') {
      return formType === 'DISCOUNT' ? -Math.abs(rateNum) : Math.abs(rateNum);
    }
    if (formCalculationType === 'percentage') {
      const val = Math.round(simSubtotal * (rateNum / 100) * 100) / 100;
      return formType === 'DISCOUNT' ? -val : val;
    }
    if (formCalculationType === 'per_guest') {
      const val = Math.round(simGuestCount * rateNum * 100) / 100;
      return formType === 'DISCOUNT' ? -val : val;
    }
    if (formCalculationType === 'per_mile') {
      const totalMiles = formIsRoundTrip ? simDistanceMiles * 2 : simDistanceMiles;
      const billable = Math.max(0, totalMiles - formFreeRadius);
      let val = Math.round(billable * rateNum * 100) / 100;
      if (formMinAmount > 0 && val > 0 && val < formMinAmount) {
        val = formMinAmount;
      }
      return val;
    }
    return rateNum;
  };

  const filteredPresets = presets.filter(p => {
    if (activeCategoryFilter === 'ALL') return true;
    return p.category === activeCategoryFilter;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-lg border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black tracking-tight flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-amber-500" />
              <span>Travel Fees, Surcharges & Discount Presets</span>
            </h3>
            <span className="px-2.5 py-0.5 text-[10px] bg-amber-500 text-slate-950 font-black rounded-full uppercase tracking-wide">
              Pricing Automation
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Configure your truck's commissary base location and reusable adjusters for one-click insertion in the Rapid Quote Compiler.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>+ Create Adjuster Preset</span>
        </button>
      </div>

      {/* Grid: Left Column Home Base Address / Right Column Preset Library */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Home Base Address Configuration (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900">Commissary & Home Base</h4>
                <p className="text-[10px] text-slate-500">Origin point for travel mileage calculations</p>
              </div>
            </div>
            {baseSaveSuccess && (
              <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 animate-fadeIn">
                <Check className="w-3.5 h-3.5" /> Saved!
              </span>
            )}
          </div>

          <form onSubmit={handleSaveHomeBase} className="space-y-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Depot / Commissary Street Address
              </label>
              <input
                type="text"
                required
                value={homeBase.address}
                onChange={(e) => setHomeBase({ ...homeBase, address: e.target.value })}
                placeholder="e.g. 5420 Ballard Ave NW"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1">
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  City
                </label>
                <input
                  type="text"
                  required
                  value={homeBase.city}
                  onChange={(e) => setHomeBase({ ...homeBase, city: e.target.value })}
                  placeholder="Seattle"
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  State
                </label>
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={homeBase.state}
                  onChange={(e) => setHomeBase({ ...homeBase, state: e.target.value.toUpperCase() })}
                  placeholder="WA"
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-center focus:bg-white focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Zip Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={homeBase.zip}
                  onChange={(e) => setHomeBase({ ...homeBase, zip: e.target.value })}
                  placeholder="98107"
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-center focus:bg-white focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="p-3 bg-sky-50/70 border border-sky-100 rounded-xl space-y-2.5">
              <p className="text-[10px] font-black uppercase text-sky-900 tracking-wider flex items-center gap-1.5">
                <Navigation className="w-3 h-3 text-sky-600" />
                <span>Default Mileage Parameters</span>
              </p>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-slate-600 uppercase mb-0.5">
                    Rate ($/mile)
                  </label>
                  <div className="relative">
                    <DollarSign className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      value={homeBase.defaultTravelRatePerMile}
                      onChange={(e) => setHomeBase({ ...homeBase, defaultTravelRatePerMile: parseFloat(e.target.value) || 0 })}
                      className="w-full pl-6 pr-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-slate-600 uppercase mb-0.5">
                    Free Radius (mi)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={homeBase.defaultFreeRadiusMiles}
                    onChange={(e) => setHomeBase({ ...homeBase, defaultFreeRadiusMiles: parseFloat(e.target.value) || 0 })}
                    className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 text-center"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={homeBase.defaultIsRoundTrip}
                  onChange={(e) => setHomeBase({ ...homeBase, defaultIsRoundTrip: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 w-3.5 h-3.5"
                />
                <span className="text-[11px] font-medium text-slate-700">
                  Bill Round-Trip (2x one-way miles)
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingBase}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingBase ? 'Saving Home Base...' : 'Save Base Address Settings'}</span>
            </button>
          </form>
        </div>

        {/* Right Column: Adjuster Presets Library Table (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
          
          {/* Header & Filter Controls */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <span>Preset Adjusters Library</span>
                <span className="text-xs text-slate-400 font-normal">({presets.length} configured)</span>
              </h4>
              <p className="text-[10px] text-slate-500">Reusable surcharges, travel fees and loyalty discounts</p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-2xs font-bold overflow-x-auto">
              <button
                onClick={() => setActiveCategoryFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeCategoryFilter === 'ALL' ? 'bg-white text-slate-950 font-black shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({presets.length})
              </button>
              <button
                onClick={() => setActiveCategoryFilter('travel')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeCategoryFilter === 'travel' ? 'bg-sky-600 text-white font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Travel
              </button>
              <button
                onClick={() => setActiveCategoryFilter('surcharge')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeCategoryFilter === 'surcharge' ? 'bg-amber-500 text-slate-950 font-black shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Surcharges
              </button>
              <button
                onClick={() => setActiveCategoryFilter('discount')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeCategoryFilter === 'discount' ? 'bg-emerald-600 text-white font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Discounts
              </button>
              <button
                onClick={() => setActiveCategoryFilter('service')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeCategoryFilter === 'service' ? 'bg-purple-600 text-white font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Service
              </button>
            </div>
          </div>

          {/* Presets List */}
          {loading ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-500" />
              <p className="text-xs">Loading adjuster presets...</p>
            </div>
          ) : filteredPresets.length === 0 ? (
            <div className="py-10 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-3">
              <AlertCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-600">No presets match the selected category</p>
              <button
                onClick={handleOpenCreateModal}
                className="px-3 py-1.5 bg-slate-900 text-white font-bold text-2xs rounded-lg hover:bg-slate-800"
              >
                + Create Adjuster
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredPresets.map(preset => {
                const isTravel = preset.category === 'travel' || preset.calculationType === 'per_mile';
                const isDiscount = preset.type === 'DISCOUNT';
                const isSurcharge = preset.category === 'surcharge' || preset.type === 'SURCHARGE';

                return (
                  <div key={preset.id} className="py-3.5 flex items-start justify-between gap-3 group hover:bg-slate-50/70 p-2 rounded-xl transition-colors">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          isDiscount
                            ? 'bg-emerald-100 text-emerald-900'
                            : isTravel
                            ? 'bg-sky-100 text-sky-900'
                            : isSurcharge
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-purple-100 text-purple-900'
                        }`}>
                          {preset.category.toUpperCase()}
                        </span>

                        <h5 className="font-bold text-xs text-slate-900 truncate">
                          {preset.name}
                        </h5>

                        {preset.isDefaultSelected && (
                          <span className="text-[10px] bg-slate-900 text-amber-400 font-bold px-1.5 py-0.2 rounded">
                            Default Applied
                          </span>
                        )}
                      </div>

                      {preset.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {preset.description}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] text-slate-600 font-medium">
                        <span className="font-black text-slate-900 font-mono tabular-nums">
                          {preset.calculationType === 'flat' && `${isDiscount ? '-' : '+'}$${preset.rate.toFixed(2)} (Flat)`}
                          {preset.calculationType === 'percentage' && `${isDiscount ? '-' : '+'}${preset.rate}% of Subtotal`}
                          {preset.calculationType === 'per_guest' && `${isDiscount ? '-' : '+'}$${preset.rate.toFixed(2)} / Guest`}
                          {preset.calculationType === 'per_mile' && `$${preset.rate.toFixed(2)} / Mile (${preset.isRoundTrip ? 'Round-trip' : 'One-way'}, ${preset.freeRadiusMiles || 0}mi free)`}
                        </span>

                        {preset.minAmount && preset.minAmount > 0 && (
                          <span className="text-slate-400 text-2xs">
                            • Min: ${preset.minAmount}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 pt-1">
                      <button
                        onClick={() => handleOpenEditModal(preset)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-white rounded-lg transition-colors border border-transparent hover:border-slate-200"
                        title="Edit preset"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setPresetToDeleteId(preset.id)}
                        className="p-1.5 text-slate-300 hover:text-rose-600 hover:bg-white rounded-lg transition-colors border border-transparent hover:border-slate-200"
                        title="Delete preset"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Preset Modal: Create / Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl my-6 overflow-hidden">
            {/* Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-bold">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base leading-tight">
                    {editingPreset ? 'Edit Adjuster Preset' : 'Create New Adjuster Preset'}
                  </h3>
                  <p className="text-2xs text-slate-300">
                    Define reusable calculation formulas for your rapid quotes
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Content */}
            <form onSubmit={handleSavePreset} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-2xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Name & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                    Preset Label / Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Holiday Weekend Surcharge"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => {
                      const cat = e.target.value as AdjusterCategory;
                      setFormCategory(cat);
                      if (cat === 'discount') setFormType('DISCOUNT');
                      else if (cat === 'travel') {
                        setFormType('TRAVEL_FEE');
                        setFormCalculationType('per_mile');
                      }
                      else if (cat === 'service') setFormType('SERVICE_FEE');
                      else setFormType('SURCHARGE');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white"
                  >
                    <option value="surcharge">Surcharge (+)</option>
                    <option value="travel">Travel Fee (+)</option>
                    <option value="discount">Discount / Deduction (-)</option>
                    <option value="service">Service & Supply (+)</option>
                  </select>
                </div>
              </div>

              {/* Calculation Formula Model */}
              <div>
                <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1.5">
                  Pricing Calculation Model
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormCalculationType('flat')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formCalculationType === 'flat'
                        ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-xs font-black">Flat Amount</p>
                    <p className="text-[10px] text-slate-500">Fixed $ fee/credit</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormCalculationType('percentage')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formCalculationType === 'percentage'
                        ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-xs font-black">% Subtotal</p>
                    <p className="text-[10px] text-slate-500">Based on food subtotal</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormCalculationType('per_guest')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formCalculationType === 'per_guest'
                        ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-xs font-black">Per Guest</p>
                    <p className="text-[10px] text-slate-500">Multiply by headcount</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormCalculationType('per_mile')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formCalculationType === 'per_mile'
                        ? 'bg-amber-50 border-amber-500 text-amber-950 font-bold shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-xs font-black">Per Mile</p>
                    <p className="text-[10px] text-slate-500">Origin to event distance</p>
                  </button>
                </div>
              </div>

              {/* Rate & Specific Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                    {formCalculationType === 'flat' && 'Flat Amount ($)'}
                    {formCalculationType === 'percentage' && 'Percentage Rate (%)'}
                    {formCalculationType === 'per_guest' && 'Rate / Guest ($)'}
                    {formCalculationType === 'per_mile' && 'Rate / Mile ($)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formRate !== undefined ? String(formRate) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d*\.?\d*$/.test(val)) {
                        setFormRate(val);
                      }
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                  />
                </div>

                {formCalculationType === 'per_mile' && (
                  <>
                    <div>
                      <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                        Free Radius (Miles)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formFreeRadius}
                        onChange={(e) => setFormFreeRadius(parseFloat(e.target.value) || 0)}
                        placeholder="15"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                        Trip Distance Mode
                      </label>
                      <select
                        value={formIsRoundTrip ? 'round' : 'oneway'}
                        onChange={(e) => setFormIsRoundTrip(e.target.value === 'round')}
                        className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                      >
                        <option value="round">Round-Trip (2x)</option>
                        <option value="oneway">One-Way</option>
                      </select>
                    </div>
                  </>
                )}

                {formCalculationType !== 'per_mile' && (
                  <div className="sm:col-span-2 flex items-center pt-5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formIsDefault}
                        onChange={(e) => setFormIsDefault(e.target.checked)}
                        className="rounded text-amber-500 focus:ring-amber-400 w-4 h-4"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Auto-select by default on new rapid quotes
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Description */}
              <div>
                <label className="block text-2xs font-extrabold uppercase text-slate-700 mb-1">
                  Itemized Invoice / Quote Description
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Explain the fee or discount for the client proposal breakdown..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white"
                />
              </div>

              {/* Live Formula Simulation Preview Box */}
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-2xs font-black uppercase text-amber-950 tracking-wide flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-amber-600" />
                    <span>Live Formula Simulation</span>
                  </p>
                  <p className="text-xs font-black text-slate-900 font-mono tabular-nums">
                    Computed Output: <span className={getSimulatedAmount() < 0 ? 'text-emerald-700' : 'text-amber-950'}>
                      {getSimulatedAmount() < 0 ? `-$${Math.abs(getSimulatedAmount()).toFixed(2)}` : `+$${getSimulatedAmount().toFixed(2)}`}
                    </span>
                  </p>
                </div>
                <p className="text-[10px] text-amber-900/80">
                  Sample test criteria: ${simSubtotal} subtotal, {simGuestCount} guests, {simDistanceMiles} miles distance.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPreset}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingPreset ? 'Saving Preset...' : 'Save Adjuster Preset'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {presetToDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-600 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900">Delete Adjuster Preset?</h4>
                <p className="text-2xs text-slate-500">This preset will no longer appear in the quote compiler library.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setPresetToDeleteId(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
