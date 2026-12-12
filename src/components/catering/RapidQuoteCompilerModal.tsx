import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  X, 
  Package, 
  DollarSign, 
  Plus, 
  Trash2, 
  Calendar, 
  FileText, 
  Send, 
  Share2, 
  Calculator, 
  CheckCircle2, 
  AlertCircle, 
  Percent, 
  ArrowRight, 
  ArrowLeft,
  ShieldAlert, 
  RefreshCw, 
  MapPin, 
  ShieldCheck,
  Check,
  Layers,
  Clock,
  Sparkles,
  Bookmark,
  SlidersHorizontal,
  ExternalLink,
  Truck,
  Navigation,
  Info
} from 'lucide-react';
import { 
  ManualLead, 
  CateringMenuPackage, 
  ManualQuote, 
  QuoteAdjuster, 
  ManualQuoteExtra, 
  ManualQuoteLineItem, 
  TaxJurisdictionResult,
  FeeDiscountPreset,
  TruckHomeBaseConfig,
  QuotePackageOption,
  Truck as TruckType
} from '../../types';
import { cateringService, DEFAULT_TRUCK_HOME_BASE } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { taxService } from '../../services/taxService';
import { auth } from '../../firebase';
import { SavedPackagesCRUDManager } from './SavedPackagesCRUDManager';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { 
  verifyAddressTaxUnified, 
  UnifiedTaxVerificationResult,
  applyTaxResultToFinancials 
} from '../../services/unifiedTaxLookupMiddleware';

interface RapidQuoteCompilerModalProps {
  truckId: string;
  trucks?: TruckType[];
  lead: ManualLead;
  isOpen: boolean;
  onClose: () => void;
  onQuoteGenerated: (quote: ManualQuote) => void;
}

export function RapidQuoteCompilerModal({ truckId, trucks: propTrucks, lead, isOpen, onClose, onQuoteGenerated }: RapidQuoteCompilerModalProps) {
  // Page / Step Navigation: 1 = Menu & Headcount, 2 = Destination Location & 2-Stage Tax Calculation
  const [activeStep, setActiveStep] = useState<1 | 2>(1);
  const [activeTruckId, setActiveTruckId] = useState<string>(lead.truckId || truckId);
  const [availableTrucks, setAvailableTrucks] = useState<TruckType[]>(propTrucks || []);

  // Step 1: Package & Menu State (Single or Multi-Package Tier Options)
  const [packages, setPackages] = useState<CateringMenuPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [packageName, setPackageName] = useState('Standard Catering Package');
  const [basePerHeadRate, setBasePerHeadRate] = useState<string | number>(20.00);
  const [guestCount, setGuestCount] = useState<number>(lead.guestCount || 100);
  const [packageOptions, setPackageOptions] = useState<QuotePackageOption[]>([]);
  const [activeTierId, setActiveTierId] = useState<string>('');
  const [tierPresetToAddId, setTierPresetToAddId] = useState<string>('');

  // Step 2: Destination Service Location & Multi-Column Address State
  const [eventLocation, setEventLocation] = useState(lead.eventLocation || '');
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('WA');
  const [zipCode, setZipCode] = useState('');
  const [plus4Code, setPlus4Code] = useState('');
  const [coordLat, setCoordLat] = useState<number | undefined>(undefined);
  const [coordLng, setCoordLng] = useState<number | undefined>(undefined);
  const [eventDate, setEventDate] = useState(lead.eventDate || '');

  // Extras / Add-ons - Clean slate: Only package add-ons or truck presets
  const [extras, setExtras] = useState<ManualQuoteExtra[]>([]);
  const [truckExtrasPresets, setTruckExtrasPresets] = useState<ManualQuoteExtra[]>([]);
  const [selectedExtraPresetId, setSelectedExtraPresetId] = useState<string>('');

  // Adjusters (Fees & Discounts) with Home Base and Preset Library
  const [adjusters, setAdjusters] = useState<QuoteAdjuster[]>([]);
  const [feeDiscountPresets, setFeeDiscountPresets] = useState<FeeDiscountPreset[]>([]);
  const [homeBaseConfig, setHomeBaseConfig] = useState<TruckHomeBaseConfig>(DEFAULT_TRUCK_HOME_BASE);
  const [selectedFeePresetId, setSelectedFeePresetId] = useState<string>('');
  const [customTravelMilesOverride, setCustomTravelMilesOverride] = useState<number | null>(null);
  const [travelIsRoundTrip, setTravelIsRoundTrip] = useState<boolean>(true);

  // Expiration & Terms
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [paymentTermsNotes, setPaymentTermsNotes] = useState('50% deposit required upon quote acceptance to lock calendar slot.');

  // Sales Tax Resolution & Telemetry State
  const [taxRatePct, setTaxRatePct] = useState<number>(() => {
    return lead.taxRatePct !== undefined ? lead.taxRatePct : 10.4;
  });
  const [taxJurisdiction, setTaxJurisdiction] = useState<TaxJurisdictionResult | null>(() => {
    if (lead.locationCode && lead.taxRatePct !== undefined) {
      return {
        address: lead.eventLocation || '',
        city: lead.addressMeta?.city || '',
        state: lead.addressMeta?.state || 'WA',
        county: lead.addressMeta?.county || lead.jurisdictionName || '',
        taxCode: lead.locationCode,
        stateRatePct: 6.5,
        cityRatePct: 0,
        countyRatePct: 0,
        combinedRatePct: lead.taxRatePct,
        jurisdictionName: lead.jurisdictionName || `Tax Code ${lead.locationCode}`,
        source: 'wa_dor_live',
        resolvedAt: new Date().toISOString(),
      };
    }
    return null;
  });
  const [taxVerificationStatus, setTaxVerificationStatus] = useState<'IDLE' | 'PENDING' | 'VERIFIED' | 'FAILED'>(() => {
    return (lead.locationCode && lead.taxRatePct !== undefined) ? 'VERIFIED' : 'IDLE';
  });
  const [taxErrorMessage, setTaxErrorMessage] = useState<string | null>(null);
  const [lastVerifiedAt, setLastVerifiedAt] = useState<string | null>(() => {
    return (lead.locationCode && lead.taxRatePct !== undefined) ? new Date().toISOString() : null;
  });

  const [showPackageCRUDModal, setShowPackageCRUDModal] = useState(false);

  // New Custom Extra form
  const [newExtraName, setNewExtraName] = useState('');
  const [newExtraPrice, setNewExtraPrice] = useState<string | number>(3.50);
  const [newExtraUnitType, setNewExtraUnitType] = useState<'per person' | 'flat fee'>('per person');
  const [newExtraInclusionMode, setNewExtraInclusionMode] = useState<'OPTIONAL_UPSELL' | 'INCLUDED'>('OPTIONAL_UPSELL');
  const [saveExtraAsTruckPreset, setSaveExtraAsTruckPreset] = useState(false);

  // New Custom Adjuster form
  const [newAdjusterLabel, setNewAdjusterLabel] = useState('');
  const [newAdjusterAmount, setNewAdjusterAmount] = useState<string | number>(100);
  const [newAdjusterType, setNewAdjusterType] = useState<'TRAVEL_FEE' | 'DISCOUNT' | 'SERVICE_FEE' | 'CUSTOM'>('TRAVEL_FEE');
  const [saveFeeAsTruckPreset, setSaveFeeAsTruckPreset] = useState(false);

  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState('');

  // Calculations - Dual-Tier (Fixed-Rate vs. Dynamically Scaling Per-Guest)
  const baseRateNumeric = parseFloat(String(basePerHeadRate)) || 0;
  const basePackageTotal = baseRateNumeric * guestCount;

  const selectedExtrasTotal = extras
    .filter(e => e.selected)
    .reduce((sum, e) => {
      const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
      const unitPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
      if (isFlat) return sum + unitPrice;
      return sum + (unitPrice * guestCount);
    }, 0);

  const subtotalAmount = basePackageTotal + selectedExtrasTotal;
  const adjustmentsAmount = adjusters.reduce((sum, a) => sum + a.amount, 0);
  const financials = applyTaxResultToFinancials(subtotalAmount, adjustmentsAmount, taxRatePct, 50);
  const taxableSubtotal = financials.taxableSubtotal;
  const taxAmount = financials.taxAmount;
  const totalAmount = financials.totalAmount;
  const depositDueAmount = financials.depositDueAmount;

  // Active lookup abort controller & timer
  const lookupAbortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Unified 2-Stage Tax Resolution Engine
   */
  const executeUnifiedTaxLookup = useCallback(async (
    targetAddress: string,
    structuredOverride?: {
      street?: string;
      city?: string;
      state?: string;
      zip?: string;
      plus4?: string;
      lat?: number;
      lng?: number;
    }
  ) => {
    const queryAddress = (targetAddress || '').trim();
    if (!queryAddress && !structuredOverride?.street) {
      setTaxVerificationStatus('IDLE');
      return;
    }

    if (lookupAbortRef.current) {
      lookupAbortRef.current.abort();
    }
    lookupAbortRef.current = new AbortController();

    setTaxVerificationStatus('PENDING');
    setTaxErrorMessage(null);

    try {
      const unifiedRes: UnifiedTaxVerificationResult = await verifyAddressTaxUnified({
        address: queryAddress,
        street: structuredOverride?.street || streetAddress,
        city: structuredOverride?.city || city,
        state: structuredOverride?.state || stateCode,
        zip: structuredOverride?.zip || zipCode,
        plus4: structuredOverride?.plus4 || plus4Code,
        lat: structuredOverride?.lat ?? coordLat,
        lng: structuredOverride?.lng ?? coordLng,
        subtotalAmount: taxableSubtotal,
      });

      if (unifiedRes && unifiedRes.verified) {
        setTaxJurisdiction({
          city: unifiedRes.city,
          state: unifiedRes.state,
          county: unifiedRes.county,
          taxCode: unifiedRes.locationCode,
          stateRatePct: unifiedRes.stateRatePct,
          cityRatePct: unifiedRes.cityRatePct ?? 0,
          countyRatePct: unifiedRes.countyRatePct ?? 0,
          combinedRatePct: unifiedRes.ratePct,
          jurisdictionName: unifiedRes.jurisdictionName,
          source: unifiedRes.verifiedBy === 'CASS_WA_DOR_LIVE_SYNC' ? 'wa_dor_live' : 'wa_dor_gis',
          address: queryAddress,
          resolvedAt: unifiedRes.verifiedAt,
        });

        if (unifiedRes.ratePct > 0) {
          setTaxRatePct(unifiedRes.ratePct);
        }
        setTaxVerificationStatus('VERIFIED');
        setLastVerifiedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } else {
        setTaxVerificationStatus('FAILED');
        setTaxErrorMessage(unifiedRes?.error || 'Address failed WA DOR jurisdictional validation.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.warn('[RapidQuotePage2] Tax resolution error:', err);
      setTaxVerificationStatus('FAILED');
      setTaxErrorMessage(err?.message || 'Unable to connect to WA DOR destination tax server.');
    }
  }, [streetAddress, city, stateCode, zipCode, plus4Code, coordLat, coordLng, taxableSubtotal]);

  const handleAddressSelect = (selectedAddr: AddressSuggestion) => {
    const full = selectedAddr.displayLabel || selectedAddr.fullAddress || selectedAddr.formatted_address || selectedAddr.formatted || '';
    const st = selectedAddr.street_line || selectedAddr.street || '';
    const ct = selectedAddr.city_line || selectedAddr.city || '';
    const stCode = selectedAddr.state_line || selectedAddr.state || 'WA';
    const zp = selectedAddr.zip_line || selectedAddr.zip || '';
    const p4 = selectedAddr.plus4 || '';
    const lt = selectedAddr.lat;
    const lg = selectedAddr.lng ?? selectedAddr.lon;

    setEventLocation(full);
    setStreetAddress(st);
    setCity(ct);
    setStateCode(stCode);
    setZipCode(zp);
    setPlus4Code(p4);
    setCoordLat(lt);
    setCoordLng(lg);

    executeUnifiedTaxLookup(full, {
      street: st,
      city: ct,
      state: stCode,
      zip: zp,
      plus4: p4,
      lat: lt,
      lng: lg,
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    if (!eventLocation && !streetAddress && !zipCode) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      executeUnifiedTaxLookup(eventLocation);
    }, 350);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [eventLocation, streetAddress, city, zipCode, plus4Code, isOpen, executeUnifiedTaxLookup]);

  // Helper to evaluate a preset adjuster against the current quote parameters
  const evaluatePresetAdjuster = useCallback((
    preset: FeeDiscountPreset,
    currentSubtotal: number,
    currentGuestCount: number,
    currentDestLocation: string,
    overrideMiles: number | null,
    isRoundTrip: boolean,
    baseConfig: TruckHomeBaseConfig
  ): QuoteAdjuster => {
    const originAddr = baseConfig.address 
      ? `${baseConfig.address}, ${baseConfig.city}, ${baseConfig.state} ${baseConfig.zip}`
      : '5420 Ballard Ave NW, Seattle, WA 98107';

    const result = cateringService.calculateAdjusterAmount(preset, {
      subtotal: currentSubtotal,
      guestCount: currentGuestCount,
      originAddress: originAddr,
      destinationAddress: currentDestLocation,
      customDistanceMiles: overrideMiles !== null ? overrideMiles : undefined,
      customIsRoundTrip: isRoundTrip,
    });

    return {
      id: `adj-preset-${preset.id}`,
      presetId: preset.id,
      label: preset.name,
      type: preset.type,
      amount: result.amount,
      calculationType: preset.calculationType,
      rate: preset.rate,
      distanceMiles: result.distanceMiles,
      billableMiles: result.billableMiles,
      description: result.description,
      isRoundTrip: isRoundTrip,
      freeRadiusMiles: preset.freeRadiusMiles,
      originAddress: originAddr,
      destinationAddress: currentDestLocation,
    };
  }, []);

  // Helper to generate full descriptive names and breakdown details for adjuster line items and summary
  const getAdjusterFormattedDetails = (a: QuoteAdjuster): { labelWithDetails: string; calcSubtitle: string } => {
    if (a.calculationType === 'per_mile' || a.type === 'TRAVEL_FEE') {
      const totalMiles = a.distanceMiles || 0;
      const freeRadius = a.freeRadiusMiles || 0;
      const billable = a.billableMiles !== undefined 
        ? a.billableMiles 
        : Math.max(0, totalMiles - freeRadius);
      const tripLabel = a.isRoundTrip ? 'round-trip' : 'one-way';
      const rateText = a.rate ? `@ $${Number(a.rate).toFixed(2)}/mi` : '';
      
      let calcSubtitle = '';
      if (totalMiles > 0) {
        if (billable > 0) {
          calcSubtitle = `${billable.toFixed(1)} billable extra miles (${totalMiles.toFixed(1)} mi ${tripLabel}, ${freeRadius}mi free) ${rateText}`.trim();
        } else {
          calcSubtitle = `${totalMiles.toFixed(1)} mi ${tripLabel} (Within ${freeRadius}mi free radius)`;
        }
      } else {
        calcSubtitle = rateText ? `${rateText} travel rate` : 'Travel fee';
      }

      const labelWithDetails = totalMiles > 0
        ? `${a.label} - (${billable > 0 ? `${billable.toFixed(1)} extra miles` : `${totalMiles.toFixed(1)} total miles`}${a.rate ? ` @ $${Number(a.rate).toFixed(2)}/mi` : ''})`
        : a.label;

      return { labelWithDetails, calcSubtitle };
    }

    if (a.calculationType === 'percentage' && a.rate) {
      const calcSubtitle = `${a.rate}% of $${subtotalAmount.toFixed(2)} subtotal`;
      const labelWithDetails = `${a.label} - (${a.rate}% of subtotal)`;
      return { labelWithDetails, calcSubtitle };
    }

    if (a.calculationType === 'per_guest' && a.rate) {
      const calcSubtitle = `$${Number(a.rate).toFixed(2)}/guest across ${guestCount} guests`;
      const labelWithDetails = `${a.label} - ($${Number(a.rate).toFixed(2)}/guest for ${guestCount} guests)`;
      return { labelWithDetails, calcSubtitle };
    }

    if (a.calculationType === 'flat') {
      const calcSubtitle = `Flat ${a.amount < 0 ? 'discount' : 'fee'}`;
      const labelWithDetails = `${a.label} - (Flat ${a.amount < 0 ? 'Discount' : 'Fee'})`;
      return { labelWithDetails, calcSubtitle };
    }

    return {
      labelWithDetails: a.description ? `${a.label} - (${a.description})` : a.label,
      calcSubtitle: a.description || (a.amount < 0 ? 'Discount' : 'Fee')
    };
  };

  useEffect(() => {
    if (propTrucks && propTrucks.length > 0) {
      setAvailableTrucks(propTrucks);
      return;
    }
    const fetchOwned = async () => {
      try {
        const uid = auth.currentUser?.uid;
        if (uid) {
          const owned = await truckService.getTrucksByOwner(uid);
          if (owned.length > 0) {
            setAvailableTrucks(owned);
            return;
          }
        }
        if (activeTruckId) {
          const single = await truckService.getTruckById(activeTruckId);
          if (single) setAvailableTrucks([single]);
        }
      } catch {
        // ignore
      }
    };
    fetchOwned();
  }, [propTrucks, activeTruckId]);

  // Load packages & truck profile presets & home base config
  const loadPackagesAndPresets = useCallback(async () => {
    if (!activeTruckId) return;
    try {
      const [pkgs, truck, fetchedPresets, fetchedHomeBase] = await Promise.all([
        cateringService.getPackagesForTruck(activeTruckId),
        truckService.getTruckById(activeTruckId),
        cateringService.getFeeDiscountPresets(activeTruckId),
        cateringService.getTruckHomeBase(activeTruckId)
      ]);

      setPackages(pkgs || []);
      setFeeDiscountPresets(fetchedPresets || []);
      if (fetchedHomeBase) {
        setHomeBaseConfig(fetchedHomeBase);
        setTravelIsRoundTrip(fetchedHomeBase.defaultIsRoundTrip ?? true);
      }

      if (pkgs && pkgs.length > 0) {
        const first = pkgs[0];
        const initialTierId = `tier-${Date.now()}`;
        setSelectedPackageId(first.id);
        setPackageName(first.packageName);
        setBasePerHeadRate(first.basePricePerPerson);
        setPackageOptions([
          {
            id: initialTierId,
            packageId: first.id,
            tierName: 'Option 1 — Recommended Tier',
            packageName: first.packageName,
            description: first.description || (first.lineItems?.map(li => li.title).join(', ') || ''),
            basePricePerPerson: first.basePricePerPerson,
            minHeadcount: first.minimumHeadcount,
            lineItems: first.lineItems || [],
            optionalAddOns: first.optionalAddOns || [],
            isRecommended: true,
          }
        ]);
        setActiveTierId(initialTierId);

        // Load package add-ons if available
        if (first.optionalAddOns && first.optionalAddOns.length > 0) {
          const mappedAddons: ManualQuoteExtra[] = first.optionalAddOns.map((ao, idx) => {
            const isFlat = ao.calculation_type === 'flat_fee' || (ao.unitLabel || '').toLowerCase().includes('flat');
            const uPrice = parseFloat(String(ao.pricePerUnit)) || 0;
            const isDefaultInc = Boolean(ao.isDefaultIncluded) || ao.inclusionMode === 'INCLUDED';
            return {
              id: ao.id || `pkg-extra-${idx}`,
              upgrade_id: ao.id,
              name: ao.name,
              display_name: ao.name,
              pricePerUnit: uPrice,
              unit_price: uPrice,
              unitLabel: isFlat ? 'flat fee' : 'per person',
              calculation_type: isFlat ? 'flat_fee' : 'per_guest',
              computed_total: isFlat ? uPrice : uPrice * (lead.guestCount || 100),
              category: ao.category || 'Package Upgrade',
              description: ao.description || '',
              selected: isDefaultInc,
              inclusionMode: isDefaultInc ? 'INCLUDED' : 'OPTIONAL_UPSELL',
            };
          });
          setExtras(mappedAddons);
        }
      } else {
        const fallbackTierId = `tier-${Date.now()}`;
        setPackageOptions([
          {
            id: fallbackTierId,
            tierName: 'Option 1 — Standard Package',
            packageName: 'Standard Catering Package',
            description: 'Full-service catering package',
            basePricePerPerson: 20,
            lineItems: [],
            isRecommended: true,
          }
        ]);
        setActiveTierId(fallbackTierId);
      }

      if (truck?.cateringPresetConfig) {
        setTruckExtrasPresets(truck.cateringPresetConfig.extrasPresets || []);
      } else {
        setTruckExtrasPresets([]);
      }

      // Auto-attach default selected presets
      const defaultPresets = (fetchedPresets || []).filter(p => p.isDefaultSelected);
      if (defaultPresets.length > 0) {
        const initialGuestCount = lead.guestCount || 100;
        const initialSubtotal = pkgs && pkgs.length > 0 ? (pkgs[0].basePricePerPerson * initialGuestCount) : (20 * initialGuestCount);
        const autoAttached = defaultPresets.map(dp => evaluatePresetAdjuster(
          dp,
          initialSubtotal,
          initialGuestCount,
          lead.eventLocation || '',
          null,
          fetchedHomeBase?.defaultIsRoundTrip ?? true,
          fetchedHomeBase || DEFAULT_TRUCK_HOME_BASE
        ));
        setAdjusters(autoAttached);
      }
    } catch (err) {
      console.warn('Could not load packages/presets for rapid quote compiler:', err);
    }
  }, [activeTruckId, lead.guestCount, lead.eventLocation, evaluatePresetAdjuster]);

  useEffect(() => {
    loadPackagesAndPresets();
  }, [loadPackagesAndPresets]);

  // Real-time synchronization of preset-based adjusters when subtotal, guestCount, location, or travel overrides change
  useEffect(() => {
    setAdjusters(prevAdjusters => {
      let hasChanges = false;
      const updated = prevAdjusters.map(adj => {
        if (!adj.presetId) return adj;
        const matchingPreset = feeDiscountPresets.find(p => p.id === adj.presetId);
        if (!matchingPreset) return adj;

        const reCalculated = evaluatePresetAdjuster(
          matchingPreset,
          subtotalAmount,
          guestCount,
          eventLocation,
          customTravelMilesOverride,
          travelIsRoundTrip,
          homeBaseConfig
        );

        if (
          reCalculated.amount !== adj.amount || 
          reCalculated.distanceMiles !== adj.distanceMiles ||
          reCalculated.isRoundTrip !== adj.isRoundTrip
        ) {
          hasChanges = true;
          return { ...adj, ...reCalculated };
        }
        return adj;
      });

      return hasChanges ? updated : prevAdjusters;
    });
  }, [
    subtotalAmount, 
    guestCount, 
    eventLocation, 
    customTravelMilesOverride, 
    travelIsRoundTrip, 
    feeDiscountPresets, 
    homeBaseConfig, 
    evaluatePresetAdjuster
  ]);

  if (!isOpen) return null;

  const handlePackageChange = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    const found = packages.find(p => p.id === pkgId);
    if (found) {
      setPackageName(found.packageName);
      setBasePerHeadRate(found.basePricePerPerson);

      // Update active tier in packageOptions as well
      setPackageOptions(prev => {
        if (prev.length === 0) {
          const newId = `tier-${Date.now()}`;
          setActiveTierId(newId);
          return [{
            id: newId,
            packageId: found.id,
            tierName: 'Option 1 — Recommended Tier',
            packageName: found.packageName,
            description: found.description || (found.lineItems?.map(li => li.title).join(', ') || ''),
            basePricePerPerson: found.basePricePerPerson,
            minHeadcount: found.minimumHeadcount,
            lineItems: found.lineItems || [],
            optionalAddOns: found.optionalAddOns || [],
            isRecommended: true,
          }];
        }
        return prev.map(opt => opt.id === activeTierId ? {
          ...opt,
          packageId: found.id,
          packageName: found.packageName,
          description: found.description || (found.lineItems?.map(li => li.title).join(', ') || ''),
          basePricePerPerson: found.basePricePerPerson,
          minHeadcount: found.minimumHeadcount,
          lineItems: found.lineItems || [],
          optionalAddOns: found.optionalAddOns || [],
        } : opt);
      });

      if (found.optionalAddOns && found.optionalAddOns.length > 0) {
        const mappedAddons: ManualQuoteExtra[] = found.optionalAddOns.map((ao, idx) => {
          const isFlat = ao.calculation_type === 'flat_fee' || (ao.unitLabel || '').toLowerCase().includes('flat');
          const uPrice = parseFloat(String(ao.pricePerUnit)) || 0;
          const isDefaultInc = Boolean(ao.isDefaultIncluded) || ao.inclusionMode === 'INCLUDED';
          return {
            id: ao.id || `pkg-extra-${idx}`,
            upgrade_id: ao.id,
            name: ao.name,
            display_name: ao.name,
            pricePerUnit: uPrice,
            unit_price: uPrice,
            unitLabel: isFlat ? 'flat fee' : 'per person',
            calculation_type: isFlat ? 'flat_fee' : 'per_guest',
            computed_total: isFlat ? uPrice : uPrice * guestCount,
            category: ao.category || 'Package Upgrade',
            description: ao.description || '',
            selected: isDefaultInc,
            inclusionMode: isDefaultInc ? 'INCLUDED' : 'OPTIONAL_UPSELL',
          };
        });
        setExtras(prev => {
          const existingNames = new Set(mappedAddons.map(m => m.name.toLowerCase()));
          const preserved = prev.filter(e => !existingNames.has(e.name.toLowerCase()));
          return [...preserved, ...mappedAddons];
        });
      }
    }
  };

  const handleAddPackageTierOption = (pkgIdToAttach?: string) => {
    const sourcePkg = pkgIdToAttach ? packages.find(p => p.id === pkgIdToAttach) : undefined;
    const nextOptionNum = packageOptions.length + 1;
    const defaultTierLabels = ['Silver Tier', 'Gold Tier', 'Platinum VIP Tier', `Option ${nextOptionNum}`];
    const defaultTierName = defaultTierLabels[packageOptions.length] || `Option ${nextOptionNum}`;
    const newId = `tier-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const newTier: QuotePackageOption = {
      id: newId,
      packageId: sourcePkg?.id,
      tierName: defaultTierName,
      packageName: sourcePkg ? sourcePkg.packageName : `Custom Catering Package ${nextOptionNum}`,
      description: sourcePkg
        ? (sourcePkg.description || sourcePkg.lineItems?.map(li => li.title).join(', ') || '')
        : 'Customize included menu items and description for this tier',
      basePricePerPerson: sourcePkg ? Number(sourcePkg.basePricePerPerson) : Number(basePerHeadRate) + 5,
      minHeadcount: sourcePkg?.minimumHeadcount || guestCount,
      lineItems: sourcePkg?.lineItems || [],
      optionalAddOns: sourcePkg?.optionalAddOns || [],
      isRecommended: packageOptions.length === 0,
    };

    setPackageOptions(prev => [...prev, newTier]);
    setActiveTierId(newId);
    setSelectedPackageId(sourcePkg?.id || '');
    setPackageName(newTier.packageName);
    setBasePerHeadRate(newTier.basePricePerPerson);

    // Also merge any optionalAddOns from the newly added package into extras as OPTIONAL_UPSELL
    if (sourcePkg?.optionalAddOns && sourcePkg.optionalAddOns.length > 0) {
      const mappedAddons: ManualQuoteExtra[] = sourcePkg.optionalAddOns.map((ao, idx) => {
        const isFlat = ao.calculation_type === 'flat_fee' || (ao.unitLabel || '').toLowerCase().includes('flat');
        const uPrice = parseFloat(String(ao.pricePerUnit)) || 0;
        return {
          id: ao.id || `pkg-extra-${newId}-${idx}`,
          upgrade_id: ao.id,
          name: ao.name,
          display_name: ao.name,
          pricePerUnit: uPrice,
          unit_price: uPrice,
          unitLabel: isFlat ? 'flat fee' : 'per person',
          calculation_type: isFlat ? 'flat_fee' : 'per_guest',
          computed_total: isFlat ? uPrice : uPrice * guestCount,
          category: ao.category || 'Package Upgrade',
          description: ao.description || '',
          selected: false,
          inclusionMode: 'OPTIONAL_UPSELL',
        };
      });
      setExtras(prev => {
        const existingNames = new Set(prev.map(p => p.name.toLowerCase()));
        const uniqueNew = mappedAddons.filter(m => !existingNames.has(m.name.toLowerCase()));
        return [...prev, ...uniqueNew];
      });
    }
    setTierPresetToAddId('');
  };

  const handleSelectActiveTier = (tierId: string) => {
    const found = packageOptions.find(opt => opt.id === tierId);
    if (!found) return;
    setActiveTierId(tierId);
    setSelectedPackageId(found.packageId || '');
    setPackageName(found.packageName);
    setBasePerHeadRate(found.basePricePerPerson);
  };

  const handleUpdateTierField = (tierId: string, updates: Partial<QuotePackageOption>) => {
    setPackageOptions(prev => prev.map(opt => {
      if (opt.id !== tierId) {
        if (updates.isRecommended) {
          return { ...opt, isRecommended: false };
        }
        return opt;
      }
      return { ...opt, ...updates };
    }));

    if (tierId === activeTierId || updates.isRecommended) {
      if (updates.packageName !== undefined) setPackageName(updates.packageName);
      if (updates.basePricePerPerson !== undefined) setBasePerHeadRate(updates.basePricePerPerson);
    }
  };

  const handleRemoveTierOption = (tierId: string) => {
    if (packageOptions.length <= 1) return;
    const remaining = packageOptions.filter(opt => opt.id !== tierId);
    if (!remaining.some(r => r.isRecommended)) {
      remaining[0].isRecommended = true;
    }
    setPackageOptions(remaining);
    const nextActive = remaining.find(r => r.isRecommended) || remaining[0];
    setActiveTierId(nextActive.id);
    setSelectedPackageId(nextActive.packageId || '');
    setPackageName(nextActive.packageName);
    setBasePerHeadRate(nextActive.basePricePerPerson);
  };

  const setExtraInclusionMode = (id: string, mode: 'INCLUDED' | 'OPTIONAL_UPSELL') => {
    setExtras(prev => prev.map(e => {
      if (e.id === id) {
        const isSelected = mode === 'INCLUDED';
        const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
        const uPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
        return {
          ...e,
          selected: isSelected,
          inclusionMode: mode,
          computed_total: isFlat ? uPrice : uPrice * guestCount
        };
      }
      return e;
    }));
  };

  const toggleExtra = (id: string) => {
    setExtras(prev => prev.map(e => {
      if (e.id === id) {
        const isSelected = !e.selected;
        const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
        const uPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
        return {
          ...e,
          selected: isSelected,
          inclusionMode: isSelected ? 'INCLUDED' : 'OPTIONAL_UPSELL',
          computed_total: isFlat ? uPrice : uPrice * guestCount
        };
      }
      return e;
    }));
  };

  const updateExtraName = (id: string, name: string) => {
    setExtras(prev => prev.map(e => e.id === id ? { ...e, name, display_name: name } : e));
  };

  const updateExtraUnitLabel = (id: string, unitLabel: 'per person' | 'flat fee') => {
    setExtras(prev => prev.map(e => {
      if (e.id === id) {
        const isFlat = unitLabel === 'flat fee';
        const uPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
        return {
          ...e,
          unitLabel,
          calculation_type: isFlat ? 'flat_fee' : 'per_guest',
          computed_total: isFlat ? uPrice : uPrice * guestCount
        };
      }
      return e;
    }));
  };

  const updateExtraPrice = (id: string, pricePerUnit: number) => {
    const validPrice = Math.max(0, pricePerUnit);
    setExtras(prev => prev.map(e => {
      if (e.id === id) {
        const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
        return {
          ...e,
          pricePerUnit: validPrice,
          unit_price: validPrice,
          computed_total: isFlat ? validPrice : validPrice * guestCount
        };
      }
      return e;
    }));
  };

  const addCustomExtra = async () => {
    if (!newExtraName.trim()) return;
    const isFlat = newExtraUnitType === 'flat fee';
    const validPrice = Math.max(0, parseFloat(String(newExtraPrice)) || 0);
    const isPreIncluded = newExtraInclusionMode === 'INCLUDED';
    const newExt: ManualQuoteExtra = {
      id: `ext-${Date.now()}`,
      upgrade_id: `upg-${Date.now()}`,
      name: newExtraName.trim(),
      display_name: newExtraName.trim(),
      pricePerUnit: validPrice,
      unit_price: validPrice,
      unitLabel: newExtraUnitType,
      calculation_type: isFlat ? 'flat_fee' : 'per_guest',
      computed_total: isFlat ? validPrice : validPrice * guestCount,
      selected: isPreIncluded,
      inclusionMode: newExtraInclusionMode,
    };
    
    setExtras(prev => [...prev, newExt]);

    if (saveExtraAsTruckPreset && activeTruckId) {
      try {
        const updatedPresets = [...truckExtrasPresets, newExt];
        setTruckExtrasPresets(updatedPresets);
        await truckService.updateCateringPresets(activeTruckId, { extrasPresets: updatedPresets });
      } catch (err) {
        console.warn('Could not save extra preset to truck profile:', err);
      }
    }

    setNewExtraName('');
    setNewExtraPrice(3.50);
    setNewExtraUnitType('per person');
    setNewExtraInclusionMode('OPTIONAL_UPSELL');
    setSaveExtraAsTruckPreset(false);
  };

  const handleAttachExtraPreset = (presetId: string) => {
    if (!presetId) return;
    const preset = truckExtrasPresets.find(p => p.id === presetId);
    if (!preset) return;

    if (!extras.some(e => e.name.toLowerCase() === preset.name.toLowerCase())) {
      const isFlat = preset.calculation_type === 'flat_fee' || preset.unitLabel === 'flat fee';
      const rawPrice = preset.unit_price ?? preset.pricePerUnit;
      const uPrice = parseFloat(String(rawPrice)) || 0;
      const attached: ManualQuoteExtra = {
        ...preset,
        id: `ext-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        selected: false,
        inclusionMode: 'OPTIONAL_UPSELL',
        computed_total: isFlat ? uPrice : uPrice * guestCount
      };
      setExtras(prev => [...prev, attached]);
    }
    setSelectedExtraPresetId('');
  };

  const removeExtra = (id: string) => {
    setExtras(prev => prev.filter(e => e.id !== id));
  };

  const handleTogglePresetAdjuster = (preset: FeeDiscountPreset) => {
    const existing = adjusters.find(a => a.presetId === preset.id);
    if (existing) {
      setAdjusters(prev => prev.filter(a => a.presetId !== preset.id));
    } else {
      const evaluated = evaluatePresetAdjuster(
        preset, 
        subtotalAmount, 
        guestCount, 
        eventLocation, 
        customTravelMilesOverride, 
        travelIsRoundTrip,
        homeBaseConfig
      );
      setAdjusters(prev => [...prev, evaluated]);
    }
  };

  const addAdjuster = async () => {
    if (!newAdjusterLabel.trim()) return;
    const numAmt = parseFloat(String(newAdjusterAmount)) || 0;
    const amt = newAdjusterType === 'DISCOUNT' ? -Math.abs(numAmt) : Math.abs(numAmt);
    const adj: QuoteAdjuster = {
      id: `adj-${Date.now()}`,
      type: newAdjusterType,
      label: newAdjusterLabel.trim(),
      amount: amt
    };
    setAdjusters(prev => [...prev, adj]);

    if (saveFeeAsTruckPreset && activeTruckId) {
      try {
        await cateringService.saveFeeDiscountPreset({
          truckId: activeTruckId,
          name: newAdjusterLabel.trim(),
          category: newAdjusterType === 'DISCOUNT' ? 'discount' : newAdjusterType === 'TRAVEL_FEE' ? 'travel' : 'surcharge',
          type: newAdjusterType === 'CUSTOM' ? 'SURCHARGE' : newAdjusterType,
          calculationType: 'flat',
          rate: Math.abs(numAmt),
          description: `Custom ${newAdjusterLabel.trim()}`
        });
        const reloaded = await cateringService.getFeeDiscountPresets(activeTruckId);
        setFeeDiscountPresets(reloaded);
      } catch (err) {
        console.warn('Could not save fee preset:', err);
      }
    }

    setNewAdjusterLabel('');
    setNewAdjusterAmount(100);
    setSaveFeeAsTruckPreset(false);
  };

  const removeAdjuster = (id: string) => {
    setAdjusters(prev => prev.filter(a => a.id !== id));
  };

  // Generate line items array
  const buildLineItems = (): ManualQuoteLineItem[] => {
    const primaryTier = packageOptions.find(opt => opt.isRecommended) || packageOptions.find(opt => opt.id === activeTierId) || packageOptions[0];
    const effectiveRate = primaryTier ? Number(primaryTier.basePricePerPerson) : baseRateNumeric;
    const effectiveName = primaryTier
      ? (primaryTier.tierName ? `${primaryTier.tierName} — ${primaryTier.packageName}` : primaryTier.packageName)
      : packageName;
    const effectiveBaseTotal = effectiveRate * guestCount;

    const items: ManualQuoteLineItem[] = [
      {
        id: `li-base-${Date.now()}`,
        itemType: 'BASE_PACKAGE',
        title: `${effectiveName} ($${effectiveRate.toFixed(2)}/guest × ${guestCount} guests)`,
        quantity: guestCount,
        unitPrice: effectiveRate,
        totalPrice: effectiveBaseTotal,
        unitLabel: 'per guest',
        category: 'entree',
        description: primaryTier?.description || `Base catering package for ${guestCount} guests`,
      }
    ];

    extras.filter(e => e.selected || e.inclusionMode === 'INCLUDED').forEach(e => {
      const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
      const rawPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
      const uPrice = parseFloat(String(rawPrice)) || 0;
      const tPrice = isFlat ? uPrice : uPrice * guestCount;
      const rateSuffix = isFlat ? `+$${uPrice.toFixed(2)} flat fee` : `+$${uPrice.toFixed(2)}/guest × ${guestCount} guests`;

      items.push({
        id: `li-extra-${e.id}`,
        itemType: 'PACKAGE_EXTRA',
        title: `Included Add-On: ${e.name} (${rateSuffix})`,
        quantity: isFlat ? 1 : guestCount,
        unitPrice: uPrice,
        totalPrice: tPrice,
        unitLabel: isFlat ? 'flat fee' : 'per guest',
        category: e.category || 'upgrade',
        description: e.description || `Pre-included package add-on (${rateSuffix})`,
      });
    });

    adjusters.forEach(a => {
      const rawAmt = parseFloat(String(a.amount)) || 0;
      const { labelWithDetails } = getAdjusterFormattedDetails(a);
      items.push({
        id: `li-adj-${a.id}`,
        itemType: a.amount < 0 ? 'DISCOUNT' : 'TRAVEL_FEE',
        title: labelWithDetails,
        quantity: 1,
        unitPrice: rawAmt,
        totalPrice: rawAmt,
        unitLabel: 'flat fee',
        category: 'service',
      });
    });

    return items;
  };

  const handleCompileAndDispatch = async () => {
    setCompiling(true);
    setError('');

    try {
      const syncedPackageOptions = packageOptions.map(opt =>
        opt.id === activeTierId
          ? { ...opt, packageName, basePricePerPerson: baseRateNumeric }
          : opt
      );
      const primaryTier = syncedPackageOptions.find(opt => opt.isRecommended) || syncedPackageOptions[0];
      const lineItems = buildLineItems();

      const createdQuote = await cateringService.createOrUpdateManualQuote({
        truckId: activeTruckId,
        leadId: lead.id,
        packageId: primaryTier?.packageId || selectedPackageId || undefined,
        packageNameSnapshot: primaryTier
          ? (primaryTier.tierName && syncedPackageOptions.length > 1 ? `${primaryTier.tierName} — ${primaryTier.packageName}` : primaryTier.packageName)
          : packageName,
        basePerHeadRate: primaryTier ? Number(primaryTier.basePricePerPerson) : baseRateNumeric,
        guestCount,
        packageOptions: syncedPackageOptions,
        selectedPackageOptionId: primaryTier?.id,
        selectedExtras: extras.map(e => ({
          ...e,
          inclusionMode: e.selected ? 'INCLUDED' : (e.inclusionMode || 'OPTIONAL_UPSELL'),
        })),
        adjusters,
        subtotalAmount,
        adjustmentsAmount,
        taxRatePct,
        taxJurisdictionName: taxJurisdiction?.jurisdictionName || `${city || 'WA'} Jurisdiction`,
        taxJurisdictionCode: taxJurisdiction?.taxCode || '1704',
        taxVerifiedBy: 'CASS_WA_DOR_LIVE_SYNC',
        taxAmount,
        totalAmount,
        status: 'QUOTE_SENT',
        validUntil,
        paymentTermsNotes,
        sentAt: new Date().toISOString(),
        clientName: lead.clientName,
        clientEmail: lead.clientEmail,
        clientPhone: lead.clientPhone,
        eventDate: eventDate || lead.eventDate,
        eventLocation: eventLocation || lead.eventLocation,
        eventType: lead.eventType,
        lineItems,
      });

      onQuoteGenerated(createdQuote);
      onClose();
    } catch (err: any) {
      console.error('Rapid quote compilation error:', err);
      setError(err.message || 'Failed to generate quote proposal');
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl font-black">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg leading-tight">Rapid Quote Compiler Engine</h3>
                <span className="px-2 py-0.5 text-[10px] bg-amber-400 text-slate-950 font-black rounded-full uppercase">Instant Bidding</span>
              </div>
              <p className="text-xs text-slate-300">
                Lead: <span className="text-amber-400 font-semibold">{lead.clientName}</span> • {lead.eventType} ({guestCount} guests)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {availableTrucks.length > 1 && (
              <div className="inline-flex items-center gap-2 bg-slate-800 border border-amber-400/40 rounded-xl px-3 py-1.5">
                <Truck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Quoting Truck:</span>
                <select
                  value={activeTruckId}
                  onChange={(e) => setActiveTruckId(e.target.value)}
                  aria-label="Select food truck for this quote"
                  className="bg-transparent text-amber-400 font-black text-xs focus:outline-none cursor-pointer"
                >
                  {availableTrucks.map(t => (
                    <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                      {t.name} ({t.cuisine || 'Food Truck'})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2-Step Navigation Tab Bar */}
        <div className="bg-slate-100 border-b border-slate-200 px-6 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeStep === 1
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black ${
                activeStep === 1 ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-600'
              }`}>
                1
              </span>
              <span>Page 1: Menu & Packages</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeStep === 2
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black ${
                activeStep === 2 ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-600'
              }`}>
                2
              </span>
              <span>Page 2: Location & WA DOR Tax</span>
              {taxVerificationStatus === 'VERIFIED' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              )}
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs">
            <span className="text-slate-500 font-medium">Draft Subtotal:</span>
            <span className="font-bold font-mono text-slate-900">${subtotalAmount.toFixed(2)}</span>
          </div>
        </div>

        {/* Modal Main Content Container */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ========================================================= */}
          {/* PAGE 1: PACKAGES, HEADCOUNT & MENU EXTRAS                 */}
          {/* ========================================================= */}
          {activeStep === 1 && (
            <div className="space-y-6 animate-fadeIn">
              {/* Multi-Package Tier Options & Headcount Configurator */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-amber-500" />
                      Package Tier Options ({packageOptions.length} {packageOptions.length === 1 ? 'Tier' : 'Tiers Offered'})
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Attach 1 or more package tiers (e.g., Silver, Gold, Platinum). Clients can compare and choose their preferred tier on the quote.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={tierPresetToAddId}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          handleAddPackageTierOption(undefined);
                        } else if (e.target.value) {
                          handleAddPackageTierOption(e.target.value);
                        }
                      }}
                      className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-xs cursor-pointer transition-colors"
                    >
                      <option value="">+ Add Another Package Tier Option...</option>
                      {packages.map(p => (
                        <option key={p.id} value={p.id}>
                          + From Saved: {p.packageName} (${p.basePricePerPerson}/guest)
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Create Custom Named Tier</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowPackageCRUDModal(true)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Manage Saved Packages
                    </button>
                  </div>
                </div>

                {/* Tier Tabs / Cards */}
                {packageOptions.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {packageOptions.map((tier, idx) => {
                      const isActive = tier.id === activeTierId;
                      const tierSubtotal = (Number(tier.basePricePerPerson) || 0) * guestCount;
                      return (
                        <div
                          key={tier.id}
                          onClick={() => handleSelectActiveTier(tier.id)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                            isActive
                              ? 'bg-white border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
                              : 'bg-white/70 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-amber-400 truncate">
                                {tier.tierName || `Option ${idx + 1}`}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    handleUpdateTierField(tier.id, { isRecommended: true });
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border transition-colors cursor-pointer ${
                                    tier.isRecommended
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                                  }`}
                                  title="Set as default recommended tier when client opens the quote"
                                >
                                  {tier.isRecommended ? '★ Default' : 'Set Default'}
                                </button>
                                {packageOptions.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      handleRemoveTierOption(tier.id);
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                    title="Remove this tier option"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-xs font-bold text-slate-900 truncate">{tier.packageName}</p>
                            {tier.description && (
                              <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{tier.description}</p>
                            )}
                          </div>
                          <div className="mt-2 pt-2 border-t border-slate-100 flex items-baseline justify-between font-mono tabular-nums">
                            <span className="text-xs font-black text-slate-900">${Number(tier.basePricePerPerson || 0).toFixed(2)}/guest</span>
                            <span className="text-[11px] font-bold text-slate-500">${tierSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Active Tier Editor Fields */}
                {(() => {
                  const activeTier = packageOptions.find(opt => opt.id === activeTierId) || packageOptions[0];
                  return (
                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Tier Label (Custom Name)
                          </label>
                          <input
                            type="text"
                            value={activeTier?.tierName || ''}
                            onChange={(e) => activeTier && handleUpdateTierField(activeTier.id, { tierName: e.target.value })}
                            placeholder="e.g., Silver Tier, Gold VIP..."
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Load Preset / Package Name
                          </label>
                          <div className="flex gap-1.5">
                            <select
                              value={selectedPackageId}
                              onChange={(e) => handlePackageChange(e.target.value)}
                              className="w-1/2 px-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-[11px] font-semibold text-slate-800 cursor-pointer"
                              title="Load from saved package"
                            >
                              <option value="">Custom</option>
                              {packages.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.packageName} (${p.basePricePerPerson})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={packageName}
                              onChange={(e) => {
                                setPackageName(e.target.value);
                                if (activeTier) handleUpdateTierField(activeTier.id, { packageName: e.target.value });
                              }}
                              placeholder="Package Title"
                              className="w-1/2 px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Tier Price per Guest ($)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={basePerHeadRate !== undefined && basePerHeadRate !== null ? String(basePerHeadRate) : ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                setBasePerHeadRate(val);
                                if (activeTier) handleUpdateTierField(activeTier.id, { basePricePerPerson: parseFloat(val) || 0 });
                              }
                            }}
                            onBlur={() => {
                              if (basePerHeadRate === '' || isNaN(Number(basePerHeadRate))) {
                                setBasePerHeadRate(0);
                              }
                            }}
                            placeholder="0.00"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 font-mono tabular-nums focus:ring-2 focus:ring-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Confirmed Guest Headcount
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={guestCount}
                            onChange={(e) => setGuestCount(parseInt(e.target.value) || 1)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 font-mono tabular-nums focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Included Menu Highlights / Description for {activeTier?.tierName || 'this Tier'}
                        </label>
                        <input
                          type="text"
                          value={activeTier?.description || ''}
                          onChange={(e) => activeTier && handleUpdateTierField(activeTier.id, { description: e.target.value })}
                          placeholder="e.g., 3 Street Tacos per guest, House Chips & Salsa, Cilantro Lime Rice & Beans..."
                          className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Optional Package Extras & Upgrades */}
              <div className="space-y-3 p-4 border border-slate-200 rounded-xl bg-white shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-amber-500/10 text-amber-600 rounded-lg">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        Package Add-Ons & Client Upsell Upgrades
                      </h4>
                      <p className="text-[10px] text-slate-500 font-medium">
                        Mark items as <strong className="text-amber-700">Client Upsell</strong> (client can check to add on quote) or <strong className="text-emerald-700">Pre-Included</strong> (built into base quote).
                      </p>
                    </div>
                  </div>

                  {/* Preset Selector Dropdown */}
                  {truckExtrasPresets.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedExtraPresetId}
                        onChange={(e) => {
                          setSelectedExtraPresetId(e.target.value);
                          handleAttachExtraPreset(e.target.value);
                        }}
                        className="px-2.5 py-1.5 bg-amber-50 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 cursor-pointer focus:ring-2 focus:ring-amber-400"
                      >
                        <option value="">+ Add from Saved Presets ({truckExtrasPresets.length})</option>
                        {truckExtrasPresets.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} (${(p.unit_price ?? p.pricePerUnit).toFixed(2)} {p.unitLabel || 'per person'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {extras.map(e => {
                    const isFlat = e.calculation_type === 'flat_fee' || e.unitLabel === 'flat fee';
                    const unitPrice = e.unit_price !== undefined ? e.unit_price : e.pricePerUnit;
                    const calculatedTotal = isFlat ? unitPrice : unitPrice * guestCount;
                    const isIncludedInBase = Boolean(e.selected) || e.inclusionMode === 'INCLUDED';

                    return (
                      <div key={e.id} className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isIncludedInBase
                          ? 'bg-emerald-50/60 border-emerald-300 shadow-2xs text-slate-900'
                          : 'bg-amber-50/40 border-amber-200 text-slate-800 hover:bg-amber-50/70'
                      }`}>
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <input
                                type="text"
                                value={e.name}
                                onChange={(evt) => updateExtraName(e.id, evt.target.value)}
                                className="text-xs font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white px-1 py-0.5 rounded focus:outline-none min-w-[140px]"
                                title="Click to rename add-on item"
                              />
                              {isFlat ? (
                                <span className="px-1.5 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-bold rounded-md flex items-center gap-0.5 shrink-0">
                                  <Layers className="w-2.5 h-2.5" />
                                  Fixed Flat Fee
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold rounded-md flex items-center gap-0.5 shrink-0">
                                  <DollarSign className="w-2.5 h-2.5" />
                                  Scales Per-Guest
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <p className="text-[11px] font-bold text-slate-700 font-mono tabular-nums">
                                {isFlat
                                  ? `+$${unitPrice.toFixed(2)} Flat Fee`
                                  : `+$${unitPrice.toFixed(2)} / guest × ${guestCount} guests = +$${calculatedTotal.toFixed(2)}`}
                              </p>
                              {isIncludedInBase ? (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  Pre-Included (+${calculatedTotal.toFixed(2)} in base)
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                  Client-Selectable Upsell (+${calculatedTotal.toFixed(2)} if chosen)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {/* Mode Selector: Client Upsell vs Pre-Included */}
                          <select
                            value={isIncludedInBase ? 'INCLUDED' : 'OPTIONAL_UPSELL'}
                            onChange={(evt) => setExtraInclusionMode(e.id, evt.target.value as 'INCLUDED' | 'OPTIONAL_UPSELL')}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              isIncludedInBase
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'bg-amber-500 text-slate-950 border-amber-600'
                            }`}
                            title="Choose whether this item is an optional client upsell or pre-included in the base quote"
                          >
                            <option value="OPTIONAL_UPSELL">Client Upsell (Optional)</option>
                            <option value="INCLUDED">Pre-Included in Quote</option>
                          </select>

                          <div className="flex items-center bg-white border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-amber-500">
                            <span className="pl-2 pr-1 text-slate-400 text-xs font-bold">$</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={unitPrice}
                              onChange={(evt) => updateExtraPrice(e.id, parseFloat(evt.target.value) || 0)}
                              className="w-16 py-1 pr-1.5 bg-transparent border-0 text-xs font-semibold text-slate-900 font-mono tabular-nums text-right focus:outline-none"
                              title="Edit unit price"
                            />
                          </div>

                          <select
                            value={isFlat ? 'flat fee' : 'per person'}
                            onChange={(evt) => updateExtraUnitLabel(e.id, evt.target.value as 'per person' | 'flat fee')}
                            className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer focus:ring-2 focus:ring-amber-500"
                          >
                            <option value="per person">/ Guest</option>
                            <option value="flat fee">Flat Fee</option>
                          </select>

                          <button onClick={() => removeExtra(e.id)} className="text-slate-400 hover:text-red-500 p-1 transition-colors cursor-pointer" title="Remove from quote">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {extras.length === 0 && (
                    <div className="p-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                      No add-ons or upgrades attached yet. Select a saved package with optional add-ons, or create a custom upgrade below.
                    </div>
                  )}
                </div>

                {/* Add Custom Extra Form */}
                <div className="pt-2.5 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="New add-on or upgrade (e.g., Aguas Frescas Drinks, Churro Bar, Guacamole)..."
                      value={newExtraName}
                      onChange={e => setNewExtraName(e.target.value)}
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-amber-500"
                    />
                    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg overflow-hidden focus-within:bg-white focus-within:ring-2 focus-within:ring-amber-500">
                      <span className="pl-2 text-slate-400 text-xs font-bold">$</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={newExtraPrice !== undefined && newExtraPrice !== null ? String(newExtraPrice) : ''}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '' || /^\d*\.?\d*$/.test(val)) {
                            setNewExtraPrice(val);
                          }
                        }}
                        onBlur={() => {
                          const parsed = parseFloat(String(newExtraPrice));
                          setNewExtraPrice(isNaN(parsed) ? 0 : parsed);
                        }}
                        className="w-16 px-1.5 py-1.5 bg-transparent border-0 text-xs font-semibold text-slate-800 text-right focus:outline-none"
                      />
                    </div>
                    <select
                      value={newExtraUnitType}
                      onChange={e => setNewExtraUnitType(e.target.value as 'per person' | 'flat fee')}
                      className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <option value="per person">Per Guest</option>
                      <option value="flat fee">Flat Fee</option>
                    </select>
                    <select
                      value={newExtraInclusionMode}
                      onChange={e => setNewExtraInclusionMode(e.target.value as 'OPTIONAL_UPSELL' | 'INCLUDED')}
                      className="px-2 py-1.5 bg-amber-50 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 cursor-pointer"
                    >
                      <option value="OPTIONAL_UPSELL">Offer as Client Upsell</option>
                      <option value="INCLUDED">Pre-Include in Base</option>
                    </select>
                    <button
                      onClick={addCustomExtra}
                      className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shrink-0 shadow-2xs flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-2xs text-slate-500">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveExtraAsTruckPreset}
                        onChange={(e) => setSaveExtraAsTruckPreset(e.target.checked)}
                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                      />
                      <span>Save as reusable preset to truck profile</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Page 1 Bottom Navigation Action */}
              <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-amber-950">Package & Extras Subtotal</p>
                  <p className="text-sm font-black text-amber-900">${subtotalAmount.toFixed(2)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Proceed to Page 2: Location & Tax Lookup</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* PAGE 2: SERVICE LOCATION, CASS TAX PIPELINE & DISPATCH    */}
          {/* ========================================================= */}
          {activeStep === 2 && (
            <div className="space-y-6 animate-fadeIn">
              {/* Event Location & Schedule with Live Address Lookup */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    Destination Service Address & Event Schedule
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Stage 1 CASS + Stage 2 WA DOR GIS</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <LiveAddressLookup
                      label="Event Service Address (WA DOR Destination Taxing Location)"
                      value={eventLocation}
                      onChange={(val) => setEventLocation(val)}
                      onAddressSelect={handleAddressSelect}
                      placeholder="e.g., 10800 NE 8th St, Bellevue, WA 98004"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Event Service Date
                    </label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Real-Time Tax Verification Status Badge */}
                <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">WA DOR Jurisdiction:</span>
                    {taxVerificationStatus === 'PENDING' && (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-bold rounded-md flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        Verifying Tax Location...
                      </span>
                    )}

                    {taxVerificationStatus === 'VERIFIED' && (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-md flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        Verified: {taxJurisdiction?.jurisdictionName} (Code: {taxJurisdiction?.taxCode})
                      </span>
                    )}

                    {taxVerificationStatus === 'FAILED' && (
                      <div className="flex items-center gap-1 text-[11px] text-red-600 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>DOR Lookup Fallback Active</span>
                        <button
                          type="button"
                          onClick={() => executeUnifiedTaxLookup(eventLocation)}
                          className="underline text-red-950 font-bold ml-1 hover:text-red-700 cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {taxVerificationStatus === 'IDLE' && (
                      <span className="text-[11px] text-slate-400 font-medium italic">
                        Enter service address to verify tax
                      </span>
                    )}
                  </div>
                </div>

                {/* Sales Tax Rate Control & Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-slate-700">Sales Tax Rate (%)</span>
                      <button
                        type="button"
                        onClick={() => executeUnifiedTaxLookup(eventLocation)}
                        disabled={taxVerificationStatus === 'PENDING'}
                        className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        title="Re-verify against WA DOR endpoint"
                      >
                        <RefreshCw className={`w-3 h-3 ${taxVerificationStatus === 'PENDING' ? 'animate-spin' : ''}`} />
                        <span>Auto-Sync</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={taxRatePct}
                        onChange={e => setTaxRatePct(parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white"
                      />
                      <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">%</span>
                    </div>
                  </div>

                  <div className="md:col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-center">
                    <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span className="truncate">{taxJurisdiction?.jurisdictionName || eventLocation || 'Unspecified Jurisdiction'}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600 mt-1">
                      <span>State Base: <strong>6.50%</strong></span>
                      <span>Local Add-on: <strong>{((taxRatePct - 6.5) > 0 ? (taxRatePct - 6.5).toFixed(2) : '0.00')}%</strong></span>
                      {taxJurisdiction?.taxCode && (
                        <span className="text-indigo-600 font-bold font-mono">DOR Code: {taxJurisdiction.taxCode}</span>
                      )}
                      {lastVerifiedAt && (
                        <span className="text-slate-400">Synced at {lastVerifiedAt}</span>
                      )}
                    </div>
                  </div>
                </div>

                {taxErrorMessage && (
                  <div className="p-3 bg-amber-500/10 border border-amber-400/40 rounded-xl flex items-start gap-2.5 text-amber-950">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold leading-snug">
                        {taxErrorMessage}
                      </p>
                      <p className="text-[11px] text-amber-800/80 mt-0.5">
                        Please verify the event street address or adjust the sales tax rate manually using the field above.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Travel Fees, Surcharges & Discounts Adjusters */}
              <div className="space-y-3.5 p-4 border border-slate-200 rounded-xl bg-white shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-amber-500" />
                      <span>Travel Fees, Surcharges & Discounts</span>
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      Toggle saved presets or add one-off custom financial adjusters
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPackageCRUDModal(true)}
                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 underline"
                  >
                    <span>⚙️ Manage Presets & Home Base</span>
                  </button>
                </div>

                {/* Preset Quick-Select Badges Library */}
                {feeDiscountPresets.length > 0 && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Quick-Select Saved Presets ({feeDiscountPresets.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {feeDiscountPresets.map(preset => {
                        const isSelected = adjusters.some(a => a.presetId === preset.id);
                        const isDiscount = preset.type === 'DISCOUNT';
                        const isTravel = preset.calculationType === 'per_mile' || preset.category === 'travel';

                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleTogglePresetAdjuster(preset)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                              isSelected
                                ? isDiscount
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                  : isTravel
                                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                  : 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs font-black'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                            }`}
                          >
                            <span className="text-[10px]">{isSelected ? '✓' : '+'}</span>
                            <span>{preset.name}</span>
                            <span className="text-[10px] font-normal opacity-90 font-mono">
                              {preset.calculationType === 'flat' && `($${preset.rate})`}
                              {preset.calculationType === 'percentage' && `(${preset.rate}%)`}
                              {preset.calculationType === 'per_guest' && `($${preset.rate}/guest)`}
                              {preset.calculationType === 'per_mile' && `($${preset.rate}/mi)`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Interactive Travel Mileage & Home Base Origin Routing Card (When Travel Fee is Active) */}
                {(() => {
                  const activeTravel = adjusters.find(a => a.calculationType === 'per_mile' || a.type === 'TRAVEL_FEE');
                  const matchingPreset = activeTravel?.presetId 
                    ? feeDiscountPresets.find(p => p.id === activeTravel.presetId) 
                    : feeDiscountPresets.find(p => p.calculationType === 'per_mile');
                  
                  if (!activeTravel && !matchingPreset) return null;
                  
                  const originAddressFull = homeBaseConfig.address 
                    ? `${homeBaseConfig.address}, ${homeBaseConfig.city}, ${homeBaseConfig.state} ${homeBaseConfig.zip}`
                    : '5420 Ballard Ave NW, Seattle, WA 98107';
                  
                  const destinationAddressFull = eventLocation || lead.eventLocation || 'Service Venue Location';
                  const estimatedOneWay = customTravelMilesOverride !== null 
                    ? customTravelMilesOverride 
                    : cateringService.estimateDistanceMiles(originAddressFull, destinationAddressFull);
                  
                  const totalMiles = travelIsRoundTrip ? (estimatedOneWay * 2) : estimatedOneWay;
                  const freeRadius = matchingPreset?.freeRadiusMiles ?? homeBaseConfig.defaultFreeRadiusMiles ?? 15;
                  const billableMiles = Math.max(0, totalMiles - freeRadius);
                  const ratePerMile = matchingPreset?.rate ?? homeBaseConfig.defaultTravelRatePerMile ?? 2.50;
                  const computedTravelFee = Math.round(billableMiles * ratePerMile * 100) / 100;

                  return (
                    <div className="p-3.5 bg-sky-50/70 border border-sky-200/90 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-sky-600 text-white rounded-lg">
                            <Navigation className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <p className="text-xs font-black text-sky-950">Home Base Origin & Travel Route</p>
                            <p className="text-[10px] text-sky-800">Automated driving distance resolution from commissary depot</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-sky-200 text-2xs font-bold">
                          <button
                            type="button"
                            onClick={() => setTravelIsRoundTrip(true)}
                            className={`px-2 py-0.5 rounded transition-all ${
                              travelIsRoundTrip ? 'bg-sky-600 text-white font-black' : 'text-slate-600'
                            }`}
                          >
                            Round-Trip (2x)
                          </button>
                          <button
                            type="button"
                            onClick={() => setTravelIsRoundTrip(false)}
                            className={`px-2 py-0.5 rounded transition-all ${
                              !travelIsRoundTrip ? 'bg-sky-600 text-white font-black' : 'text-slate-600'
                            }`}
                          >
                            One-Way
                          </button>
                        </div>
                      </div>

                      {/* Route Path Display */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white p-2.5 rounded-lg border border-sky-100">
                        <div>
                          <span className="text-[9px] font-black uppercase text-slate-400 block">Origin (Home Base Depot):</span>
                          <span className="font-bold text-slate-900 truncate block">
                            📍 {originAddressFull}
                          </span>
                        </div>

                        <div>
                          <span className="text-[9px] font-black uppercase text-slate-400 block">Destination (Event Venue):</span>
                          <span className="font-bold text-slate-900 truncate block">
                            🎯 {destinationAddressFull}
                          </span>
                        </div>
                      </div>

                      {/* Distance Math Breakdown */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <div>
                            <span className="text-[9px] font-bold uppercase text-slate-500 block">Trip Distance</span>
                            <span className="font-mono font-black text-slate-900">
                              {estimatedOneWay.toFixed(1)} mi ({totalMiles.toFixed(1)} mi total)
                            </span>
                          </div>

                          <span className="text-slate-300 font-light">|</span>

                          <div>
                            <span className="text-[9px] font-bold uppercase text-slate-500 block">Free Radius</span>
                            <span className="font-mono font-semibold text-slate-700">
                              {freeRadius} miles
                            </span>
                          </div>

                          <span className="text-slate-300 font-light">|</span>

                          <div>
                            <span className="text-[9px] font-bold uppercase text-slate-500 block">Billable Miles</span>
                            <span className="font-mono font-black text-sky-900">
                              {billableMiles.toFixed(1)} mi @ ${ratePerMile.toFixed(2)}/mi
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="text-[10px] font-bold text-slate-600 whitespace-nowrap">
                            Manual Miles Override:
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder={estimatedOneWay.toFixed(1)}
                            value={customTravelMilesOverride !== null ? customTravelMilesOverride : ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : parseFloat(e.target.value);
                              setCustomTravelMilesOverride(val);
                            }}
                            className="w-16 px-1.5 py-1 bg-white border border-sky-300 rounded text-xs font-bold text-center text-slate-900"
                            title="Override one-way distance in miles (for detours or ferry routes)"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Active Applied Adjusters List */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {adjusters.map(a => {
                    const { labelWithDetails, calcSubtitle } = getAdjusterFormattedDetails(a);
                    return (
                      <div key={a.id} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-slate-900 truncate">{labelWithDetails}</p>
                            {a.calculationType && (
                              <span className="text-[9px] font-mono px-1.5 py-0.2 bg-white border border-slate-200 rounded text-slate-600 font-bold uppercase">
                                {a.calculationType.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          <p className={`text-[10px] font-bold font-mono ${a.amount < 0 ? 'text-emerald-600' : 'text-slate-700'} mt-0.5`}>
                            {a.amount < 0 ? `-$${Math.abs(a.amount).toFixed(2)} Discount` : `+$${a.amount.toFixed(2)} Fee`}
                            <span className="text-slate-500 font-normal ml-1.5 font-sans">({calcSubtitle})</span>
                          </p>
                        </div>
                        <button onClick={() => removeAdjuster(a.id)} className="text-slate-300 hover:text-red-500 p-1 cursor-pointer shrink-0" title="Remove adjuster">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {adjusters.length === 0 && (
                    <div className="p-3 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                      No travel fees or discounts attached. Click any preset above or add a custom fee below.
                    </div>
                  )}
                </div>

                {/* Add Custom Adjuster Form */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newAdjusterType}
                      onChange={(e: any) => setNewAdjusterType(e.target.value)}
                      className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <option value="TRAVEL_FEE">Travel Fee</option>
                      <option value="DISCOUNT">Discount (-)</option>
                      <option value="SERVICE_FEE">Service Fee</option>
                      <option value="CUSTOM">Custom Adjuster</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Fee or discount description..."
                      value={newAdjusterLabel}
                      onChange={e => setNewAdjusterLabel(e.target.value)}
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="$"
                      value={newAdjusterAmount !== undefined && newAdjusterAmount !== null ? String(newAdjusterAmount) : ''}
                      onChange={e => {
                        const val = e.target.value;
                        if (val === '' || /^\d*\.?\d*$/.test(val)) {
                          setNewAdjusterAmount(val);
                        }
                      }}
                      onBlur={() => {
                        const parsed = parseFloat(String(newAdjusterAmount));
                        setNewAdjusterAmount(isNaN(parsed) ? 0 : parsed);
                      }}
                      className="w-20 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    />
                    <button
                      onClick={addAdjuster}
                      className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-2xs text-slate-500">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveFeeAsTruckPreset}
                        onChange={(e) => setSaveFeeAsTruckPreset(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Save as reusable preset to truck profile</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Expiration & Terms Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quote Valid Until Date
                  </label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={e => setValidUntil(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Terms & Calendar Lock Notes
                  </label>
                  <input
                    type="text"
                    value={paymentTermsNotes}
                    onChange={e => setPaymentTermsNotes(e.target.value)}
                    placeholder="e.g., 50% deposit required upon quote acceptance."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Comprehensive Financial Summary */}
              <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-medium text-slate-400">Base Menu Package:</span>
                  <span className="text-xs font-mono font-bold">${basePackageTotal.toFixed(2)}</span>
                </div>

                {selectedExtrasTotal > 0 && (
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-medium text-slate-400">Attached Add-On Upgrades:</span>
                    <span className="text-xs font-mono font-bold text-amber-400">+${selectedExtrasTotal.toFixed(2)}</span>
                  </div>
                )}

                {/* Itemized Adjustments (Fees / Discounts) */}
                {adjusters.length > 0 ? (
                  <div className="border-b border-slate-800 pb-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <span>Adjustments (Fees / Discounts) [{adjusters.length}]:</span>
                      <span className="font-mono">Amount</span>
                    </div>
                    {adjusters.map(a => {
                      const { labelWithDetails, calcSubtitle } = getAdjusterFormattedDetails(a);
                      return (
                        <div key={a.id} className="flex items-start justify-between gap-3 pl-2.5 border-l-2 border-amber-400/60 py-0.5">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-100 truncate">
                              {labelWithDetails}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {calcSubtitle}
                            </p>
                          </div>
                          <span className={`text-xs font-mono font-bold shrink-0 ${a.amount < 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                            {a.amount < 0 ? `-$${Math.abs(a.amount).toFixed(2)}` : `+$${a.amount.toFixed(2)}`}
                          </span>
                        </div>
                      );
                    })}
                    {adjusters.length > 1 && (
                      <div className="flex items-center justify-between pt-1 text-[11px] font-bold text-slate-400 border-t border-slate-800/80">
                        <span>Net Adjustments Total:</span>
                        <span className={`font-mono ${adjustmentsAmount < 0 ? 'text-emerald-400' : 'text-slate-200'}`}>
                          {adjustmentsAmount < 0 ? `-$${Math.abs(adjustmentsAmount).toFixed(2)}` : `+$${adjustmentsAmount.toFixed(2)}`}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  adjustmentsAmount !== 0 && (
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="text-xs font-medium text-slate-400">Adjustments (Fees / Discounts):</span>
                      <span className={`text-xs font-mono font-bold ${adjustmentsAmount < 0 ? 'text-emerald-400' : 'text-slate-200'}`}>
                        {adjustmentsAmount < 0 ? `-$${Math.abs(adjustmentsAmount).toFixed(2)}` : `+$${adjustmentsAmount.toFixed(2)}`}
                      </span>
                    </div>
                  )
                )}

                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-medium text-slate-400">Taxable Subtotal:</span>
                  <span className="text-xs font-mono font-bold">${taxableSubtotal.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-medium text-slate-400">
                    WA State & Local Sales Tax ({taxRatePct.toFixed(2)}%):
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-300">+${taxAmount.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between pt-1 text-sm font-bold">
                  <span className="text-amber-400">Total Contract Value:</span>
                  <span className="text-xl font-black font-mono text-white">${totalAmount.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                  <span className="text-emerald-400 font-semibold">50% Deposit Due to Lock Slot:</span>
                  <span className="font-black font-mono text-emerald-400">${depositDueAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Bottom Action Controls */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Menu & Headcount</span>
                </button>

                <button
                  type="button"
                  disabled={compiling || totalAmount <= 0}
                  onClick={handleCompileAndDispatch}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  {compiling ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Compiling Quote & Tax...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Compile & Generate Public Proposal Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Package & Preset Management Modal */}
      {showPackageCRUDModal && (
        <SavedPackagesCRUDManager
          truckId={activeTruckId}
          truckName={availableTrucks.find(t => t.id === activeTruckId)?.name}
          trucks={availableTrucks}
          onSelectTruck={(nextTid) => setActiveTruckId(nextTid)}
          onClose={() => {
            setShowPackageCRUDModal(false);
            loadPackagesAndPresets();
          }}
          onSelectPackageForBid={(pkg) => {
            if (pkg.truckId && pkg.truckId !== activeTruckId) {
              setActiveTruckId(pkg.truckId);
            }
            handlePackageChange(pkg.id);
            setShowPackageCRUDModal(false);
          }}
        />
      )}
    </div>
  );
}
