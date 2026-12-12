import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Tag,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  Building2,
  MapPin,
  Sparkles,
  X,
  Lock,
  ExternalLink
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, useAuth } from '../../firebase';
import { Location, SponsoredPerk } from '../../types';
import { locationService } from '../../services/locationService';

export interface SponsoredPerksManagerProps {
  mode?: 'standalone' | 'embedded';
  // Standalone props
  initialLocationId?: string;
  locations?: Location[];
  onSaved?: (updatedLocation: Location) => void;
  onOpenInDirectory?: (locationId: string) => void;
  // Embedded props (used inside UnifiedLocationManager Tab 5)
  embeddedPerks?: SponsoredPerk[];
  onEmbeddedPerksChange?: (perks: SponsoredPerk[]) => void;
  embeddedComplianceNotes?: string;
  onEmbeddedComplianceNotesChange?: (notes: string) => void;
  canModify?: boolean;
  onSaveEmbedded?: () => void;
  isSavingEmbedded?: boolean;
}

export function compileSponsoredPerksSummary(
  perks: SponsoredPerk[],
  fallbackTerms: string = ''
): string {
  const activeSummary = (perks || [])
    .filter((p) => p.isActive)
    .map((p) => {
      const discountDesc =
        p.discountType === 'percentage'
          ? `${p.discountValue ?? 10}% off`
          : p.discountType === 'flat'
          ? `$${p.discountValue ?? 5} off`
          : 'Special Perk';
      return `${p.campaignName} (${discountDesc}): ${p.redemptionTerms}`;
    })
    .join(' | ');
  return activeSummary || fallbackTerms.trim();
}

export function normalizeLocationPerks(loc: Location): SponsoredPerk[] {
  if (Array.isArray(loc.sponsoredPerks) && loc.sponsoredPerks.length > 0) {
    return loc.sponsoredPerks;
  }
  if (
    loc.amenities?.sponsoredPerks &&
    Array.isArray(loc.amenities.sponsoredPerks) &&
    loc.amenities.sponsoredPerks.length > 0
  ) {
    return loc.amenities.sponsoredPerks;
  }
  const legacyTerms = loc.sponsoredDiscountTerms || loc.amenities?.sponsoredDiscountTerms;
  if (legacyTerms) {
    return [
      {
        id: `perk_imported_${loc.id}`,
        campaignName: 'Campus Employee Lunch Perk',
        discountType: 'percentage',
        discountValue: 10,
        redemptionTerms: legacyTerms,
        isActive: true,
        createdAt: new Date().toISOString()
      }
    ];
  }
  return [];
}

export function SponsoredPerksManager({
  mode = 'standalone',
  initialLocationId,
  locations: externalLocations,
  onSaved,
  onOpenInDirectory,
  embeddedPerks,
  onEmbeddedPerksChange,
  embeddedComplianceNotes,
  onEmbeddedComplianceNotesChange,
  canModify: externalCanModify,
  onSaveEmbedded,
  isSavingEmbedded = false
}: SponsoredPerksManagerProps) {
  const { currentUser, isSuperAdmin } = useAuth();

  // Standalone state
  const [locations, setLocations] = useState<Location[]>(externalLocations || []);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || '');
  const [localPerks, setLocalPerks] = useState<SponsoredPerk[]>([]);
  const [localComplianceNotes, setLocalComplianceNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(mode === 'standalone' && !externalLocations?.length);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotify = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Load locations in standalone mode
  const loadLocations = useCallback(async () => {
    if (mode !== 'standalone') return;
    setLoading(true);
    try {
      const allLocs = await locationService.getAllLocations();
      const authorized = isSuperAdmin
        ? allLocs.filter((l) => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')
        : allLocs.filter((l) => {
            const isGhostLoc = Boolean(l.isGhost || l.managerUserId === 'GHOST_UNCLAIMED');
            if (isGhostLoc) return false;
            return (
              l.managerUserId === currentUser?.uid ||
              l.primaryManagerUid === currentUser?.uid ||
              l.assignedAdminUid === currentUser?.uid ||
              (Array.isArray(l.coManagerUserIds) && l.coManagerUserIds.includes(currentUser?.uid || ''))
            );
          });

      const finalPool = authorized.length > 0 ? authorized : allLocs;
      setLocations(finalPool);

      if (finalPool.length > 0) {
        const target =
          (initialLocationId && finalPool.find((l) => l.id === initialLocationId)) ||
          (selectedLocationId && finalPool.find((l) => l.id === selectedLocationId)) ||
          finalPool[0];
        setSelectedLocationId(target.id);
        setLocalPerks(normalizeLocationPerks(target));
        setLocalComplianceNotes(target.complianceNotes || '');
      }
    } catch (err: any) {
      console.error('[SponsoredPerksManager] Failed to load locations:', err);
      showNotify('error', `Failed to load locations: ${err.message || 'Database error'}`);
    } finally {
      setLoading(false);
    }
  }, [mode, isSuperAdmin, currentUser, initialLocationId, selectedLocationId]);

  useEffect(() => {
    if (mode === 'standalone') {
      loadLocations();
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'standalone' && initialLocationId && locations.some((l) => l.id === initialLocationId)) {
      const target = locations.find((l) => l.id === initialLocationId)!;
      setSelectedLocationId(target.id);
      setLocalPerks(normalizeLocationPerks(target));
      setLocalComplianceNotes(target.complianceNotes || '');
    }
  }, [initialLocationId, mode, locations]);

  const activeLocation = useMemo(() => {
    if (mode !== 'standalone') return null;
    return locations.find((l) => l.id === selectedLocationId) || locations[0] || null;
  }, [mode, locations, selectedLocationId]);

  const canModify = useMemo(() => {
    if (mode === 'embedded') {
      return externalCanModify !== undefined ? externalCanModify : true;
    }
    if (isSuperAdmin) return true;
    if (!currentUser?.uid || !activeLocation) return false;
    return (
      activeLocation.managerUserId === currentUser.uid ||
      activeLocation.primaryManagerUid === currentUser.uid ||
      activeLocation.assignedAdminUid === currentUser.uid ||
      (Array.isArray(activeLocation.coManagerUserIds) &&
        activeLocation.coManagerUserIds.includes(currentUser.uid))
    );
  }, [mode, externalCanModify, isSuperAdmin, currentUser, activeLocation]);

  // Unified perks getter & setter across standalone and embedded modes
  const activePerks = mode === 'embedded' ? embeddedPerks || [] : localPerks;
  const setActivePerks = (updater: SponsoredPerk[] | ((prev: SponsoredPerk[]) => SponsoredPerk[])) => {
    const next = typeof updater === 'function' ? updater(activePerks) : updater;
    if (mode === 'embedded' && onEmbeddedPerksChange) {
      onEmbeddedPerksChange(next);
    } else {
      setLocalPerks(next);
    }
  };

  const activeCompliance = mode === 'embedded' ? embeddedComplianceNotes ?? '' : localComplianceNotes;
  const setActiveCompliance = (val: string) => {
    if (mode === 'embedded' && onEmbeddedComplianceNotesChange) {
      onEmbeddedComplianceNotesChange(val);
    } else {
      setLocalComplianceNotes(val);
    }
  };

  // Regional Perks KPI Metrics (Standalone Mode)
  const regionalMetrics = useMemo(() => {
    let totalCampaigns = 0;
    let activeCampaigns = 0;
    let hubsWithActivePerks = 0;

    locations.forEach((loc) => {
      const pList = loc.id === selectedLocationId ? localPerks : normalizeLocationPerks(loc);
      totalCampaigns += pList.length;
      const activeCount = pList.filter((p) => p.isActive).length;
      activeCampaigns += activeCount;
      if (activeCount > 0) hubsWithActivePerks += 1;
    });

    return {
      totalCampaigns,
      activeCampaigns,
      hubsWithActivePerks,
      totalHubs: locations.length
    };
  }, [locations, selectedLocationId, localPerks]);

  const handleSelectHub = (loc: Location) => {
    setSelectedLocationId(loc.id);
    setLocalPerks(normalizeLocationPerks(loc));
    setLocalComplianceNotes(loc.complianceNotes || '');
  };

  const handleAddPerk = () => {
    if (!canModify) return;
    const newPerk: SponsoredPerk = {
      id: `perk_${Date.now()}`,
      campaignName: 'Tech Campus Lunch Discount',
      discountType: 'percentage',
      discountValue: 10,
      redemptionTerms: 'Show verified corporate employee badge or building FOB at payment register.',
      isActive: true,
      createdAt: new Date().toISOString()
    };
    setActivePerks((prev) => [...prev, newPerk]);
  };

  const handleTogglePerkActive = (index: number) => {
    if (!canModify) return;
    setActivePerks((prev) =>
      prev.map((p, i) => (i === index ? { ...p, isActive: !p.isActive } : p))
    );
  };

  const handleDeletePerk = (index: number) => {
    if (!canModify) return;
    setActivePerks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdatePerkField = <K extends keyof SponsoredPerk>(
    index: number,
    field: K,
    value: SponsoredPerk[K]
  ) => {
    if (!canModify) return;
    setActivePerks((prev) =>
      prev.map((p, i) => (i === index ? { ...p, [field]: value } : p))
    );
  };

  // Save directly to Firestore in standalone mode
  const handleSaveStandalonePerks = async () => {
    if (!activeLocation || !canModify) return;
    setIsSaving(true);
    try {
      const compiledSummary = compileSponsoredPerksSummary(
        localPerks,
        activeLocation.sponsoredDiscountTerms || ''
      );

      const updatedAmenities = {
        ...(activeLocation.amenities || {}),
        sponsoredPerks: localPerks,
        sponsoredDiscountTerms: compiledSummary
      };

      const payload: Partial<Location> = {
        sponsoredPerks: localPerks,
        sponsoredDiscountTerms: compiledSummary,
        complianceNotes: localComplianceNotes.trim(),
        amenities: updatedAmenities
      };

      const locRef = doc(db, 'locations', activeLocation.id);
      await setDoc(
        locRef,
        {
          ...payload,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      await locationService.updateLocation(activeLocation.id, payload);

      const updatedLoc: Location = {
        ...activeLocation,
        ...payload
      };

      setLocations((prev) => prev.map((l) => (l.id === updatedLoc.id ? updatedLoc : l)));
      showNotify(
        'success',
        `Saved ${localPerks.filter((p) => p.isActive).length} active Sponsored Perk campaign(s) for "${activeLocation.name}".`
      );
      if (onSaved) onSaved(updatedLoc);
    } catch (err: any) {
      console.error('[SponsoredPerksManager] Save error:', err);
      showNotify('error', `Failed to save Sponsored Perks: ${err.message || 'Firestore write failed'}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback Toast Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STANDALONE HEADER + HUB SELECTOR + KPI STRIP */}
      {mode === 'standalone' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-bold mb-1">
                <Tag className="w-3.5 h-3.5" />
                <span>Tenant & Employee Promotional Perks</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                Sponsored Perks & Coupons Console
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                Create and manage building-sponsored lunch discounts, employee badge perks, and tenant coupon bundles for each managed property hub.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activeLocation && onOpenInDirectory && (
                <button
                  type="button"
                  onClick={() => onOpenInDirectory(activeLocation.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl text-xs font-bold transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Open in Locations Console</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveStandalonePerks}
                disabled={isSaving || !canModify || !activeLocation}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-extrabold transition-all shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isSaving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Saving Perks...' : 'Save Perks to Cloud'}</span>
              </button>
            </div>
          </div>

          {/* 3-Column Promotional KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">
                  Active Perk Campaigns
                </span>
                <div className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                  {regionalMetrics.activeCampaigns}{' '}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    of {regionalMetrics.totalCampaigns} total
                  </span>
                </div>
              </div>
              <Tag className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">
                  Participating Property Hubs
                </span>
                <div className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                  {regionalMetrics.hubsWithActivePerks}{' '}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    / {regionalMetrics.totalHubs} hubs
                  </span>
                </div>
              </div>
              <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">
                  Selected Property Perks
                </span>
                <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  {activePerks.filter((p) => p.isActive).length}{' '}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    active on {activeLocation?.name || 'Hub'}
                  </span>
                </div>
              </div>
              <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
            </div>
          </div>

          {/* Hub Selector Strip */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Select Property Hub to Configure Perks</span>
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {locations.length} Managed Hubs
              </span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                <span>Loading property hubs...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {locations.map((loc) => {
                  const isSelected = loc.id === selectedLocationId;
                  const locPerks =
                    loc.id === selectedLocationId ? localPerks : normalizeLocationPerks(loc);
                  const activeCount = locPerks.filter((p) => p.isActive).length;

                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleSelectHub(loc)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-300 dark:ring-indigo-800'
                          : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-[11px] font-medium truncate ${
                            isSelected ? 'text-indigo-200' : 'text-slate-400'
                          }`}
                        >
                          {loc.city || 'Bellevue'} · {loc.zone || 'Hub'}
                        </span>
                        <span
                          className={`text-[11px] font-mono tabular-nums font-bold ${
                            isSelected
                              ? 'text-emerald-300'
                              : activeCount > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {activeCount} {activeCount === 1 ? 'perk' : 'perks'}
                        </span>
                      </div>
                      <div className="font-extrabold text-sm truncate" title={loc.name}>
                        {loc.name}
                      </div>
                      <div
                        className={`text-[11px] mt-1 truncate ${
                          isSelected ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {loc.address.split(',')[0]}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* PERK CAMPAIGNS EDITOR WORKSPACE */}
      <section
        className={
          mode === 'standalone'
            ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6'
            : 'space-y-6'
        }
      >
        {/* Header Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 dark:bg-slate-950 text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-bold">
              <Tag className="w-3.5 h-3.5" />
              <span>
                {mode === 'standalone' && activeLocation
                  ? `${activeLocation.name} · Promotional Perks`
                  : 'Sponsored Perks & Employee Coupons'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
              Sponsored Perks & Coupon Campaigns
            </h3>
            <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
              Manage custom sponsor-paid coupon packages, promotional codes, and corporate employee badge discount bundles displayed on public hub schedules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canModify ? (
              <button
                type="button"
                onClick={handleAddPerk}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Add Perk Campaign</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Read-Only Access</span>
              </span>
            )}
          </div>
        </div>

        {/* Campaign Cards */}
        <div className="space-y-4">
          {activePerks.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
              <Tag className="h-8 w-8 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No Promotional Campaigns Defined
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Add custom discounts, employee badge perks, or tenant lunch specials to boost foot traffic for visiting food trucks.
              </p>
              {canModify && (
                <button
                  type="button"
                  onClick={handleAddPerk}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
                >
                  Create First Perk Campaign
                </button>
              )}
            </div>
          ) : (
            activePerks.map((perk, pIdx) => (
              <div
                key={perk.id || `perk_${pIdx}`}
                className={`p-5 rounded-2xl border transition-all space-y-4 ${
                  perk.isActive
                    ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-mono font-black flex items-center justify-center text-xs tabular-nums">
                      0{pIdx + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {perk.campaignName || 'Untitled Promotional Campaign'}
                      </h4>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span>{perk.isActive ? 'Active Promotion' : 'Paused Campaign'}</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono tabular-nums">
                          {perk.discountType === 'percentage'
                            ? `${perk.discountValue ?? 10}% Off`
                            : perk.discountType === 'flat'
                            ? `$${perk.discountValue ?? 5} Off`
                            : 'Custom Perk'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canModify && (
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleTogglePerkActive(pIdx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          perk.isActive
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200'
                            : 'bg-slate-200 hover:bg-slate-300 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {perk.isActive ? 'Active (Click to Pause)' : 'Paused (Click to Activate)'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePerk(pIdx)}
                        className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors cursor-pointer"
                        title="Delete campaign"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Structured Campaign Input Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-6 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Campaign Name *
                    </label>
                    <input
                      type="text"
                      disabled={!canModify}
                      value={perk.campaignName}
                      onChange={(e) =>
                        handleUpdatePerkField(pIdx, 'campaignName', e.target.value)
                      }
                      placeholder="e.g. Tech Campus Lunch Discount"
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Discount Type
                    </label>
                    <select
                      disabled={!canModify}
                      value={perk.discountType}
                      onChange={(e) =>
                        handleUpdatePerkField(
                          pIdx,
                          'discountType',
                          e.target.value as 'percentage' | 'flat' | 'perk'
                        )
                      }
                      className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="percentage">Percentage Off (%)</option>
                      <option value="flat">Flat Dollar Off ($)</option>
                      <option value="perk">Custom Perk (Free Item/BOGO)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {perk.discountType === 'percentage'
                        ? 'Percentage Value'
                        : perk.discountType === 'flat'
                        ? 'Dollar Amount'
                        : 'Perk Value'}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={perk.discountType === 'percentage' ? 100 : 500}
                        step={perk.discountType === 'percentage' ? 1 : 0.5}
                        disabled={!canModify || perk.discountType === 'perk'}
                        value={perk.discountValue ?? 10}
                        onChange={(e) =>
                          handleUpdatePerkField(
                            pIdx,
                            'discountValue',
                            parseFloat(e.target.value) || 0
                          )
                        }
                        placeholder={perk.discountType === 'perk' ? 'N/A' : '10'}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {perk.discountType === 'percentage'
                          ? '%'
                          : perk.discountType === 'flat'
                          ? 'USD'
                          : 'PERK'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Redemption Terms */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Redemption Terms & Employee Badge Instructions
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canModify}
                    value={perk.redemptionTerms}
                    onChange={(e) =>
                      handleUpdatePerkField(pIdx, 'redemptionTerms', e.target.value)
                    }
                    placeholder="e.g. Show verified corporate employee badge at register before ordering."
                    className="w-full p-3 bg-white dark:bg-slate-900 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Customer Preview Strip */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-mono font-black text-xs tabular-nums whitespace-nowrap">
                      {perk.discountType === 'percentage'
                        ? `${perk.discountValue ?? 10}% OFF`
                        : perk.discountType === 'flat'
                        ? `$${perk.discountValue ?? 5} OFF`
                        : 'FREE PERK'}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {perk.campaignName || 'Campaign'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {perk.redemptionTerms || 'No terms specified'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Public Schedule Preview
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Optional Compliance Notes (when embedded or standalone) */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Site Compliance, Health Permits & Vendor Notes
          </label>
          <textarea
            rows={2}
            disabled={!canModify}
            value={activeCompliance}
            onChange={(e) => setActiveCompliance(e.target.value)}
            placeholder="e.g. Valid King County Health Permit and Bellevue Fire Clearance required."
            className="w-full p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Footer Save Trigger */}
        {mode === 'standalone' ? (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Active campaigns automatically sync to public food truck hub listings.
            </span>
            <button
              type="button"
              onClick={handleSaveStandalonePerks}
              disabled={isSaving || !canModify || !activeLocation}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-extrabold transition-all shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Saving to Cloud...' : 'Save Perks to Cloud'}</span>
            </button>
          </div>
        ) : onSaveEmbedded ? (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Sponsored Perks save atomically with your location configuration.
            </span>
            <button
              type="button"
              onClick={onSaveEmbedded}
              disabled={isSavingEmbedded || !canModify}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-extrabold transition-all shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isSavingEmbedded ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSavingEmbedded ? 'Saving...' : 'Save Perks & Location'}</span>
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default SponsoredPerksManager;
