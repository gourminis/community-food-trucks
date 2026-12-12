import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ExclusiveTruckQrCateringForm } from '../components/catering/ExclusiveTruckQrCateringForm';
import { 
  UtensilsCrossed, Users, DollarSign, Calendar, Clock, MapPin, 
  Sparkles, CheckCircle2, ArrowRight, ArrowLeft, ShieldCheck, Zap, 
  Coffee, HelpCircle, FileText, Share2, Copy, Check, Info, 
  ChevronRight, ChevronDown, History, Building2, HeartHandshake, Flame, Search, KeyRound, ExternalLink, AlertTriangle,
  Database, WifiOff, Loader2, RefreshCw, X, Server, Plus, Trash2, CheckSquare, Square, Edit3, RotateCcw,
  Bookmark, Mail, Lock, Eye, EyeOff, UserCheck
} from 'lucide-react';
import { useAuth, auth, db } from '../firebase';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useCmsEditMode } from '../context/CmsEditModeContext';
import { cateringService } from '../services/cateringService';
import { siteCopyService } from '../services/siteCopyService';
import { cateringDraftService, CateringRfpDraft } from '../services/cateringDraftService';
import { bookingRequestService } from '../services/bookingRequestService';
import { BudgetType, CateringRequest, AdditionalTimeSlot, UserRole } from '../types';
import { LiveAddressLookup } from '../components/common/LiveAddressLookup';
import { cateringInquirySchema } from '../schemas/cateringInquirySchema';
import { useDebouncedCallback } from '../hooks/useDebounce';
import { SleekDatePicker, SleekTimePicker, formatPrettyDisplayDate, formatTime12h } from '../components/common/SleekDatePicker';
import { normalizeAndSplitAddress } from '../services/addressNormalizer';
import { EditableText } from '../components/common/EditableText';
import { adwordsTrackingService } from '../services/adwordsTrackingService';
import { useUtmTracker } from '../hooks/useUtmTracker';
import { triggerNotificationEvent, sendOutboundEmail } from '../services/messagingTriggerService';
import { evaluateAndExecuteUtmTriggers } from '../services/masterCrmService';
import { useTheme } from '../context/ThemeContext';
import { verifyAddressTaxUnified, applyTaxResultToFinancials } from '../services/unifiedTaxLookupMiddleware';
import { calculateLocalWaDorSalesTax } from '../services/taxService';

const PRIVATE_EVENT_TYPES = [
  'Corporate Lunch & Learn',
  'Company Milestone / Happy Hour',
  'Tech Campus Summit',
  'Wedding & Reception',
  'Private Birthday / Anniversary',
  'Film / Media Production Crew',
  'Charity Gala / Fundraiser',
  'Other Custom Private Event'
];

const PUBLIC_EVENT_TYPES = [
  'Community Festival / Block Party',
  'Public Street Food Rally',
  'Farmers Market / Street Fair',
  'Outdoor Concert / Live Show',
  'School / Sports Tournament',
  'Holiday Market / Fair',
  'Other Custom Public Event'
];

const EVENT_TYPES = [...PRIVATE_EVENT_TYPES, ...PUBLIC_EVENT_TYPES];

const DIETARY_OPTIONS = [
  { id: 'Vegetarian Options', label: 'Vegetarian', desc: 'Plant-based options excluding meat and poultry' },
  { id: 'Vegan Options', label: 'Vegan', desc: 'Strictly plant-based with zero animal byproducts' },
  { id: 'Gluten-Free Options', label: 'Gluten-Free', desc: 'Celiac-friendly or gluten-conscious menu items' },
  { id: 'Nut-Free Environment', label: 'Nut Allergies', desc: 'Prepared in a peanut & tree nut free environment' },
  { id: 'Halal Certified', label: 'Halal', desc: 'Prepared in accordance with Islamic dietary standards' },
  { id: 'Kosher Certified', label: 'Kosher', desc: 'Certified kosher culinary handling and sourcing' },
  { id: 'Dairy-Free Options', label: 'Dairy-Free', desc: 'Lactose-free sauces, cheeses, and butter alternatives' },
  { id: 'Low Sodium', label: 'Low Sodium / Heart Healthy', desc: 'Reduced sodium seasoning and preparation' }
];

const SHIFT_PRESET_LABELS = [
  'Morning Shift',
  'Lunch Shift',
  'Dinner Shift',
  'Graveyard Shift'
];

export function CateringInquiry() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { currentUser, isSuperAdmin } = useAuth();
  const { isCmsEditModeActive, toggleCmsEditMode } = useCmsEditMode();
  const { getUtmPayload, markConverted } = useUtmTracker();
  const { isDark } = useTheme();

  // If a customer arrives via a truck's dedicated Book Catering QR code or truck profile link,
  // render the exclusive direct catering lead capture form specifically for that truck
  const directTruckId = searchParams.get('truck') || searchParams.get('truckId');
  if (directTruckId) {
    return <ExclusiveTruckQrCateringForm truckId={directTruckId} />;
  }

  // Mode: 'new' (multi-step questionnaire) or 'lookup' (find existing inquiry)
  const [activeMode, setActiveMode] = useState<'new' | 'lookup'>('new');

  // Past caterings state & dropdown mechanics
  const [pastCaterings, setPastCaterings] = useState<CateringRequest[]>([]);
  const [pastCateringsLoading, setPastCateringsLoading] = useState<boolean>(false);
  const [isPastDropdownOpen, setIsPastDropdownOpen] = useState<boolean>(false);
  const [dropdownSearchTerm, setDropdownSearchTerm] = useState<string>('');
  const pastDropdownRef = useRef<HTMLDivElement>(null);
  const topDropdownRef = useRef<HTMLDivElement>(null);
  const bottomDropdownRef = useRef<HTMLDivElement>(null);

  // Close past caterings dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const outsideTop = !topDropdownRef.current || !topDropdownRef.current.contains(target);
      const outsidePast = !pastDropdownRef.current || !pastDropdownRef.current.contains(target);
      const outsideBottom = !bottomDropdownRef.current || !bottomDropdownRef.current.contains(target);
      if (outsideTop && outsidePast && outsideBottom) {
        setIsPastDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch past caterings from Firestore & local storage cache for the logged in user / foodie account
  useEffect(() => {
    let isMounted = true;
    async function loadPastCaterings() {
      setPastCateringsLoading(true);
      try {
        const results: CateringRequest[] = [];
        const seenIds = new Set<string>();

        // 1. Fetch from Firestore if user is authenticated with email
        if (currentUser?.email) {
          try {
            const fetched = await cateringService.getRequestsByEmail(currentUser.email);
            if (Array.isArray(fetched)) {
              fetched.forEach(item => {
                if (item && item.id && !seenIds.has(item.id)) {
                  seenIds.add(item.id);
                  results.push(item);
                }
              });
            }
          } catch (err) {
            console.warn('Error fetching catering requests by email:', err);
          }
        }

        // 2. Also populate from localStorage cache (in case user submitted before logging in)
        try {
          const raw = localStorage.getItem('bellevue_catering_requests_cache');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach((item: CateringRequest) => {
                if (item && item.id && !seenIds.has(item.id)) {
                  const matches = !currentUser?.email || !item.clientEmail || item.clientEmail.toLowerCase() === currentUser.email.toLowerCase();
                  if (matches) {
                    seenIds.add(item.id);
                    results.push(item);
                  }
                }
              });
            }
          }
        } catch {
          // ignore cache read issues
        }

        // Sort descending by event date or createdAt
        results.sort((a, b) => {
          const tA = new Date(a.serviceDate || a.targetDate || a.createdAt || 0).getTime();
          const tB = new Date(b.serviceDate || b.targetDate || b.createdAt || 0).getTime();
          return tB - tA;
        });

        if (isMounted) {
          setPastCaterings(results);
        }
      } catch (err) {
        console.warn('Failed to load past caterings for dropdown:', err);
      } finally {
        if (isMounted) {
          setPastCateringsLoading(false);
        }
      }
    }

    loadPastCaterings();
    return () => { isMounted = false; };
  }, [currentUser?.email]);

  const handleSelectPastCatering = (req: CateringRequest) => {
    setIsPastDropdownOpen(false);
    const targetToken = req.clientAccessToken || req.id;
    if (targetToken) {
      navigate(`/catering/view/${targetToken}`);
    }
  };

  // Multi-step questionnaire state: Steps 1 through 5
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [maxStepVisited, setMaxStepVisited] = useState<number>(1);

  // Step 1: Event Foundation & Type Toggle
  const [eventTypeCategory, setEventTypeCategory] = useState<'PRIVATE_CATERING' | 'PUBLIC_EVENT'>('PRIVATE_CATERING');
  const [eventType, setEventType] = useState(PRIVATE_EVENT_TYPES[0]);
  const [customEventDescription, setCustomEventDescription] = useState('');
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [serviceStartTime, setServiceStartTime] = useState('11:30');
  const [serviceEndTime, setServiceEndTime] = useState('14:00');
  const [additionalTimeSlots, setAdditionalTimeSlots] = useState<AdditionalTimeSlot[]>([]);

  // Step 2: Location & Attendance Parameters (Protected Location Bar Mechanics)
  const [venueStreet, setVenueStreet] = useState('');
  const [venueSuite, setVenueSuite] = useState('');
  const [venueCity, setVenueCity] = useState('');
  const [venueState, setVenueState] = useState('');
  const [venueZip, setVenueZip] = useState('');
  const [eventAddress, setEventAddress] = useState('');
  const [headcount, setHeadcount] = useState<number>(75);
  const [headcountInput, setHeadcountInput] = useState<string>('75');

  // Step 3: Financial Framework & Dietary Needs
  const [budgetType, setBudgetType] = useState<BudgetType>('PER_PERSON');
  const [budgetAmount, setBudgetAmount] = useState<number>(25);
  const [budgetAmountInput, setBudgetAmountInput] = useState<string>('25');
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(['Vegetarian Options', 'Gluten-Free Options']);
  const [drinksNeeded, setDrinksNeeded] = useState<boolean>(true);

  // Step 4: Logistics & Operations Override
  const [parkingDetails, setParkingDetails] = useState('');
  const [loadInInstructions, setLoadInInstructions] = useState('');
  const [speedOfService, setSpeedOfService] = useState<'standard' | 'accelerated'>('standard');
  const [specialRequests, setSpecialRequests] = useState('');

  // Step 5: Organizer Contact Verification
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');

  // Lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<CateringRequest[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupSearched, setLookupSearched] = useState(false);

  // Draft persistence states
  const [savedDraftAvailable, setSavedDraftAvailable] = useState<CateringRfpDraft | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);

  // UI status states
  const [submitting, setSubmitting] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState<'IDLE' | 'SUBMITTING' | 'SUCCESS' | 'ERROR'>('IDLE');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<{
    type: 'info' | 'success' | 'error';
    title: string;
    message: string;
    timestamp: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdResult, setCreatedResult] = useState<{ id: string; clientAccessToken: string; clientEmail?: string; clientName?: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [emailingLink, setEmailingLink] = useState(false);
  const [emailedLink, setEmailedLink] = useState(false);
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [dbErrorModal, setDbErrorModal] = useState<{
    isOpen: boolean;
    message: string;
    rawError?: string;
  } | null>(null);

  // Reset copy states
  const [isResetConfirmModalOpen, setIsResetConfirmModalOpen] = useState(false);
  const [isResettingCopy, setIsResettingCopy] = useState(false);

  const handleResetAllCopy = async () => {
    setIsResettingCopy(true);
    try {
      const count = await siteCopyService.resetAllRfpCopy();
      setToastNotice({
        type: 'success',
        title: 'Default Copy Populated & Restored',
        message: `Successfully populated and restored all platform default text across the entire catering form (${count} customized overrides cleared).`,
        timestamp: new Date().toLocaleTimeString()
      });
      setIsResetConfirmModalOpen(false);
    } catch (err: any) {
      console.error('Failed to reset copy to defaults:', err);
      setToastNotice({
        type: 'error',
        title: 'Reset Failed',
        message: err?.message || 'Could not reset text to defaults in Firestore.',
        timestamp: new Date().toLocaleTimeString()
      });
    } finally {
      setIsResettingCopy(false);
    }
  };

  // Restore draft helper
  const applyDraft = useCallback((draft: CateringRfpDraft) => {
    if (draft.eventTypeCategory) setEventTypeCategory(draft.eventTypeCategory);
    if (draft.eventType) setEventType(draft.eventType);
    if (draft.customEventDescription) setCustomEventDescription(draft.customEventDescription);
    if (draft.serviceDate) setServiceDate(draft.serviceDate);
    if (draft.serviceStartTime) setServiceStartTime(draft.serviceStartTime);
    if (draft.serviceEndTime) setServiceEndTime(draft.serviceEndTime);
    if (draft.additionalTimeSlots && Array.isArray(draft.additionalTimeSlots)) {
      setAdditionalTimeSlots(draft.additionalTimeSlots);
    }

    if (draft.venueAddressDetails) {
      setVenueStreet(draft.venueAddressDetails.streetAddress || '');
      setVenueSuite(draft.venueAddressDetails.unitSuite || '');
      setVenueCity(draft.venueAddressDetails.city || '');
      setVenueState(draft.venueAddressDetails.state || '');
      setVenueZip(draft.venueAddressDetails.postalCode || '');
    }
    if (draft.targetAddress) {
      setEventAddress(draft.targetAddress);
    } else if (draft.venueAddressDetails?.streetAddress) {
      const parts = [
        draft.venueAddressDetails.streetAddress,
        draft.venueAddressDetails.city,
        draft.venueAddressDetails.state
          ? `${draft.venueAddressDetails.state}${draft.venueAddressDetails.postalCode ? ' ' + draft.venueAddressDetails.postalCode : ''}`
          : draft.venueAddressDetails.postalCode
      ].filter(Boolean);
      setEventAddress(parts.join(', '));
    }
    if (typeof draft.guestCount === 'number') {
      setHeadcount(draft.guestCount);
      setHeadcountInput(String(draft.guestCount));
    }

    if (draft.budgetType) setBudgetType(draft.budgetType);
    if (draft.budgetType === 'NO_BUDGET') {
      setBudgetAmount(0);
      setBudgetAmountInput('');
    } else {
      if (typeof draft.budgetAmount === 'number') {
        setBudgetAmount(draft.budgetAmount);
        setBudgetAmountInput(String(draft.budgetAmount));
      }
      if (typeof draft.budgetPerPerson === 'number' && draft.budgetType === 'PER_PERSON') {
        setBudgetAmount(draft.budgetPerPerson);
        setBudgetAmountInput(String(draft.budgetPerPerson));
      }
    }
    if (draft.selectedDietary && Array.isArray(draft.selectedDietary)) {
      setDietaryPreferences(draft.selectedDietary);
    }

    if (draft.parkingLayout) setParkingDetails(draft.parkingLayout);
    if (draft.loadInInstructions) setLoadInInstructions(draft.loadInInstructions);
    if (draft.speedOfService) setSpeedOfService(draft.speedOfService === 'fast' ? 'accelerated' : 'standard');
    if (draft.specialRequests) setSpecialRequests(draft.specialRequests);

    if (draft.clientName) setClientName(draft.clientName);
    if (draft.clientEmail) setClientEmail(draft.clientEmail);
    if (draft.clientPhone) setClientPhone(draft.clientPhone);
    if (draft.clientCompany) setOrganizationName(draft.clientCompany);

    if (draft.currentStep && [1, 2, 3, 4, 5].includes(draft.currentStep)) {
      setCurrentStep(draft.currentStep as 1 | 2 | 3 | 4 | 5);
      setMaxStepVisited(prev => Math.max(prev, draft.currentStep));
    }

    setToastNotice({
      type: 'success',
      title: 'Draft Restored',
      message: 'Resumed your saved Catering RFP draft.',
      timestamp: new Date().toLocaleTimeString()
    });
    setSavedDraftAvailable(null);
  }, []);

  // Save draft handler
  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    try {
      const draftPayload: Omit<CateringRfpDraft, 'savedAt'> = {
        eventTypeCategory,
        eventType,
        customEventDescription,
        serviceDate,
        serviceStartTime,
        serviceEndTime,
        additionalTimeSlots,
        targetAddress: eventAddress,
        venueAddressDetails: {
          streetAddress: venueStreet,
          unitSuite: venueSuite,
          city: venueCity,
          state: venueState,
          postalCode: venueZip,
          country: 'US',
        },
        guestCount: headcount,
        budgetType,
        budgetAmount: budgetType === 'TOTAL' ? budgetAmount : (budgetType === 'NO_BUDGET' ? 0 : ''),
        budgetPerPerson: budgetType === 'PER_PERSON' ? budgetAmount : '',
        selectedDietary: dietaryPreferences,
        parkingLayout: parkingDetails,
        loadInInstructions,
        speedOfService: speedOfService === 'accelerated' ? 'fast' : 'standard',
        specialRequests,
        clientName,
        clientEmail,
        clientPhone,
        clientCompany: organizationName,
        currentStep,
        userId: currentUser?.uid,
      };

      const saved = await cateringDraftService.saveDraft(draftPayload, currentUser?.uid);
      setSavedDraftAvailable(saved);
      setToastNotice({
        type: 'success',
        title: 'Progress Saved for Later',
        message: `Your Catering RFP draft has been safely saved${currentUser ? ' to your profile' : ' to this browser'}. You can resume anytime!`,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      console.error('Failed to save draft:', err);
      setToastNotice({
        type: 'error',
        title: 'Save Failed',
        message: 'Unable to save draft state. Please try again.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Discard draft handler
  const handleDiscardDraft = async () => {
    try {
      await cateringDraftService.clearDraft(currentUser?.uid);
      setSavedDraftAvailable(null);
      setIsDiscardConfirmOpen(false);
      setToastNotice({
        type: 'info',
        title: 'Draft Cleared',
        message: 'Your saved draft has been discarded. Starting with a fresh form.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      console.warn('Error discarding draft:', err);
    }
  };

  // Check for saved draft on mount / user change
  useEffect(() => {
    let isMounted = true;
    async function checkForDraft() {
      try {
        const draft = await cateringDraftService.loadDraft(currentUser?.uid);
        if (isMounted && draft) {
          setSavedDraftAvailable(draft);
          const params = new URLSearchParams(location.search);
          if (params.get('resume') === 'true') {
            applyDraft(draft);
          }
        }
      } catch (err) {
        console.warn('Could not check for catering draft:', err);
      }
    }
    checkForDraft();
    return () => { isMounted = false; };
  }, [currentUser?.uid, location.search, applyDraft]);

  // Today string for date comparisons and blocking past dates
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Calculated estimates
  const calculatedTotalBudget = useMemo(() => {
    if (budgetType === 'NO_BUDGET') return 0;
    return budgetType === 'PER_PERSON' ? headcount * budgetAmount : budgetAmount;
  }, [budgetType, headcount, budgetAmount]);

  const calculatedPerPerson = useMemo(() => {
    if (budgetType === 'NO_BUDGET') return '0.00';
    return budgetType === 'TOTAL' ? (headcount > 0 ? (budgetAmount / headcount).toFixed(2) : '0') : budgetAmount.toFixed(2);
  }, [budgetType, headcount, budgetAmount]);

  // Destination Sales Tax Resolution (using Catering Invoice / Unified Tax Tool engine)
  const [taxRatePct, setTaxRatePct] = useState<number>(10.4);
  const [taxJurisdictionName, setTaxJurisdictionName] = useState<string>('Bellevue, King County');
  const [taxJurisdictionCode, setTaxJurisdictionCode] = useState<string>('1704');
  const [isAutoCalculatingTax, setIsAutoCalculatingTax] = useState<boolean>(false);

  useEffect(() => {
    const addr = (eventAddress || venueStreet || '').trim();
    if (!addr && !venueCity && !venueZip) return;

    // 1. Immediate synchronous local WA DOR matrix resolution
    try {
      const localRes = calculateLocalWaDorSalesTax({
        address: addr,
        street: venueStreet,
        city: venueCity,
        state: venueState || 'WA',
        zip: venueZip,
        subtotalAmount: calculatedTotalBudget,
        allowUnverified: true,
      });
      if (localRes && typeof localRes.combinedRatePct === 'number') {
        setTaxRatePct(localRes.combinedRatePct);
        setTaxJurisdictionName(localRes.jurisdictionName || `${localRes.city || 'WA'} Jurisdiction`);
        setTaxJurisdictionCode(localRes.taxCode || '');
      }
    } catch {
      // Proceed to unified async lookup
    }

    // 2. Live 2-Stage USPS CASS + WA DOR GIS verification
    let cancelled = false;
    if (addr.length >= 3 || venueZip.length >= 5) {
      setIsAutoCalculatingTax(true);
      verifyAddressTaxUnified({
        address: addr,
        street: venueStreet,
        city: venueCity,
        state: venueState || 'WA',
        zip: venueZip,
        subtotalAmount: calculatedTotalBudget,
      })
        .then((res) => {
          if (cancelled) return;
          if (res && res.verified) {
            setTaxRatePct(res.ratePct);
            setTaxJurisdictionName(res.jurisdictionName || `${res.city || 'WA'} Jurisdiction`);
            setTaxJurisdictionCode(res.locationCode || '');
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsAutoCalculatingTax(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [eventAddress, venueStreet, venueCity, venueState, venueZip, calculatedTotalBudget]);

  const taxFinancials = useMemo(() => {
    return applyTaxResultToFinancials(calculatedTotalBudget, 0, taxRatePct);
  }, [calculatedTotalBudget, taxRatePct]);

  // Capture incoming Google Ads & Meta Pixel UTM parameters
  useEffect(() => {
    adwordsTrackingService.captureUtmParameters();
  }, [location.search]);

  // Initialize from Home Portal click or URL query parameters
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paramCity = params.get('city');
    const paramAddress = params.get('address');
    const paramGuests = params.get('guests');
    const paramDate = params.get('date');
    const paramStartTime = params.get('startTime');
    const paramEndTime = params.get('endTime');
    const paramPhone = params.get('phone');
    const paramEventType = params.get('eventType');
    const paramType = params.get('type') || params.get('category');
    const paramMode = params.get('mode');
    const paramId = params.get('id');
    const paramToken = params.get('token');

    if (paramMode === 'lookup') {
      setActiveMode('lookup');
      if (paramToken || paramId) {
        setLookupQuery(paramToken || paramId || '');
        performLookup(paramToken || paramId || '');
      }
    }

    if (paramType) {
      const lower = paramType.toLowerCase();
      if (lower === 'public' || lower === 'public_event') {
        setEventTypeCategory('PUBLIC_EVENT');
        setEventType(PUBLIC_EVENT_TYPES[0]);
      } else if (lower === 'private' || lower === 'private_catering') {
        setEventTypeCategory('PRIVATE_CATERING');
        setEventType(PRIVATE_EVENT_TYPES[0]);
      }
    }

    if (paramAddress) {
      setEventAddress(paramAddress);
      const parsed = normalizeAndSplitAddress(paramAddress);
      if (parsed.street) setVenueStreet(parsed.street);
      if (parsed.city) setVenueCity(parsed.city);
      if (parsed.state) setVenueState(parsed.state);
      if (parsed.zip) setVenueZip(parsed.zip);
    } else if (paramCity) {
      setVenueCity(paramCity);
    }
    if (paramGuests && !isNaN(Number(paramGuests))) {
      const parsedGuests = Math.max(1, Number(paramGuests));
      setHeadcount(parsedGuests);
      setHeadcountInput(String(parsedGuests));
    }
    if (paramDate) {
      // Guard against past dates from URL
      if (paramDate >= todayStr) {
        setServiceDate(paramDate);
      }
    }
    if (paramStartTime && /^\d{2}:\d{2}$/.test(paramStartTime)) {
      setServiceStartTime(paramStartTime);
    }
    if (paramEndTime && /^\d{2}:\d{2}$/.test(paramEndTime)) {
      setServiceEndTime(paramEndTime);
    }
    if (paramPhone) {
      setClientPhone(paramPhone);
    }
    if (paramEventType) {
      const match = EVENT_TYPES.find(t => t.toLowerCase().includes(paramEventType.toLowerCase()));
      if (match) {
        setEventType(match);
      }
    }
  }, [location.search, todayStr]);

  // --------------------------------------------------------------------------
  // FORM DEBOUNCE (Rule 1: 300ms delayed staging with instant bypass on actions)
  // --------------------------------------------------------------------------
  const persistDraftToStorage = useCallback((draft: Record<string, any>) => {
    try {
      localStorage.setItem('catering_rfp_draft_v1', JSON.stringify({
        ...draft,
        updatedAt: Date.now()
      }));
    } catch {
      // Storage unavailable in private browsing mode, gracefully ignore
    }
  }, []);

  const { run: debouncedPersist, flush: flushDebounce } = useDebouncedCallback(
    (draft: Record<string, any>) => persistDraftToStorage(draft),
    300
  );

  // Trigger debounced storage update when inputs change
  useEffect(() => {
    debouncedPersist({
      currentStep,
      eventTypeCategory,
      eventType,
      customEventDescription,
      serviceDate,
      serviceStartTime,
      serviceEndTime,
      additionalTimeSlots,
      venueStreet,
      venueSuite,
      venueCity,
      venueState,
      venueZip,
      eventAddress,
      headcount,
      budgetType,
      budgetAmount,
      dietaryPreferences,
      drinksNeeded,
      parkingDetails,
      loadInInstructions,
      speedOfService,
      specialRequests,
      clientName,
      clientEmail,
      clientPhone,
      organizationName
    });
  }, [
    currentStep,
    eventTypeCategory,
    eventType,
    customEventDescription,
    serviceDate,
    serviceStartTime,
    serviceEndTime,
    additionalTimeSlots,
    venueStreet,
    venueSuite,
    venueCity,
    venueState,
    venueZip,
    eventAddress,
    headcount,
    budgetType,
    budgetAmount,
    dietaryPreferences,
    drinksNeeded,
    parkingDetails,
    loadInInstructions,
    speedOfService,
    specialRequests,
    clientName,
    clientEmail,
    clientPhone,
    organizationName,
    debouncedPersist
  ]);

  // Lookup functions
  const performLookup = async (queryTerm: string) => {
    const cleaned = queryTerm.trim();
    if (!cleaned) {
      setLookupResults(null);
      setLookupLoading(false);
      return;
    }

    setLookupLoading(true);
    setLookupSearched(true);
    try {
      const byToken = await cateringService.getRequestByAccessToken(cleaned);
      if (byToken) {
        setLookupResults([byToken]);
        setLookupLoading(false);
        return;
      }

      const byEmail = await cateringService.getRequestsByEmail(cleaned);
      if (byEmail.length > 0) {
        setLookupResults(byEmail);
        setLookupLoading(false);
        return;
      }

      const all = await cateringService.getAllRequests();
      const matched = all.filter(r => 
        r.clientAccessToken.toLowerCase() === cleaned.toLowerCase() ||
        r.id.toLowerCase() === cleaned.toLowerCase() ||
        r.clientEmail.toLowerCase().includes(cleaned.toLowerCase()) ||
        r.clientName.toLowerCase().includes(cleaned.toLowerCase())
      );
      setLookupResults(matched);
    } catch (err) {
      console.error('Lookup failed:', err);
      setLookupResults([]);
    } finally {
      setLookupLoading(false);
    }
  };

  const { run: debouncedLookup, flush: flushLookup } = useDebouncedCallback(
    (term: string) => performLookup(term),
    300
  );

  const handleLookupQueryChange = (val: string) => {
    setLookupQuery(val);
    if (val.trim().length >= 3) {
      debouncedLookup(val);
    } else {
      setLookupResults(null);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    flushLookup(lookupQuery);
  };

  const toggleDietary = (item: string) => {
    if (dietaryPreferences.includes(item)) {
      setDietaryPreferences(dietaryPreferences.filter(d => d !== item));
    } else {
      setDietaryPreferences([...dietaryPreferences, item]);
    }
  };

  // Extra time slots utility
  const handleAddExtraTimeSlot = () => {
    const nextSlotNumber = additionalTimeSlots.length + 1;
    const defaultLabel = SHIFT_PRESET_LABELS[Math.min(nextSlotNumber, SHIFT_PRESET_LABELS.length - 1)];
    const newSlot: AdditionalTimeSlot = {
      id: `slot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      label: defaultLabel,
      startTime: '17:30',
      endTime: '20:30'
    };
    setAdditionalTimeSlots([...additionalTimeSlots, newSlot]);
  };

  const handleUpdateExtraTimeSlot = (id: string, updates: Partial<AdditionalTimeSlot>) => {
    setAdditionalTimeSlots(slots => 
      slots.map(s => s.id === id ? { ...s, ...updates } : s)
    );
  };

  const handleRemoveExtraTimeSlot = (id: string) => {
    setAdditionalTimeSlots(slots => slots.filter(s => s.id !== id));
  };

  // --------------------------------------------------------------------------
  // STEP VALIDATION & PROGRESSION
  // --------------------------------------------------------------------------
  const validateStep = (stepNumber: number): boolean => {
    setFieldErrors({});
    setErrorMessage(null);
    const errors: Record<string, string> = {};

    if (stepNumber === 1) {
      const isCustomEvent = eventType === 'Other Custom Private Event' || eventType === 'Other Custom Public Event' || eventType.toLowerCase().includes('custom');
      if (isCustomEvent && !customEventDescription.trim()) {
        errors.customEventDescription = 'Please describe your custom event.';
      }

      if (!serviceDate) {
        errors.serviceDate = 'Please select a date for your event.';
      } else if (serviceDate < todayStr) {
        errors.serviceDate = 'Event date cannot be in the past. Please choose today or a future date.';
      }

      if (!serviceStartTime) {
        errors.serviceStartTime = 'Please select a service start time.';
      }
      if (!serviceEndTime) {
        errors.serviceEndTime = 'Please select a service end time.';
      } else if (serviceStartTime && serviceEndTime) {
        const startObj = new Date(`${serviceDate}T${serviceStartTime}`);
        const endObj = new Date(`${serviceDate}T${serviceEndTime}`);
        if (!isNaN(startObj.getTime()) && !isNaN(endObj.getTime()) && endObj.getTime() <= startObj.getTime()) {
          errors.serviceEndTime = 'Service end time must be after the start time.';
        }
      }
    } else if (stepNumber === 2) {
      const cleanedAddress = (eventAddress || venueStreet).trim();
      if (!cleanedAddress || cleanedAddress.length < 3) {
        errors.eventAddress = 'Please enter or search for a venue street address.';
      } else {
        const parsed = normalizeAndSplitAddress(cleanedAddress);
        if (!venueStreet && (parsed.street || cleanedAddress)) {
          setVenueStreet(parsed.street || cleanedAddress.split(',')[0].trim() || cleanedAddress);
        }
        if (!venueCity && parsed.city) {
          setVenueCity(parsed.city);
        }
        if (!venueState && parsed.state) {
          setVenueState(parsed.state);
        }
        if (!venueZip && parsed.zip) {
          setVenueZip(parsed.zip);
        }
      }
      const parsedHeadcount = parseInt(headcountInput, 10);
      const effectiveHeadcount = !isNaN(parsedHeadcount) ? parsedHeadcount : headcount;
      if (!effectiveHeadcount || effectiveHeadcount < 1) {
        errors.headcount = 'Please enter a specific guest count (at least 1 guest).';
      } else if (effectiveHeadcount !== headcount) {
        setHeadcount(effectiveHeadcount);
      }
    } else if (stepNumber === 3) {
      if (budgetType !== 'NO_BUDGET' && (!budgetAmount || budgetAmount <= 0)) {
        errors.budgetAmount = 'Please enter a valid budget amount greater than $0.';
      }
    } else if (stepNumber === 5) {
      if (!clientName.trim()) {
        errors.clientName = 'Organizer full name is required.';
      }
      if (!clientEmail.trim() || !clientEmail.includes('@') || !clientEmail.includes('.')) {
        errors.clientEmail = 'Please provide a valid email address.';
      }
      const digits = clientPhone.replace(/\D/g, '');
      if (digits.length < 10) {
        errors.clientPhone = 'Please provide a valid 10-digit mobile phone number.';
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setErrorMessage(Object.values(errors)[0]);
      return false;
    }

    return true;
  };

  const scrollToTopOfPage = useCallback(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    if (typeof document !== 'undefined') {
      document.documentElement?.scrollTo?.({ top: 0, left: 0, behavior: 'smooth' });
      document.body?.scrollTo?.({ top: 0, left: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    scrollToTopOfPage();
  }, [currentStep, scrollToTopOfPage]);

  const handleNextStep = () => {
    // Immediately flush pending debounce
    flushDebounce();

    if (validateStep(currentStep)) {
      const nextStep = (currentStep + 1) as 1 | 2 | 3 | 4 | 5;
      setIsPastDropdownOpen(false);
      setCurrentStep(nextStep);
      setMaxStepVisited(prev => Math.max(prev, nextStep));
      scrollToTopOfPage();
    }
  };

  const handlePrevStep = () => {
    flushDebounce();
    if (currentStep > 1) {
      setIsPastDropdownOpen(false);
      setCurrentStep((currentStep - 1) as 1 | 2 | 3 | 4 | 5);
      setFieldErrors({});
      setErrorMessage(null);
      scrollToTopOfPage();
    }
  };

  const handleJumpToStep = (targetStep: 1 | 2 | 3 | 4 | 5) => {
    flushDebounce();
    if (targetStep <= maxStepVisited) {
      setIsPastDropdownOpen(false);
      setCurrentStep(targetStep);
      setFieldErrors({});
      setErrorMessage(null);
      scrollToTopOfPage();
    }
  };

  // --------------------------------------------------------------------------
  // QUEUE-BASED SUBMISSION TO FIRESTORE 'booking_requests' & CATERING HUB
  // --------------------------------------------------------------------------
  const handleSubmitToNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    // Bypass all input delays instantly per rule 1
    flushDebounce();

    setErrorMessage(null);
    setFieldErrors({});
    setDbErrorModal(null);

    // Validate Step 5
    if (!validateStep(5)) {
      return;
    }

    // Address normalization fallback
    let finalStreet = venueStreet.trim() || eventAddress.split(',')[0].trim() || eventAddress.trim();
    let finalCity = venueCity.trim();
    let finalState = venueState.trim().toUpperCase();
    let finalZip = venueZip.trim();

    if (!finalCity && eventAddress.includes(',')) {
      const parts = eventAddress.split(',').map(s => s.trim());
      if (parts[1]) finalCity = parts[1];
      if (parts[2]) {
        const sz = parts[2].split(/\s+/);
        if (sz[0] && !finalState) finalState = sz[0].toUpperCase();
        if (sz[1] && !finalZip) finalZip = sz[1];
      }
    }

    if (!finalCity) finalCity = 'Bellevue';
    if (!finalState) finalState = 'WA';
    if (!finalZip) finalZip = '98004';

    const fullEventAddress = eventAddress.trim() || [finalStreet, finalCity, finalState, finalZip].filter(Boolean).join(', ');

    const rawPayload = {
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      clientPhone: clientPhone.trim(),
      venueStreet: finalStreet,
      venueSuite: venueSuite.trim(),
      venueCity: finalCity,
      venueState: finalState,
      venueZip: finalZip,
      eventAddress: fullEventAddress,
      eventTypeCategory,
      eventType,
      headcount,
      budgetType,
      budgetAmount,
      serviceDate,
      serviceStartTime,
      serviceEndTime,
      drinksNeeded,
      dietaryPreferences,
      parkingDetails: parkingDetails.trim(),
      loadInInstructions: loadInInstructions.trim(),
      speedOfService,
      acceleratedThroughput: speedOfService === 'accelerated',
      organizationName: organizationName.trim(),
      specialRequests: specialRequests.trim(),
      customEventDescription: customEventDescription.trim(),
      additionalTimeSlots
    };

    const parseResult = cateringInquirySchema.safeParse(rawPayload);

    if (!parseResult.success) {
      const newErrors: Record<string, string> = {};
      parseResult.error.issues.forEach((issue) => {
        const pathKey = issue.path.join('.') || 'general';
        if (!newErrors[pathKey]) {
          newErrors[pathKey] = issue.message;
        }
      });
      setFieldErrors(newErrors);
      const firstMsg = parseResult.error.issues[0]?.message || 'Please correct the highlighted form errors.';
      setErrorMessage(firstMsg);
      window.scrollTo({ top: 350, behavior: 'smooth' });
      return;
    }

    const validated = parseResult.data;
    setSubmitting(true);
    setSubmissionStatus('SUBMITTING');
    setToastNotice({
      type: 'info',
      title: 'Submitting to Truck Network Queue',
      message: 'Writing queue-based pending record to booking_requests collection...',
      timestamp: new Date().toLocaleTimeString()
    });

    try {
      const fullStartTime = `${validated.serviceDate}T${validated.serviceStartTime}`;
      const fullEndTime = `${validated.serviceDate}T${validated.serviceEndTime}`;

      const clientToken = `tk_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      let effectiveToken = clientToken;
      let effectiveId = '';

      if (!currentUser) {
        // Unauthenticated guest path: submit through validated, rate-limited backend endpoint
        const guestResp = await fetch('/api/catering/guest-rfp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _hp: '',
            clientName: validated.clientName,
            clientEmail: validated.clientEmail,
            clientPhone: validated.clientPhone,
            eventAddress: validated.eventAddress,
            venueStreet: validated.venueStreet,
            venueSuite: validated.venueSuite,
            venueCity: validated.venueCity,
            venueState: validated.venueState,
            venueZip: validated.venueZip,
            eventType: validated.eventType,
            eventTitle: validated.eventType || (validated.eventTypeCategory === 'PUBLIC_EVENT' ? 'Public Community Event' : 'Private Catering Request'),
            eventTypeCategory: validated.eventTypeCategory,
            serviceDate: validated.serviceDate,
            serviceStartTime: validated.serviceStartTime,
            serviceEndTime: validated.serviceEndTime,
            headcount: Number(validated.headcount),
            budgetType: validated.budgetType,
            budgetAmount: Number(validated.budgetAmount),
            calculatedTotalBudget,
            calculatedPerPersonRate: Number(calculatedPerPerson),
            drinksNeeded: validated.drinksNeeded,
            dietaryPreferences: validated.dietaryPreferences,
            parkingDetails: validated.parkingDetails,
            loadInInstructions: validated.loadInInstructions,
            speedOfService: validated.speedOfService,
            organizationName: validated.organizationName,
            specialRequests: validated.specialRequests,
            customEventDescription: validated.customEventDescription,
          }),
        });
        const guestJson = await guestResp.json().catch(() => ({}));
        if (!guestResp.ok) {
          throw new Error(guestJson?.error || 'Could not submit your catering request. Please try again.');
        }
        effectiveId = guestJson.id;
        effectiveToken = guestJson.clientAccessToken || clientToken;
      } else {
        // Authenticated user path: write directly with user identity attached
        const bookingReq = await bookingRequestService.createRfpBookingRequest({
          eventDesignation: validated.eventTypeCategory,
          eventType: validated.eventType,
          customEventDescription: validated.customEventDescription,
          targetDate: validated.serviceDate,
          serviceStartTime: validated.serviceStartTime,
          serviceEndTime: validated.serviceEndTime,
          additionalTimeSlots: validated.additionalTimeSlots,
          eventAddress: validated.eventAddress,
          venueStreet: validated.venueStreet,
          venueSuite: validated.venueSuite,
          venueCity: validated.venueCity,
          venueState: validated.venueState,
          venueZip: validated.venueZip,
          headcount: validated.headcount,
          budgetType: validated.budgetType,
          budgetAmount: validated.budgetAmount,
          calculatedTotalBudget,
          calculatedPerPersonRate: Number(calculatedPerPerson),
          dietaryPreferences: validated.dietaryPreferences,
          parkingDetails: validated.parkingDetails,
          loadInInstructions: validated.loadInInstructions,
          speedOfService: validated.speedOfService,
          acceleratedThroughput: validated.acceleratedThroughput,
          specialRequests: validated.specialRequests,
          organizerName: validated.clientName,
          organizerEmail: validated.clientEmail,
          organizerPhone: validated.clientPhone,
          organizationName: validated.organizationName,
          clientAccessToken: clientToken,
          utmAttribution: getUtmPayload()
        });

        const cateringReq = await cateringService.createInquiry({
          clientName: validated.clientName,
          clientEmail: validated.clientEmail,
          clientPhone: validated.clientPhone,
          eventAddress: validated.eventAddress,
          venueStreet: validated.venueStreet,
          venueSuite: validated.venueSuite,
          venueCity: validated.venueCity,
          venueState: validated.venueState,
          venueZip: validated.venueZip,
          eventType: validated.eventTypeCategory === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering',
          eventTypeCategory: validated.eventTypeCategory,
          eventTitle: validated.eventType || (validated.eventTypeCategory === 'PUBLIC_EVENT' ? 'Public Community Event' : 'Private Catering Request'),
          target_budget: Number(validated.budgetAmount),
          min_trucks_required: Math.max(1, Math.ceil(Number(validated.headcount) / 100)),
          headcount: Number(validated.headcount),
          budgetType: validated.budgetType,
          budgetAmount: Number(validated.budgetAmount),
          serviceStartTime: fullStartTime,
          serviceEndTime: fullEndTime,
          drinksNeeded: validated.drinksNeeded,
          dietaryPreferences: validated.dietaryPreferences,
          specialRequests: validated.specialRequests,
          customEventDescription: validated.customEventDescription,
          utmAttribution: getUtmPayload()
        });

        effectiveToken = cateringReq.clientAccessToken || clientToken;
        effectiveId = cateringReq.id || bookingReq.id;
      }

      setSubmissionStatus('SUCCESS');

      // Conversion tracking
      adwordsTrackingService.fireCateringLeadConversion(Number(validated.budgetAmount) || 500, effectiveId);
      markConverted(effectiveId);

      // Automated Brevo Transactional Email Notification (Rule 8)
      const baseUrl = window.location.origin;
      const magicLink = `${baseUrl}/catering?mode=lookup&id=${effectiveId}&token=${effectiveToken}`;
      triggerNotificationEvent('CATERING_RFP_CREATED', {
        clientName: validated.clientName,
        clientEmail: validated.clientEmail,
        clientPhone: validated.clientPhone,
        eventTitle: validated.eventType || 'Bellevue Catering Inquiry',
        eventDate: validated.serviceDate,
        headcount: validated.headcount,
        requestId: effectiveId,
        magicLink,
        utmCampaign: getUtmPayload()?.utm_campaign,
        utmSource: getUtmPayload()?.utm_source,
        eventTypeCategory: validated.eventTypeCategory
      }).catch(err => console.warn('Brevo background notification warning:', err));

      evaluateAndExecuteUtmTriggers({
        clientName: validated.clientName,
        clientEmail: validated.clientEmail,
        clientPhone: validated.clientPhone,
        eventType: validated.eventType,
        utmSource: getUtmPayload()?.utm_source,
        utmCampaign: getUtmPayload()?.utm_campaign,
        utmMedium: getUtmPayload()?.utm_medium,
        magicLink
      }).catch(err => console.warn('UTM trigger evaluation warning:', err));

      setToastNotice({
        type: 'success',
        title: 'RFP Dispatched to Truck Network!',
        message: `Saved to 'booking_requests' & 'cateringRequests' (Ref: ${effectiveId})`,
        timestamp: new Date().toLocaleTimeString()
      });

      setCreatedResult({ id: effectiveId, clientAccessToken: effectiveToken, clientEmail, clientName });
      setSignupPassword('');
      setSignupError(null);
      setSignupSuccess(false);
      try {
        await cateringDraftService.clearDraft(currentUser?.uid);
      } catch {
        // Ignore
      }
    } catch (err: any) {
      console.error('Failed to submit catering inquiry to Firestore:', err);
      const errMsg = err?.message || 'Database storage failed. Request was not persisted to Firestore.';
      setSubmissionStatus('ERROR');
      setErrorMessage(errMsg);
      setToastNotice({
        type: 'error',
        title: 'Database Storage Error',
        message: 'Failed to write request to Firestore. Please check your connectivity and retry.',
        timestamp: new Date().toLocaleTimeString()
      });
      setDbErrorModal({
        isOpen: true,
        message: 'Storage to Database Failed',
        rawError: errMsg
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getShareableUrl = (token: string) => {
    return `${window.location.origin}/catering/view/${token}`;
  };

  const copyToClipboard = (token: string) => {
    navigator.clipboard.writeText(getShareableUrl(token));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleEmailLink = async (token: string) => {
    const shareUrl = getShareableUrl(token);
    const targetEmail = (clientEmail || currentUser?.email || '').trim();
    const subject = `Your Catering RFP & Bid Comparison Link (${eventType || 'Food Truck Catering'})`;
    const plainBody = `Hi ${clientName || 'there'},\n\nYour Catering RFP is live! Use your secure link below to view and compare incoming food truck proposals in real time (no password required):\n\n${shareUrl}\n\nEvent: ${eventType || 'Catering Event'}\nDate: ${serviceDate}\nHeadcount: ${headcount} guests`;

    if (!targetEmail) {
      window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
      return;
    }

    setEmailingLink(true);
    try {
      await sendOutboundEmail({
        toEmail: targetEmail,
        subject,
        htmlBody: `
          <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
            <h2 style="margin:0 0 12px;color:#0f172a;">Your Catering RFP is Live!</h2>
            <p style="color:#475569;font-size:14px;line-height:1.6;">
              Hi <strong>${clientName || 'Host'}</strong>, your catering request for <strong>${eventType || 'Food Truck Catering'}</strong> (${headcount} guests on ${serviceDate}) has been dispatched to the truck network.
            </p>
            <p style="color:#475569;font-size:14px;line-height:1.6;">
              Use your secure private link below anytime to view and compare incoming bids:
            </p>
            <div style="margin:20px 0;padding:14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;font-family:monospace;font-size:12px;word-break:break-all;">
              <a href="${shareUrl}" style="color:#4f46e5;font-weight:bold;">${shareUrl}</a>
            </div>
            <a href="${shareUrl}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:10px;">
              Open Bid Comparison Vault
            </a>
          </div>
        `,
        textBody: plainBody,
        eventType: 'CATERING_MAGIC_LINK_SHARE',
        metadata: { requestId: createdResult?.id, token, clientEmail: targetEmail }
      });
      setEmailedLink(true);
      setTimeout(() => setEmailedLink(false), 4000);
    } catch {
      window.location.href = `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
    } finally {
      setEmailingLink(false);
    }
  };

  const handleQuickSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = createdResult?.clientEmail || clientEmail;
    if (!targetEmail) {
      setSignupError('Email address is missing. Please enter your email.');
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError('Password must be at least 6 characters.');
      return;
    }
    setSignupLoading(true);
    setSignupError(null);
    try {
      const cleanEmail = targetEmail.trim().toLowerCase();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, signupPassword);
      const user = cred.user;
      const displayName = createdResult?.clientName || clientName || cleanEmail.split('@')[0] || 'Catering Client';
      try {
        await updateProfile(user, { displayName });
      } catch (profileErr) {
        console.warn('Could not update profile name:', profileErr);
      }

      const isSuperAdminEmail = cleanEmail === 'gourminis@gmail.com';
      const assignedRole: UserRole = isSuperAdminEmail ? 'super_admin' : 'foodie';
      const nameParts = displayName.split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || '';

      const newProfileData: any = {
        uid: user.uid,
        email: cleanEmail,
        name: displayName,
        firstName,
        lastName,
        role: assignedRole,
        isAdmin: assignedRole === 'super_admin',
        assignedLocations: [],
        cateringOrderIds: createdResult?.id ? [createdResult.id] : [],
        clientAccessTokens: createdResult?.clientAccessToken ? [createdResult.clientAccessToken] : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await Promise.all([
        setDoc(doc(db, 'owners', user.uid), newProfileData, { merge: true }),
        setDoc(doc(db, 'foodie_users', user.uid), newProfileData, { merge: true }),
        sendEmailVerification(user).catch(() => {}),
        ...(createdResult?.id
          ? [
              updateDoc(doc(db, 'catering_requests', createdResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: createdResult.clientAccessToken,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
              updateDoc(doc(db, 'cateringRequests', createdResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: createdResult.clientAccessToken,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
            ]
          : []),
      ]);

      setSignupSuccess(true);
    } catch (err: any) {
      console.error('Quick signup error:', err);
      if (err.code === 'auth/email-already-in-use') {
        setSignupError('An account with this email already exists. Please sign in to your Foodie Portal to access your bids.');
      } else if (err.code === 'auth/weak-password') {
        setSignupError('Password must be at least 6 characters.');
      } else {
        setSignupError(err.message || 'Failed to create account. Please try again.');
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const renderFindRequestDropdown = (
    refObj: React.RefObject<HTMLDivElement | null>,
    surfaceVariant: 'hero' | 'card' = 'hero',
    placement: 'bottom' | 'top' = 'bottom'
  ) => (
    <div className="relative z-30" ref={refObj}>
      <button
        type="button"
        onClick={() => setIsPastDropdownOpen(!isPastDropdownOpen)}
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border whitespace-nowrap ${
          activeMode === 'lookup' || isPastDropdownOpen
            ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-xs'
            : surfaceVariant === 'hero'
            ? 'bg-stone-800/90 text-stone-100 border-stone-700 hover:bg-stone-800'
            : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-200 border-stone-200 dark:border-slate-700 hover:bg-stone-200 dark:hover:bg-slate-700'
        }`}
      >
        <Search className={`h-3.5 w-3.5 shrink-0 ${
          activeMode === 'lookup' || isPastDropdownOpen || surfaceVariant === 'hero'
            ? 'text-indigo-300'
            : 'text-indigo-600 dark:text-indigo-400'
        }`} />
        <span className="truncate">Search Your Catering Request</span>
        {pastCaterings.length > 0 && (
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-indigo-500 text-white shrink-0 tabular-nums">
            {pastCaterings.length}
          </span>
        )}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 shrink-0 ${
          isPastDropdownOpen ? 'rotate-180' : ''
        } ${
          activeMode === 'lookup' || isPastDropdownOpen || surfaceVariant === 'hero'
            ? 'text-slate-300'
            : 'text-slate-500 dark:text-slate-400'
        }`} />
      </button>

      {/* Dropdown Menu Popup */}
      {isPastDropdownOpen && (
        <div className={`absolute left-0 right-0 w-full sm:left-auto sm:right-0 sm:w-96 max-w-[calc(100vw-1.5rem)] ${
          placement === 'top' ? 'bottom-full mb-2' : 'mt-2'
        } bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-40 overflow-hidden animate-in fade-in zoom-in-95 duration-150`}>
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Past Catering Inquiries</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {currentUser?.email
                  ? `Loaded for ${currentUser.email}`
                  : 'Past submissions from this device / account'}
              </p>
            </div>
            {pastCateringsLoading && (
              <Loader2 className="h-3.5 w-3.5 text-indigo-600 animate-spin" />
            )}
          </div>

          {/* Populated Requests List */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {pastCaterings.length > 0 ? (
              pastCaterings.map((req) => {
                const title = req.eventTitle || req.eventType || 'Catering RFP';
                const rawDate = (
                  (req as any).serviceDate ||
                  (req as any).targetDate ||
                  req.eventDate ||
                  (req.serviceStartTime ? req.serviceStartTime.split('T')[0] : '')
                ).trim();
                const prettyDate = rawDate ? formatPrettyDisplayDate(rawDate.split('T')[0]) : '';
                const date = prettyDate && prettyDate !== 'Select Date' ? prettyDate : (rawDate || 'Date TBD');
                const addressStr = (
                  req.eventAddress ||
                  [req.venueStreet, req.venueSuite, req.venueCity, req.venueState, req.venueZip].filter(Boolean).join(', ') ||
                  req.eventLocation ||
                  req.venueCity ||
                  ''
                ).trim();
                const headcountStr = req.headcount ? `${req.headcount} guests` : '';
                const bidsCount = (req as any).bids ? Object.keys((req as any).bids).length : (req.bidsCount || 0);

                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => handleSelectPastCatering(req)}
                    className="w-full text-left p-3 hover:bg-indigo-50/60 dark:hover:bg-slate-800/60 transition-colors flex items-start justify-between gap-2 cursor-pointer group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          {title}
                        </p>
                        <span className="text-[9px] uppercase font-black px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {req.status?.replace('_', ' ') || 'Open'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug whitespace-normal break-words">
                        <span className="block font-medium text-slate-600 dark:text-slate-300">
                          {date}{headcountStr ? ` · ${headcountStr}` : ''}
                        </span>
                        {addressStr && (
                          <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                            {addressStr}
                          </span>
                        )}
                      </p>
                    </div>
                    {bidsCount > 0 && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-lg shrink-0">
                        {bidsCount} bid{bidsCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="p-5 text-center space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {currentUser
                    ? 'No past catering submissions recorded under this account.'
                    : 'No past catering submissions found on this device.'}
                </p>
                {!currentUser ? (
                  <Link
                    to="/login"
                    onClick={() => setIsPastDropdownOpen(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Sign In to Foodie Account</span>
                  </Link>
                ) : (
                  <p className="text-[11px] text-slate-400">Submit a new request below to view bids here anytime.</p>
                )}
              </div>
            )}
          </div>

          {/* Quick Lookup Input Inside Dropdown */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (dropdownSearchTerm.trim()) {
                  setLookupQuery(dropdownSearchTerm.trim());
                  performLookup(dropdownSearchTerm.trim());
                  setActiveMode('lookup');
                  setCreatedResult(null);
                  setIsPastDropdownOpen(false);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={dropdownSearchTerm}
                onChange={(e) => setDropdownSearchTerm(e.target.value)}
                placeholder="Search email or access token..."
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={!dropdownSearchTerm.trim()}
                className="px-3.5 py-1.5 bg-slate-900 dark:bg-indigo-600 text-white rounded-lg text-xs font-bold disabled:opacity-50 hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Find
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  const renderStepperTracker = () => (
    <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
        <span>Completion Progress</span>
        <span>{currentStep * 20}%</span>
      </div>
      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300 rounded-full"
          style={{ width: `${currentStep * 20}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-5 pb-16 relative">
      {/* Floating Real-Time Submission Status Toast */}
      {toastNotice && !createdResult && (
        <div className="fixed top-3 left-3 right-3 sm:left-auto sm:top-5 sm:right-5 z-50 sm:max-w-sm w-auto animate-in slide-in-from-top-3 fade-in duration-300">
          <div
            className={`p-3.5 sm:p-4 rounded-2xl shadow-xl border backdrop-blur-md flex items-start gap-3 ${
              toastNotice.type === 'success'
                ? 'bg-emerald-900/95 text-white border-emerald-500/50 shadow-emerald-950/20'
                : toastNotice.type === 'error'
                ? 'bg-rose-900/95 text-white border-rose-500/50 shadow-rose-950/20'
                : 'bg-indigo-900/95 text-white border-indigo-500/50 shadow-indigo-950/20'
            }`}
          >
            <div className="p-2 rounded-xl bg-white/10 shrink-0 mt-0.5">
              {toastNotice.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-300" />}
              {toastNotice.type === 'error' && <WifiOff className="h-5 w-5 text-rose-300" />}
              {toastNotice.type === 'info' && <Loader2 className="h-5 w-5 text-indigo-300 animate-spin" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold truncate">{toastNotice.title}</h4>
                <button
                  type="button"
                  onClick={() => setToastNotice(null)}
                  className="text-white/60 hover:text-white p-0.5 rounded-lg shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-white/80 mt-0.5 line-clamp-2 break-words">{toastNotice.message}</p>
              <span className="text-[9px] text-white/50 mt-1 block font-mono">{toastNotice.timestamp}</span>
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED COMPACT HERO HEADER & MODE SWITCHER BAR (Visible on Step 1 or Lookup mode; hidden on RFP submission confirmation page) */}
      {!createdResult && (activeMode === 'lookup' || currentStep === 1) && (
        <section className={`relative ${isPastDropdownOpen ? 'z-30' : 'z-0'} overflow-visible rounded-2xl sm:rounded-3xl bg-gradient-to-br from-stone-950 via-slate-900 to-stone-950 text-white p-4 sm:p-6 border border-stone-800 shadow-lg`}>
          <div className="relative overflow-visible flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
            {/* Left: Title & Compact Badge */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between lg:justify-start gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 text-amber-300 text-[11px] font-bold tracking-wide uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <EditableText
                    copyKey="rfp.hero.badge"
                    defaultText="Budget · Multi-Truck Bidding Network"
                  />
                </div>

                {/* Super Admin Compact Floating Pill Control */}
                {isSuperAdmin && (
                  <div className="inline-flex items-center gap-1 bg-slate-950/80 border border-amber-500/40 rounded-full p-0.5 pl-2 pr-1">
                    <span className="text-[10px] font-bold text-amber-300 hidden sm:inline">CMS</span>
                    <button
                      type="button"
                      onClick={toggleCmsEditMode}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                        isCmsEditModeActive
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                      title={isCmsEditModeActive ? 'Exit Live Text Editing' : 'Enable Live Text Editing'}
                    >
                      <Edit3 className="w-2.5 h-2.5" />
                      <span>{isCmsEditModeActive ? 'Editing On' : 'Edit Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsResetConfirmModalOpen(true)}
                      className="p-1 rounded-full text-rose-300 hover:text-white hover:bg-rose-500/30 transition-colors cursor-pointer"
                      title="Reset all customized copy across the catering form back to platform defaults"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>


              <EditableText
                as="h1"
                copyKey="catering.hero_title"
                defaultText="Request Food Truck Catering Proposals"
                className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white block"
              />
              <EditableText
                as="p"
                multiline
                copyKey="rfp.hero.subtitle"
                defaultText="Fill out our streamlined 5-step questionnaire. Your request is formatted into an event-driven proposal and broadcast to verified local food trucks, who submit transparent, competitive line-item bids directly to your private client portal."
                className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl mt-1 block"
              />
            </div>

            {/* Right: Mode Switcher & Past Inquiries Dropdown (stacked on <sm so text never clips) */}
            <div className="relative grid grid-cols-1 sm:flex sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveMode('new');
                }}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border whitespace-nowrap ${
                  activeMode === 'new'
                    ? 'bg-amber-400 text-stone-950 border-amber-300 shadow-xs'
                    : 'bg-stone-800/90 text-stone-100 border-stone-700 hover:bg-stone-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-stone-950 shrink-0" />
                <span>Submit Catering Request</span>
              </button>

              {renderFindRequestDropdown(topDropdownRef, 'hero')}
            </div>
          </div>
        </section>
      )}

      {/* Main Content Area */}
      {activeMode === 'lookup' ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm space-y-8 animate-in fade-in duration-200">
          <div className="max-w-2xl mx-auto text-center space-y-3">
            <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto">
              <KeyRound className="h-6 w-6" />
            </div>
            <EditableText
              as="h2"
              copyKey="rfp.lookup.title"
              defaultText="Find Your Catering Request & Proposals"
              className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
            />
            <EditableText
              as="p"
              copyKey="rfp.lookup.subtitle"
              defaultText="Enter your email address, inquiry ID, or private access token below to open your live comparison matrix."
              className="text-xs sm:text-sm text-slate-500 dark:text-slate-400"
            />

            <form onSubmit={handleLookup} className="flex flex-col sm:flex-row items-center gap-2 pt-3">
              <div className="relative w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => handleLookupQueryChange(e.target.value)}
                  placeholder="Enter email (e.g. host@example.com) or access token..."
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading || !lookupQuery.trim()}
                className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50 shrink-0 flex items-center justify-center gap-2 cursor-pointer"
              >
                {lookupLoading ? 'Searching...' : 'Search Your Catering Request'}
              </button>
            </form>
          </div>

          {lookupSearched && (
            <div className="max-w-3xl mx-auto pt-4 border-t border-slate-100 dark:border-slate-800">
              {lookupResults && lookupResults.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                    <span>Matching Requests ({lookupResults.length})</span>
                    <span>Click to open proposal matrix</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {lookupResults.map((req) => (
                      <div
                        key={req.id}
                        className="p-5 bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 rounded-2xl transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              req.status === 'AWARDED'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                                : req.status === 'BIDDING_OPEN'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}>
                              {req.status.replace('_', ' ')}
                            </span>
                            <span className="text-xs text-slate-400 font-mono">
                              {req.clientEmail}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {req.eventType} — {req.clientName}
                          </h4>

                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>{req.headcount} Guests</span>
                            <span>•</span>
                            <span>{req.budgetType === 'NO_BUDGET' ? 'No Budget Specified' : (req.budgetType === 'PER_PERSON' ? `$${req.budgetAmount}/person` : `$${req.budgetAmount} Total`)}</span>
                            <span>•</span>
                            <span className="truncate max-w-xs">{req.eventAddress}</span>
                          </p>
                        </div>

                        <Link
                          to={`/catering/view/${req.clientAccessToken}`}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 group-hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors shrink-0"
                        >
                          <span>Open Proposals</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500 text-xs">
                  No catering requests found for "{lookupQuery}". Check your email spelling or search by access token.
                </div>
              )}
            </div>
          )}
        </section>
      ) : createdResult ? (
        /* Success Screen */
        <div className={`bg-white dark:bg-slate-900 border-2 border-emerald-500/60 rounded-2xl sm:rounded-3xl p-5 sm:p-7 shadow-xl animate-in fade-in duration-300 relative ${isPastDropdownOpen ? 'z-30' : 'z-0'}`}>
          <div className="max-w-xl mx-auto text-center space-y-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="h-6 w-6" />
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center justify-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 max-w-full leading-snug">
                Queued &amp; Dispatched to Truck Network
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Local trucks are reviewing your request.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bids will appear here in real time.
              </p>
            </div>

            {/* View Proposals & Bids Button Below the 'Local Trucks are reviewing ...' text */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate(`/catering/view/${createdResult.clientAccessToken}`)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer"
              >
                <span>View Proposals &amp; Bids</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>

            {/* Private Catering Dashboard Link Box */}
            <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-left space-y-2.5">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Your Private Catering Dashboard Link</span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">No login required</span>
              </div>

              {/* Website Address Input */}
              <div>
                <input
                  type="text"
                  readOnly
                  value={getShareableUrl(createdResult.clientAccessToken)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-200 truncate select-all focus:outline-none"
                />
              </div>

              {/* Copy and Email Buttons Below Website Address */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => copyToClipboard(createdResult.clientAccessToken)}
                  className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? 'Copied Link!' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  disabled={emailingLink}
                  onClick={() => handleEmailLink(createdResult.clientAccessToken)}
                  className="flex-1 px-3 py-2 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {emailingLink ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : emailedLink ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{emailingLink ? 'Sending...' : emailedLink ? 'Link Sent!' : 'Email Link'}</span>
                </button>
              </div>

              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                Save or email this link to view and compare incoming bids anytime.
              </p>
            </div>

            {/* Create Password & Sign Up Now for Easy Access to Catering Bids */}
            {currentUser ? (
              <div className="p-3.5 sm:p-4 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/60 text-left space-y-2">
                <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-xs sm:text-sm">
                  <UserCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Linked to Your Account ({currentUser.email})</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  This catering request is saved to your account. You can review all quotes and manage catering details from your Foodie Portal.
                </p>
                <div className="pt-1">
                  <Link
                    to="/foodie"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    <span>Go to Foodie Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : signupSuccess ? (
              <div className="p-3.5 sm:p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 text-left space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xs sm:text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Account Created &amp; Linked!</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Your new password is set. You can now access all your catering bids and message trucks anytime from your Foodie Portal.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    to="/foodie"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    <span>Go to Foodie Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-left space-y-3">
                <div className="space-y-0.5">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Sign Up Now for Easy Access to Catering Bids</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    Create a password to easily track real-time food truck bids and proposals.
                  </p>
                </div>

                <form onSubmit={handleQuickSignup} className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={createdResult.clientEmail || clientEmail}
                      readOnly
                      className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-400 cursor-not-allowed select-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Create Password
                    </label>
                    <div className="relative">
                      <input
                        type={showSignupPassword ? 'text' : 'password'}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Create password (min. 6 characters)..."
                        className="w-full pl-3 pr-10 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword(!showSignupPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={showSignupPassword ? 'Hide password' : 'Show password'}
                      >
                        {showSignupPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {signupError && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2 rounded-lg border border-rose-200 dark:border-rose-800">
                      {signupError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={signupLoading || signupPassword.length < 6}
                    className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {signupLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-indigo-200" />
                        <span>Create Password &amp; Sign Up Now</span>
                      </>
                    )}
                  </button>
                </form>

                {/* If they have an account, add a link to the foodie portal */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-center text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Already have an account? </span>
                  <Link
                    to="/foodie"
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>Sign in to Foodie Portal</span>
                    <ExternalLink className="w-3 h-3 inline" />
                  </Link>
                </div>
              </div>
            )}

            {/* Bottom Actions: Submit Another Catering Request & Search Dropdown */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setCurrentStep(1);
                  setMaxStepVisited(1);
                  setSignupPassword('');
                  setSignupError(null);
                  setSignupSuccess(false);
                }}
                className="w-full sm:w-auto px-5 py-2.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
              >
                Submit Another Catering Request
              </button>

              <div className="w-full sm:w-auto">
                {renderFindRequestDropdown(bottomDropdownRef, 'card', 'top')}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Multi-Step Questionnaire Form */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-8 shadow-sm space-y-4 sm:space-y-6">
          
          {/* ON-PAGE SAVED DRAFT RESUMPTION PROMPT BANNER */}
          {savedDraftAvailable && (
            <div className="p-2.5 sm:p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 dark:border-amber-500/20 flex items-center justify-between gap-2 animate-in fade-in">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-amber-500 text-slate-950 shrink-0">
                  <Bookmark className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Saved Draft ({(savedDraftAvailable.currentStep || 1) * 20}% Complete)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                      · {savedDraftAvailable.eventType || 'Catering Event'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDiscardConfirmOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => applyDraft(savedDraftAvailable)}
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              </div>
            </div>
          )}

          {/* Validation Error Banner */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2.5 text-rose-800 dark:text-rose-200 text-xs animate-in fade-in">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <div className="flex-1">
                <span className="font-bold">Please check your inputs:</span> {errorMessage}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* EVENT FOUNDATION & TYPE TOGGLE */}
          {/* ========================================================================= */}
          {currentStep === 1 && (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
              {/* Event Designation Selector: High-visibility toggle switch at the absolute top */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                    <EditableText copyKey="rfp.step1.designation.label" defaultText="Select Event Type" /> <span className="text-rose-500">*</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  {/* Option A: Private Event */}
                  <button
                    type="button"
                    onClick={() => {
                      setEventTypeCategory('PRIVATE_CATERING');
                      if (!PRIVATE_EVENT_TYPES.includes(eventType)) {
                        setEventType(PRIVATE_EVENT_TYPES[0]);
                      }
                    }}
                    className={`px-2.5 py-2 sm:px-3.5 sm:py-2.5 min-h-[44px] rounded-xl border-2 text-left transition-all relative flex flex-col justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      eventTypeCategory === 'PRIVATE_CATERING'
                        ? 'bg-amber-500/10 border-amber-500 ring-1 ring-amber-500/30 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-col items-start gap-1">
                        <div className="font-black text-slate-900 dark:text-white text-xs sm:text-sm flex items-center gap-1 min-w-0">
                          <span className="shrink-0">🥂</span>
                          <EditableText copyKey="rfp.step1.private.title" defaultText="Private Event" />
                        </div>
                        <span className={`inline-block text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider ${
                          eventTypeCategory === 'PRIVATE_CATERING' ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-white'
                        }`}>
                          <EditableText copyKey="rfp.step1.private.badge" defaultText="Host Pays" />
                        </span>
                      </div>
                      <p className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium leading-tight line-clamp-1 sm:line-clamp-2">
                        <EditableText 
                          copyKey="rfp.step1.private.desc" 
                          defaultText="Host pays for guests (corporate events, weddings, parties)."
                        />
                      </p>
                    </div>
                  </button>

                  {/* Option B: Public Event */}
                  <button
                    type="button"
                    onClick={() => {
                      setEventTypeCategory('PUBLIC_EVENT');
                      if (!PUBLIC_EVENT_TYPES.includes(eventType)) {
                        setEventType(PUBLIC_EVENT_TYPES[0]);
                      }
                    }}
                    className={`px-2.5 py-2 sm:px-3.5 sm:py-2.5 min-h-[44px] rounded-xl border-2 text-left transition-all relative flex flex-col justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                      eventTypeCategory === 'PUBLIC_EVENT'
                        ? 'bg-purple-500/10 border-purple-500 ring-1 ring-purple-500/30 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-col items-start gap-1">
                        <div className="font-black text-slate-900 dark:text-white text-xs sm:text-sm flex items-center gap-1 min-w-0">
                          <span className="shrink-0">🎪</span>
                          <EditableText copyKey="rfp.step1.public.title" defaultText="Public Event" />
                        </div>
                        <span className={`inline-block text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider ${
                          eventTypeCategory === 'PUBLIC_EVENT' ? 'bg-purple-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-white'
                        }`}>
                          <EditableText copyKey="rfp.step1.public.badge" defaultText="Guests Pay" />
                        </span>
                      </div>
                      <p className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium leading-tight line-clamp-1 sm:line-clamp-2">
                        <EditableText 
                          copyKey="rfp.step1.public.desc" 
                          defaultText="Guests buy directly from trucks (festivals, markets, schools)."
                        />
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Specific Sub-Event Type Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-white uppercase tracking-wider mb-2">
                  <EditableText copyKey="rfp.step1.format.label" defaultText="Select Event Format" />
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {(eventTypeCategory === 'PUBLIC_EVENT' ? PUBLIC_EVENT_TYPES : PRIVATE_EVENT_TYPES).map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              {/* Custom Event Description Text Field */}
              {(eventType === 'Other Custom Private Event' || eventType === 'Other Custom Public Event' || eventType.toLowerCase().includes('custom')) && (
                <div className="p-4 bg-indigo-50/50 dark:bg-slate-800/60 rounded-2xl border border-indigo-200 dark:border-slate-700 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <label className="block text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center justify-between">
                    <span>
                      Describe Your Custom Event <span className="text-rose-500">*</span>
                    </span>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold normal-case">
                      Stored with catering request
                    </span>
                  </label>
                  <textarea
                    rows={3}
                    value={customEventDescription}
                    onChange={(e) => {
                      setCustomEventDescription(e.target.value);
                      if (fieldErrors.customEventDescription) {
                        setFieldErrors(prev => ({ ...prev, customEventDescription: '' }));
                      }
                    }}
                    placeholder="Describe your custom event, celebration theme, special setup, or unique dining format..."
                    className={`w-full bg-white dark:bg-slate-900 border rounded-xl px-4 py-3 text-sm text-slate-800 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-colors ${
                      fieldErrors.customEventDescription ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.customEventDescription && (
                    <p className="text-xs text-rose-500 font-medium">{fieldErrors.customEventDescription}</p>
                  )}
                </div>
              )}

              {/* Date Selector: Strictly locked out and disabled for past dates */}
              <div className="p-5 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <EditableText copyKey="rfp.step1.date.label" defaultText="Event Date" /> <span className="text-rose-500">*</span>
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <SleekDatePicker
                      value={serviceDate}
                      minDate={todayStr}
                      onChange={(val) => {
                        if (val >= todayStr) {
                          setServiceDate(val);
                          setFieldErrors(prev => ({ ...prev, serviceDate: '' }));
                        } else {
                          setFieldErrors(prev => ({ ...prev, serviceDate: 'Cannot select past dates.' }));
                        }
                      }}
                      required={true}
                      darkTheme={isDark}
                      placeholder="Select upcoming event date"
                    />
                    {fieldErrors.serviceDate && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.serviceDate}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Service Timing Matrix: Core fields + Multi-Shift / Add Slot Utility */}
              <div className="p-5 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                      <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <EditableText copyKey="rfp.step1.timing.title" defaultText="Service Timing Matrix" />
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-white">
                      <EditableText copyKey="rfp.step1.timing.desc" defaultText="Configure primary service hours and optional extra non-continuous shifts." />
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddExtraTimeSlot}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <EditableText copyKey="rfp.step1.timing.add_btn" defaultText="Add Extra Time Slot" />
                  </button>
                </div>

                {/* Primary Shift Input Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <SleekTimePicker
                      label="Service Start Time"
                      value={serviceStartTime}
                      onChange={(val) => setServiceStartTime(val)}
                      darkTheme={isDark}
                    />
                    {fieldErrors.serviceStartTime && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.serviceStartTime}</p>
                    )}
                  </div>

                  <div>
                    <SleekTimePicker
                      label="Service End Time"
                      value={serviceEndTime}
                      onChange={(val) => setServiceEndTime(val)}
                      darkTheme={isDark}
                    />
                    {fieldErrors.serviceEndTime && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.serviceEndTime}</p>
                    )}
                  </div>
                </div>

                {/* Additional Non-Continuous Shifts (Multi-Shift Utility) */}
                {additionalTimeSlots.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-bold text-slate-700 dark:text-white block">
                      <EditableText copyKey="rfp.step1.timing.extra_label" defaultText="Additional Food Service Shift" /> ({additionalTimeSlots.length})
                    </span>

                    <div className="space-y-3">
                      {additionalTimeSlots.map((slot, index) => (
                        <div 
                          key={slot.id}
                          className="p-3.5 bg-white dark:bg-slate-800 rounded-xl border border-indigo-200 dark:border-indigo-900/60 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                        >
                          <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-white uppercase mb-1">
                                Shift Label
                              </label>
                              <input
                                type="text"
                                value={slot.label}
                                onChange={(e) => handleUpdateExtraTimeSlot(slot.id, { label: e.target.value })}
                                placeholder="e.g. Dinner Shift"
                                className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              />
                            </div>

                            <div>
                              <SleekTimePicker
                                label={`Shift ${index + 2} Start`}
                                value={slot.startTime}
                                onChange={(val) => handleUpdateExtraTimeSlot(slot.id, { startTime: val })}
                                darkTheme={isDark}
                              />
                            </div>

                            <div>
                              <SleekTimePicker
                                label={`Shift ${index + 2} End`}
                                value={slot.endTime}
                                onChange={(val) => handleUpdateExtraTimeSlot(slot.id, { endTime: val })}
                                darkTheme={isDark}
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveExtraTimeSlot(slot.id)}
                            className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors shrink-0 cursor-pointer"
                            title="Remove this time slot"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 2: LOCATION & ATTENDANCE PARAMETERS */}
          {/* ========================================================================= */}
          {currentStep === 2 && (
            <div className="space-y-8 animate-in fade-in duration-200">
              {/* Event Venue Address: Protect existing text field code exactly as structured */}
              <div className="sm:col-span-2 space-y-3 sm:space-y-4 bg-slate-50/90 dark:bg-slate-800/50 p-3 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      <EditableText copyKey="rfp.step2.address.label" defaultText="Full Event Venue & Service Address" /> <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    <EditableText copyKey="rfp.step2.address.subtext" defaultText="Real-time Typeahead & CASS Normalization" />
                  </span>
                </div>

                <div className="w-full">
                  <LiveAddressLookup
                    label=""
                    required
                    value={eventAddress}
                    placeholder="Search venue or full street address (e.g. 742 Evergreen Terrace, Springfield, OR 97477)"
                    onChange={(val) => {
                      setEventAddress(val);
                      if (!val.trim()) {
                        setVenueStreet('');
                        setVenueSuite('');
                        setVenueCity('');
                        setVenueState('');
                        setVenueZip('');
                      } else {
                        const parsed = normalizeAndSplitAddress(val);
                        setVenueStreet(parsed.street || val.split(',')[0].trim() || val.trim());
                        if (parsed.city) setVenueCity(parsed.city);
                        if (parsed.state) setVenueState(parsed.state);
                        if (parsed.zip) setVenueZip(parsed.zip);
                      }
                      setFieldErrors(prev => ({ ...prev, eventAddress: '' }));
                    }}
                    onAddressSelect={(address) => {
                      const selectedStreet = (address.street || address.formatted || address.displayLabel || '').trim();
                      const fullDisp = (address.formatted || address.displayLabel || address.fullAddress || selectedStreet).trim();
                      if (!fullDisp) {
                        setEventAddress('');
                        setVenueStreet('');
                        setVenueSuite('');
                        setVenueCity('');
                        setVenueState('');
                        setVenueZip('');
                        return;
                      }
                      setEventAddress(fullDisp);
                      setVenueStreet(selectedStreet);
                      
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
                      setVenueState(stateVal);
                      setVenueZip(zipVal);
                      setFieldErrors(prev => ({ ...prev, eventAddress: '' }));
                    }}
                  />
                  {fieldErrors.eventAddress && (
                    <p className="text-xs text-rose-500 mt-1">{fieldErrors.eventAddress}</p>
                  )}
                </div>

                {eventAddress && (
                  <div className="text-[11px] sm:text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800 font-mono">
                    <div className="flex items-start gap-2 min-w-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 break-words whitespace-normal leading-snug">
                        <span className="font-bold text-emerald-900 dark:text-emerald-200 mr-1.5">USPS CASS Target:</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{eventAddress}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Estimated Attendance */}
              <div className="p-5 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <EditableText copyKey="rfp.step2.attendance.label" defaultText="Estimated Attendance / Crowd Headcount" /> <span className="text-rose-500">*</span>
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <div className="relative">
                      <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="Enter specific guest count (e.g. 50)"
                        value={headcountInput}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const rawDigits = e.target.value.replace(/[^0-9]/g, '');
                          setHeadcountInput(rawDigits);
                          const parsed = parseInt(rawDigits, 10);
                          if (!isNaN(parsed)) {
                            setHeadcount(parsed);
                          } else {
                            setHeadcount(0);
                          }
                          setFieldErrors(prev => ({ ...prev, headcount: '' }));
                        }}
                        onBlur={() => {
                          const parsed = parseInt(headcountInput, 10);
                          if (isNaN(parsed) || parsed < 1) {
                            setHeadcount(50);
                            setHeadcountInput('50');
                          } else {
                            setHeadcount(parsed);
                            setHeadcountInput(String(parsed));
                          }
                        }}
                        className="w-full pl-10 pr-10 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none tabular-nums"
                      />
                      {headcountInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setHeadcountInput('');
                            setHeadcount(0);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer"
                          title="Clear number"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {fieldErrors.headcount && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.headcount}</p>
                    )}

                    {/* Quick increment buttons */}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {[25, 50, 100, 250, 500].map(inc => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() => {
                            setHeadcount(prev => {
                              const nextVal = (prev || 0) + inc;
                              setHeadcountInput(String(nextVal));
                              return nextVal;
                            });
                            setFieldErrors(prev => ({ ...prev, headcount: '' }));
                          }}
                          className="px-2.5 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-indigo-100 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          +{inc}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-slate-800 dark:text-white">
                      <span>
                        <EditableText copyKey="rfp.step2.attendance.rec_title" defaultText="Fleet Capacity Recommendation:" />
                      </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-mono">
                        {Math.max(1, Math.ceil((headcount || 1) / 100))} Food Truck{headcount > 100 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                      <EditableText 
                        copyKey="rfp.step2.attendance.rec_desc" 
                        defaultText="Standard food trucks comfortably serve 60-100 meals per hour. Staging multiple trucks prevents long lines and accommodates diverse dietary preferences."
                      />
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 3: FINANCIAL FRAMEWORK & DIETARY NEEDS */}
          {/* ========================================================================= */}
          {currentStep === 3 && (
            <div className="space-y-8 animate-in fade-in duration-200">
              {/* Budget Allocation Method */}
              <div className="space-y-4">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  <span>
                    <EditableText copyKey="rfp.step3.budget.label" defaultText="Budget Allocation Method" /> <span className="text-rose-500">*</span>
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Option 1: Total Budget */}
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetType('TOTAL');
                      const nextVal = budgetAmount > 0 && budgetAmount > 100 ? budgetAmount : 2500;
                      setBudgetAmount(nextVal);
                      setBudgetAmountInput(String(nextVal));
                      setFieldErrors(prev => ({ ...prev, budgetAmount: '' }));
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      budgetType === 'TOTAL'
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1 gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white dark:!text-white flex flex-col leading-snug">
                        <span>Option 1</span>
                        <span>
                          <EditableText copyKey="rfp.step3.budget_total.title" defaultText="Total Budget" />
                        </span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                        budgetType === 'TOTAL' ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200'
                      }`}>
                        <EditableText copyKey="rfp.step3.budget_total.badge" defaultText="Global Budget Cap" />
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <EditableText copyKey="rfp.step3.budget_total.desc" defaultText="You specify the total amount available to spend on food truck catering (e.g. $2,500 total)." />
                    </p>
                  </button>

                  {/* Option 2: Budget Per Person */}
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetType('PER_PERSON');
                      const nextVal = budgetAmount > 0 && budgetAmount <= 150 ? budgetAmount : 25;
                      setBudgetAmount(nextVal);
                      setBudgetAmountInput(String(nextVal));
                      setFieldErrors(prev => ({ ...prev, budgetAmount: '' }));
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      budgetType === 'PER_PERSON'
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1 gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white dark:!text-white flex flex-col leading-snug">
                        <span>Option 2</span>
                        <span>
                          <EditableText copyKey="rfp.step3.budget_per_person.title" defaultText="Budget Per Person" />
                        </span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                        budgetType === 'PER_PERSON' ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200'
                      }`}>
                        <EditableText copyKey="rfp.step3.budget_per_person.badge" defaultText="Cost-Per-Head Target" />
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <EditableText copyKey="rfp.step3.budget_per_person.desc" defaultText="You establish a target price per meal or attendee voucher (e.g. $25.00 per person)." />
                    </p>
                  </button>

                  {/* Option 3: No Budget Specified */}
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetType('NO_BUDGET');
                      setBudgetAmount(0);
                      setBudgetAmountInput('');
                      setFieldErrors(prev => ({ ...prev, budgetAmount: '' }));
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      budgetType === 'NO_BUDGET'
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1 gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white dark:!text-white flex flex-col leading-snug">
                        <span>Option 3</span>
                        <span>
                          <EditableText copyKey="rfp.step3.budget_none.title" defaultText="No Budget Specified" />
                        </span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                        budgetType === 'NO_BUDGET' ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200'
                      }`}>
                        <EditableText copyKey="rfp.step3.budget_none.badge" defaultText="Open Quotes" />
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <EditableText copyKey="rfp.step3.budget_none.desc" defaultText="Leave budget open and let food trucks propose their standard catering packages and menu pricing." />
                    </p>
                  </button>
                </div>

                {/* Currency Input Field & Calculation Widget */}
                {budgetType === 'NO_BUDGET' ? (
                  <div className="p-5 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>No Budget Specified — Open Vendor Proposals</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Food trucks will submit competitive custom quotes based on their standard menu &amp; catering package rates for <span className="font-bold text-slate-900 dark:text-white">{headcount} guests</span>.
                      </p>
                    </div>
                    <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200/80 dark:border-slate-700 text-xs font-mono shrink-0 space-y-1">
                      <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Destination Tax Jurisdiction
                      </div>
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        Est. Sales Tax: {taxRatePct}%
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">
                        {taxJurisdictionName} {taxJurisdictionCode ? `(#${taxJurisdictionCode})` : ''}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                        {budgetType === 'TOTAL' ? (
                          <EditableText copyKey="rfp.step3.amount_total.label" defaultText="Global Total Event Budget ($)" />
                        ) : (
                          <EditableText copyKey="rfp.step3.amount_per_person.label" defaultText="Target Price Per Person ($)" />
                        )}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={budgetType === 'TOTAL' ? '2500' : '25'}
                          value={budgetAmountInput}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const cleaned = raw.replace(/[^0-9.]/g, '');
                            const parts = cleaned.split('.');
                            const formatted = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
                            setBudgetAmountInput(formatted);
                            if (formatted === '' || formatted === '.') {
                              setBudgetAmount(0);
                            } else {
                              const parsed = parseFloat(formatted);
                              if (!isNaN(parsed)) {
                                setBudgetAmount(parsed);
                              }
                            }
                            setFieldErrors(prev => ({ ...prev, budgetAmount: '' }));
                          }}
                          onBlur={() => {
                            const parsed = parseFloat(budgetAmountInput);
                            if (isNaN(parsed) || parsed <= 0) {
                              const fallback = budgetType === 'TOTAL' ? 2500 : 25;
                              setBudgetAmount(fallback);
                              setBudgetAmountInput(String(fallback));
                            } else {
                              setBudgetAmount(parsed);
                              setBudgetAmountInput(String(parsed));
                            }
                          }}
                          className="w-full pl-8 pr-10 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                        {budgetAmountInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setBudgetAmountInput('');
                              setBudgetAmount(0);
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer"
                            title="Clear budget number"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {fieldErrors.budgetAmount && (
                        <p className="text-xs text-rose-500 mt-1">{fieldErrors.budgetAmount}</p>
                      )}
                    </div>

                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 font-mono">
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] uppercase tracking-wider font-sans font-bold">
                        <EditableText copyKey="rfp.step3.calc.title" defaultText="Calculated Financial Summary:" />
                        {isAutoCalculatingTax && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium normal-case">
                            <RefreshCw className="w-3 h-3 animate-spin" /> WA DOR Sync
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 text-[11px]">
                        <span>Effective Per-Person Rate:</span>
                        <span>${calculatedPerPerson} / guest</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-800 dark:text-slate-200">
                        <span>Total Estimated Spend:</span>
                        <span className="font-semibold">${calculatedTotalBudget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex items-start justify-between text-slate-600 dark:text-slate-400 text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="pr-2">
                          <span>Est. Sales Tax ({taxRatePct}%):</span>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 font-sans leading-tight mt-0.5">
                            {taxJurisdictionName} {taxJurisdictionCode ? `(#${taxJurisdictionCode})` : ''}
                          </div>
                        </div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                          +${taxFinancials.taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="border-t border-slate-200 dark:border-slate-700 pt-2 flex items-center justify-between font-bold text-slate-900 dark:text-white text-sm">
                        <span>Estimated Total:</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400">
                          ${taxFinancials.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Dietary Accommodations Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <UtensilsCrossed className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <EditableText copyKey="rfp.step3.dietary.label" defaultText="Dietary Accommodations Checklist" />
                    </span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {dietaryPreferences.length} Selected
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DIETARY_OPTIONS.map((opt) => {
                    const isChecked = dietaryPreferences.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleDietary(opt.id)}
                        className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-400 ring-1 ring-indigo-400/30'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className={`mt-0.5 p-1 rounded-md ${
                          isChecked ? 'bg-indigo-600 text-white' : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                        }`}>
                          <Check className="w-3 h-3" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {opt.label}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {opt.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 4: LOGISTICS & OPERATIONS OVERRIDE */}
          {/* ========================================================================= */}
          {currentStep === 4 && (
            <div className="space-y-8 animate-in fade-in duration-200">
              {/* Parking & Site Accessibility */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    <EditableText copyKey="rfp.step4.parking.label" defaultText="Parking & Site Accessibility Layout" />
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  <EditableText 
                    copyKey="rfp.step4.parking.desc" 
                    defaultText="Describe physical parking layout, surface type (asphalt, gravel, grass), stall dimensions, or overhead clearance."
                  />
                </p>
                <textarea
                  rows={3}
                  value={parkingDetails}
                  onChange={(e) => setParkingDetails(e.target.value)}
                  placeholder="e.g. Private office parking lot, 4 reserved continuous spaces on flat concrete, 14ft overhead clearance, no low tree branches."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {/* Special Logistics / Load-In Instructions */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    <EditableText copyKey="rfp.step4.logistics.label" defaultText="Special Logistics & Load-In Instructions" />
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  <EditableText 
                    copyKey="rfp.step4.logistics.desc" 
                    defaultText="Detail arrival windows, security gate checkpoints, keycard access codes, or loading dock procedures."
                  />
                </p>
                <textarea
                  rows={3}
                  value={loadInInstructions}
                  onChange={(e) => setLoadInInstructions(e.target.value)}
                  placeholder="e.g. Arrive 45 minutes before service. Gate code #8492 on North ingress. Check in at building reception with security."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {/* Speed of Service Metrics */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>
                    <EditableText copyKey="rfp.step4.speed.label" defaultText="Speed of Service Metrics (Throughput Requirement)" />
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setSpeedOfService('standard')}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      speedOfService === 'standard'
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white block mb-1">
                      <EditableText copyKey="rfp.step4.speed_standard.title" defaultText="Standard Service Pace" />
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <EditableText copyKey="rfp.step4.speed_standard.desc" defaultText="Made-to-order culinary preparation with natural crowd flow (45-60 seconds per order)." />
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeedOfService('accelerated')}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      speedOfService === 'accelerated'
                        ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        <EditableText copyKey="rfp.step4.speed_fast.title" defaultText="Fast Service / High Volume Crowd" />
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 uppercase">
                        <EditableText copyKey="rfp.step4.speed_fast.badge" defaultText="Express Line" />
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <EditableText copyKey="rfp.step4.speed_fast.desc" defaultText="Pre-packaged bento/boxes, dual serving windows, and accelerated throughput for tight 45-minute lunch breaks." />
                    </p>
                  </button>
                </div>
              </div>

              {/* Special Request Canvas */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>
                    <EditableText copyKey="rfp.step4.special.label" defaultText="Special Request Canvas" />
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  <EditableText copyKey="rfp.step4.special.desc" defaultText="Open canvas for custom culinary requests, specific vehicle sizes, theme requirements, or beverage pairings." />
                </p>
                <textarea
                  rows={3}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="e.g. Host would like artisan pizza & gourmet taco trucks, eco-friendly compostable flatware requested, and cold drink cooler add-on."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 5: ORGANIZER CONTACT VERIFICATION */}
          {/* ========================================================================= */}
          {currentStep === 5 && (
            <div className="space-y-8 animate-in fade-in duration-200">
              {/* Primary Contact Identity + Find Request Dropdown on Step 5 */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <EditableText copyKey="rfp.step5.contact.label" defaultText="Primary Organizer Identity & Verification" /> <span className="text-rose-500">*</span>
                    </span>
                  </label>

                  {renderFindRequestDropdown(pastDropdownRef, 'card')}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <EditableText copyKey="rfp.step5.name.label" defaultText="Organizer Full Name" /> <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => {
                        setClientName(e.target.value);
                        setFieldErrors(prev => ({ ...prev, clientName: '' }));
                      }}
                      placeholder="e.g. Sarah Jenkins"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    {fieldErrors.clientName && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.clientName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <EditableText copyKey="rfp.step5.org.label" defaultText="Company / Organization Name (Optional)" />
                    </label>
                    <input
                      type="text"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g. Microsoft Bellevue Campus"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <EditableText copyKey="rfp.step5.email.label" defaultText="Primary Contact Email" /> <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => {
                        setClientEmail(e.target.value);
                        setFieldErrors(prev => ({ ...prev, clientEmail: '' }));
                      }}
                      placeholder="e.g. sjenkins@company.com"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    {fieldErrors.clientEmail && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.clientEmail}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <EditableText copyKey="rfp.step5.phone.label" defaultText="Mobile Phone Number" /> <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => {
                        setClientPhone(e.target.value);
                        setFieldErrors(prev => ({ ...prev, clientPhone: '' }));
                      }}
                      placeholder="e.g. (425) 555-0199"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    {fieldErrors.clientPhone && (
                      <p className="text-xs text-rose-500 mt-1">{fieldErrors.clientPhone}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Comprehensive Questionnaire Review Card */}
              <div className="p-6 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <EditableText copyKey="rfp.step5.review.title" defaultText="Layered RFP Summary Review" />
                  </h3>
                  <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                    <EditableText copyKey="rfp.step5.review.badge" defaultText="Ready to Dispatch" />
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Event Type:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {eventType} ({eventTypeCategory === 'PUBLIC_EVENT' ? 'Public Event' : 'Private Catering'})
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[11px]">Date & Timing:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatPrettyDisplayDate(serviceDate)} ({formatTime12h(serviceStartTime)} - {formatTime12h(serviceEndTime)})
                    </span>
                    {additionalTimeSlots.length > 0 && (
                      <span className="block text-[10px] text-indigo-600 font-semibold mt-0.5">
                        +{additionalTimeSlots.length} extra shift{additionalTimeSlots.length > 1 ? 's' : ''} configured
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[11px]">Attendance & Sizing:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {headcount} Guests (~{Math.max(1, Math.ceil(headcount / 100))} Trucks)
                    </span>
                  </div>

                  <div className="sm:col-span-2">
                    <span className="text-slate-400 block text-[11px]">Venue Address:</span>
                    {(() => {
                      const rawAddr = (eventAddress || venueStreet || '').trim();
                      const parsed = normalizeAndSplitAddress(rawAddr);
                      const streetPart = (parsed.street || venueStreet || rawAddr || 'Bellevue, WA').trim();
                      const cityPart = (venueCity || parsed.city || '').trim();
                      const statePart = (venueState || parsed.state || '').trim();
                      const zipPart = (
                        venueZip ||
                        (parsed.plus4 ? `${parsed.zip}-${parsed.plus4}` : parsed.zip) ||
                        ''
                      ).trim();
                      const cityStateZip = [cityPart, [statePart, zipPart].filter(Boolean).join(' ')].filter(Boolean).join(', ');
                      return (
                        <span className="font-bold text-slate-900 dark:text-white block leading-snug">
                          <span className="block">{streetPart}</span>
                          {cityStateZip && cityStateZip.toLowerCase() !== streetPart.toLowerCase() && (
                            <span className="block">{cityStateZip}</span>
                          )}
                        </span>
                      );
                    })()}
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[11px]">Budget Framework:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {budgetType === 'NO_BUDGET'
                        ? 'No Budget Specified (Open Quotes)'
                        : `$${calculatedTotalBudget.toLocaleString()} Total ($${calculatedPerPerson}/person)`}
                    </span>
                  </div>

                  {customEventDescription && (
                    <div className="sm:col-span-2 lg:col-span-3 bg-white dark:bg-slate-900/90 p-3 rounded-xl border border-indigo-200 dark:border-slate-700">
                      <span className="text-slate-400 block text-[11px] font-bold">Custom Event Description:</span>
                      <p className="font-medium text-slate-800 dark:text-slate-100 text-xs mt-0.5">
                        {customEventDescription}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* QUESTIONNAIRE NAVIGATION & DEFINITIVE ACTION BUTTONS */}
          <div className="flex items-center justify-between pt-6 border-t border-slate-100 dark:border-slate-800 gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <EditableText copyKey="rfp.nav.prev" defaultText="Previous Step" />
                </button>
              )}

              <button
                type="button"
                disabled={isSavingDraft}
                onClick={handleSaveDraft}
                className="px-4 py-2.5 sm:py-3 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-300 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                title="Save your current progress to resume later from this browser or your profile"
              >
                {isSavingDraft ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                    <span>Saving Draft...</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Save for Later</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-3">
              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitToNetwork}
                  className="px-8 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center gap-2.5 shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Packaging & Dispatching to Network...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <EditableText copyKey="rfp.nav.submit" defaultText="Submit Request to Truck Network" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Stepper Progress Tracker at the bottom of the page */}
          {renderStepperTracker()}
        </div>
      )}

      {/* Database Error Modal (Sandbox-Safe Two-Step UI) */}
      {dbErrorModal && dbErrorModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-4">
            <div className="w-12 h-12 bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {dbErrorModal.message}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dbErrorModal.rawError || 'An unexpected database error occurred during queue submission.'}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setDbErrorModal(null)}
                className="w-full py-2.5 px-4 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close & Review Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Copy Confirmation Modal (Sandbox-Safe Two-Step UI per Rule 5) */}
      {isResetConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="w-12 h-12 bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto">
              <RotateCcw className="h-6 w-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Restore All Form Defaults?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                This will immediately remove all customized text overrides across the entire Catering RFP form (Hero Header, Steps 1 through 5, option cards, labels, and descriptions) and populate the clean factory default platform copy.
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <div className="font-bold text-slate-700 dark:text-slate-300">What happens:</div>
              <div>• All 5 form steps revert to standard terminology</div>
              <div>• Custom edits stored in Firestore <code className="font-mono text-indigo-600 dark:text-indigo-400">site_copy_cms</code> are cleared</div>
              <div>• Live form updates instantly without losing any input values</div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isResettingCopy}
                onClick={() => setIsResetConfirmModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResettingCopy}
                onClick={handleResetAllCopy}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isResettingCopy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Restoring Defaults...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Yes, Restore Defaults</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard Draft Confirmation Modal (Sandbox-Safe Two-Step UI per Rule 5) */}
      {isDiscardConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="w-12 h-12 bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Discard Saved Draft?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                This will remove your saved Catering RFP draft from this browser and your profile. You will start with a fresh questionnaire.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsDiscardConfirmOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Discard Draft</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
