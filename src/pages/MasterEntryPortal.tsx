import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  Edit3,
  Sliders,
  Camera,
  Lock,
  Unlock,
  Compass,
  LogIn,
  ShieldCheck,
  Clock,
  Users,
  Calendar,
  MapPin,
  CheckCircle2,
  UtensilsCrossed,
  Building2,
  Truck,
  Loader2,
  AlertCircle,
  ExternalLink,
  Award,
  ChefHat,
  Phone
} from 'lucide-react';
import { EditableText } from '../components/common/EditableText';
import { useAuth } from '../firebase';
import { useCmsEditMode } from '../context/CmsEditModeContext';
import { PortalCmsQuickEditModal } from '../components/admin/PortalCmsQuickEditModal';
import { PortalPhotoManagerModal } from '../components/admin/PortalPhotoManagerModal';
import { PORTAL_ARTWORK_CONFIGS } from '../data/portalArtworkData';
import { siteCopyService } from '../services/siteCopyService';
import { LiveAddressLookup, AddressSuggestion } from '../components/common/LiveAddressLookup';
import { SleekDatePicker, SleekTimePicker, formatPrettyDisplayDate, formatTime12h } from '../components/common/SleekDatePicker';
import { normalizeAndSplitAddress } from '../services/addressNormalizer';
import { verifyAddressTaxUnified } from '../services/unifiedTaxLookupMiddleware';
import { calculateLocalWaDorSalesTax } from '../services/taxService';
import { cateringService } from '../services/cateringService';
import { bookingRequestService } from '../services/bookingRequestService';

const HERO_BACKDROP_IMAGE = '/assets/catering-festival-editorial.jpg';

function formatUsPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function getDefaultFutureDate(daysAhead = 14): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveEditorialPhoto(savedUrl: string | undefined, defaultPhoto: string): string {
  if (!savedUrl) return defaultPhoto;
  const lower = savedUrl.toLowerCase();
  // Upgrade legacy cartoon SVG artwork and mismatched stock photo IDs to curated editorial photography
  if (
    lower.endsWith('.svg') ||
    lower.includes('cartoon') ||
    lower.includes('graphic') ||
    lower.includes('photo-1565120130276-dfbd9a7a3ad7') ||
    lower.includes('photo-1555396273-367ea4eb4db5')
  ) {
    return defaultPhoto;
  }
  return savedUrl;
}

/**
 * Editorial photography frame with smooth hover zoom, dark luxury gradient scrim,
 * fallback handling, and Super Admin photo customization control.
 */
function EditorialPhotoFrame({
  src,
  fallbackSrc,
  alt,
  containerClass = 'h-64 w-full',
  badgeText,
  badgeKey,
  onEditPhoto,
  showEditControl = false,
  scrimClass = 'from-slate-950/85 via-slate-950/25 to-transparent'
}: {
  src: string;
  fallbackSrc: string;
  alt: string;
  containerClass?: string;
  badgeText?: string;
  badgeKey?: string;
  onEditPhoto?: () => void;
  showEditControl?: boolean;
  scrimClass?: string;
}) {
  const [imgSrc, setImgSrc] = useState(src);
  const [hasError, setHasError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setImgSrc(src);
    setHasError(false);
    if (imgRef.current?.complete) {
      setLoaded(true);
    }
  }, [src]);

  const handleError = () => {
    if (!hasError && fallbackSrc && imgSrc !== fallbackSrc) {
      setImgSrc(fallbackSrc);
      setHasError(true);
    }
  };

  return (
    <div className={`relative overflow-hidden bg-slate-900 ${containerClass} group/banner`}>
      {!loaded && (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 animate-pulse" />
      )}
      <img
        ref={imgRef}
        src={imgSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="eager"
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`w-full h-full object-cover transition-all duration-700 ease-out group-hover:scale-105 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className={`absolute inset-0 bg-gradient-to-t ${scrimClass} pointer-events-none`} />

      {badgeKey && badgeText && (
        <div className="absolute top-4 left-4 z-20">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.14em] bg-slate-950/75 text-amber-300 border border-amber-400/30 backdrop-blur-md shadow-sm">
            <EditableText
              copyKey={badgeKey}
              defaultText={badgeText}
              as="span"
              label={`${alt} Badge`}
            />
          </span>
        </div>
      )}

      {showEditControl && onEditPhoto && (
        <div className="absolute top-3 right-3 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEditPhoto();
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-950/85 hover:bg-amber-500 hover:text-slate-950 text-white backdrop-blur-md border border-white/15 transition-all flex items-center gap-1.5 shadow-lg cursor-pointer opacity-90 sm:opacity-0 group-hover/banner:opacity-100 focus:opacity-100"
            title="Change photo"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span>Customize Photo</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function MasterEntryPortal() {
  const navigate = useNavigate();
  const { currentUser, userProfile, isSuperAdmin } = useAuth();
  const {
    isCmsEditModeActive,
    toggleCmsEditMode,
    disableNavigationInEditMode,
    toggleDisableNavigation
  } = useCmsEditMode();

  const [showQuickEditModal, setShowQuickEditModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [selectedPhotoCardId, setSelectedPhotoCardId] = useState<string>('private-party');
  const [liveImages, setLiveImages] = useState<Record<string, string>>({});

  // Hero Catering Lead Capture Form State
  const [eventMode, setEventMode] = useState<'PRIVATE_CATERING' | 'PUBLIC_EVENT'>('PRIVATE_CATERING');
  const [eventDate, setEventDate] = useState<string>(() => getDefaultFutureDate(14));
  const [serviceStartTime, setServiceStartTime] = useState<string>('11:30');
  const [serviceEndTime, setServiceEndTime] = useState<string>('14:00');
  const [guestCount, setGuestCount] = useState<string>('75');
  const [eventLocation, setEventLocation] = useState<string>('');
  const [venueStreet, setVenueStreet] = useState<string>('');
  const [venueSuite, setVenueSuite] = useState<string>('');
  const [venueCity, setVenueCity] = useState<string>('');
  const [venueState, setVenueState] = useState<string>('WA');
  const [venueZip, setVenueZip] = useState<string>('');
  const [venueLat, setVenueLat] = useState<number | undefined>(undefined);
  const [venueLng, setVenueLng] = useState<number | undefined>(undefined);

  // Automatic Destination Sales Tax State (USPS CASS + WA DOR GIS)
  const [taxRatePct, setTaxRatePct] = useState<number | null>(null);
  const [taxJurisdictionName, setTaxJurisdictionName] = useState<string>('');
  const [taxJurisdictionCode, setTaxJurisdictionCode] = useState<string>('');
  const [stateTaxRatePct, setStateTaxRatePct] = useState<number>(6.5);
  const [localTaxRatePct, setLocalTaxRatePct] = useState<number>(0);
  const [isLookingUpTax, setIsLookingUpTax] = useState<boolean>(false);

  const [clientName, setClientName] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');
  const [eventNotes, setEventNotes] = useState<string>('');
  const [honeypot, setHoneypot] = useState<string>('');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [submittedLead, setSubmittedLead] = useState<{
    id: string;
    clientAccessToken: string;
    eventDate: string;
    serviceStartTime: string;
    serviceEndTime: string;
    guestCount: number;
    eventLocation: string;
    clientEmail: string;
    clientPhone: string;
    taxRatePct: number | null;
    taxJurisdictionName: string;
    taxJurisdictionCode: string;
  } | null>(null);

  // Pre-fill authenticated user info when available
  useEffect(() => {
    if (currentUser?.email && !clientEmail) {
      setClientEmail(currentUser.email);
    }
    if ((userProfile?.name || currentUser?.displayName) && !clientName) {
      setClientName(userProfile?.name || currentUser?.displayName || '');
    }
    if (userProfile?.phone && !clientPhone) {
      setClientPhone(formatUsPhoneInput(userProfile.phone));
    }
  }, [currentUser, userProfile]);

  // Automatic 2-stage destination sales tax rate lookup when address changes
  useEffect(() => {
    const addr = (eventLocation || venueStreet || '').trim();
    if (!addr && !venueCity && !venueZip) {
      setTaxRatePct(null);
      setTaxJurisdictionName('');
      setTaxJurisdictionCode('');
      setIsLookingUpTax(false);
      return;
    }

    const estimatedSubtotal = Math.max(1, Number(guestCount) || 75) * 25;

    // 1. Instant synchronous WA DOR matrix resolution
    try {
      const localRes = calculateLocalWaDorSalesTax({
        address: addr,
        street: venueStreet,
        city: venueCity,
        state: venueState || 'WA',
        zip: venueZip,
        subtotalAmount: estimatedSubtotal,
        allowUnverified: true,
      });
      if (localRes && typeof localRes.combinedRatePct === 'number') {
        setTaxRatePct(localRes.combinedRatePct);
        setTaxJurisdictionName(localRes.jurisdictionName || `${localRes.city || 'WA'} Jurisdiction`);
        setTaxJurisdictionCode(localRes.taxCode || '');
        setStateTaxRatePct(localRes.stateRatePct ?? 6.5);
        setLocalTaxRatePct((localRes.cityRatePct || 0) + (localRes.countyRatePct || 0));
      }
    } catch {
      // Fall through to async live lookup
    }

    // 2. Live 2-Stage USPS CASS + WA DOR GIS verification
    let cancelled = false;
    if (addr.length >= 4 || venueZip.length >= 5) {
      setIsLookingUpTax(true);
      verifyAddressTaxUnified({
        address: addr,
        street: venueStreet,
        city: venueCity,
        state: venueState || 'WA',
        zip: venueZip,
        lat: venueLat,
        lng: venueLng,
        subtotalAmount: estimatedSubtotal,
      })
        .then((res) => {
          if (cancelled) return;
          if (res && res.verified) {
            setTaxRatePct(res.ratePct);
            setTaxJurisdictionName(res.jurisdictionName || `${res.city || 'WA'} Jurisdiction`);
            setTaxJurisdictionCode(res.locationCode || '');
            setStateTaxRatePct(res.stateRatePct ?? 6.5);
            setLocalTaxRatePct(res.localRatePct ?? Math.max(0, Number((res.ratePct - (res.stateRatePct ?? 6.5)).toFixed(3))));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsLookingUpTax(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [eventLocation, venueStreet, venueCity, venueState, venueZip, venueLat, venueLng, guestCount]);

  const { top: topPortalConfig, services: serviceConfigs } = PORTAL_ARTWORK_CONFIGS;

  const privatePartyConfig = useMemo(
    () => serviceConfigs.find((s) => s.id === 'private-party') || serviceConfigs[0],
    [serviceConfigs]
  );
  const publicEventConfig = useMemo(
    () => serviceConfigs.find((s) => s.id === 'public-event') || serviceConfigs[1],
    [serviceConfigs]
  );
  const hostPropertyConfig = useMemo(
    () => serviceConfigs.find((s) => s.id === 'host-property') || serviceConfigs[2],
    [serviceConfigs]
  );
  const registerTruckConfig = useMemo(
    () => serviceConfigs.find((s) => s.id === 'register-truck') || serviceConfigs[3],
    [serviceConfigs]
  );

  useEffect(() => {
    const unsubscribe = siteCopyService.subscribeToAllCopyBlocks((blocks) => {
      const map: Record<string, string> = {};
      if (blocks['portal.card1_image']?.content) map['portal.card1_image'] = blocks['portal.card1_image'].content;
      if (blocks['portal.card2_image']?.content) map['portal.card2_image'] = blocks['portal.card2_image'].content;
      if (blocks['portal.card3_image']?.content) map['portal.card3_image'] = blocks['portal.card3_image'].content;
      if (blocks['portal.card4_image']?.content) map['portal.card4_image'] = blocks['portal.card4_image'].content;
      if (blocks['portal.card5_image']?.content) map['portal.card5_image'] = blocks['portal.card5_image'].content;
      setLiveImages(map);
    });
    return () => unsubscribe();
  }, []);

  const isEditModeDisabledNav = isSuperAdmin && isCmsEditModeActive && disableNavigationInEditMode;

  const handlePortalClick = (e: React.MouseEvent | React.KeyboardEvent, route: string) => {
    if (isEditModeDisabledNav) {
      if ('preventDefault' in e) e.preventDefault();
      if ('stopPropagation' in e) e.stopPropagation();
      return;
    }

    const target = e.target as HTMLElement;
    if (
      target.closest('.editable-text-wrapper') ||
      target.closest('[data-editable-text]') ||
      target.closest('[data-editable-button]') ||
      target.closest('.group\\/cms') ||
      target.closest('button[title*="Edit"]') ||
      target.closest('button[title*="Change"]') ||
      target.closest('button[title*="Customize"]') ||
      target.closest('button') ||
      target.closest('input') ||
      target.closest('textarea')
    ) {
      if (e.type === 'click') {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    const cleanRoute = route === '/locations?view=split' ? '/locations' : route;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    navigate(cleanRoute);
  };

  const handleOpenPhotoManager = (cardId: string = 'private-party') => {
    setSelectedPhotoCardId(cardId);
    setShowPhotoModal(true);
  };

  const buildFullPlannerUrl = () => {
    const params = new URLSearchParams();
    params.set('type', eventMode === 'PUBLIC_EVENT' ? 'public' : 'private');
    if (eventDate) params.set('date', eventDate);
    if (serviceStartTime) params.set('startTime', serviceStartTime);
    if (serviceEndTime) params.set('endTime', serviceEndTime);
    if (guestCount && Number(guestCount) > 0) params.set('guests', String(Math.round(Number(guestCount))));
    if (eventLocation.trim()) params.set('address', eventLocation.trim());
    if (venueCity.trim()) params.set('city', venueCity.trim());
    if (clientPhone.trim()) params.set('phone', clientPhone.trim());
    return `/catering?${params.toString()}`;
  };

  const handleQuickAddressSelect = (address: AddressSuggestion) => {
    const selectedStreet = (address.street || address.formatted || address.displayLabel || '').trim();
    const fullDisp = (address.formatted || address.displayLabel || address.fullAddress || selectedStreet).trim();
    if (!fullDisp) {
      setEventLocation('');
      setVenueStreet('');
      setVenueSuite('');
      setVenueCity('');
      setVenueState('WA');
      setVenueZip('');
      setVenueLat(undefined);
      setVenueLng(undefined);
      return;
    }

    setEventLocation(fullDisp);
    setVenueStreet(selectedStreet);
    setVenueSuite(address.suite || '');

    let cityVal = address.city || '';
    let stateVal = address.state || '';
    let zipVal = address.zip || '';

    if (!cityVal || !zipVal || !stateVal) {
      const parsed = normalizeAndSplitAddress(fullDisp);
      if (!cityVal) cityVal = parsed.city;
      if (!stateVal) stateVal = parsed.state;
      if (!zipVal) zipVal = parsed.zip;
    }

    setVenueCity(cityVal);
    setVenueState(stateVal || 'WA');
    setVenueZip(zipVal);
    setVenueLat(typeof address.lat === 'number' ? address.lat : undefined);
    setVenueLng(typeof (address.lng ?? address.lon) === 'number' ? (address.lng ?? address.lon) : undefined);
    setLeadError(null);
  };

  const handleHeroLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    if (honeypot.trim().length > 0) {
      return;
    }

    const trimmedName = clientName.trim();
    const trimmedEmail = clientEmail.trim().toLowerCase();
    const trimmedPhone = clientPhone.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');
    const trimmedLocation = eventLocation.trim();
    const parsedGuests = Math.max(1, Math.round(Number(guestCount) || 50));

    if (!eventDate) {
      setLeadError('Please choose an event date.');
      return;
    }
    if (eventDate < getTodayIso()) {
      setLeadError('Please select today or a future event date.');
      return;
    }
    if (!serviceStartTime || !serviceEndTime) {
      setLeadError('Please choose both an event start time and end time.');
      return;
    }
    if (!trimmedLocation) {
      setLeadError('Please search and select your event venue address so we can calculate local sales tax.');
      return;
    }
    if (!trimmedName) {
      setLeadError('Please enter your name so trucks know who to address their proposals to.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setLeadError('Please enter a valid email address to receive your catering proposals.');
      return;
    }
    if (phoneDigits.length < 10) {
      setLeadError('Please enter a valid 10-digit phone number so food trucks can coordinate event arrival.');
      return;
    }

    setSubmittingLead(true);
    try {
      const parsedFallback = normalizeAndSplitAddress(trimmedLocation);
      const resolvedStreet = venueStreet.trim() || parsedFallback.street || trimmedLocation.split(',')[0]?.trim() || trimmedLocation;
      const resolvedCity = venueCity.trim() || parsedFallback.city || 'Bellevue';
      const resolvedState = venueState.trim() || parsedFallback.state || 'WA';
      const resolvedZip = venueZip.trim() || parsedFallback.zip || '';

      const fullStartTime = `${eventDate}T${serviceStartTime}`;
      const fullEndTime = `${eventDate}T${serviceEndTime}`;
      const estimatedBudgetPerPerson = 25;
      const estimatedTotalBudget = parsedGuests * estimatedBudgetPerPerson;
      const eventTitle =
        eventMode === 'PUBLIC_EVENT'
          ? `Public Event / Rally (${resolvedCity})`
          : eventNotes.trim()
          ? `${eventNotes.trim().slice(0, 60)} (${trimmedName})`
          : `Private Event Catering (${trimmedName})`;

      // Ensure we have the latest destination tax rate resolved even if user submitted immediately
      let finalTaxRatePct = taxRatePct;
      let finalTaxJurisdictionName = taxJurisdictionName;
      let finalTaxJurisdictionCode = taxJurisdictionCode;
      let finalStateTaxRatePct = stateTaxRatePct;
      let finalLocalTaxRatePct = localTaxRatePct;

      if (finalTaxRatePct === null) {
        try {
          const taxRes = await verifyAddressTaxUnified({
            address: trimmedLocation,
            street: resolvedStreet,
            city: resolvedCity,
            state: resolvedState,
            zip: resolvedZip,
            lat: venueLat,
            lng: venueLng,
            subtotalAmount: estimatedTotalBudget,
          });
          if (taxRes?.verified) {
            finalTaxRatePct = taxRes.ratePct;
            finalTaxJurisdictionName = taxRes.jurisdictionName || `${resolvedCity} Jurisdiction`;
            finalTaxJurisdictionCode = taxRes.locationCode || '';
            finalStateTaxRatePct = taxRes.stateRatePct ?? 6.5;
            finalLocalTaxRatePct = taxRes.localRatePct ?? 0;
          }
        } catch {
          // Non-blocking fallback
        }
      }

      // Direct Firestore write via cateringService (works for both signed-in users and guests, on dev & Firebase Hosting)
      const created = await cateringService.createInquiry({
        clientName: trimmedName,
        clientEmail: trimmedEmail,
        clientPhone: trimmedPhone,
        ...(currentUser?.uid ? { userId: currentUser.uid, clientUserId: currentUser.uid } : {}),
        eventAddress: trimmedLocation,
        venueStreet: resolvedStreet,
        venueSuite: venueSuite.trim() || undefined,
        venueCity: resolvedCity,
        venueState: resolvedState,
        venueZip: resolvedZip || undefined,
        ...(typeof venueLat === 'number' ? { venueLat } : {}),
        ...(typeof venueLng === 'number' ? { venueLng } : {}),
        ...(finalTaxRatePct !== null ? { taxRatePct: finalTaxRatePct } : {}),
        ...(finalTaxJurisdictionName ? { taxJurisdictionName: finalTaxJurisdictionName } : {}),
        ...(finalTaxJurisdictionCode ? { taxJurisdictionCode: finalTaxJurisdictionCode } : {}),
        ...(finalTaxRatePct !== null ? { stateTaxRatePct: finalStateTaxRatePct, localTaxRatePct: finalLocalTaxRatePct } : {}),
        eventDate,
        serviceDate: eventDate,
        eventType: eventMode === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering',
        eventTypeCategory: eventMode,
        eventTitle,
        target_budget: estimatedTotalBudget,
        min_trucks_required: Math.max(1, Math.ceil(parsedGuests / 100)),
        headcount: parsedGuests,
        budgetType: 'PER_PERSON',
        budgetAmount: estimatedBudgetPerPerson,
        serviceStartTime: fullStartTime,
        serviceEndTime: fullEndTime,
        drinksNeeded: true,
        dietaryPreferences: ['Vegetarian Options', 'Gluten-Free Options'],
        specialRequests: eventNotes.trim(),
      });

      // Mirror into booking_requests queue for signed-in users (best-effort)
      if (currentUser) {
        bookingRequestService
          .createRfpBookingRequest({
            eventDesignation: eventMode,
            eventType: eventTitle,
            targetDate: eventDate,
            serviceStartTime,
            serviceEndTime,
            eventAddress: trimmedLocation,
            venueStreet: resolvedStreet,
            venueSuite: venueSuite.trim(),
            venueCity: resolvedCity,
            venueState: resolvedState,
            venueZip: resolvedZip,
            headcount: parsedGuests,
            budgetType: 'PER_PERSON',
            budgetAmount: estimatedBudgetPerPerson,
            calculatedTotalBudget: estimatedTotalBudget,
            calculatedPerPersonRate: estimatedBudgetPerPerson,
            dietaryPreferences: ['Vegetarian Options', 'Gluten-Free Options'],
            parkingDetails: '',
            loadInInstructions: '',
            speedOfService: 'standard',
            specialRequests: eventNotes.trim(),
            organizerName: trimmedName,
            organizerEmail: trimmedEmail,
            organizerPhone: trimmedPhone,
            clientAccessToken: created.clientAccessToken,
          })
          .catch(() => {});
      }

      setSubmittedLead({
        id: created.id,
        clientAccessToken: created.clientAccessToken,
        eventDate,
        serviceStartTime,
        serviceEndTime,
        guestCount: parsedGuests,
        eventLocation: trimmedLocation,
        clientEmail: trimmedEmail,
        clientPhone: trimmedPhone,
        taxRatePct: finalTaxRatePct,
        taxJurisdictionName: finalTaxJurisdictionName,
        taxJurisdictionCode: finalTaxJurisdictionCode,
      });
    } catch (err: any) {
      let friendlyMsg = 'Something went wrong submitting your catering request. Please try again.';
      if (err?.message && !err.message.startsWith('{')) {
        friendlyMsg = err.message;
      }
      setLeadError(friendlyMsg);
    } finally {
      setSubmittingLead(false);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-[#FAFAF8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ================================================================= */}
      {/* SUPER ADMIN CMS TOOLBAR (Compact, Refined Dark-Glass Strip)       */}
      {/* ================================================================= */}
      {isSuperAdmin && (
        <div className="w-full bg-slate-950 border-b border-amber-500/20">
          <div className="max-w-[1800px] mx-auto px-5 sm:px-8 lg:px-12 2xl:px-16 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-400">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Portal CMS Controls</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={toggleCmsEditMode}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isCmsEditModeActive
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/10 text-slate-200 border border-white/10 hover:bg-white/15'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Inline CMS Edit: {isCmsEditModeActive ? 'ON' : 'OFF'}</span>
              </button>

              {isCmsEditModeActive && (
                <button
                  type="button"
                  onClick={toggleDisableNavigation}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    disableNavigationInEditMode
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-white/10 text-slate-300 border-white/10'
                  }`}
                >
                  {disableNavigationInEditMode ? (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Links: {disableNavigationInEditMode ? 'Paused' : 'Active'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleOpenPhotoManager('private-party');
                }}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>Customize Photos</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowQuickEditModal(true);
                }}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Quick Edit Copy</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 1. CONDENSED FOOD TRUCK & CATERING HUB HERO + QUICK PROPOSAL      */}
      {/* ================================================================= */}
      <section className="relative flex-1 overflow-hidden bg-[#090C12] text-white flex items-center">
        {/* Bespoke Atmospheric Editorial Backdrop + Subtle Grid Graphics */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src={HERO_BACKDROP_IMAGE}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-40 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090C12]/95 via-[#090C12]/80 to-[#090C12]/55" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090C12] via-transparent to-[#090C12]/60" />
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(251, 191, 36, 0.8) 1px, transparent 0)',
              backgroundSize: '28px 28px'
            }}
          />
          <div className="absolute -top-36 -left-24 w-[460px] h-[460px] rounded-full bg-amber-500/12 blur-3xl" />
          <div className="absolute -bottom-40 right-1/4 w-[420px] h-[420px] rounded-full bg-orange-500/10 blur-3xl" />
          <div className="absolute top-1/3 left-1/3 w-[320px] h-[320px] rounded-full bg-emerald-500/6 blur-3xl" />
        </div>

        <div className="relative z-10 max-w-[1800px] mx-auto w-full px-5 sm:px-8 lg:px-12 2xl:px-16 py-6 sm:py-8 lg:py-10 2xl:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 2xl:gap-14 items-center">
            {/* LEFT COLUMN: Clear Hub Identity + 4-Audience Interactive Grid */}
            <div className="lg:col-span-7 space-y-5 xl:space-y-6">
              {/* Brand Kicker */}
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold uppercase tracking-[0.18em] shadow-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
                <EditableText
                  copyKey="portal.hub_hero_badge"
                  defaultText="Food Truck & Catering Hub"
                  as="span"
                  label="Entry Portal Hub Badge"
                />
              </div>

              {/* Bold Fluid Editorial Headline & Value Prop */}
              <div className="space-y-3">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] xl:text-[3.3rem] 2xl:text-[3.75rem] font-extrabold tracking-tight text-white leading-[1.06]">
                  <EditableText
                    copyKey="portal.hub_hero_headline"
                    defaultText="One Hub for Food Truck Catering, Hosting & Live Street Eats."
                    as="span"
                    label="Entry Portal Hub Headline"
                  />
                </h1>
                <EditableText
                  copyKey="portal.hub_hero_subtext"
                  defaultText="Compare free multi-truck catering bids for your event, host rotating lunch trucks at your property, grow your truck's bookings, or track where trucks are parked today."
                  as="p"
                  className="text-base sm:text-lg xl:text-[1.15rem] text-slate-200/90 leading-relaxed max-w-3xl font-normal block"
                  multiline
                  label="Entry Portal Hub Subtext"
                />
              </div>

              {/* 4-Audience Interactive Hub Grid — Fluid Scale & Prominent Readable Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 xl:gap-5 pt-1">
                {[
                  {
                    id: 'catering',
                    route: '/catering',
                    badge: 'Event Planners',
                    title: 'Book Event Catering',
                    desc: 'Weddings, corporate lunches & festivals. Compare free custom truck proposals.',
                    cta: 'Open 5-Step Planner',
                    image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
                    fallbackImage: '/assets/catering-festival-editorial.jpg',
                    icon: UtensilsCrossed,
                    accentBorder: 'hover:border-amber-400/80',
                    iconBg: 'bg-amber-500/25 border-amber-400/50 text-amber-300',
                    badgeColor: 'text-amber-300',
                    btnStyle: 'bg-amber-500/15 border-amber-400/40 text-amber-200 group-hover:bg-amber-400 group-hover:border-amber-400 group-hover:text-slate-950'
                  },
                  {
                    id: 'host',
                    route: '/host-property',
                    badge: 'Location Managers',
                    title: 'Host Food Trucks',
                    desc: 'Bring vetted, insured trucks to your office park, apartment, or venue.',
                    cta: 'Partner as a Host',
                    image: 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1200&q=80',
                    fallbackImage: '/assets/live-street-map-editorial.jpg',
                    icon: Building2,
                    accentBorder: 'hover:border-emerald-400/80',
                    iconBg: 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300',
                    badgeColor: 'text-emerald-300',
                    btnStyle: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 group-hover:bg-emerald-400 group-hover:border-emerald-400 group-hover:text-slate-950'
                  },
                  {
                    id: 'owners',
                    route: '/register-truck',
                    badge: 'Food Truck Owners',
                    title: 'Grow Your Fleet',
                    desc: 'Claim your truck profile, bid on catering RFPs & book daily shifts.',
                    cta: 'Join Vendor Network',
                    image: 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1200&q=80',
                    fallbackImage: '/assets/catering-festival-editorial.jpg',
                    icon: Truck,
                    accentBorder: 'hover:border-indigo-400/80',
                    iconBg: 'bg-indigo-500/25 border-indigo-400/50 text-indigo-300',
                    badgeColor: 'text-indigo-300',
                    btnStyle: 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200 group-hover:bg-indigo-400 group-hover:border-indigo-400 group-hover:text-slate-950'
                  },
                  {
                    id: 'foodies',
                    route: '/locations',
                    badge: 'Foodies & Locals',
                    title: 'Find Open Trucks Today',
                    desc: 'Explore live street schedules, neighborhood pods, menus & specials.',
                    cta: 'View Live Map',
                    image: '/assets/live-street-map-editorial.jpg',
                    fallbackImage: '/assets/catering-festival-editorial.jpg',
                    icon: Compass,
                    accentBorder: 'hover:border-rose-400/80',
                    iconBg: 'bg-rose-500/25 border-rose-400/50 text-rose-300',
                    badgeColor: 'text-rose-300',
                    btnStyle: 'bg-rose-500/15 border-rose-400/40 text-rose-200 group-hover:bg-rose-400 group-hover:border-rose-400 group-hover:text-slate-950'
                  }
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <Link
                      key={card.id}
                      to={card.route}
                      onClick={(e) => {
                        if (isEditModeDisabledNav) {
                          e.preventDefault();
                          return;
                        }
                        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                      }}
                      className={`group text-left rounded-2xl overflow-hidden bg-[#0F1523] border border-white/15 ${card.accentBorder} transition-all duration-200 transform-gpu flex flex-col justify-between cursor-pointer shadow-xl hover:shadow-2xl hover:-translate-y-1`}
                    >
                      {/* Editorial Photography Header (Zero-Seam Solid Stop into #0F1523) */}
                      <div className="relative h-24 sm:h-28 xl:h-32 2xl:h-36 w-full overflow-hidden bg-[#0F1523]">
                        <img
                          src={card.image}
                          alt={card.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied) return;
                            img.dataset.fallbackApplied = '1';
                            img.src = card.fallbackImage;
                          }}
                          className="w-full h-full object-cover object-center opacity-90 group-hover:opacity-100 group-hover:scale-105 transform-gpu transition-transform duration-500"
                        />
                        <div
                          className="absolute inset-x-0 -top-px -bottom-1 pointer-events-none"
                          style={{
                            background:
                              'linear-gradient(to top, #0F1523 0%, #0F1523 6%, rgba(15, 21, 35, 0.55) 52%, rgba(15, 21, 35, 0) 100%)'
                          }}
                        />
                        <div className="absolute bottom-2.5 left-4 right-4 z-10 flex items-center gap-2.5">
                          <div className={`p-2 rounded-xl border backdrop-blur-md shrink-0 shadow-sm ${card.iconBg}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className={`text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] truncate ${card.badgeColor}`}>
                            {card.badge}
                          </span>
                        </div>
                      </div>

                      <div className="relative z-10 -mt-px bg-[#0F1523] p-4 sm:p-5 pt-3 flex-1 flex flex-col justify-between gap-3.5">
                        <div>
                          <h2 className="font-display text-lg xl:text-xl font-bold text-white leading-snug">
                            {card.title}
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mt-1 line-clamp-2">
                            {card.desc}
                          </p>
                        </div>

                        {/* High-Readability Pill Action Button */}
                        <div
                          className={`w-full py-2.5 px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between transition-all duration-200 ${card.btnStyle}`}
                        >
                          <span>{card.cta}</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Glassmorphic 3-Step Catering Promise Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 rounded-2xl bg-white/[0.045] border border-white/12 px-4 py-3.5 sm:px-5 backdrop-blur-xs">
                {[
                  { num: '01', title: '60-Sec Request', sub: 'No account needed' },
                  { num: '02', title: 'Compare Bids', sub: 'Vetted, insured trucks' },
                  { num: '03', title: 'Book Direct', sub: 'Zero booking markups' }
                ].map((step) => (
                  <div key={step.num} className="flex items-center gap-3">
                    <span className="font-display text-xl xl:text-2xl font-extrabold text-amber-400 leading-none shrink-0">
                      {step.num}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-white truncate">{step.title}</div>
                      <div className="text-xs text-slate-300/80 truncate">{step.sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT COLUMN: Streamlined, Spacious Quick Catering Proposal Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xl shadow-black/50 border border-slate-200/80 dark:border-slate-800 overflow-visible">
                {/* Gold Editorial Accent Rule */}
                <div className="h-2 w-full rounded-t-3xl bg-gradient-to-r from-amber-600 via-amber-400 to-orange-500" />

                <div className="p-5 sm:p-6 xl:p-7">
                  {submittedLead ? (
                    /* INSTANT CONFIRMATION STATE */
                    <div className="py-4 text-center space-y-5">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-emerald-600 dark:text-emerald-400">
                          Catering Request Received
                        </span>
                        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                          Your Proposals Are Underway
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          We&apos;ve logged your event for <strong className="text-slate-900 dark:text-white">{submittedLead.guestCount} guests</strong> at{' '}
                          <strong className="text-slate-900 dark:text-white">{submittedLead.eventLocation}</strong> on{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {formatPrettyDisplayDate(submittedLead.eventDate)} ({formatTime12h(submittedLead.serviceStartTime)} – {formatTime12h(submittedLead.serviceEndTime)})
                          </strong>
                          . Vetted trucks will send tailored quotes to{' '}
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{submittedLead.clientEmail}</span>
                          {submittedLead.clientPhone ? ` & ${submittedLead.clientPhone}` : ''}.
                        </p>
                        {submittedLead.taxRatePct !== null && (
                          <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Destination Tax Locked: {submittedLead.taxRatePct}%
                              {submittedLead.taxJurisdictionName ? ` · ${submittedLead.taxJurisdictionName}` : ''}
                              {submittedLead.taxJurisdictionCode ? ` (#${submittedLead.taxJurisdictionCode})` : ''}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/catering/portal/${submittedLead.clientAccessToken}`)}
                          className="w-full py-3 px-4 rounded-xl bg-slate-950 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                        >
                          <span>Open My Private Catering Vault</span>
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSubmittedLead(null);
                            setEventNotes('');
                          }}
                          className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Submit Another Event Inquiry
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* INSTANT LEAD CAPTURE FORM */
                    <form onSubmit={handleHeroLeadSubmit} className="space-y-3.5">
                      {/* Honeypot field for spam protection */}
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        className="hidden"
                        aria-hidden="true"
                      />

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h2 className="font-display text-xl sm:text-2xl xl:text-[1.6rem] font-bold text-slate-900 dark:text-white leading-tight">
                              Quick Catering Proposal
                            </h2>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 shrink-0">
                              100% Free
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Receive custom food truck menus &amp; transparent quotes in 24 hours.
                          </p>
                        </div>
                      </div>

                      {/* Event Type Segmented Control */}
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setEventMode('PRIVATE_CATERING')}
                          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            eventMode === 'PRIVATE_CATERING'
                              ? 'bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Private / Corporate
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventMode('PUBLIC_EVENT')}
                          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            eventMode === 'PUBLIC_EVENT'
                              ? 'bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Public Festival / Rally
                        </button>
                      </div>

                      {leadError && (
                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{leadError}</span>
                        </div>
                      )}

                      {/* Date Selector (SleekDatePicker) & Est. Guests Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Event Date <span className="text-rose-500">*</span>
                          </label>
                          <SleekDatePicker
                            value={eventDate}
                            onChange={(val) => {
                              setEventDate(val);
                              setLeadError(null);
                            }}
                            minDate={getTodayIso()}
                            placeholder="Select event date"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Est. Guests <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="number"
                              required
                              min={10}
                              max={50000}
                              value={guestCount}
                              onChange={(e) => setGuestCount(e.target.value)}
                              placeholder="75"
                              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Event Time Row (Start Time & End Time Pickers + Quick Shift Presets) */}
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                              Start Time <span className="text-rose-500">*</span>
                            </label>
                            <SleekTimePicker
                              value={serviceStartTime}
                              onChange={(val) => {
                                setServiceStartTime(val);
                                setLeadError(null);
                              }}
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                              End Time <span className="text-rose-500">*</span>
                            </label>
                            <SleekTimePicker
                              value={serviceEndTime}
                              onChange={(val) => {
                                setServiceEndTime(val);
                                setLeadError(null);
                              }}
                              required
                            />
                          </div>
                        </div>

                        {/* Quick Size & Time Presets */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                              Guests:
                            </span>
                            {['50', '100', '200', '500'].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setGuestCount(preset)}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                  guestCount === preset
                                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300'
                                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                                }`}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {[
                              { label: 'Lunch', start: '11:30', end: '14:00' },
                              { label: 'Dinner', start: '17:30', end: '20:30' },
                            ].map((shift) => {
                              const isActiveShift = serviceStartTime === shift.start && serviceEndTime === shift.end;
                              return (
                                <button
                                  key={shift.label}
                                  type="button"
                                  onClick={() => {
                                    setServiceStartTime(shift.start);
                                    setServiceEndTime(shift.end);
                                  }}
                                  className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                    isActiveShift
                                      ? 'bg-slate-900 dark:bg-amber-400 border-slate-900 dark:border-amber-400 text-white dark:text-slate-950'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                                  }`}
                                >
                                  {shift.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Sleek Auto Address Lookup (Inline Label + Compact Mode) */}
                      <div className="space-y-1.5">
                        <LiveAddressLookup
                          label="Event Venue Address"
                          required
                          compact
                          allowManualMode={true}
                          value={eventLocation}
                          placeholder="Enter venue street address (e.g., 10500 NE 8th St, Bellevue, WA)"
                          onChange={(val) => {
                            setEventLocation(val);
                            setLeadError(null);
                            if (!val.trim()) {
                              setVenueStreet('');
                              setVenueSuite('');
                              setVenueCity('');
                              setVenueState('WA');
                              setVenueZip('');
                              setVenueLat(undefined);
                              setVenueLng(undefined);
                            } else {
                              const parsed = normalizeAndSplitAddress(val);
                              setVenueStreet(parsed.street || val.split(',')[0]?.trim() || val.trim());
                              if (parsed.city) setVenueCity(parsed.city);
                              if (parsed.state) setVenueState(parsed.state);
                              if (parsed.zip) setVenueZip(parsed.zip);
                            }
                          }}
                          onAddressSelect={handleQuickAddressSelect}
                        />

                        {/* Live Destination Sales Tax Rate Readout */}
                        {(isLookingUpTax || taxRatePct !== null) && (
                          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isLookingUpTax ? (
                                <Loader2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 animate-spin shrink-0" />
                              ) : (
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                              <span className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                                {taxRatePct !== null
                                  ? `Auto Sales Tax: ${taxRatePct}%${taxJurisdictionName ? ` · ${taxJurisdictionName}` : ''}`
                                  : 'Looking up local tax rate...'}
                              </span>
                            </div>
                            {taxJurisdictionCode && (
                              <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 rounded shrink-0">
                                #{taxJurisdictionCode}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Contact Info Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Your Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            placeholder="Jordan Taylor"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Email Address <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="email"
                            required
                            value={clientEmail}
                            onChange={(e) => setClientEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500"
                          />
                        </div>
                      </div>

                      {/* Required Phone & Optional Cuisine Note */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Phone Number <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="tel"
                              required
                              value={clientPhone}
                              onChange={(e) => {
                                setClientPhone(formatUsPhoneInput(e.target.value));
                                setLeadError(null);
                              }}
                              placeholder="(425) 555-0192"
                              className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Cuisine / Occasion <span className="font-normal text-slate-400 normal-case">(optional)</span>
                          </label>
                          <input
                            type="text"
                            value={eventNotes}
                            onChange={(e) => setEventNotes(e.target.value)}
                            placeholder="Tacos, BBQ, Wedding, Lunch..."
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500"
                          />
                        </div>
                      </div>

                      {/* Submit CTA */}
                      <button
                        type="submit"
                        disabled={submittingLead}
                        className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-amber-500 via-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-extrabold text-sm sm:text-base tracking-tight flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition-all cursor-pointer disabled:opacity-60 active:scale-[0.99]"
                      >
                        {submittingLead ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Dispatching to Vetted Trucks...</span>
                          </>
                        ) : (
                          <>
                            <span>Get Free Catering Proposals</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>

                      {/* Link to Full Multi-Step Catering Planner */}
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          Need multi-shift or dietary specs?
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(buildFullPlannerUrl())}
                          className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200/80 dark:border-amber-500/30 font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>Open Full 5-Step Planner</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. COMPACT FOOTER                                                 */}
      {/* ================================================================= */}
      <footer className="w-full bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-[1800px] mx-auto px-5 sm:px-8 lg:px-12 2xl:px-16 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2 sm:gap-4">
            <Link
              to="/login"
              className="min-h-[40px] inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <EditableText
                copyKey="portal.footer_login"
                defaultText="Food Truck Owner & Site Manager Login"
                as="span"
                label="Entry Portal Footer Login Text"
              />
            </Link>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">•</span>
            <Link
              to="/locations"
              className="min-h-[40px] inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              <EditableText
                copyKey="portal.footer_explore"
                defaultText="Explore Complete Directory & Schedules"
                as="span"
                label="Entry Portal Footer Explore Text"
              />
            </Link>
          </div>

          <EditableText
            copyKey="portal.footer_cities"
            defaultText="Serving Seattle, Bellevue, Redmond, Kirkland, and Puget Sound Communities"
            as="p"
            className="text-center sm:text-right text-[11px] text-slate-400 dark:text-slate-500 m-0"
            label="Entry Portal Footer Communities Text"
          />
        </div>
      </footer>

      {/* Admin Modals */}
      {showQuickEditModal && (
        <PortalCmsQuickEditModal
          isOpen={showQuickEditModal}
          onClose={() => setShowQuickEditModal(false)}
        />
      )}

      {showPhotoModal && (
        <PortalPhotoManagerModal
          isOpen={showPhotoModal}
          initialCardId={selectedPhotoCardId}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </div>
  );
}
