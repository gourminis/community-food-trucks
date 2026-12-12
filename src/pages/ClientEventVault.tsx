import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { 
  CheckCircle2, Clock, MapPin, Users, DollarSign, Utensils, 
  ShieldCheck, Star, Sparkles, Award, AlertCircle, ArrowLeft, 
  Phone, Mail, Calendar, Info, RefreshCw, FileText, Check, 
  Printer, Coffee, HeartHandshake, Zap, ChevronRight, ChevronDown, HelpCircle,
  MessageSquare, Download, History, Edit3, Lock, ShieldAlert,
  UserCheck, AlertTriangle, UtensilsCrossed, Navigation, ExternalLink, Copy, Trash2,
  Search, Loader2, CreditCard, Columns, LayoutGrid, Scale, Table, X
} from 'lucide-react';
import { 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider 
} from 'firebase/auth';
import { 
  runTransaction, 
  doc, 
  setDoc, 
  serverTimestamp,
  collection,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { db, auth, useAuth, markSessionEstablished } from '../firebase';
import { cateringService, isBidAcceptedOrAwarded, DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS } from '../services/cateringService';
import { CateringRequest, CateringBid, CateringInvoice, CateringChangeOrder } from '../types';
import { CateringInvoiceModal } from '../components/catering/CateringInvoiceModal';
import { RfpClientLiveChatDrawer } from '../components/catering/RfpClientLiveChatDrawer';
import { ChangeOrderModal } from '../components/catering/ChangeOrderModal';
import { PublicQuotePortalModal } from '../components/catering/PublicQuotePortalModal';
import { createGoogleCalendarUrl, downloadIcsFile } from '../utils/calendarSync';
import { pdfEventBriefGenerator } from '../services/pdfEventBriefGenerator';
import { PrintPreviewModal } from '../components/catering/PrintPreviewModal';

export function ClientEventVault() {
  const { token } = useParams<{ token: string }>();
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const [request, setRequest] = useState<CateringRequest | null>(null);
  const [bids, setBids] = useState<CateringBid[]>([]);
  const [changeOrders, setChangeOrders] = useState<CateringChangeOrder[]>([]);
  const [manualQuoteUuid, setManualQuoteUuid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Booking modal state
  const [selectedBidForBooking, setSelectedBidForBooking] = useState<CateringBid | null>(null);
  const [bookingInProgress, setBookingInProgress] = useState(false);
  const [bookingSuccessModal, setBookingSuccessModal] = useState<CateringBid | null>(null);

  // Client interactive selections for multi-package tiers & optional add-on upgrades per bid
  const [selectedTierByBid, setSelectedTierByBid] = useState<Record<string, string>>({});
  const [selectedAddOnsByBid, setSelectedAddOnsByBid] = useState<Record<string, string[]>>({});

  // Change Order Modal State
  const [showChangeOrderModal, setShowChangeOrderModal] = useState(false);

  // Print Preview Modal State
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [activePrintTarget, setActivePrintTarget] = useState<CateringRequest | null>(null);
  const [printErrorBanner, setPrintErrorBanner] = useState<string | null>(null);

  // RFP Live Messenger Drawer State
  const [isMessagingOpen, setIsMessagingOpen] = useState(false);
  const [isLiveChatOpen, setIsLiveChatOpen] = useState(false);
  const [chatTruck, setChatTruck] = useState<{ id: string; name: string } | null>(null);

  // Invoice Modal State
  const [viewInvoice, setViewInvoice] = useState<CateringInvoice | null>(null);
  const [officialInvoice, setOfficialInvoice] = useState<CateringInvoice | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [invoiceAutoFocusPayment, setInvoiceAutoFocusPayment] = useState(false);
  const [cancellingBidId, setCancellingBidId] = useState<string | null>(null);

  // Address copy feedback state
  const [copiedAddress, setCopiedAddress] = useState(false);

  // RFP Permanent Deletion State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeletingRfp, setIsDeletingRfp] = useState(false);
  const [rfpDeletedSuccess, setRfpDeletedSuccess] = useState(false);

  // Anonymous Guest Onboarding Registration State
  const [onboardingName, setOnboardingName] = useState('');
  const [onboardingEmail, setOnboardingEmail] = useState('');
  const [onboardingPassword, setOnboardingPassword] = useState('');
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Multi-bid comparison view mode & filtering
  const [bidsViewMode, setBidsViewMode] = useState<'cards' | 'table'>('cards');
  const [selectedTruckFilter, setSelectedTruckFilter] = useState<string>('all');
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);
  const [statusDetailsExpanded, setStatusDetailsExpanded] = useState<boolean>(false);

  // Past caterings state & dropdown mechanics (shared with Catering RFP page)
  const [pastCaterings, setPastCaterings] = useState<CateringRequest[]>([]);
  const [pastCateringsLoading, setPastCateringsLoading] = useState<boolean>(false);
  const [isPastDropdownOpen, setIsPastDropdownOpen] = useState<boolean>(false);
  const [dropdownSearchTerm, setDropdownSearchTerm] = useState<string>('');
  const topDropdownRef = useRef<HTMLDivElement>(null);

  // Mobile-Optimized Condensed Action Toolbar Dropdown state
  const [isActionDropdownOpen, setIsActionDropdownOpen] = useState<boolean>(false);
  const [rfpMessagesCount, setRfpMessagesCount] = useState<number>(0);
  const actionDropdownRef = useRef<HTMLDivElement>(null);

  // Close past caterings & action toolbar dropdowns on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (topDropdownRef.current && !topDropdownRef.current.contains(target)) {
        setIsPastDropdownOpen(false);
      }
      if (actionDropdownRef.current && !actionDropdownRef.current.contains(target)) {
        setIsActionDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsPastDropdownOpen(false);
        setIsActionDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Fetch past caterings from Firestore & local storage cache for the logged-in user or event host email
  useEffect(() => {
    let isMounted = true;
    async function loadPastCaterings() {
      setPastCateringsLoading(true);
      try {
        const results: CateringRequest[] = [];
        const seenIds = new Set<string>();

        const addUnique = (item?: CateringRequest | null) => {
          if (item && item.id && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            results.push(item);
          }
        };

        // Include current request first if loaded
        if (request) {
          addUnique(request);
        }

        // 1. Fetch from Firestore for authenticated user email
        const emailsToQuery = new Set<string>();
        if (currentUser?.email) {
          emailsToQuery.add(currentUser.email.trim());
        }
        if (request?.clientEmail) {
          emailsToQuery.add(request.clientEmail.trim());
        }

        for (const email of emailsToQuery) {
          if (!email) continue;
          try {
            const fetched = await cateringService.getRequestsByEmail(email);
            if (Array.isArray(fetched)) {
              fetched.forEach(item => addUnique(item));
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
                  const activeEmail = (currentUser?.email || request?.clientEmail || '').toLowerCase();
                  const matches = !activeEmail || !item.clientEmail || item.clientEmail.toLowerCase() === activeEmail;
                  if (matches) {
                    addUnique(item);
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
          const tA = new Date((a as any).serviceDate || (a as any).targetDate || a.serviceStartTime || a.createdAt || 0).getTime();
          const tB = new Date((b as any).serviceDate || (b as any).targetDate || b.serviceStartTime || b.createdAt || 0).getTime();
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
  }, [currentUser?.email, request?.id, request?.clientEmail]);

  const handleSelectPastCatering = (req: CateringRequest) => {
    setIsPastDropdownOpen(false);
    const targetToken = req.clientAccessToken || req.id;
    if (targetToken && targetToken !== token) {
      navigate(`/catering/view/${targetToken}`);
    }
  };

  const handleDropdownSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = dropdownSearchTerm.trim();
    if (!cleaned) return;

    setPastCateringsLoading(true);
    try {
      const byToken = await cateringService.getRequestByAccessToken(cleaned);
      if (byToken) {
        setIsPastDropdownOpen(false);
        setDropdownSearchTerm('');
        navigate(`/catering/view/${byToken.clientAccessToken || byToken.id}`);
        return;
      }

      const byId = await cateringService.getRequestById(cleaned);
      if (byId) {
        setIsPastDropdownOpen(false);
        setDropdownSearchTerm('');
        navigate(`/catering/view/${byId.clientAccessToken || byId.id}`);
        return;
      }

      const byEmail = await cateringService.getRequestsByEmail(cleaned);
      if (byEmail.length > 0) {
        setPastCaterings(prev => {
          const seen = new Set(byEmail.map(r => r.id));
          return [...byEmail, ...prev.filter(r => !seen.has(r.id))];
        });
        return;
      }

      const all = await cateringService.getAllRequests();
      const matched = all.filter(r =>
        (r.clientAccessToken && r.clientAccessToken.toLowerCase() === cleaned.toLowerCase()) ||
        r.id.toLowerCase() === cleaned.toLowerCase() ||
        (r.clientEmail && r.clientEmail.toLowerCase().includes(cleaned.toLowerCase())) ||
        (r.clientName && r.clientName.toLowerCase().includes(cleaned.toLowerCase()))
      );
      if (matched.length === 1 && (matched[0].clientAccessToken?.toLowerCase() === cleaned.toLowerCase() || matched[0].id.toLowerCase() === cleaned.toLowerCase())) {
        setIsPastDropdownOpen(false);
        setDropdownSearchTerm('');
        navigate(`/catering/view/${matched[0].clientAccessToken || matched[0].id}`);
        return;
      }
      if (matched.length > 0) {
        setPastCaterings(prev => {
          const seen = new Set(matched.map(r => r.id));
          return [...matched, ...prev.filter(r => !seen.has(r.id))];
        });
      }
    } catch (err) {
      console.error('Dropdown lookup failed:', err);
    } finally {
      setPastCateringsLoading(false);
    }
  };

  const handleDeleteRfp = async () => {
    if (!request) return;
    setIsDeletingRfp(true);
    // Immediately set UI to deleted success state without requiring a refresh
    setRfpDeletedSuccess(true);
    setShowDeleteModal(false);

    try {
      await cateringService.deleteCateringRequest(request.id);
    } catch (err: any) {
      console.error('Failed to delete RFP:', err);
      setError('Failed to delete RFP: ' + (err.message || 'Error'));
      setRfpDeletedSuccess(false);
    } finally {
      setIsDeletingRfp(false);
    }
  };

  const loadData = async () => {
    if (!token) {
      setError('No private access token provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Check if this is a manual quote public UUID
      const manualQuote = await cateringService.getManualQuoteByPublicUuid(token);
      if (manualQuote) {
        setManualQuoteUuid(manualQuote.publicUuid);
        setLoading(false);
        return;
      }

      let req = await cateringService.getRequestByAccessToken(token);
      if (!req) {
        // Fallback: check if token is the request ID itself
        req = await cateringService.getRequestById(token);
      }
      if (!req) {
        setError('Event inquiry not found. Please verify your access URL.');
        setLoading(false);
        return;
      }

      setRequest(req);
      const [reqBids, cos, existingInv] = await Promise.all([
        cateringService.getBidsForRequest(req.id),
        cateringService.getChangeOrdersForRequest(req.id),
        cateringService.getInvoiceByRequestId(req.id).catch(() => null),
      ]);
      setBids(reqBids);
      setChangeOrders(cos);
      setOfficialInvoice(existingInv);
    } catch (err: any) {
      console.error('Failed to load catering portal data:', err);
      setError('Unable to load proposal comparison box. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Auto-refresh when the page loads and when tab regains visibility/focus
  useEffect(() => {
    loadData();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && token) {
        cateringService
          .getRequestByAccessToken(token)
          .then((r) => r || cateringService.getRequestById(token))
          .then(async (req) => {
            if (!req) return;
            setRequest(req);
            const [reqBids, cos, existingInv] = await Promise.all([
              cateringService.getBidsForRequest(req.id),
              cateringService.getChangeOrdersForRequest(req.id),
              cateringService.getInvoiceByRequestId(req.id).catch(() => null),
            ]);
            setBids(reqBids);
            setChangeOrders(cos);
            setOfficialInvoice(existingInv);
          })
          .catch(() => {});
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [token]);

  // Real-time listener for incoming bids, request updates, change orders, messages, and owner-issued invoices
  useEffect(() => {
    if (!request?.id) return;
    const unsubscribeBids = cateringService.subscribeToBidsForRequest(request.id, (incomingBids) => {
      setBids(incomingBids);
    });

    const unsubscribeMessages = cateringService.subscribeToMessagesForRequest(request.id, (msgs) => {
      setRfpMessagesCount(msgs.length);
    });

    const unsubReq = onSnapshot(
      doc(db, 'cateringRequests', request.id),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<CateringRequest>;
          setRequest((prev) => (prev ? { ...prev, ...data, id: prev.id } : prev));
        }
      },
      () => {}
    );

    const qChangeOrders = query(collection(db, 'cateringChangeOrders'), where('requestId', '==', request.id));
    const unsubChangeOrders = onSnapshot(
      qChangeOrders,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as CateringChangeOrder))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setChangeOrders(list);
      },
      () => {}
    );

    const qInv = query(collection(db, 'catering_invoices'), where('requestId', '==', request.id));
    const unsubInv = onSnapshot(
      qInv,
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as CateringInvoice));
          const latest = docs.sort(
            (a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime()
          )[0];
          if (latest) {
            setOfficialInvoice(latest);
          }
        }
      },
      () => {}
    );

    return () => {
      unsubscribeBids();
      unsubscribeMessages();
      unsubReq();
      unsubChangeOrders();
      unsubInv();
    };
  }, [request?.id]);

  // Auto-reconcile official invoice with Square when loaded so paid status, amountPaid, and paidAt are up to date
  useEffect(() => {
    if (!officialInvoice) return;
    const hasSquareLink =
      officialInvoice.isSentToSquare ||
      Boolean(officialInvoice.erpSync?.square?.externalInvoiceId) ||
      Boolean(officialInvoice.externalPaymentUrl);
    const alreadyPaidInFull =
      officialInvoice.status === 'PAID_IN_FULL' ||
      officialInvoice.status === 'paid' ||
      officialInvoice.erpSync?.square?.paymentStatus === 'PAID';

    if (!hasSquareLink || alreadyPaidInFull) return;

    let cancelled = false;
    cateringService
      .reconcileInvoiceWithSquare(officialInvoice)
      .then((result) => {
        const updated = result?.invoice;
        if (!cancelled && updated) {
          setOfficialInvoice((prev) =>
            prev
              ? {
                  ...prev,
                  ...updated,
                  erpSync: {
                    ...prev.erpSync,
                    ...updated.erpSync,
                  },
                }
              : updated
          );
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [officialInvoice?.id, officialInvoice?.status]);

  // Resolve add-on unit rate across all supported schema fields (pricePerUnit, unit_price, price, rate)
  const getAddOnUnitRate = (addon: any): number => {
    if (!addon) return 0;
    const raw =
      addon.pricePerUnit ??
      addon.unit_price ??
      addon.price ??
      addon.rate ??
      addon.amount ??
      0;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    if (typeof raw === 'string') {
      const cleaned = Number(raw.replace(/[^0-9.-]+/g, ''));
      return Number.isFinite(cleaned) ? cleaned : 0;
    }
    return 0;
  };

  // Determine whether an add-on is charged per guest vs flat fee across all supported schema fields
  const isAddOnPerGuest = (addon: any): boolean => {
    if (!addon) return false;
    const calcType = String(addon.calculation_type || '').toLowerCase();
    const unitVal = String(addon.unit || '').toLowerCase();
    const labelVal = String(addon.unitLabel || '').toLowerCase();

    if (
      calcType === 'flat_fee' ||
      unitVal === 'flat_fee' ||
      unitVal === 'flat' ||
      labelVal.includes('flat')
    ) {
      return false;
    }
    if (
      calcType === 'per_guest' ||
      unitVal === 'per_guest' ||
      labelVal.includes('person') ||
      labelVal.includes('guest') ||
      labelVal.includes('head') ||
      labelVal.includes('item') ||
      labelVal.includes('each')
    ) {
      return true;
    }
    return true;
  };

  const getAddOnKey = (addon: any, idx = 0): string => {
    return String(addon?.id || addon?.name || `addon-${idx}`);
  };

  const isContractLockedForClient = (targetBid?: CateringBid | null): boolean => {
    const reqStatus = String(request?.status || '').toUpperCase();
    const requestAwarded =
      reqStatus === 'AWARDED' ||
      reqStatus === 'SELECTED' ||
      reqStatus === 'CONFIRMED' ||
      reqStatus === 'BOOKED' ||
      reqStatus === 'COMPLETED' ||
      reqStatus === 'CLOSED' ||
      Boolean(request?.awardedBidId) ||
      Boolean((request as any)?.invoiceCreatedByOwner) ||
      Boolean((request as any)?.ownerVerifiedEvent) ||
      Boolean(officialInvoice);

    if (requestAwarded) return true;
    if (bids.some((b) => isBidAcceptedOrAwarded(b.status) || Boolean((b as any)?.invoiceCreatedByOwner))) {
      return true;
    }
    if (
      targetBid &&
      (isBidAcceptedOrAwarded(targetBid.status) ||
        Boolean((targetBid as any)?.invoiceCreatedByOwner) ||
        (request?.awardedBidId && targetBid.id === request.awardedBidId))
    ) {
      return true;
    }
    return false;
  };

  // Compute live financials & itemized breakdown for a bid based on client's selected tier & optional upgrades
  const getBidLiveFinancials = (bid: CateringBid, overrides?: { tierId?: string; addOnIds?: string[] }) => {
    const headcount = Number(request?.headcount) || 50;
    const packageOptions = Array.isArray(bid.packageOptions) ? bid.packageOptions : [];
    const isBidLocked = isContractLockedForClient(bid);

    const activeTierId = isBidLocked
      ? bid.selectedPackageOptionId ||
        packageOptions.find((p) => p.isRecommended)?.id ||
        packageOptions[0]?.id ||
        ''
      : overrides?.tierId !== undefined
      ? overrides.tierId
      : selectedTierByBid[bid.id] ||
        bid.selectedPackageOptionId ||
        packageOptions.find((p) => p.isRecommended)?.id ||
        packageOptions[0]?.id ||
        '';
    const activeTier = packageOptions.find((p) => p.id === activeTierId) || null;

    // Merge tier-level optionalAddOns and bid-level optionalAddOns with normalized keys
    const mergedAddOnsMap = new Map<string, any>();
    if (Array.isArray(activeTier?.optionalAddOns)) {
      activeTier.optionalAddOns.forEach((a, idx) => {
        const key = getAddOnKey(a, idx);
        mergedAddOnsMap.set(key, { ...a, id: key });
      });
    }
    if (Array.isArray(bid.optionalAddOns)) {
      bid.optionalAddOns.forEach((a, idx) => {
        const key = getAddOnKey(a, idx);
        mergedAddOnsMap.set(key, { ...a, id: key });
      });
    }
    const allAddOns = Array.from(mergedAddOnsMap.values());

    const includedAddOns = allAddOns.filter(
      (a) => a.inclusionMode === 'INCLUDED' || a.isDefaultIncluded
    );
    const upsellAddOns = allAddOns.filter(
      (a) => a.inclusionMode !== 'INCLUDED' && !a.isDefaultIncluded
    );

    const defaultSelectedIds =
      Array.isArray(bid.selectedAddOnIds) && bid.selectedAddOnIds.length > 0
        ? bid.selectedAddOnIds
        : upsellAddOns.filter((a) => Boolean(a.clientSelected)).map((a) => a.id);

    const chosenAddOnIds = isBidLocked
      ? defaultSelectedIds
      : overrides?.addOnIds !== undefined
      ? overrides.addOnIds
      : selectedAddOnsByBid[bid.id] !== undefined
      ? selectedAddOnsByBid[bid.id]
      : defaultSelectedIds;

    const chosenUpsells = upsellAddOns.filter(
      (a) => chosenAddOnIds.includes(a.id) || (a.name && chosenAddOnIds.includes(a.name))
    );

    const includedAddOnsTotal = includedAddOns.reduce((sum, addon) => {
      const price = getAddOnUnitRate(addon);
      return sum + (isAddOnPerGuest(addon) ? price * headcount : price);
    }, 0);

    const upsellsTotal = chosenUpsells.reduce((sum, addon) => {
      const price = getAddOnUnitRate(addon);
      return sum + (isAddOnPerGuest(addon) ? price * headcount : price);
    }, 0);

    const baseLineItems = activeTier
      ? activeTier.lineItems && activeTier.lineItems.length > 0
        ? activeTier.lineItems
        : [
            {
              title: `${activeTier.tierName || 'Package'}: ${activeTier.packageName}`,
              description: activeTier.description || 'Catering Package',
              price: Number(activeTier.basePricePerPerson) || 0,
              category: 'entree' as const,
              quantity: headcount,
              unitPrice: Number(activeTier.basePricePerPerson) || 0,
              totalPrice:
                Math.round((Number(activeTier.basePricePerPerson) || 0) * headcount * 100) / 100
            }
          ]
      : (bid.lineItems || []).filter((li) => !li.isUpgrade && li.category !== 'upgrade');

    const isPublicBid =
      bid.proposalType === 'PUBLIC_EVENT' || Boolean(bid.publicEventResponseMode);
    const isApplyToAttend =
      isPublicBid &&
      (bid.publicEventResponseMode === 'APPLY_TO_ATTEND' ||
        (bid.publicEventResponseMode !== 'MINIMUM_GUARANTEE' && Number(bid.totalBidAmount) === 0));
    const minGuarantee = isPublicBid
      ? isApplyToAttend
        ? 0
        : Math.max(0, Number(bid.minimumGuaranteeAmount ?? bid.totalBidAmount) || 0)
      : 0;
    const depositHold = isPublicBid
      ? isApplyToAttend
        ? 0
        : Math.max(0, Number(bid.depositHoldAmount ?? minGuarantee) || minGuarantee)
      : 0;
    const guaranteeTerms =
      bid.guaranteeTerms || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS;

    let tierBaseTotal = Number(bid.totalBidAmount) || 0;
    if (isPublicBid) {
      tierBaseTotal = minGuarantee;
    } else if (activeTier) {
      const tierItemsSum =
        activeTier.lineItems && activeTier.lineItems.length > 0
          ? activeTier.lineItems.reduce((sum, li) => {
              if (li.totalPrice !== undefined) return sum + Number(li.totalPrice);
              return sum + (Number(li.price) || 0) * (li.category === 'service' ? 1 : headcount);
            }, 0)
          : (Number(activeTier.basePricePerPerson) || 0) * headcount;
      tierBaseTotal = tierItemsSum + includedAddOnsTotal;
    } else if (baseLineItems.length > 0) {
      const baseItemsSum = baseLineItems.reduce((sum, li) => {
        if (li.totalPrice !== undefined) return sum + Number(li.totalPrice);
        const unitRate = Number(li.unitPrice ?? li.price ?? 0);
        const mult = li.quantity ?? (li.category === 'service' ? 1 : headcount);
        return sum + unitRate * mult;
      }, 0);
      if (baseItemsSum > 0) {
        tierBaseTotal = baseItemsSum + includedAddOnsTotal;
      }
    }

    const hasInteractiveCustomization =
      !isBidLocked &&
      (overrides !== undefined ||
        selectedAddOnsByBid[bid.id] !== undefined ||
        selectedTierByBid[bid.id] !== undefined ||
        upsellAddOns.length > 0 ||
        packageOptions.length > 0);

    const isAlreadyAwarded =
      isBidLocked || isBidAcceptedOrAwarded(bid.status) || request?.awardedBidId === bid.id;
    const liveTotalBidAmount = isPublicBid
      ? minGuarantee
      : isAlreadyAwarded && !hasInteractiveCustomization
      ? Number(bid.totalBidAmount) || Math.round((tierBaseTotal + upsellsTotal) * 100) / 100
      : Math.round((tierBaseTotal + upsellsTotal) * 100) / 100;

    const livePerPersonRate = isPublicBid
      ? 0
      : headcount > 0
      ? Math.round((liveTotalBidAmount / headcount) * 100) / 100
      : Number(bid.perPersonRate) || 0;

    // Synthesize full line items with explicit upgrade breakdown for Quote Summary / Invoice preview
    const upgradeLineItems = chosenUpsells.map((addon) => {
      const isPerGuest = isAddOnPerGuest(addon);
      const unitRate = getAddOnUnitRate(addon);
      const qty = isPerGuest ? headcount : 1;
      const lineTotal = Math.round(unitRate * qty * 100) / 100;
      const rateLabel = isPerGuest
        ? `+$${unitRate.toFixed(2)}/guest`
        : `+$${unitRate.toFixed(2)} flat fee`;
      return {
        title: `Selected Upgrade: ${addon.name} (${rateLabel})`,
        description: isPerGuest
          ? `${addon.description ? `${addon.description} • ` : ''}${rateLabel} × ${headcount} guests`
          : addon.description || `Optional Flat-Fee Upgrade (${rateLabel})`,
        price: isPerGuest
          ? unitRate
          : Math.round((unitRate / Math.max(1, headcount)) * 100) / 100,
        category: 'upgrade' as const,
        quantity: qty,
        unitPrice: unitRate,
        totalPrice: lineTotal,
        unitLabel: rateLabel,
        isUpgrade: true
      };
    });

    const effectiveBid: CateringBid = {
      ...bid,
      selectedPackageOptionId: activeTier?.id || bid.selectedPackageOptionId,
      selectedPackageTierName: activeTier?.tierName || bid.selectedPackageTierName,
      selectedAddOnIds: chosenAddOnIds,
      lineItems: [...baseLineItems, ...upgradeLineItems],
      totalBidAmount: liveTotalBidAmount,
      perPersonRate: livePerPersonRate
    };

    return {
      headcount,
      packageOptions,
      activeTierId,
      activeTier,
      baseLineItems,
      includedAddOns,
      upsellAddOns,
      chosenAddOnIds,
      chosenUpsells,
      upsellsTotal,
      liveTotalBidAmount,
      livePerPersonRate,
      isPublicBid,
      isApplyToAttend,
      minGuarantee,
      depositHold,
      guaranteeTerms,
      effectiveBid
    };
  };

  const selectBidPackageTier = async (bidId: string, tierId: string) => {
    const targetBid = bids.find((b) => b.id === bidId);
    if (!targetBid) return;
    if (isContractLockedForClient(targetBid)) {
      setAlertNotice({
        type: 'error',
        message: 'This winning contract is locked. Package tier selections cannot be edited after a winning bid is selected.'
      });
      return;
    }

    setSelectedTierByBid((prev) => ({ ...prev, [bidId]: tierId }));
    const computed = getBidLiveFinancials(targetBid, { tierId });
    setBids((prev) =>
      prev.map((b) =>
        b.id === bidId
          ? {
              ...b,
              selectedPackageOptionId: tierId,
              selectedPackageTierName: computed.activeTier?.tierName || b.selectedPackageTierName
            }
          : b
      )
    );
    try {
      await cateringService.updateBidClientSelections(bidId, {
        selectedPackageOptionId: tierId,
        selectedPackageTierName: computed.activeTier?.tierName,
        selectedAddOnIds: computed.chosenAddOnIds,
        totalBidAmount: computed.liveTotalBidAmount,
        perPersonRate: computed.livePerPersonRate,
        lineItems: computed.effectiveBid.lineItems,
      });
    } catch (err: any) {
      console.error('Failed to persist package tier selection:', err);
      setAlertNotice({
        type: 'error',
        message: err?.message || 'Unable to save package tier selection.'
      });
    }
  };

  const toggleBidAddOn = async (bidId: string, addonId: string, defaultIds: string[] = []) => {
    const targetBid = bids.find((b) => b.id === bidId) || (selectedBidForBooking?.id === bidId ? selectedBidForBooking : undefined);
    if (!targetBid) return;
    if (isContractLockedForClient(targetBid)) {
      setAlertNotice({
        type: 'error',
        message: 'This winning contract is locked. Optional upgrade selections cannot be edited after a winning bid is selected.'
      });
      return;
    }

    const current = selectedAddOnsByBid[bidId] !== undefined ? selectedAddOnsByBid[bidId] : defaultIds;
    const exists = current.includes(addonId);
    const nextIds = exists ? current.filter((id) => id !== addonId) : [...current, addonId];

    setSelectedAddOnsByBid((prev) => ({
      ...prev,
      [bidId]: nextIds
    }));

    const computed = getBidLiveFinancials(targetBid, { addOnIds: nextIds });
    setBids((prev) =>
      prev.map((b) =>
        b.id === bidId
          ? {
              ...b,
              selectedAddOnIds: nextIds,
              totalBidAmount: computed.liveTotalBidAmount,
              perPersonRate: computed.livePerPersonRate,
              lineItems: computed.effectiveBid.lineItems,
            }
          : b
      )
    );

    try {
      await cateringService.updateBidClientSelections(bidId, {
        selectedAddOnIds: nextIds,
        selectedPackageOptionId: computed.activeTierId || undefined,
        totalBidAmount: computed.liveTotalBidAmount,
        perPersonRate: computed.livePerPersonRate,
        lineItems: computed.effectiveBid.lineItems,
      });
    } catch (err: any) {
      console.error('Failed to persist optional upgrade fee selection:', err);
      setAlertNotice({
        type: 'error',
        message: err?.message || 'Unable to save optional upgrade fee selection.'
      });
    }
  };

  const handleConfirmAward = async () => {
    if (!token || !selectedBidForBooking) return;

    const liveFin = getBidLiveFinancials(selectedBidForBooking);
    setBookingInProgress(true);
    try {
      await cateringService.awardBidToTruck(token, selectedBidForBooking.id, {
        selectedPackageOptionId: liveFin.activeTierId || undefined,
        selectedAddOnIds: liveFin.chosenAddOnIds
      });
      setBookingSuccessModal(liveFin.effectiveBid);
      setSelectedBidForBooking(null);
      await loadData();
    } catch (err: any) {
      console.error('Awarding failed:', err);
      setAlertNotice({ type: 'error', message: err.message || 'Could not finalize booking. Please try again.' });
    } finally {
      setBookingInProgress(false);
    }
  };

  const handleOpenInvoiceForBid = async (targetBid?: CateringBid | null, focusPayment = false) => {
    if (!request) return;
    const rawBid = targetBid || winningBid || (bids.length > 0 ? bids[0] : null);
    if (!rawBid) {
      setAlertNotice({ type: 'error', message: 'No proposal available yet to generate an invoice or quote summary.' });
      return;
    }

    const bidToUse = getBidLiveFinancials(rawBid).effectiveBid;

    setLoadingInvoice(true);
    setInvoiceAutoFocusPayment(focusPayment);
    try {
      const latestInv = await cateringService.getInvoiceByRequestId(request.id);
      if (latestInv) {
        setOfficialInvoice(latestInv);
      }
      const ownerCreated = Boolean(
        (request as any)?.invoiceCreatedByOwner ||
        (request as any)?.ownerVerifiedEvent ||
        (rawBid as any)?.invoiceCreatedByOwner ||
        (latestInv &&
          ((latestInv as any).invoiceCreatedByOwner ||
            latestInv.isSentToSquare ||
            latestInv.erpSync?.square?.externalInvoiceId ||
            latestInv.status === 'ISSUED' ||
            latestInv.status === 'PENDING_PAYMENT' ||
            latestInv.status === 'DEPOSIT_PAID' ||
            latestInv.status === 'PAID_IN_FULL' ||
            latestInv.status === 'paid'))
      );

      if (
        ownerCreated &&
        (isAwarded || isBidAcceptedOrAwarded(bidToUse.status) || request.awardedBidId === bidToUse.id)
      ) {
        let inv = latestInv;
        if (inv) {
          inv = cateringService.reconcileInvoiceWithBidFinancials(inv, request, bidToUse);
        } else {
          inv = await cateringService.getOrCreateInvoiceForBid(request, bidToUse);
        }
        setViewInvoice(inv);
      } else {
        const quoteInv = await cateringService.generateQuoteSummaryForBid(request, bidToUse);
        setViewInvoice(quoteInv);
      }
    } catch (err) {
      console.error('Invoice/Quote retrieval error:', err);
      setAlertNotice({ type: 'error', message: 'Could not generate invoice or quote summary. Please try again.' });
    } finally {
      setLoadingInvoice(false);
    }
  };

  const resolveSquareCheckoutUrlForInvoice = (inv: CateringInvoice): string => {
    const squareSync = inv.erpSync?.square;
    const extSqId = String(
      squareSync?.externalInvoiceId ||
        (inv as any).externalInvoiceId ||
        (inv as any).squareInvoiceId ||
        ''
    ).trim();
    const rawPayUrl = String(
      inv.externalPaymentUrl ||
        inv.squarePaymentUrl ||
        squareSync?.paymentUrl ||
        ''
    ).trim();
    const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
    const fallbackInvoiceKey = extSqId || inv.id || inv.invoiceNumber || '';
    const normalizedPathOrUrl = extSqId.startsWith('inv_')
      ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
      : simMatch && simMatch[1]
      ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
      : rawPayUrl ||
        (fallbackInvoiceKey
          ? `/api/square/pay-invoice/${encodeURIComponent(fallbackInvoiceKey)}`
          : '');
    return normalizedPathOrUrl.startsWith('/') && typeof window !== 'undefined'
      ? `${window.location.origin}${normalizedPathOrUrl}`
      : normalizedPathOrUrl;
  };

  const handlePayInvoiceNow = async (targetBid?: CateringBid | null) => {
    if (!request) return;
    const rawBid = targetBid || winningBid || (bids.length > 0 ? bids[0] : null);
    setLoadingInvoice(true);
    try {
      let inv = officialInvoice || (await cateringService.getInvoiceByRequestId(request.id));
      if (!inv && rawBid) {
        const bidToUse = getBidLiveFinancials(rawBid).effectiveBid;
        inv = await cateringService.getOrCreateInvoiceForBid(request, bidToUse);
      }
      if (inv) {
        setOfficialInvoice(inv);
        const checkoutUrl = resolveSquareCheckoutUrlForInvoice(inv);
        if (checkoutUrl) {
          window.location.assign(checkoutUrl);
          return;
        }
      }
      setAlertNotice({
        type: 'error',
        message: 'Square invoice payment link is not available yet. Please contact your food truck vendor.',
      });
    } catch (err) {
      console.error('Error navigating to Square invoice checkout:', err);
      setAlertNotice({
        type: 'error',
        message: 'Could not open Square invoice screen. Please try again.',
      });
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleCancelBidFromVault = async (bid: CateringBid) => {
    if (!request || cancellingBidId) return;
    setCancellingBidId(bid.id);
    try {
      await cateringService.cancelEventBidForTruck(request.id, bid.truckId, bid.id);
      setBids(prev => prev.filter(b => b.id !== bid.id));
      setAlertNotice({
        type: 'success',
        message: `Cancelled event bid from ${bid.truckName} and removed it from their RFP pipeline.`,
      });
      await loadData();
    } catch (err: any) {
      console.error('Failed to cancel event bid:', err);
      setAlertNotice({
        type: 'error',
        message: err?.message || 'Unable to cancel event bid.',
      });
    } finally {
      setCancellingBidId(null);
    }
  };

  // Cancellation State
  const [cancellationLoading, setCancellationLoading] = useState(false);
  const [alertNotice, setAlertNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showCancelModal, setShowCancelModal] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Cancellation submission click handler
  const handleCancellationSubmit = async (eventId: string, reasonText: string) => {
    setCancellationLoading(true);
    try {
      // Call standard centralized cateringService method to handle all multi-write consistency checks across collections!
      const res = await cateringService.requestEventCancellation(
        eventId,
        reasonText,
        request?.clientName || 'Event Host',
        request?.clientAccessToken || token
      );
      
      // Update local state instantly so the UI reflects status: 'cancellation_pending'
      if (request && request.id === eventId) {
        setRequest(prevRequest => prevRequest ? { 
          ...prevRequest, 
          status: 'cancellation_pending', 
          cancellationReason: reasonText, 
          cancellationRequestedAt: new Date().toISOString(),
          cancellationRequestedBy: request?.clientName || 'Event Host',
          cancellationInitiatedBy: 'host',
          cancellationStatus: res.isUndispatched ? 'pending_admin_review' : 'pending_owner_review',
          vendors_approved: [], 
          vendors_denied: [] 
        } : prevRequest);
      }
      
      setAlertNotice({ type: 'success', message: res.message || 'Cancellation request submitted.' });
      setShowCancelModal(null);
    } catch (error: any) {
      console.error('Cancellation request failed to persist to Firestore:', error);
      setAlertNotice({
        type: 'error',
        message: error?.message || 'Unable to submit cancellation request right now. Please try again or contact support.'
      });
    } finally {
      setCancellationLoading(false);
    }
  };

  // Event Cancellation Request Handler
  const handleRequestCancellation = async () => {
    setShowCancelModal(request?.id || null);
  };

  // Onboarding registration form submission (creates Auth + links order)
  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingEmail || !onboardingPassword || !onboardingName) {
      setOnboardingError("All onboarding registration fields are required.");
      return;
    }
    if (onboardingPassword.length < 6) {
      setOnboardingError("Security credentials require a minimum of 6 characters.");
      return;
    }

    setOnboardingLoading(true);
    setOnboardingError(null);

    try {
      const result = await createUserWithEmailAndPassword(auth, onboardingEmail, onboardingPassword);
      const user = result.user;

      const foodieRef = doc(db, 'foodie_users', user.uid);
      await setDoc(foodieRef, {
        uid: user.uid,
        email: user.email || '',
        name: onboardingName,
        role: 'foodie',
        cateringOrderIds: [request?.id], // Links active catering order history record pointer
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      setAlertNotice({ type: 'success', message: "Account created and linked successfully! Welcome to your Private Event Vault." });
      setOnboardingName('');
      setOnboardingEmail('');
      setOnboardingPassword('');
      await loadData();
    } catch (err: any) {
      console.error('Email Onboarding failed:', err);
      setOnboardingError(err.message || 'Account compilation failed. Email may already be in use.');
    } finally {
      setOnboardingLoading(false);
    }
  };

  // Onboarding Google popup handler
  const handleGoogleSignup = async () => {
    if (!request) return;
    setOnboardingLoading(true);
    setOnboardingError(null);

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      markSessionEstablished(user.uid);

      const foodieRef = doc(db, 'foodie_users', user.uid);
      await setDoc(foodieRef, {
        uid: user.uid,
        email: user.email || '',
        name: user.displayName || user.email?.split('@')[0] || 'Bellevue Foodie Guest',
        role: 'foodie',
        cateringOrderIds: [request.id], // Preserves and links active catering order history record pointer
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      setAlertNotice({ type: 'success', message: "Successfully created and linked your Bellevue Foodie Account!" });
      await loadData();
    } catch (err: any) {
      console.error('Google Sign In failed:', err);
      setOnboardingError(err.message || 'Account compilation failed. Email may already be in use.');
    } finally {
      setOnboardingLoading(false);
    }
  };

  // Defensive click handler with event propagation isolation
  const handlePrintBrief = (event: React.MouseEvent, eventData: CateringRequest | null) => {
    event.preventDefault();
    event.stopPropagation();

    if (!eventData) {
      setPrintErrorBanner("Catering event data is currently unhydrated or missing. Please try again.");
      setTimeout(() => setPrintErrorBanner(null), 5000);
      return;
    }

    // Stage target brief explicitly into state
    setActivePrintTarget(eventData);
    setPrintErrorBanner(null);

    // Open print-preview modal overlay
    setShowPrintPreview(true);
  };

  // Printing trigger - opens the interactive print preview modal overlay
  const handlePrintEventBrief = () => {
    if (!request) {
      setAlertNotice({ type: 'error', message: 'Event metadata context is still loading. Please wait a second.' });
      return;
    }
    setActivePrintTarget(request);
    setShowPrintPreview(true);
  };

  // Final direct window print invocation called from within the preview modal or action sheets
  const triggerNativePrint = () => {
    const iframe = document.getElementById('print-sandbox-iframe') as HTMLIFrameElement;
    if (!iframe || !request) {
      console.warn("Print execution aborted: Event brief metadata is unhydrated in state or sandbox iframe is missing.");
      return;
    }

    const briefElement = document.getElementById('printable-event-brief-container');
    const innerHtml = briefElement ? briefElement.innerHTML : '';

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      console.error("Failed to acquire write context on hidden sandbox iframe.");
      return;
    }

    // Compile completely clean, high-contrast DOM fragments into the sandbox
    doc.open();
    doc.write(`
      <html>
        <head>
          <title>Event Brief - ${request.id}</title>
          <style>
            body { 
              font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
              color: #000000; 
              background-color: #ffffff;
              padding: 40px; 
              margin: 0;
            }
            h1, h2, h3, h4 { margin-top: 0; color: #000000; }
            table { width: 100%; border-collapse: collapse; margin: 20px 0; }
            th, td { border: 1px solid #000000; padding: 10px; text-align: left; font-size: 11px; }
            th { background-color: #f1f5f9; font-weight: bold; }
            .text-right { text-align: right; }
            .uppercase { text-transform: uppercase; }
            .space-y-4 > * + * { margin-top: 16px; }
            .my-6 { margin-top: 24px; margin-bottom: 24px; }
            .border-b-2 { border-bottom-width: 2px; }
            .border-black { border-color: #000000; }
            .pb-4 { padding-bottom: 16px; }
            .flex { display: flex; }
            .justify-between { justify-content: space-between; }
            .items-end { align-items: flex-end; }
          </style>
        </head>
        <body>
          <div style="max-width: 800px; margin: 0 auto;">
            ${innerHtml}
          </div>
          <script>
            window.onload = function() {
              window.focus();
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    doc.close();

    // Trigger focused frame printing, completely isolated from parent modal boundaries
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error("Focused iframe printing execution failed:", err);
      }
    }, 250);
  };

  // PDF Export trigger - generates high-fidelity vector PDF
  const handleDownloadPDFEventBrief = () => {
    if (!request) {
      setAlertNotice({ type: 'error', message: 'Event metadata context is still loading. Please wait a second.' });
      return;
    }
    pdfEventBriefGenerator.downloadEventBriefPDF(request, bids, changeOrders);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center shadow-lg animate-pulse">
          <RefreshCw className="h-8 w-8 animate-spin text-amber-500" />
        </div>
        <div className="text-center space-y-1">
          <h3 className="text-base font-black text-slate-900 dark:text-white">Accessing Client Event Vault</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading your private catering proposals & vendor quotes...</p>
        </div>
      </div>
    );
  }

  if (manualQuoteUuid) {
    return (
      <div className="min-h-screen bg-slate-900/60 backdrop-blur-xs p-4 flex items-center justify-center">
        <PublicQuotePortalModal
          quoteUuid={manualQuoteUuid}
          isOpen={true}
          onClose={() => {
            navigate('/catering');
          }}
        />
      </div>
    );
  }

  if (error || !request) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-xl w-full p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-6 shadow-xl">
          <div className="w-14 h-14 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/20">
            <AlertCircle className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Event Vault Link Unavailable</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {error || 'This token-protected catering link is expired or does not exist in the live database.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              to="/foodie?tab=catering"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-colors shadow-sm"
            >
              <UtensilsCrossed className="h-4 w-4" />
              <span>Return to Foodie Hub (Catering)</span>
            </Link>
            <button
              onClick={() => navigate('/catering')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>New Catering Inquiry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (rfpDeletedSuccess) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <Trash2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black text-slate-900 dark:text-white">RFP Permanently Deleted</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              This catering request and all associated proposal records have been completely purged.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/foodie?tab=catering"
              className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md"
            >
              <span>Return to Foodie Hub</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rawReqStatusUpper = String(request.status || '').toUpperCase();
  const isEventCancelled = rawReqStatusUpper === 'CANCELLED' || rawReqStatusUpper === 'CANCELLED_WITH_FEE';
  const isEventCancelledWithFee = rawReqStatusUpper === 'CANCELLED_WITH_FEE';
  const isEventCancellationPending =
    rawReqStatusUpper === 'CANCELLATION_PENDING' || rawReqStatusUpper === 'CANCELLATION_REQUESTED';
  const cancellationPenaltyFee = Number(
    (request as any)?.cancellation_penalty_amount ??
    (request as any)?.cancellationResolution?.penaltyFeeAmount ??
    0
  );
  const cancellationResolutionNotes = String((request as any)?.cancellationResolution?.notes || '').trim();

  const isAwarded = request.status === 'AWARDED' || bids.some(b => isBidAcceptedOrAwarded(b.status));
  const winningBid = isAwarded ? bids.find(b => isBidAcceptedOrAwarded(b.status) || b.id === request.awardedBidId) : null;
  const isOwnerInvoiceCreated = Boolean(
    (request as any)?.invoiceCreatedByOwner ||
    (request as any)?.ownerVerifiedEvent ||
    (winningBid as any)?.invoiceCreatedByOwner ||
    (officialInvoice &&
      ((officialInvoice as any).invoiceCreatedByOwner ||
        officialInvoice.isSentToSquare ||
        officialInvoice.erpSync?.square?.externalInvoiceId ||
        officialInvoice.status === 'ISSUED' ||
        officialInvoice.status === 'PENDING_PAYMENT' ||
        officialInvoice.status === 'DEPOSIT_PAID' ||
        officialInvoice.status === 'PAID_IN_FULL' ||
        officialInvoice.status === 'paid'))
  );
  const isInvoicePaidInFull = Boolean(
    officialInvoice &&
      (officialInvoice.status === 'PAID_IN_FULL' ||
        officialInvoice.status === 'paid' ||
        officialInvoice.paymentStatus === 'paid_in_full' ||
        officialInvoice.erpSync?.square?.paymentStatus === 'PAID')
  );
  const isInvoiceDepositPaid = Boolean(
    officialInvoice &&
      (officialInvoice.status === 'DEPOSIT_PAID' ||
        officialInvoice.paymentStatus === 'deposit_paid' ||
        officialInvoice.erpSync?.square?.paymentStatus === 'PARTIALLY_PAID' ||
        Boolean(officialInvoice.depositPaidAt || officialInvoice.erpSync?.square?.depositPaidAt))
  );
  const isInvoicePaid = isInvoicePaidInFull || isInvoiceDepositPaid;
  const invoiceAmountPaid = (() => {
    if (!officialInvoice) return 0;
    const explicitPaid = Number(
      officialInvoice.amountPaid ?? officialInvoice.erpSync?.square?.amountPaid ?? 0
    );
    if (explicitPaid > 0) return explicitPaid;
    const total = Number(officialInvoice.totalAmount || winningBid?.totalBidAmount || 0);
    if (isInvoicePaidInFull) return total;
    if (isInvoiceDepositPaid) {
      return Number(
        officialInvoice.depositDueAmount ||
          Math.round(total * ((officialInvoice.depositPercentage || 25) / 100) * 100) / 100
      );
    }
    return 0;
  })();
  const invoicePaidRawDate =
    officialInvoice?.paidInFullAt ||
    officialInvoice?.paidAt ||
    officialInvoice?.depositPaidAt ||
    officialInvoice?.erpSync?.square?.paidInFullAt ||
    officialInvoice?.erpSync?.square?.paidAt ||
    officialInvoice?.erpSync?.square?.depositPaidAt ||
    (isInvoicePaid ? officialInvoice?.updatedAt : undefined);
  const invoicePaidDateFormatted = invoicePaidRawDate
    ? (() => {
        const d = new Date(invoicePaidRawDate);
        return !isNaN(d.getTime())
          ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : String(invoicePaidRawDate);
      })()
    : null;
  const invoiceDisplayBalance =
    officialInvoice?.balanceDueAmount !== undefined && officialInvoice.balanceDueAmount >= 0
      ? officialInvoice.balanceDueAmount
      : Math.max(0, (officialInvoice?.totalAmount || winningBid?.totalBidAmount || 0) - invoiceAmountPaid);

  // Normalized status map for Firestore document status field
  const getNormalizedInquiryStatus = (rawStatus?: string): 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled' => {
    if (!rawStatus) return 'Pending';
    const s = rawStatus.toUpperCase();
    if (s === 'COMPLETED' || s === 'CLOSED') {
      return 'Completed';
    }
    if (s === 'AWARDED' || s === 'SELECTED' || s === 'CONFIRMED' || s === 'BOOKED') {
      return 'Confirmed';
    }
    if (s === 'CANCELLED' || s === 'CANCELLED_WITH_FEE' || s === 'CANCELLATION_PENDING' || s === 'CANCELLATION_REQUESTED') {
      return 'Cancelled';
    }
    return 'Pending';
  };

  // Helper to format event type (e.g. private_catering -> Private Catering)
  const formatEventType = (type?: string) => {
    if (!type) return 'Private Catering';
    return type
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, char => char.toUpperCase());
  };

  // Helper to format time in 12-hour format with AM/PM
  const format12HourTime = (rawTime?: string): string => {
    if (!rawTime) return '';
    const timePart = rawTime.includes('T') ? rawTime.split('T')[1] : rawTime;
    const match = timePart.trim().match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      const hours24 = parseInt(match[1], 10);
      const minutes = match[2];
      const period = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 || 12;
      return `${hours12}:${minutes} ${period}`;
    }
    const parsed = new Date(rawTime);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    }
    return timePart;
  };

  // Helper to format date as Month-Day-Year (MM-DD-YYYY)
  const formatMonthDayYear = (rawDateStr?: string): string => {
    if (!rawDateStr) return 'Date Pending';
    const datePart = rawDateStr.includes('T') ? rawDateStr.split('T')[0] : rawDateStr.trim();
    const ymdMatch = datePart.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymdMatch) {
      const [, year, month, day] = ymdMatch;
      return `${month.padStart(2, '0')}-${day.padStart(2, '0')}-${year}`;
    }
    const parsed = new Date(rawDateStr);
    if (!isNaN(parsed.getTime())) {
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getDate()).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      return `${mm}-${dd}-${yyyy}`;
    }
    return datePart;
  };

  // Helper to format event date & time prominently (Month-Day-Year & 12-hour AM/PM)
  const formatEventDateTime = (startTimeStr?: string, endTimeStr?: string) => {
    if (!startTimeStr) return { dateStr: 'Date Pending', timeStr: '' };
    const dateFormatted = formatMonthDayYear(startTimeStr);
    const startTimeFormatted = format12HourTime(startTimeStr);
    const endTimeFormatted = format12HourTime(endTimeStr);

    return {
      dateStr: dateFormatted,
      timeStr:
        startTimeFormatted && endTimeFormatted
          ? `${startTimeFormatted} – ${endTimeFormatted}`
          : startTimeFormatted
    };
  };

  // Google Maps navigation & directions helpers
  const getGoogleMapsDirectionsUrl = (address?: string) => {
    if (!address) return 'https://www.google.com/maps';
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
  };

  const getGoogleMapsSearchUrl = (address?: string) => {
    if (!address) return 'https://www.google.com/maps';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  };

  const handleCopyAddress = (e: React.MouseEvent, address?: string) => {
    e.stopPropagation();
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const normalizedStatus = getNormalizedInquiryStatus(request.status);
  const cateringCycleStageIndex: 1 | 2 | 3 | 4 | 5 =
    normalizedStatus === 'Completed'
      ? 5
      : isAwarded && isOwnerInvoiceCreated && isInvoicePaid
      ? 4
      : isAwarded && isOwnerInvoiceCreated
      ? 3
      : isAwarded
      ? 2
      : 1;
  const cateringCycleStageLabel =
    cateringCycleStageIndex === 5
      ? 'Completed'
      : cateringCycleStageIndex === 4
      ? 'Paid'
      : cateringCycleStageIndex === 3
      ? 'Waiting for Payment'
      : cateringCycleStageIndex === 2
      ? 'Waiting for Invoice'
      : 'Proposals';
  const eventDateTime = formatEventDateTime(request.serviceStartTime, request.serviceEndTime);

  // Helper to extract selected dietary and allergen options from catering questions
  const getSelectedAllergens = (req?: CateringRequest | null): string[] => {
    if (!req) return [];
    const list: string[] = [];
    const seen = new Set<string>();

    const add = (val?: string) => {
      if (!val) return;
      const trimmed = val.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        list.push(trimmed);
      }
    };

    if (Array.isArray(req.dietaryPreferences)) {
      req.dietaryPreferences.forEach(add);
    }
    if (Array.isArray((req as any).allergens)) {
      (req as any).allergens.forEach(add);
    }
    if (Array.isArray((req as any).dietaryAccommodations)) {
      (req as any).dietaryAccommodations.forEach(add);
    }
    if (Array.isArray((req as any).dietaryRestrictions)) {
      (req as any).dietaryRestrictions.forEach(add);
    }

    return list;
  };

  const selectedAllergensList = getSelectedAllergens(request);
  const hasSelectedAllergens = selectedAllergensList.length > 0;

  // Comparison metrics across multiple bids
  const lowestBidAmount = bids.length > 1
    ? Math.min(...bids.map((b) => getBidLiveFinancials(b).liveTotalBidAmount))
    : null;
  const highestThroughput = bids.length > 1
    ? Math.max(...bids.map((b) => Number(b.servingsPerHourRate) || 0))
    : null;

  const displayedBids = selectedTruckFilter === 'all'
    ? bids
    : bids.filter((b) => b.truckId === selectedTruckFilter || b.id === selectedTruckFilter);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors py-6 sm:py-8 print:bg-white print:py-0" id="main-app-container">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 print:p-0">
        {alertNotice && (
          <div className={`p-4 mb-4 text-xs font-bold rounded-2xl border transition-all ${
            alertNotice.type === 'success' 
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200' 
              : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}>
            <div className="flex justify-between items-center">
              <span>{alertNotice.message}</span>
              <button type="button" onClick={() => setAlertNotice(null)} className="font-bold ml-2 hover:opacity-70 cursor-pointer">✕</button>
            </div>
          </div>
        )}

        {showCancelModal && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 w-full max-w-lg space-y-4 shadow-2xl">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Request Event Cancellation</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {request.status === 'PENDING' || (!(request as any).dispatchedTruckIds || (request as any).dispatchedTruckIds.length === 0)
                  ? 'Because this RFP has not been dispatched to food trucks yet, your cancellation request will notify the Super Admin directly.'
                  : 'Are you sure? This action will notify the Super Admin and all dispatched food truck vendors.'}
              </p>
              <textarea
                className="w-full h-32 p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                placeholder="Reason for cancellation (optional)..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
              <div className="flex justify-end gap-3 pt-2">
                <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-colors cursor-pointer" onClick={() => setShowCancelModal(null)}>Back</button>
                <button className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition-colors shadow-sm cursor-pointer border-none" onClick={() => handleCancellationSubmit(request.id, cancelReason)}>Confirm Cancellation</button>
              </div>
            </div>
          </div>
        )}

        {showDeleteModal && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4 shadow-2xl">
              <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
                <div className="p-3 bg-rose-100 dark:bg-rose-950/60 rounded-2xl">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Delete Catering RFP</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Irreversible Action</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete this catering request for <strong>{request.clientName}</strong> ({formatEventType(request.eventType)})? All associated quotes, proposals, and chat history will be erased from the platform.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  disabled={isDeletingRfp}
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
                >
                  Cancel
                </button>
                <button
                  disabled={isDeletingRfp}
                  onClick={handleDeleteRfp}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
                >
                  {isDeletingRfp ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Permanently Delete</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      <style>{`
        @media print {
          body, html {
            background: #ffffff !important;
            color: #0c0a09 !important;
            font-size: 11px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          nav, footer, .print\\:hidden, button, .onboarding-card, .cancellation-action-wrapper, .no-print, [role="button"], .breadcrumb-wrapper {
            display: none !important;
          }
          
          /* When the Print Preview Modal is active, completely hide the main app content */
          body:has(#print-preview-modal-overlay) #main-app-container {
            display: none !important;
          }

          body:has(#print-preview-modal-overlay) #print-preview-modal-overlay {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: 100% !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            display: block !important;
            overflow: visible !important;
          }

          body:has(#print-preview-modal-overlay) #print-preview-modal-container {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: 100% !important;
            height: auto !important;
            background: #ffffff !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            display: block !important;
            overflow: visible !important;
            max-height: none !important;
          }

          .print\\:block {
            display: block !important;
          }
          .print\\:w-full {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
          .print\\:p-0 {
            padding: 0 !important;
          }
          .print\\:border-none {
            border: none !important;
          }
          #printable-event-brief {
            border: 2px solid #000000 !important;
            padding: 20px !important;
            margin-bottom: 24px !important;
            width: 100% !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
          .booked-vendor-card {
            background: #ffffff !important;
            background-image: none !important;
            color: #000000 !important;
            border: 2px solid #7c3aed !important;
            padding: 20px !important;
            border-radius: 12px !important;
            box-shadow: none !important;
          }
          .booked-vendor-card *, .booked-vendor-card h2, .booked-vendor-card p, .booked-vendor-card span, .booked-vendor-card strong {
            color: #000000 !important;
            background-color: transparent !important;
          }
          .booked-vendor-card .inline-flex {
            border: 1px solid #7c3aed !important;
            padding: 2px 8px !important;
            border-radius: 9999px !important;
          }
        }
      `}</style>

      {/* Printable Brief Header - Hidden in Interactive App, Visible in Print Layout */}
      <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">Bellevue Food Truck Network</h1>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Official Catering Event Brief & Logistics Order</p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-bold">Generated: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
            <p>Access Token: {token ? `${token.substring(0, 12)}...` : ''}</p>
          </div>
        </div>
      </div>

      {printErrorBanner && (
        <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2 print:hidden">
          <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
          <span>{printErrorBanner}</span>
        </div>
      )}

      {/* Compact Mobile-First Top Navigation Bar */}
      <div className="relative z-40 flex items-center justify-between gap-2 print:hidden mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/foodie?tab=catering"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 text-xs font-bold transition-all shadow-2xs shrink-0 group"
            title="Return to Foodie Hub Catering tab"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-500 group-hover:-translate-x-0.5 transition-transform" />
            <span>Foodie Hub</span>
          </Link>

          <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 min-w-0">
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
            <Link
              to="/catering"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shrink-0"
            >
              Catering Services
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
            <span className="text-slate-900 dark:text-white font-bold truncate">
              {formatEventType(request.eventType)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Browse Other Quotes / Past Catering Inquiries Dropdown (from Catering RFP page) */}
          <div className="static sm:relative z-50" ref={topDropdownRef}>
            <button
              type="button"
              onClick={() => setIsPastDropdownOpen(!isPastDropdownOpen)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border whitespace-nowrap shadow-2xs ${
                isPastDropdownOpen
                  ? 'bg-indigo-600 text-white border-indigo-400'
                  : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800'
              }`}
              title="Quickly browse to your other catering quotes and inquiries"
            >
              <Search className={`h-3.5 w-3.5 shrink-0 ${isPastDropdownOpen ? 'text-indigo-200' : 'text-indigo-600 dark:text-indigo-400'}`} />
              <span>Search Your Catering Request</span>
              {pastCaterings.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-indigo-500 text-white shrink-0 tabular-nums">
                  {pastCaterings.length}
                </span>
              )}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 shrink-0 ${isPastDropdownOpen ? 'rotate-180 text-white' : 'text-slate-400'}`} />
            </button>

            {/* Dropdown Menu Popup */}
            {isPastDropdownOpen && (
              <div className="absolute left-0 right-0 w-full sm:left-auto sm:right-0 sm:w-96 max-w-[calc(100vw-1.5rem)] mt-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-[120] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Past Catering Inquiries</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser?.email || request.clientEmail
                        ? `Loaded for ${currentUser?.email || request.clientEmail}`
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
                      const isCurrentQuote = req.id === request.id;
                      const title = req.eventTitle || formatEventType(req.eventType) || 'Catering RFP';
                      const date = (req as any).serviceDate || (req as any).targetDate || (req.serviceStartTime ? formatMonthDayYear(req.serviceStartTime) : 'Upcoming Date');
                      const budgetStr = req.budgetType === 'NO_BUDGET' ? 'No Budget Specified' : (req.budgetAmount ? `$${Number(req.budgetAmount).toLocaleString()}` : '');
                      const headcountStr = req.headcount ? `${req.headcount} guests` : '';
                      const bidsCount = isCurrentQuote
                        ? bids.length
                        : ((req as any).bids ? Object.keys((req as any).bids).length : 0);

                      return (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => handleSelectPastCatering(req)}
                          className={`w-full text-left p-3 transition-colors flex items-start justify-between gap-2 cursor-pointer group ${
                            isCurrentQuote
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                              : 'hover:bg-indigo-50/60 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                {title}
                              </p>
                              {isCurrentQuote && (
                                <span className="text-[9px] uppercase font-black px-1.5 py-0.2 rounded-full bg-indigo-600 text-white shrink-0">
                                  Current
                                </span>
                              )}
                              <span className="text-[9px] uppercase font-black px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                {req.status?.replace('_', ' ') || 'Open'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {date} {req.venueCity ? `· ${req.venueCity}` : ''} {headcountStr ? `· ${headcountStr}` : ''} {budgetStr ? `· ${budgetStr}` : ''}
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
                        <p className="text-[11px] text-slate-400">Submit a new request to view bids here anytime.</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Quick Lookup Input Inside Dropdown */}
                <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                  <form
                    onSubmit={handleDropdownSearchSubmit}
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
                      disabled={!dropdownSearchTerm.trim() || pastCateringsLoading}
                      className="px-3.5 py-1.5 bg-slate-900 dark:bg-indigo-600 text-white rounded-lg text-xs font-bold disabled:opacity-50 hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      Find
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          <span className="font-mono text-[10px] px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700 font-semibold hidden xs:inline-block">
            #{token ? token.substring(0, 8) : request.id.substring(0, 8)}
          </span>
          <button
            onClick={() => setShowDeleteModal(true)}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 bg-transparent hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 border border-transparent hover:border-rose-200 dark:hover:border-rose-800 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            title="Permanently delete this RFP"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>
      </div>

      {/* Unified Top Selected Vendor Banner & Mobile-Friendly Action Bar */}
      {isAwarded && winningBid ? (
        <section
          className={`booked-vendor-card mb-6 bg-gradient-to-r text-white rounded-3xl p-4 sm:p-6 shadow-lg border print:mb-4 ${
            isEventCancelled
              ? 'from-rose-950 via-slate-900 to-slate-950 border-rose-800/80'
              : isEventCancellationPending
              ? 'from-amber-950 via-rose-950 to-slate-950 border-amber-700/80'
              : 'from-purple-950 via-indigo-950 to-slate-950 border-purple-800/80'
          }`}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {isEventCancelled ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-rose-500/25 text-rose-200 border border-rose-400/50">
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                      <span>{isEventCancelledWithFee ? 'Event Cancelled (Fee Applied)' : 'Event Cancelled'}</span>
                    </span>
                  ) : isEventCancellationPending ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/25 text-amber-200 border border-amber-400/50">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      <span>Cancellation Requested — Pending Vendor Review</span>
                    </span>
                  ) : isOwnerInvoiceCreated ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span>Event Fully Booked</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-200 border border-amber-400/40">
                      <Clock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      <span>Waiting for Food Truck to Confirm Final Booking</span>
                    </span>
                  )}

                  {!isEventCancelled && isOwnerInvoiceCreated && officialInvoice?.invoiceNumber && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/10 text-emerald-300 border border-white/15">
                      Invoice #{officialInvoice.invoiceNumber}
                    </span>
                  )}

                  {!isEventCancelled && isInvoicePaid && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500 text-slate-950">
                      <Check className="h-3 w-3 stroke-[3]" />
                      <span>
                        {isInvoicePaidInFull ? 'Paid in Full' : 'Deposit Paid'}
                        {invoiceAmountPaid > 0
                          ? ` • $${invoiceAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : ''}
                        {invoicePaidDateFormatted ? ` on ${invoicePaidDateFormatted}` : ''}
                      </span>
                    </span>
                  )}
                </div>

                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  {isEventCancelled
                    ? `${winningBid.truckName} Booking — Event Cancelled`
                    : isEventCancellationPending
                    ? `${winningBid.truckName} — Cancellation Request Pending`
                    : isOwnerInvoiceCreated
                    ? `${winningBid.truckName} Confirmed — Event Fully Booked!`
                    : `${winningBid.truckName} Selected — Waiting for Final Booking Confirmation`}
                </h1>

                <p className="text-xs sm:text-sm text-slate-200 max-w-3xl leading-relaxed">
                  {isEventCancelled ? (
                    <>
                      Your catering booking with <strong>{winningBid.truckName}</strong> has been officially{' '}
                      <strong className="text-rose-300">cancelled</strong>.{' '}
                      {isEventCancelledWithFee && cancellationPenaltyFee > 0 ? (
                        <>
                          Retained cancellation fee:{' '}
                          <strong className="text-amber-300">
                            ${cancellationPenaltyFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </strong>
                          .
                        </>
                      ) : (
                        <>Full fee waiver applied ($0.00 cancellation fee). No payment is due for this cancelled event.</>
                      )}
                      {cancellationResolutionNotes ? ` Vendor note: "${cancellationResolutionNotes}"` : ''}
                    </>
                  ) : isEventCancellationPending ? (
                    <>
                      You requested to cancel your booking with <strong>{winningBid.truckName}</strong>. The food truck operator is reviewing your request and will finalize waiver or refund terms shortly.
                    </>
                  ) : isOwnerInvoiceCreated ? (
                    <>
                      <strong>{winningBid.truckName}</strong> has confirmed your booking and issued your official invoice. Your event is fully booked! Total contract amount:{' '}
                      <strong>
                        ${Number(officialInvoice?.totalAmount || winningBid.totalBidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </strong>
                      {isInvoicePaid && invoiceAmountPaid > 0 ? (
                        <span className="text-emerald-300 font-bold">
                          {' '}
                          • Amount Paid: ${invoiceAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          {invoicePaidDateFormatted ? ` (Paid ${invoicePaidDateFormatted})` : ''}
                        </span>
                      ) : invoiceDisplayBalance > 0 ? (
                        <span className="text-amber-300 font-bold">
                          {' '}
                          • Balance Due: ${Number(invoiceDisplayBalance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      ) : null}
                      .
                    </>
                  ) : (
                    <>
                      Waiting for <strong>{winningBid.truckName}</strong> to confirm the final booking. Once the food truck confirms and issues your official invoice, the event is fully booked. Locked quote total:{' '}
                      <strong>${(winningBid.totalBidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      {winningBid.perPersonRate ? ` ($${winningBid.perPersonRate}/person)` : ''}.
                    </>
                  )}
                </p>
              </div>

              <div className="bg-white/10 backdrop-blur-md border border-white/15 p-3.5 rounded-2xl text-xs space-y-1 shrink-0">
                <span className="text-slate-300 block font-semibold">Catering Cycle Status</span>
                <div className="flex items-center gap-2 text-white font-bold">
                  {isEventCancelled ? (
                    <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
                  ) : isEventCancellationPending ? (
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  )}
                  <span>
                    {isEventCancelled
                      ? 'Event Cancelled'
                      : isEventCancellationPending
                      ? 'Cancellation Pending'
                      : cateringCycleStageLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  {isEventCancelled
                    ? 'Booking voided & closed.'
                    : isEventCancellationPending
                    ? 'Awaiting vendor cancellation review.'
                    : isOwnerInvoiceCreated
                    ? 'Confirmed & scheduled for your event date.'
                    : 'Awaiting vendor confirmation & invoice.'}
                </p>
              </div>
            </div>

            {/* Unified Mobile-Friendly Button Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/15 print:hidden">
              <div ref={actionDropdownRef} className="relative w-full sm:w-auto inline-flex">
                <div className="w-full sm:w-auto inline-flex items-stretch rounded-xl shadow-md bg-amber-400 text-neutral-950 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsActionDropdownOpen(false);
                      handleOpenInvoiceForBid(winningBid, false);
                    }}
                    disabled={loadingInvoice}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-neutral-950 text-xs font-black transition-all active:scale-95 cursor-pointer border-none"
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span>
                      {loadingInvoice
                        ? 'Generating...'
                        : isOwnerInvoiceCreated
                        ? 'Print Official Invoice & Receipt'
                        : 'Print Official Invoice & Receipt (Quote Summary)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsActionDropdownOpen((prev) => !prev)}
                    aria-expanded={isActionDropdownOpen}
                    aria-haspopup="menu"
                    title="More document, payment & calendar actions"
                    className="inline-flex items-center justify-center px-3 py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 border-l border-neutral-950/20 text-xs font-black transition-all cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                        isActionDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {isActionDropdownOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-slate-900/95 backdrop-blur-xl text-white rounded-2xl shadow-2xl border border-white/15 p-1.5 z-50 space-y-1"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsActionDropdownOpen(false);
                        handleOpenInvoiceForBid(winningBid, false);
                      }}
                      disabled={loadingInvoice}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-amber-400/15 hover:bg-amber-400/25 disabled:opacity-50 text-amber-300 rounded-xl text-xs font-black transition-colors cursor-pointer border border-amber-400/30 text-left"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-amber-400 shrink-0" />
                        <span>
                          {loadingInvoice
                            ? 'Generating...'
                            : isOwnerInvoiceCreated
                            ? 'Print Official Invoice & Receipt'
                            : 'View Quote Summary'}
                        </span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-amber-400 text-neutral-950 shrink-0">
                        Default
                      </span>
                    </button>

                    {!isEventCancelled && isOwnerInvoiceCreated && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsActionDropdownOpen(false);
                          handlePayInvoiceNow(winningBid);
                        }}
                        disabled={loadingInvoice}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-white/10 disabled:opacity-50 text-emerald-300 rounded-xl text-xs font-bold transition-colors cursor-pointer border-none text-left"
                      >
                        <CreditCard className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>
                          {loadingInvoice
                            ? 'Loading...'
                            : isInvoicePaid
                            ? 'View Payment Receipt in Square'
                            : 'Pay Invoice Now'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        setIsActionDropdownOpen(false);
                        handlePrintBrief(e, request);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-white/10 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border-none text-left"
                    >
                      <Printer className="h-4 w-4 text-indigo-300 shrink-0" />
                      <span>Print Brief</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsActionDropdownOpen(false);
                        handleDownloadPDFEventBrief();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-white/10 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border-none text-left"
                    >
                      <Download className="h-4 w-4 text-indigo-300 shrink-0" />
                      <span>Export PDF</span>
                    </button>

                    <div className="my-1 border-t border-white/10" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsActionDropdownOpen(false);
                        const gcalUrl = createGoogleCalendarUrl({
                          title: `Catering: ${winningBid.truckName} for ${request.clientName}`,
                          description: `Confirmed Food Truck Catering by ${winningBid.truckName} for ${formatEventType(request.eventType)} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${winningBid.totalBidAmount}`,
                          location: request.eventAddress,
                          startDateTime: request.serviceStartTime || new Date().toISOString(),
                          endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                          truckName: winningBid.truckName,
                          clientName: request.clientName
                        });
                        window.open(gcalUrl, '_blank', 'noopener,noreferrer');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-white/10 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border-none text-left"
                      title="Add this catering event directly to your Google Calendar"
                    >
                      <Calendar className="h-4 w-4 text-indigo-300 shrink-0" />
                      <span>Add to Google Calendar</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsActionDropdownOpen(false);
                        downloadIcsFile({
                          title: `Catering: ${winningBid.truckName} for ${request.clientName}`,
                          description: `Confirmed Food Truck Catering by ${winningBid.truckName} for ${formatEventType(request.eventType)} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${winningBid.totalBidAmount}`,
                          location: request.eventAddress,
                          startDateTime: request.serviceStartTime || new Date().toISOString(),
                          endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                          truckName: winningBid.truckName,
                          clientName: request.clientName
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-white/10 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border-none text-left"
                      title="Download .ics event file for Apple Calendar or Microsoft Outlook"
                    >
                      <Download className="h-4 w-4 text-slate-300 shrink-0" />
                      <span>Download .ics Calendar</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setChatTruck({ id: winningBid.truckId, name: winningBid.truckName || 'Food Truck' });
                  setIsLiveChatOpen(true);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-bold transition-all border border-white/20 active:scale-95 cursor-pointer"
              >
                <MessageSquare className="h-4 w-4 text-amber-300 shrink-0" />
                <span>Chat with Vendor</span>
                {rfpMessagesCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-neutral-950 tabular-nums">
                    {rfpMessagesCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div
          ref={actionDropdownRef}
          className="relative z-30 flex flex-wrap items-center justify-between gap-2 print:hidden mb-5 p-2.5 sm:p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs"
        >
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                setChatTruck(null);
                setIsLiveChatOpen(true);
              }}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-amber-400 rounded-xl text-xs font-black transition-all shadow-xs cursor-pointer border border-amber-400/25"
            >
              <MessageSquare className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Ask Trucks a Question (Live Chat)</span>
              {rfpMessagesCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-neutral-950 tabular-nums">
                  {rfpMessagesCount}
                </span>
              )}
            </button>

            {bids.length > 0 && (
              <button
                type="button"
                onClick={() => handleOpenInvoiceForBid(bids[0], false)}
                disabled={loadingInvoice}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-amber-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 shrink-0 text-amber-500" />
                <span>{loadingInvoice ? 'Generating...' : 'Quote Summary'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => handlePrintBrief(e, request)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer border-none"
            >
              <Printer className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
              <span>Print Brief</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDFEventBrief}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer border-none"
            >
              <Download className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>
      )}

      <div className="space-y-8 pb-16 print:p-0 print:space-y-4 relative">
        {/* 1. CATERING QUOTE COMPARISON BOX (MOVED TO TOP) */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                  <span>Catering Quote Comparison Box</span>
                  <span className="text-xs px-2.5 py-0.5 bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 rounded-full font-bold">
                    {bids.length} {bids.length === 1 ? 'Quote' : 'Quotes'}
                  </span>
                </h2>
                {isAwarded && (
                  <span className="text-xs px-2.5 py-0.5 bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 rounded-full font-bold flex items-center gap-1">
                    <Award className="w-3 h-3" />
                    <span>Vendor Selected</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Compare food truck proposals, custom line items, per-guest rates, and kitchen throughput capacity.
              </p>
            </div>

            {/* View Mode Switcher (Cards vs Side-by-Side Table) & Compare Trigger */}
            {bids.length > 0 && (
              <div className="flex items-center gap-2 self-start sm:self-auto print:hidden">
                {bids.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowCompareModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                    title="Open side-by-side proposal comparison modal"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">Compare</span>
                  </button>
                )}

                <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setBidsViewMode('cards')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      bidsViewMode === 'cards'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBidsViewMode('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      bidsViewMode === 'table'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>Side-by-Side</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {bids.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-xs">
              <div className="w-14 h-14 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mx-auto">
                <Clock className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Waiting for Food Truck Proposals</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Your inquiry is currently in the dispatch queue. Food trucks are preparing custom line-item quotes based on your headcount and budget. Quotes usually arrive within 1-4 hours.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Multi-Truck Bids Handling: Quick-Switch Filter Pills for Mobile */}
              {bids.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none print:hidden">
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
                    <Users className="w-3 h-3" /> Proposals:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTruckFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                      selectedTruckFilter === 'all'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    All Quotes ({bids.length})
                  </button>
                  {bids.map((b) => {
                    const bFin = getBidLiveFinancials(b);
                    const isSelected = selectedTruckFilter === b.id || selectedTruckFilter === b.truckId;
                    const isWinning = isBidAcceptedOrAwarded(b.status) || request.awardedBidId === b.id;
                    return (
                      <button
                        key={`pill-${b.id}`}
                        type="button"
                        onClick={() => setSelectedTruckFilter(b.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : isWinning
                            ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>🚚 {b.truckName}</span>
                        <span className={isSelected ? 'text-indigo-200' : 'text-slate-500 dark:text-slate-400 font-semibold'}>
                          ${bFin.liveTotalBidAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </span>
                        {isWinning && <Award className="w-3 h-3 text-purple-600 dark:text-purple-300" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* At-a-Glance Multi-Bid Summary Comparison Strip */}
              {bids.length > 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 print:hidden">
                  {bids.map((bid) => {
                    const liveFin = getBidLiveFinancials(bid);
                    const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                    const isLowest = lowestBidAmount !== null && liveFin.liveTotalBidAmount === lowestBidAmount;
                    const isFastest = highestThroughput !== null && Number(bid.servingsPerHourRate) === highestThroughput && highestThroughput > 0;
                    const isFilterActive = selectedTruckFilter === bid.id || selectedTruckFilter === bid.truckId;

                    return (
                      <div
                        key={`quick-card-${bid.id}`}
                        onClick={() => {
                          setSelectedTruckFilter(bid.id);
                          setBidsViewMode('cards');
                        }}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                          isFilterActive
                            ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20 shadow-xs'
                            : isSelected
                            ? 'border-purple-400 bg-purple-50/50 dark:bg-purple-950/30'
                            : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-slate-900 dark:text-white text-sm truncate">{bid.truckName}</span>
                              {bid.vendorRating && (
                                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-0.5 shrink-0">
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                  {bid.vendorRating}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                              {bid.vendorCuisine || 'Food Truck'} · {bid.servingsPerHourRate || 80} servings/hr
                            </span>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <span className="font-black text-slate-900 dark:text-white text-base block">
                              ${liveFin.liveTotalBidAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                            </span>
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold block">
                              ${liveFin.livePerPersonRate.toFixed(2)}/guest
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold pt-1 border-t border-slate-100 dark:border-slate-800">
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white flex items-center gap-1">
                              <Award className="w-2.5 h-2.5" /> Selected
                            </span>
                          )}
                          {isLowest && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                              Lowest Price
                            </span>
                          )}
                          {isFastest && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                              Fastest Speed
                            </span>
                          )}
                          <span className="ml-auto text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-0.5">
                            <span>{isFilterActive ? 'Viewing' : 'Inspect'}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* SIDE-BY-SIDE PROPOSAL COMPARISON MATRIX TABLE VIEW */}
              {bidsViewMode === 'table' ? (
                <div className="overflow-x-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                  <table className="w-full border-collapse text-left text-xs min-w-[620px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60">
                        <th className="p-3.5 sm:p-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px] w-40 sticky left-0 bg-slate-50 dark:bg-slate-800/90 backdrop-blur-xs z-10">
                          Comparison Metric
                        </th>
                        {bids.map((bid) => {
                          const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                          return (
                            <th key={`th-${bid.id}`} className={`p-3.5 sm:p-4 min-w-[200px] align-top ${isSelected ? 'bg-purple-50/70 dark:bg-purple-950/30' : ''}`}>
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  {bid.vendorLogo ? (
                                    <img src={bid.vendorLogo} alt={bid.truckName} className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                                  ) : (
                                    <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-xs">
                                      {bid.truckName.charAt(0)}
                                    </div>
                                  )}
                                  <div>
                                    <h4 className="font-extrabold text-slate-900 dark:text-white text-sm leading-tight">{bid.truckName}</h4>
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">{bid.vendorCuisine || 'Food Truck'}</span>
                                  </div>
                                </div>
                                {isSelected && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-600 text-white">
                                    <Award className="w-3 h-3" /> Selected Contract
                                  </span>
                                )}
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {/* Total Quote Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Total Quote
                        </td>
                        {bids.map((bid) => {
                          const liveFin = getBidLiveFinancials(bid);
                          const isLowest = lowestBidAmount !== null && liveFin.liveTotalBidAmount === lowestBidAmount;
                          return (
                            <td key={`total-${bid.id}`} className="p-3.5 tabular-nums">
                              <div className="text-base font-black text-slate-900 dark:text-white">
                                {liveFin.isPublicBid && liveFin.isApplyToAttend
                                  ? '$0.00 (Free to Host)'
                                  : `$${liveFin.liveTotalBidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                              </div>
                              {liveFin.isPublicBid ? (
                                <span className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 ${
                                  liveFin.isApplyToAttend
                                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60'
                                    : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60'
                                }`}>
                                  {liveFin.isApplyToAttend ? 'Apply to Attend' : 'Min. Sales Guarantee'}
                                </span>
                              ) : isLowest ? (
                                <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded mt-0.5">
                                  Lowest Rate
                                </span>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Per-Guest Rate Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Pricing Model
                        </td>
                        {bids.map((bid) => {
                          const liveFin = getBidLiveFinancials(bid);
                          return (
                            <td key={`rate-${bid.id}`} className="p-3.5 tabular-nums">
                              {liveFin.isPublicBid ? (
                                liveFin.isApplyToAttend ? (
                                  <>
                                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                                      Walk-Up Window ($0 Host Fee)
                                    </span>
                                    <span className="text-[10px] text-slate-400 block mt-0.5">
                                      Guests pay individually at window
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="font-extrabold text-amber-600 dark:text-amber-400 text-sm">
                                      ${liveFin.depositHold.toLocaleString()} Deposit Hold
                                    </span>
                                    <span className="text-[10px] text-slate-400 block mt-0.5">
                                      Gross sales refunded up to ${liveFin.minGuarantee.toLocaleString()}
                                    </span>
                                  </>
                                )
                              ) : (
                                <>
                                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-sm">
                                    ${liveFin.livePerPersonRate.toFixed(2)} / guest
                                  </span>
                                  <span className="text-[10px] text-slate-400 block mt-0.5">
                                    calculated for {liveFin.headcount} attendees
                                  </span>
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Package Option Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Package Option
                        </td>
                        {bids.map((bid) => {
                          const liveFin = getBidLiveFinancials(bid);
                          return (
                            <td key={`package-${bid.id}`} className="p-3.5">
                              {liveFin.activeTier ? (
                                <div>
                                  <span className="font-bold text-slate-900 dark:text-white block text-xs">
                                    {liveFin.activeTier.tierName}: {liveFin.activeTier.packageName}
                                  </span>
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ${Number(liveFin.activeTier.basePricePerPerson || 0).toFixed(2)}/person base
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-600 dark:text-slate-400">Custom Line Items</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Speed Guarantee Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Service Speed
                        </td>
                        {bids.map((bid) => {
                          const speed = Number(bid.servingsPerHourRate) || 80;
                          const isFastest = highestThroughput !== null && speed === highestThroughput && speed > 0;
                          return (
                            <td key={`speed-${bid.id}`} className="p-3.5">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {speed} guests / hour
                              </span>
                              {isFastest && (
                                <span className="inline-flex items-center text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded block w-fit mt-0.5">
                                  Fastest Kitchen Throughput
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Deposit Required Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Deposit Required
                        </td>
                        {bids.map((bid) => {
                          const liveFin = getBidLiveFinancials(bid);
                          const pct = bid.depositRequiredPct || 25;
                          const depositAmt = Math.round(liveFin.liveTotalBidAmount * (pct / 100));
                          return (
                            <td key={`deposit-${bid.id}`} className="p-3.5 tabular-nums">
                              <span className="font-bold text-slate-800 dark:text-slate-200">{pct}% upon booking</span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                                (${depositAmt.toLocaleString()})
                              </span>
                            </td>
                          );
                        })}
                      </tr>

                      {/* Included Items Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Included Menu
                        </td>
                        {bids.map((bid) => {
                          const liveFin = getBidLiveFinancials(bid);
                          const totalItems = liveFin.baseLineItems.length + liveFin.includedAddOns.length;
                          return (
                            <td key={`items-${bid.id}`} className="p-3.5">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {totalItems} item{totalItems === 1 ? '' : 's'} included
                              </span>
                              {liveFin.includedAddOns.length > 0 && (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block mt-0.5">
                                  Includes {liveFin.includedAddOns.length} complimentary upgrade{liveFin.includedAddOns.length === 1 ? '' : 's'}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Chef Pitch Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Chef's Pitch
                        </td>
                        {bids.map((bid) => (
                          <td key={`notes-${bid.id}`} className="p-3.5 text-[11px] text-slate-600 dark:text-slate-400 max-w-xs leading-relaxed italic">
                            {bid.proposalNotes ? `"${bid.proposalNotes}"` : '—'}
                          </td>
                        ))}
                      </tr>

                      {/* Actions Row */}
                      <tr>
                        <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                          Action
                        </td>
                        {bids.map((bid) => {
                          const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                          return (
                            <td key={`actions-${bid.id}`} className="p-3.5 space-y-2">
                              {isSelected ? (
                                isEventCancelled ? (
                                  <div className="py-2 px-3 bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-rose-300 dark:border-rose-800">
                                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                    <span>Event Cancelled</span>
                                  </div>
                                ) : isEventCancellationPending ? (
                                  <div className="py-2 px-3 bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-amber-300 dark:border-amber-800">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                    <span>Cancellation Pending</span>
                                  </div>
                                ) : (
                                  <div className="py-2 px-3 bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-purple-200 dark:border-purple-800">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-700" />
                                    <span>Booked Contract</span>
                                  </div>
                                )
                              ) : isAwarded || isEventCancelled ? (
                                <span className="text-slate-400 text-xs block py-2 text-center">
                                  {isEventCancelled ? 'Event Cancelled' : 'Catering Closed'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBidForBooking(bid)}
                                  className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-1 border-none"
                                >
                                  <HeartHandshake className="w-3.5 h-3.5" />
                                  <span>Accept & Book</span>
                                </button>
                              )}

                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setChatTruck({ id: bid.truckId, name: bid.truckName });
                                    setIsLiveChatOpen(true);
                                  }}
                                  className="flex-1 py-1.5 px-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center"
                                >
                                  Chat
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenInvoiceForBid(bid, false)}
                                  className="flex-1 py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center"
                                >
                                  Quote
                                </button>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                /* PROPOSAL CARDS GRID VIEW */
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {displayedBids.map((bid) => {
                    const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                    const isRejected = isAwarded && !isSelected;
                    const isBidLocked = isAwarded || isSelected || isOwnerInvoiceCreated || isContractLockedForClient(bid);
                    const liveFin = getBidLiveFinancials(bid);

                    const visiblePackageOptions = isBidLocked
                      ? liveFin.packageOptions.filter((tier) => tier.id === liveFin.activeTierId)
                      : liveFin.packageOptions;
                    const visibleUpsellAddOns = isBidLocked
                      ? liveFin.chosenUpsells
                      : liveFin.upsellAddOns;

                    return (
                      <div
                        key={bid.id}
                        className={`bg-white dark:bg-slate-900 rounded-3xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                          isSelected && isEventCancelled
                            ? 'border-2 border-rose-300 dark:border-rose-800 shadow-sm opacity-95'
                            : isSelected && isEventCancellationPending
                            ? 'border-2 border-amber-400 dark:border-amber-600 shadow-lg ring-4 ring-amber-100 dark:ring-amber-950/50'
                            : isSelected
                            ? 'border-2 border-purple-500 dark:border-purple-400 shadow-xl ring-4 ring-purple-100 dark:ring-purple-950/60'
                            : isRejected || isEventCancelled
                            ? 'border-slate-200 dark:border-slate-800 opacity-60 bg-slate-50/80 dark:bg-slate-900/40 print:hidden'
                            : 'border-slate-200/90 dark:border-slate-800 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-600 hover:shadow-md'
                        }`}
                      >
                        {/* Selected Ribbon */}
                        {isSelected && (
                          <div
                            className={`${
                              isEventCancelled
                                ? 'bg-rose-700'
                                : isEventCancellationPending
                                ? 'bg-amber-600'
                                : isOwnerInvoiceCreated
                                ? 'bg-emerald-600'
                                : 'bg-purple-600'
                            } text-white text-[11px] font-bold uppercase tracking-wider py-2 px-4 text-center flex flex-wrap items-center justify-center gap-1.5`}
                          >
                            {isEventCancelled ? (
                              <>
                                <ShieldAlert className="h-3.5 w-3.5" />
                                <span>
                                  {isEventCancelledWithFee
                                    ? 'Event Cancelled — Penalty Fee Applied'
                                    : 'Event Cancelled — Booking Voided'}
                                </span>
                              </>
                            ) : isEventCancellationPending ? (
                              <>
                                <AlertTriangle className="h-3.5 w-3.5" />
                                <span>Cancellation Requested — Pending Vendor Review</span>
                              </>
                            ) : isOwnerInvoiceCreated ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Event Fully Booked — Confirmed &amp; Invoiced</span>
                              </>
                            ) : (
                              <>
                                <Clock className="h-3.5 w-3.5" />
                                <span>Waiting for Food Truck to Confirm Final Booking</span>
                              </>
                            )}
                            <span className="inline-flex items-center gap-1 ml-1 px-2 py-0.5 rounded-full bg-black/25 border border-white/25 text-[10px] font-extrabold tracking-normal capitalize">
                              {isEventCancelled ? (
                                <>
                                  <X className="h-2.5 w-2.5" />
                                  <span>Cancelled</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="h-2.5 w-2.5" />
                                  <span>Locked</span>
                                </>
                              )}
                            </span>
                          </div>
                        )}

                        {/* Proposal Details Card */}
                        <div className="p-5 sm:p-7 space-y-6">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3.5">
                              {bid.vendorLogo ? (
                                <img
                                  src={bid.vendorLogo}
                                  alt={bid.truckName}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-2xs"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-lg shadow-2xs">
                                  {bid.truckName.charAt(0)}
                                </div>
                              )}

                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{bid.truckName}</h3>
                                  {bid.vendorRating && (
                                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded-md">
                                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                      {bid.vendorRating}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                                  {bid.vendorCuisine || 'Bellevue Certified Food Truck'}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <span className={`text-[10px] uppercase font-bold block tracking-wider ${
                                isSelected && isEventCancelled
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : liveFin.isPublicBid && liveFin.isApplyToAttend
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : liveFin.isPublicBid
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400'
                              }`}>
                                {isSelected && isEventCancelled
                                  ? 'Cancelled Contract Total'
                                  : liveFin.isPublicBid
                                  ? liveFin.isApplyToAttend
                                    ? 'Apply to Attend'
                                    : 'Minimum Sales Guarantee'
                                  : isSelected
                                  ? 'Locked Contract Total'
                                  : liveFin.chosenUpsells.length > 0
                                  ? 'Customized Total'
                                  : 'Total Bid'}
                              </span>
                              <div className={`text-2xl font-black ${
                                isSelected && isEventCancelled
                                  ? 'text-slate-400 dark:text-slate-500 line-through'
                                  : liveFin.isPublicBid && liveFin.isApplyToAttend
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}>
                                {liveFin.isPublicBid && liveFin.isApplyToAttend
                                  ? '$0.00'
                                  : `$${liveFin.liveTotalBidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                              </div>
                              {isSelected && isEventCancelled ? (
                                <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 block">
                                  {isEventCancelledWithFee && cancellationPenaltyFee > 0
                                    ? `Cancellation Fee: $${cancellationPenaltyFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                    : 'Cancelled — $0.00 Due'}
                                </span>
                              ) : liveFin.isPublicBid ? (
                                <span className={`text-xs font-bold block ${
                                  liveFin.isApplyToAttend
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}>
                                  {liveFin.isApplyToAttend
                                    ? 'No Cost to Host • Walk-Up Sales'
                                    : `Deposit Hold: $${liveFin.depositHold.toLocaleString()}`}
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 block">
                                  ${liveFin.livePerPersonRate.toFixed(2)} / guest
                                </span>
                              )}
                              {!isEventCancelled && liveFin.upsellsTotal > 0 && (
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                                  Includes +${liveFin.upsellsTotal.toFixed(2)} in upgrades
                                </span>
                              )}
                              {!isEventCancelled && isSelected && isInvoicePaid && invoiceAmountPaid > 0 && (
                                <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 block mt-1">
                                  Paid: ${invoiceAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  {invoicePaidDateFormatted ? ` (${invoicePaidDateFormatted})` : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Winning Card Top Action Buttons (Mobile-Friendly Top Bar) */}
                          {isSelected && (
                            <div className={`grid grid-cols-1 ${!isEventCancelled && isOwnerInvoiceCreated ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 print:hidden`}>
                              {!isEventCancelled && isOwnerInvoiceCreated && (
                                <button
                                  type="button"
                                  onClick={() => handlePayInvoiceNow(bid)}
                                  disabled={loadingInvoice}
                                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black transition-all shadow-sm active:scale-95 cursor-pointer border-none"
                                >
                                  <CreditCard className="h-3.5 w-3.5 text-white shrink-0" />
                                  <span>
                                    {loadingInvoice
                                      ? 'Loading...'
                                      : isInvoicePaid
                                      ? 'View Payment Receipt in Square'
                                      : 'Pay Invoice Now'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenInvoiceForBid(bid, false)}
                                disabled={loadingInvoice}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <span>
                                  {isEventCancelled
                                    ? 'View Cancelled Booking Record'
                                    : isOwnerInvoiceCreated
                                    ? 'Print Official Invoice & Receipt'
                                    : 'Quote Summary'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setChatTruck({ id: bid.truckId, name: bid.truckName || 'Food Truck' });
                                  setIsLiveChatOpen(true);
                                }}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black transition-all shadow-2xs active:scale-95 cursor-pointer border-none"
                                title={`Direct live chat with ${bid.truckName}`}
                              >
                                <MessageSquare className="h-3.5 w-3.5 text-slate-950 shrink-0" />
                                <span>Chat with Vendor</span>
                              </button>
                            </div>
                          )}

                          {/* Public Event Terms Banner (Apply to Attend $0 vs Minimum Sales Guarantee Deposit Hold) */}
                          {liveFin.isPublicBid && (
                            <div
                              className={`p-4 rounded-2xl border space-y-1.5 text-xs ${
                                liveFin.isApplyToAttend
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-200'
                                  : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-black uppercase tracking-wider text-[11px]">
                                  {liveFin.isApplyToAttend
                                    ? '🎪 Public Event Application — No Cost to Host ($0)'
                                    : `🎪 Minimum Sales Guarantee — $${liveFin.depositHold.toLocaleString()} Refundable Deposit Hold`}
                                </span>
                              </div>
                              {liveFin.isApplyToAttend ? (
                                <p className="leading-relaxed text-[11px]">
                                  This food truck is applying to attend your public event at <strong>zero cost to you ($0)</strong>. Event attendees purchase food &amp; drinks directly at the walk-up window.
                                </p>
                              ) : (
                                <p className="leading-relaxed text-[11px]">
                                  {liveFin.guaranteeTerms}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Multi-Package Tier Selector (Unchosen tiers hidden once awarded; hidden for Public Event bids) */}
                          {!liveFin.isPublicBid && visiblePackageOptions.length > 0 && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                                  {isBidLocked ? <Lock className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                                  {isBidLocked
                                    ? 'Selected Package Tier'
                                    : visiblePackageOptions.length > 1
                                    ? `Choose Package Tier (${visiblePackageOptions.length} Options)`
                                    : 'Package Tier'}
                                </span>
                                {isBidLocked ? (
                                  <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md font-bold border ${
                                    isEventCancelled
                                      ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800'
                                      : 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800'
                                  }`}>
                                    {isEventCancelled ? <X className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                    <span>{isEventCancelled ? 'Cancelled' : 'Contract Locked'}</span>
                                  </span>
                                ) : (
                                  visiblePackageOptions.length > 1 && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                      Select 1 primary tier
                                    </span>
                                  )
                                )}
                              </div>

                              <div className={`grid gap-2.5 ${visiblePackageOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                                {visiblePackageOptions.map((tier) => {
                                  const isTierActive = liveFin.activeTierId === tier.id;
                                  const tierTotal = Math.round((Number(tier.basePricePerPerson) || 0) * liveFin.headcount * 100) / 100;
                                  const isRepetitiveRecommendedLabel = /option\s*1\s*[-—–]?\s*recommended\s*tier/i.test(
                                    String(tier.tierName || '').trim()
                                  );
                                  return (
                                    <button
                                      key={tier.id}
                                      type="button"
                                      disabled={isBidLocked}
                                      onClick={() => {
                                        if (!isBidLocked) {
                                          selectBidPackageTier(bid.id, tier.id);
                                        }
                                      }}
                                      className={`w-full h-auto text-left p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                                        isTierActive
                                          ? 'border-2 border-indigo-600 dark:border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-xs'
                                          : isBidLocked
                                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-60'
                                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-indigo-300 dark:hover:border-indigo-700'
                                      } ${isBidLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                          {!isRepetitiveRecommendedLabel && tier.tierName && (
                                            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300">
                                              {tier.tierName}
                                            </span>
                                          )}
                                          {isBidLocked && isTierActive ? (
                                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                              <Lock className="w-2.5 h-2.5" />
                                              <span>Locked Selection</span>
                                            </span>
                                          ) : (
                                            tier.isRecommended && (
                                              <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300">
                                                Chef Recommended
                                              </span>
                                            )
                                          )}
                                        </div>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                                          {tier.packageName}
                                        </p>
                                        {tier.description && (
                                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                                            {tier.description}
                                          </p>
                                        )}
                                      </div>
                                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-baseline justify-between tabular-nums">
                                        <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                                          ${Number(tier.basePricePerPerson || 0).toFixed(2)}/guest
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                          ${tierTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} base
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Chef's Proposal Notes (Moved below Package Tiers) */}
                          {bid.proposalNotes && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 rounded-2xl border border-indigo-100/80 dark:border-indigo-900/40 leading-relaxed">
                              <strong className="text-indigo-900 dark:text-indigo-300 block font-semibold mb-1">Chef's Proposal Notes:</strong>
                              "{bid.proposalNotes}"
                            </div>
                          )}

                          {/* Line Items Breakdown Table */}
                          <div className="space-y-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                              {liveFin.isPublicBid
                                ? `Public Event Walk-Up Menu & Window Prices (${liveFin.baseLineItems.length} Dishes)`
                                : `Included Menu & Services (${liveFin.baseLineItems.length + liveFin.includedAddOns.length} Items)`}
                            </span>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/40 dark:bg-slate-800/30">
                              {liveFin.baseLineItems.map((item, idx) => (
                                <div key={idx} className="p-3 text-xs flex items-start justify-between gap-3">
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-slate-800 dark:text-slate-200">{item.title}</span>
                                      {item.category && (
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 uppercase font-semibold">
                                          {item.category}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</div>
                                  </div>
                                  <span className="font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                                    {liveFin.isPublicBid
                                      ? `$${Number(item.price || 0).toFixed(2)}`
                                      : `$${Number(item.price || 0).toFixed(2)}/guest`}
                                  </span>
                                </div>
                              ))}

                              {/* Pre-Included Add-Ons */}
                              {liveFin.includedAddOns.map((addon, idx) => {
                                const addonKey = getAddOnKey(addon, idx);
                                const isPerGuest = isAddOnPerGuest(addon);
                                const unitRate = getAddOnUnitRate(addon);
                                return (
                                  <div key={addonKey} className="p-3 text-xs flex items-start justify-between gap-3 bg-emerald-50/40 dark:bg-emerald-950/20">
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-slate-800 dark:text-slate-200">{addon.name}</span>
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 uppercase font-bold">
                                          Included in Quote
                                        </span>
                                      </div>
                                      {addon.description && (
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{addon.description}</p>
                                      )}
                                    </div>
                                    <span className="font-bold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                                      {isPerGuest ? `$${unitRate.toFixed(2)}/guest` : `$${unitRate.toFixed(2)} flat`}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Optional Upgrades & Add-Ons Checklist (Unchosen options hidden once awarded) */}
                          {visibleUpsellAddOns.length > 0 && (
                            <div className="space-y-2.5 pt-1">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                                  {isBidLocked ? <Lock className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                                  {isBidLocked ? 'Selected Event Upgrades & Add-Ons' : 'Optional Event Upgrades & Add-Ons'}
                                </span>
                                {isBidLocked ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-md font-bold">
                                    <Lock className="w-3 h-3" />
                                    <span>Selections Locked</span>
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                    Click to add or remove from quote
                                  </span>
                                )}
                              </div>

                              <div className="space-y-2">
                                {visibleUpsellAddOns.map((addon, idx) => {
                                  const addonKey = getAddOnKey(addon, idx);
                                  const isChecked =
                                    liveFin.chosenAddOnIds.includes(addonKey) ||
                                    (addon.name ? liveFin.chosenAddOnIds.includes(addon.name) : false);
                                  const isPerGuest = isAddOnPerGuest(addon);
                                  const unitRate = getAddOnUnitRate(addon);
                                  const totalImpact = isPerGuest ? unitRate * liveFin.headcount : unitRate;

                                  return (
                                    <label
                                      key={addonKey}
                                      className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-all ${
                                        isChecked
                                          ? 'border-amber-500 dark:border-amber-400 bg-amber-50/60 dark:bg-amber-950/30 shadow-2xs'
                                          : isBidLocked
                                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 opacity-60'
                                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-amber-300 dark:hover:border-amber-700'
                                      } ${isBidLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      <div className="flex items-start gap-2.5">
                                        <input
                                          type="checkbox"
                                          disabled={isBidLocked}
                                          checked={isChecked}
                                          onChange={() => {
                                            if (!isBidLocked) {
                                              toggleBidAddOn(
                                                bid.id,
                                                addonKey,
                                                liveFin.chosenAddOnIds
                                              );
                                            }
                                          }}
                                          className={`mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 ${
                                            isBidLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                                          }`}
                                        />
                                        <div>
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                                              {addon.name}
                                            </span>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 tabular-nums">
                                              {isPerGuest
                                                ? `+$${unitRate.toFixed(2)} / guest`
                                                : `+$${unitRate.toFixed(2)} flat fee`}
                                            </span>
                                          </div>
                                          {addon.description && (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                              {addon.description}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0 tabular-nums">
                                        <span className="text-xs font-extrabold text-slate-900 dark:text-white block">
                                          +${totalImpact.toFixed(2)}
                                        </span>
                                        {isPerGuest && (
                                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                                            for {liveFin.headcount} guests
                                          </span>
                                        )}
                                      </div>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isSelected && (
                            <div
                              className={`p-3 border rounded-2xl text-[11px] flex items-start gap-2 print:hidden ${
                                isEventCancelled
                                  ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-200'
                                  : isEventCancellationPending
                                  ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-200'
                                  : 'bg-purple-50/80 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/70 text-purple-900 dark:text-purple-200'
                              }`}
                            >
                              {isEventCancelled ? (
                                <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                              ) : isEventCancellationPending ? (
                                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                              ) : (
                                <Lock className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              )}
                              <div>
                                <strong className="font-bold">
                                  {isEventCancelled
                                    ? 'Event Cancelled:'
                                    : isEventCancellationPending
                                    ? 'Cancellation Requested:'
                                    : isOwnerInvoiceCreated
                                    ? 'Event Fully Booked:'
                                    : 'Waiting for Final Booking Confirmation:'}
                                </strong>{' '}
                                {isEventCancelled
                                  ? isEventCancelledWithFee && cancellationPenaltyFee > 0
                                    ? `This booking with ${bid.truckName} has been cancelled with a retained fee of $${cancellationPenaltyFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.${cancellationResolutionNotes ? ` Note: "${cancellationResolutionNotes}"` : ''}`
                                    : `This booking with ${bid.truckName} has been cancelled with a full fee waiver ($0.00 due).${cancellationResolutionNotes ? ` Note: "${cancellationResolutionNotes}"` : ''}`
                                  : isEventCancellationPending
                                  ? `Your cancellation request for ${bid.truckName} is pending vendor review. We will update this card once resolved.`
                                  : isOwnerInvoiceCreated
                                  ? `Your booking with ${bid.truckName} is confirmed and invoiced. To request any menu or headcount adjustments, please message ${bid.truckName} directly.`
                                  : `Your chosen menu and package are locked in while waiting for ${bid.truckName} to confirm the final booking and issue your official invoice.`}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Card Action Footer */}
                        <div className="p-4 sm:p-6 bg-slate-50/90 dark:bg-slate-850/90 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
                          {!isSelected && (
                            <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => handleOpenInvoiceForBid(bid, false)}
                                disabled={loadingInvoice}
                                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5 text-amber-500" />
                                <span>Quote Summary</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setChatTruck({ id: bid.truckId, name: bid.truckName || 'Food Truck' });
                                  setIsLiveChatOpen(true);
                                }}
                                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black transition-all shadow-2xs active:scale-95 cursor-pointer"
                                title={`Direct live chat with ${bid.truckName}`}
                              >
                                <MessageSquare className="h-3.5 w-3.5 text-slate-950" />
                                <span>Chat with Vendor</span>
                              </button>

                              {!isAwarded && !isEventCancelled && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelBidFromVault(bid)}
                                  disabled={cancellingBidId === bid.id}
                                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer disabled:opacity-50"
                                  title="Cancel this event bid and remove it from the food truck owner's RFP pipeline"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                                  <span>{cancellingBidId === bid.id ? 'Cancelling...' : 'Cancel Event Bid'}</span>
                                </button>
                              )}
                            </div>
                          )}

                          {isSelected ? (
                            <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-2.5">
                              <div className={`w-full sm:flex-1 py-2.5 px-4 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border ${
                                isEventCancelled
                                  ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                                  : isEventCancellationPending
                                  ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                                  : isOwnerInvoiceCreated
                                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}>
                                {isEventCancelled ? (
                                  <>
                                    <ShieldAlert className="h-4 w-4 text-rose-700 dark:text-rose-400 shrink-0" />
                                    <span>
                                      {isEventCancelledWithFee ? 'Event Cancelled (Fee Applied)' : 'Event Cancelled — Booking Voided'}
                                    </span>
                                  </>
                                ) : isEventCancellationPending ? (
                                  <>
                                    <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                                    <span>Cancellation Requested — Pending Vendor Review</span>
                                  </>
                                ) : isOwnerInvoiceCreated ? (
                                  <>
                                    <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                    <span>Event Fully Booked</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                                    <span>Waiting for Food Truck to Confirm Final Booking</span>
                                  </>
                                )}
                              </div>

                              {!isEventCancelled && !isEventCancellationPending && (
                                <button
                                  type="button"
                                  onClick={handleRequestCancellation}
                                  disabled={cancellationLoading}
                                  className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50 border-none"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5 text-rose-200 shrink-0" />
                                  <span>{cancellationLoading ? 'Processing...' : 'Request Event Cancellation'}</span>
                                </button>
                              )}
                            </div>
                          ) : isAwarded || isEventCancelled ? (
                            <div className="w-full sm:flex-1 py-2.5 px-4 text-slate-400 dark:text-slate-500 font-medium text-xs text-center">
                              {isEventCancelled ? 'Event Cancelled' : 'Not Selected'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedBidForBooking(bid)}
                              className={`w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-5 text-white rounded-xl text-xs font-black transition-colors shadow-md hover:shadow-lg cursor-pointer border-none ${
                                liveFin.isPublicBid && liveFin.isApplyToAttend
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-indigo-600 hover:bg-indigo-700'
                              }`}
                            >
                              <HeartHandshake className="h-4 w-4 text-white/80" />
                              <span>
                                {liveFin.isPublicBid
                                  ? liveFin.isApplyToAttend
                                    ? 'Approve Truck to Attend ($0)'
                                    : 'Accept Guarantee & Book Vendor'
                                  : 'Accept & Book Vendor'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. CONDENSED MOBILE-STACKED EVENT CARD (MOVED BELOW QUOTE COMPARISON BOX) */}
        <section
          id="printable-event-brief"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xs relative overflow-hidden print:border-slate-300 print:p-4"
        >
          {/* Stacked Event Header: Type Badge, ID & Normalized Status */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80">
                  {formatEventType(request.eventType)}
                </span>
                <span className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Ref #{token ? token.substring(0, 8) : request.id.substring(0, 8)}
                </span>
              </div>

              {/* Status Indicator Badge */}
              <span className={`text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1.5 border shadow-2xs ${
                normalizedStatus === 'Cancelled'
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                  : cateringCycleStageIndex >= 4
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : cateringCycleStageIndex === 3
                  ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-300 border-purple-300 dark:border-purple-800'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800'
              }`}>
                {normalizedStatus === 'Cancelled' ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                ) : cateringCycleStageIndex >= 4 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : cateringCycleStageIndex === 3 ? (
                  <CreditCard className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                )}
                <span>
                  {normalizedStatus === 'Cancelled'
                    ? 'CANCELLED'
                    : cateringCycleStageLabel.toUpperCase()}
                </span>
              </span>
            </div>

            {/* Stacked Core Logistics: Date & Single Clean Location Line (No duplicate address or schedule) */}
            <div className="space-y-1.5 pt-0.5 text-left">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                <div className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>{eventDateTime.dateStr}</span>
                </div>
                {eventDateTime.timeStr && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-200/70 dark:border-slate-700/70">
                    <Clock className="h-3 w-3 text-amber-500 shrink-0" />
                    <span>{eventDateTime.timeStr}</span>
                  </span>
                )}
              </div>

              {/* Single Venue Address line with subtle Directions & Copy link */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 pt-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                  <span className="truncate font-medium text-slate-700 dark:text-slate-300">{request.eventAddress}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 print:hidden">
                  <a
                    href={getGoogleMapsDirectionsUrl(request.eventAddress)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-bold text-[11px]"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>Directions</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                  </a>
                  <button
                    type="button"
                    onClick={(e) => handleCopyAddress(e, request.eventAddress)}
                    className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer"
                  >
                    {copiedAddress ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedAddress ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Metrics Strip (Stacked on mobile, 3-column on tablet+) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Target Budget</span>
                <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                  {request.budgetType === 'NO_BUDGET'
                    ? 'Open'
                    : `$${request.budgetType === 'PER_PERSON' ? ((request.budgetAmount || 0) * (request.headcount || 1)).toLocaleString() : (request.budgetAmount || 0).toLocaleString()}`}
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 block truncate font-medium">
                  {request.budgetType === 'NO_BUDGET' ? 'Open quotes' : request.budgetType === 'PER_PERSON' ? `$${request.budgetAmount}/guest` : 'Total cap'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Guest Count</span>
                <span className="font-extrabold text-slate-900 dark:text-white text-sm flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{request.headcount}</span>
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Expected attendees</span>
              </div>

              <div className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Event Host</span>
                <span className="font-bold text-slate-900 dark:text-white block truncate">{request.clientName}</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">{request.clientEmail}</span>
              </div>
            </div>

            {/* ALLERGENS & DIETARY REQUIREMENTS - ONLY SHOWN IF ADDED IN THE QUOTE QUESTIONS (BEVERAGES REMOVED) */}
            {hasSelectedAllergens && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Selected Allergen & Dietary Accommodations</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedAllergensList.map((item, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                    >
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Special Instructions (if any) */}
            {request.specialRequests && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <Info className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <strong className="font-semibold text-amber-800 dark:text-amber-300">Special Instructions:</strong> {request.specialRequests}
                </div>
              </div>
            )}

            {/* CONDENSED CATERING CYCLE STEPPER (5 STAGES) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 print:hidden">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Catering Cycle:
                  </span>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Stage {cateringCycleStageIndex} of 5 ({cateringCycleStageLabel})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusDetailsExpanded(!statusDetailsExpanded)}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>{statusDetailsExpanded ? 'Hide Details' : 'View Stage Details'}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${statusDetailsExpanded ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* 5-Stage Connected Progress Stepper Bar */}
              <div className="relative flex items-start justify-between gap-1 sm:gap-2 px-1">
                {/* Connecting track line */}
                <div className="absolute left-6 right-6 top-3.5 sm:top-4 h-1 bg-slate-200 dark:bg-slate-800 z-0">
                  <div
                    className={`h-full transition-all duration-300 ${
                      cateringCycleStageIndex === 5
                        ? 'w-full bg-emerald-500'
                        : cateringCycleStageIndex === 4
                        ? 'w-3/4 bg-emerald-500'
                        : cateringCycleStageIndex === 3
                        ? 'w-1/2 bg-purple-500'
                        : cateringCycleStageIndex === 2
                        ? 'w-1/4 bg-amber-500'
                        : 'w-0 bg-amber-500'
                    }`}
                  />
                </div>

                {/* Step 1: Proposals */}
                <div className="relative z-10 flex flex-col items-center gap-1 text-center flex-1">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black shadow-xs border-2 transition-all ${
                      cateringCycleStageIndex === 1
                        ? 'bg-amber-500 text-slate-950 border-amber-300 ring-4 ring-amber-400/20'
                        : cateringCycleStageIndex > 1
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {cateringCycleStageIndex > 1 ? <Check className="w-3.5 h-3.5" /> : '1'}
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 leading-tight">
                    Proposals
                  </span>
                  <span className="text-[9px] text-slate-400 hidden sm:inline">
                    {bids.length} quote{bids.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Step 2: Waiting for Invoice */}
                <div className="relative z-10 flex flex-col items-center gap-1 text-center flex-1">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black shadow-xs border-2 transition-all ${
                      cateringCycleStageIndex === 2
                        ? 'bg-amber-500 text-slate-950 border-amber-300 ring-4 ring-amber-400/20'
                        : cateringCycleStageIndex > 2
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {cateringCycleStageIndex > 2 ? <Check className="w-3.5 h-3.5" /> : '2'}
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 leading-tight">
                    Waiting for Invoice
                  </span>
                  <span className="text-[9px] text-slate-400 hidden sm:inline">
                    {isOwnerInvoiceCreated ? 'Invoice issued' : isAwarded ? 'Awaiting truck' : 'Award quote'}
                  </span>
                </div>

                {/* Step 3: Waiting for Payment */}
                <div className="relative z-10 flex flex-col items-center gap-1 text-center flex-1">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black shadow-xs border-2 transition-all ${
                      cateringCycleStageIndex === 3
                        ? 'bg-purple-600 text-white border-purple-400 ring-4 ring-purple-400/20'
                        : cateringCycleStageIndex > 3
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {cateringCycleStageIndex > 3 ? <Check className="w-3.5 h-3.5" /> : '3'}
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 leading-tight">
                    Waiting for Payment
                  </span>
                  <span className="text-[9px] text-slate-400 hidden sm:inline">
                    {isInvoicePaid ? 'Payment received' : isOwnerInvoiceCreated ? 'Event booked' : 'Pending invoice'}
                  </span>
                </div>

                {/* Step 4: Paid */}
                <div className="relative z-10 flex flex-col items-center gap-1 text-center flex-1">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black shadow-xs border-2 transition-all ${
                      cateringCycleStageIndex === 4
                        ? 'bg-emerald-600 text-white border-emerald-400 ring-4 ring-emerald-400/20'
                        : cateringCycleStageIndex > 4
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {cateringCycleStageIndex >= 4 ? <Check className="w-3.5 h-3.5" /> : '4'}
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 leading-tight">
                    Paid
                  </span>
                  <span className="text-[9px] text-slate-400 hidden sm:inline">
                    {isInvoicePaid && invoiceAmountPaid > 0
                      ? `$${invoiceAmountPaid.toLocaleString()}`
                      : 'Square receipt'}
                  </span>
                </div>

                {/* Step 5: Completed */}
                <div className="relative z-10 flex flex-col items-center gap-1 text-center flex-1">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black shadow-xs border-2 transition-all ${
                      cateringCycleStageIndex === 5
                        ? 'bg-emerald-600 text-white border-emerald-400 ring-4 ring-emerald-400/20'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    5
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 leading-tight">
                    Completed
                  </span>
                  <span className="text-[9px] text-slate-400 hidden sm:inline">
                    Event service
                  </span>
                </div>
              </div>

              {/* Optional Expanded Step Explanation for Mobile */}
              {statusDetailsExpanded && (
                <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5 animate-in fade-in duration-150">
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Stage 1 (Proposals):</strong> Inquiry dispatched. Food trucks submit tailored line-item quotes based on your headcount ({request.headcount}) and budget.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Stage 2 (Waiting for Invoice):</strong> Once you award a quote to a truck, we wait for the food truck to confirm the final booking and issue your official invoice.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Stage 3 (Waiting for Payment):</strong> Once the food truck confirms and issues the invoice, your event is fully booked and ready for deposit or full invoice payment.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Stage 4 (Paid):</strong> Deposit or full invoice payment has been processed in Square with payment amount and date recorded.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Stage 5 (Completed):</strong> Day-of event catering service executed with on-site tracking and final receipt archiving.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Cancellation Pending Notification Screen */}
        {request.status === 'cancellation_pending' && (
          <section className="bg-rose-500/10 border border-rose-500/30 rounded-3xl p-6 text-xs text-rose-950 dark:text-rose-200 space-y-3">
            <div className="flex items-center gap-2.5 text-sm font-bold text-rose-900 dark:text-rose-200">
              <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0" />
              <span>Event Cancellation is Pending Vendor Review</span>
            </div>
            <p className="leading-relaxed text-slate-700 dark:text-slate-300">
              You filed an event cancellation request on this portal. Active food trucks are reviewing their prep status and staffing assignments to finalize contract liquidation and deposit release terms. We will update your secure portal timeline as updates clear.
            </p>
          </section>
        )}

        {/* Cancellation Confirmed Screen */}
        {isEventCancelled && (
          <section className="bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 text-xs text-rose-950 dark:text-rose-200 space-y-3">
            <div className="flex items-center gap-2.5 text-sm font-bold text-rose-900 dark:text-rose-100">
              <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                {isEventCancelledWithFee
                  ? 'This Event Catering Contract has been Cancelled (Penalty Fee Applied)'
                  : 'This Event Catering Contract has been Cancelled'}
              </span>
            </div>
            <p className="leading-relaxed text-slate-700 dark:text-slate-300">
              This event is officially closed and no longer booked.
              {isEventCancelledWithFee && cancellationPenaltyFee > 0
                ? ` A cancellation penalty fee of $${cancellationPenaltyFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} applies under the vendor's cancellation resolution.`
                : ' Full fee waiver applied ($0.00 cancellation fee).'}
              {cancellationResolutionNotes ? ` Vendor note: "${cancellationResolutionNotes}"` : ''}
            </p>
          </section>
        )}

        {/* 3. ANONYMOUS CLIENT ONBOARDING FLOW */}
        {!currentUser && (
          <section className="onboarding-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6 print:hidden">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-indigo-500/10 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 rounded-2xl shrink-0">
                <Lock className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">Secure This Event Proposal to Your Profile</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Save your event brief, log future vendor requests, track real-time proposals, and chat securely. Create a free foodie account in seconds.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
              {/* Standard Email Signup Form */}
              <form onSubmit={handleEmailSignup} className="space-y-4">
                <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 block tracking-wider">
                  Create Account with Email
                </span>

                {onboardingError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] rounded-xl flex items-center gap-1.5 font-semibold">
                    <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
                    <span>{onboardingError}</span>
                  </div>
                )}

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Your Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Enter your name"
                      value={onboardingName}
                      onChange={(e) => setOnboardingName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="Enter email address"
                      value={onboardingEmail}
                      onChange={(e) => setOnboardingEmail(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Password</label>
                    <input
                      type="password"
                      required
                      placeholder="Minimum 6 characters"
                      value={onboardingPassword}
                      onChange={(e) => setOnboardingPassword(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={onboardingLoading}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer border-none"
                >
                  {onboardingLoading ? 'Registering...' : 'Register & Link Order'}
                </button>
              </form>

              {/* Social Google Signup Interface */}
              <div className="space-y-4 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-8 flex flex-col justify-center h-full">
                <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 block tracking-wider">
                  Or Continue Instantly
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Connect via your verified Google credentials. Your active event brief token history pointer will automatically merge with your new user record!
                </p>

                <button
                  type="button"
                  onClick={handleGoogleSignup}
                  disabled={onboardingLoading}
                  className="w-full py-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xs text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#EA4335"
                      d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-5.136 4.114A5.79 5.79 0 018.2 12.727a5.79 5.79 0 015.79-5.79c2.316 0 4.223 1.343 5.12 3.257l3.66-2.14C20.916 4.544 17.744 2.5 13.99 2.5a9.5 9.5 0 00-9.5 9.5 9.5 0 009.5 9.5c5.3 0 9.5-3.8 9.5-9.5 0-.648-.05-1.22-.16-1.715H12.24z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Onboarding Success / Foodie Hub Sync Banner */}
        {currentUser && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-3xl p-4 text-xs text-emerald-900 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                Logged in securely as <span className="font-extrabold">{currentUser.email}</span>. Your active catering history pointer is synchronized.
              </div>
            </div>
            <Link
              to="/foodie?tab=catering"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
            >
              <span>View all your requests in Foodie Hub</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Confirmed Winning Vendor Banner moved to unified top bar */}

        {/* Contract Change Orders / Amendments Section */}
        {isAwarded && winningBid && changeOrders.length > 0 && (
          <section className="bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-800/60 rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 rounded-2xl shrink-0">
                  <History className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Contract Change Orders & Modifications</h3>
                    {changeOrders.some(co => co.status === 'PENDING_CLIENT_APPROVAL') && (
                      <span className="px-2.5 py-0.5 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 rounded-full text-xs font-bold animate-pulse">
                        Pending Your Approval
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Formal amendments proposed for menu, headcount, or schedule adjustments.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowChangeOrderModal(true)}
                className="w-full sm:w-auto px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer border-none"
              >
                <Edit3 className="w-4 h-4 text-purple-200" />
                <span>Review Amendment History ({changeOrders.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {changeOrders.map((co) => (
                <div key={co.id} className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-750 text-xs flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span>CO #{co.changeOrderNumber}: {co.explanationNotes || co.reasonCode}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      Impact: {(co.deltaAmount || 0) >= 0 ? `+$${(co.deltaAmount || 0).toLocaleString()}` : `-$${Math.abs(co.deltaAmount || 0).toLocaleString()}`} (New Total: ${(co.adjustedContractTotal || 0).toLocaleString()})
                    </span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    co.status === 'CLIENT_APPROVED'
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : co.status === 'CLIENT_REJECTED'
                      ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  }`}>
                    {co.status === 'CLIENT_APPROVED' ? 'Approved & Applied' : co.status === 'CLIENT_REJECTED' ? 'Declined' : 'Pending Review'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

      </div>

      {/* Confirmation Booking Modal */}
      {selectedBidForBooking && (() => {
        const bookingFin = getBidLiveFinancials(selectedBidForBooking);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 rounded-2xl">
                  <Utensils className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">Confirm Catering Selection</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Lock in your food truck & chosen upgrades for {formatEventType(request.eventType)}</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3 text-xs tabular-nums">
                <div className="flex justify-between items-center text-sm font-bold text-slate-900 dark:text-white">
                  <span>{selectedBidForBooking.truckName}</span>
                  <span className="text-indigo-600 dark:text-indigo-400">
                    {bookingFin.isPublicBid && bookingFin.isApplyToAttend
                      ? '$0.00 (No Host Cost)'
                      : `$${bookingFin.liveTotalBidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                </div>

                {bookingFin.isPublicBid ? (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                      <span>Public Event Agreement</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {bookingFin.isApplyToAttend
                          ? 'Apply to Attend ($0 — Guests Pay at Window)'
                          : `Minimum Sales Guarantee ($${bookingFin.minGuarantee.toLocaleString()})`}
                      </span>
                    </div>
                    {!bookingFin.isApplyToAttend && (
                      <>
                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                          <span>Refundable Deposit Hold</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            ${bookingFin.depositHold.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 leading-relaxed">
                          {bookingFin.guaranteeTerms}
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    {bookingFin.activeTier && (
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                        <span>Selected Package Tier</span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {bookingFin.activeTier.tierName} — {bookingFin.activeTier.packageName} (${Number(bookingFin.activeTier.basePricePerPerson || 0).toFixed(2)}/guest)
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                      <span>Headcount</span>
                      <span>{request.headcount} guests (${bookingFin.livePerPersonRate.toFixed(2)}/guest)</span>
                    </div>
                  </>
                )}

                {bookingFin.chosenUpsells.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                      Selected Optional Upgrades (Included on Final Invoice)
                    </span>
                    {bookingFin.chosenUpsells.map((addon, idx) => {
                      const addonKey = getAddOnKey(addon, idx);
                      const isPerGuest = isAddOnPerGuest(addon);
                      const rate = getAddOnUnitRate(addon);
                      const lineTotal = isPerGuest ? rate * bookingFin.headcount : rate;
                      return (
                        <div key={addonKey} className="flex justify-between items-center text-[11px] text-slate-700 dark:text-slate-300">
                          <span>
                            • {addon.name}{' '}
                            <strong className="text-amber-700 dark:text-amber-400">
                              ({isPerGuest ? `+$${rate.toFixed(2)}/guest` : `+$${rate.toFixed(2)} flat`})
                            </strong>
                          </span>
                          <span className="font-bold">+${lineTotal.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!bookingFin.isPublicBid && (
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span>Required Deposit ({selectedBidForBooking.depositRequiredPct || 25}%)</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      ${Math.round(bookingFin.liveTotalBidAmount * ((selectedBidForBooking.depositRequiredPct || 25) / 100)).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                  <span>Service Times</span>
                  <span>{(request.serviceStartTime || '').replace('T', ' ') || eventDateTime.dateStr}</span>
                </div>
              </div>

              {/* Allow quick toggle of optional upgrades inside confirmation modal */}
              {bookingFin.upsellAddOns.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Customize Optional Upgrades Before Booking
                  </span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {bookingFin.upsellAddOns.map((addon, idx) => {
                      const addonKey = getAddOnKey(addon, idx);
                      const isChecked =
                        bookingFin.chosenAddOnIds.includes(addonKey) ||
                        (addon.name ? bookingFin.chosenAddOnIds.includes(addon.name) : false);
                      const isPerGuest = isAddOnPerGuest(addon);
                      const rate = getAddOnUnitRate(addon);
                      const totalImpact = isPerGuest ? rate * bookingFin.headcount : rate;
                      return (
                        <label
                          key={addonKey}
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30'
                              : 'border-slate-200 dark:border-slate-800 hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                toggleBidAddOn(
                                  selectedBidForBooking.id,
                                  addonKey,
                                  bookingFin.chosenAddOnIds
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                            <span className="font-bold text-slate-800 dark:text-slate-200">{addon.name}</span>
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              ({isPerGuest ? `+$${rate.toFixed(2)}/guest` : `+$${rate.toFixed(2)} flat`})
                            </span>
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            +${totalImpact.toFixed(2)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>King County Certified & Bellevue Fire Permitted Food Truck</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>Vendor arrives 45-60 minutes prior for setup & power check.</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedBidForBooking(null)}
                  disabled={bookingInProgress}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors bg-transparent border-none cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAward}
                  disabled={bookingInProgress}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors disabled:opacity-50 border-none cursor-pointer"
                >
                  {bookingInProgress ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Booking Contract...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Confirm & Book Vendor</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Success Modal */}
      {bookingSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-8 text-center shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="w-16 h-16 bg-purple-100 dark:bg-purple-950/80 text-purple-600 dark:text-purple-300 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <Award className="h-8 w-8" />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-3 py-1 rounded-full border border-purple-200 dark:border-purple-800">
                {isOwnerInvoiceCreated ? 'Event Fully Booked' : 'Waiting for Food Truck to Confirm Final Booking'}
              </span>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
                {isOwnerInvoiceCreated ? 'Event Fully Booked!' : 'Quote Awarded to Truck!'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                {isOwnerInvoiceCreated ? (
                  <>
                    <strong>{bookingSuccessModal.truckName}</strong> has confirmed your booking and issued your official invoice. Your event is fully booked!
                  </>
                ) : (
                  <>
                    Waiting for <strong>{bookingSuccessModal.truckName}</strong> to confirm the final booking. Once the food truck confirms and issues your invoice, your event is fully booked.
                  </>
                )}
              </p>
            </div>

            <div className="space-y-2 pt-2">
              {isOwnerInvoiceCreated ? (
                <button
                  onClick={async () => {
                    setBookingSuccessModal(null);
                    await handleOpenInvoiceForBid(winningBid);
                  }}
                  className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 border-none cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Print Official Invoice & Receipt</span>
                </button>
              ) : (
                <>
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                    Waiting for <strong>{bookingSuccessModal.truckName}</strong> to confirm the final booking. Once the food truck confirms and issues the official invoice, your event is fully booked and the <strong>"Print Official Invoice &amp; Receipt"</strong> button will appear in your Catering Vault.
                  </div>
                  <button
                    onClick={async () => {
                      setBookingSuccessModal(null);
                      await handleOpenInvoiceForBid(winningBid);
                    }}
                    className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 border-none cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>View Quote Summary</span>
                  </button>
                </>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const gcalUrl = createGoogleCalendarUrl({
                      title: `Catering: ${bookingSuccessModal.truckName} for ${request.clientName}`,
                      description: `Confirmed Food Truck Catering by ${bookingSuccessModal.truckName} for ${formatEventType(request.eventType)} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${bookingSuccessModal.totalBidAmount}`,
                      location: request.eventAddress,
                      startDateTime: request.serviceStartTime || new Date().toISOString(),
                      endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                      truckName: bookingSuccessModal.truckName,
                      clientName: request.clientName
                    });
                    window.open(gcalUrl, '_blank', 'noopener,noreferrer');
                  }}
                  className="py-2.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs rounded-xl border border-indigo-200 dark:border-indigo-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Google Cal</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    downloadIcsFile({
                      title: `Catering: ${bookingSuccessModal.truckName} for ${request.clientName}`,
                      description: `Confirmed Food Truck Catering by ${bookingSuccessModal.truckName} for ${formatEventType(request.eventType)} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${bookingSuccessModal.totalBidAmount}`,
                      location: request.eventAddress,
                      startDateTime: request.serviceStartTime || new Date().toISOString(),
                      endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                      truckName: bookingSuccessModal.truckName,
                      clientName: request.clientName
                    });
                  }}
                  className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                  <span>Apple / .ics</span>
                </button>
              </div>

              <button
                onClick={() => setBookingSuccessModal(null)}
                className="w-full py-2.5 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 text-neutral-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-colors border-none cursor-pointer"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Real-time Bidirectional Live Chat & RFP Question Drawer */}
      {request && (
        <RfpClientLiveChatDrawer
          isOpen={isLiveChatOpen || isMessagingOpen}
          onClose={() => {
            setIsLiveChatOpen(false);
            setIsMessagingOpen(false);
          }}
          request={request}
          initialTruckId={chatTruck?.id}
          initialTruckName={chatTruck?.name}
          bids={bids}
        />
      )}

      {/* Change Order Review Modal */}
      {showChangeOrderModal && winningBid && (
        <ChangeOrderModal
          isOpen={showChangeOrderModal}
          onClose={() => {
            setShowChangeOrderModal(false);
            loadData();
          }}
          request={request}
          bid={winningBid}
          viewerRole="CLIENT"
          onSuccess={() => {
            loadData();
          }}
        />
      )}

      {/* Official Catering Invoice / Quote Modal */}
      <CateringInvoiceModal
        isOpen={!!viewInvoice}
        onClose={() => {
          setViewInvoice(null);
          setInvoiceAutoFocusPayment(false);
        }}
        invoice={viewInvoice}
        viewerRole="CLIENT"
        allowCustomize={false}
        autoFocusPayment={invoiceAutoFocusPayment}
        onInvoiceUpdated={(updatedInv) => {
          setOfficialInvoice(updatedInv);
          setViewInvoice(updatedInv);
        }}
        isQuote={!isOwnerInvoiceCreated || Boolean(viewInvoice?.id?.startsWith('quote-') || viewInvoice?.invoiceNumber?.startsWith('QUOTE-') || viewInvoice?.status === 'draft')}
      />

      {/* Interactive Print Preview Modal overlay */}
      <PrintPreviewModal
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        request={request}
        bids={bids}
        changeOrders={changeOrders}
        onDownloadPdf={handleDownloadPDFEventBrief}
      />

      {/* PRIMARY MODE: IMMUTABLE DOM PRINTING TEMPLATE (Invisible in screen mode, fully styled for physical print output) */}
      {request && (
        <div 
          id="printable-event-brief-container" 
          className="hidden print:block print:text-black print:bg-white print:p-0 print:m-0 print:border-none"
          style={{ pageBreakInside: 'avoid' }}
        >
          <div className="border-b-2 border-black pb-4 flex justify-between items-end">
            <div>
              <h1 className="text-xl font-bold uppercase tracking-tight text-black">BELLEVUE FOOD TRUCK NETWORK</h1>
              <p className="text-xs uppercase tracking-wider text-slate-600">Catering Event Brief & Dispatch Record</p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <p className="font-bold">Date: {new Date().toLocaleDateString()}</p>
              <p className="uppercase">Status: {request.status}</p>
            </div>
          </div>

          <div className="my-6 space-y-4 text-xs">
            <h2 className="text-xl font-bold text-black border-b border-black pb-1 uppercase">{formatEventType(request.eventType)}</h2>
            <p>
              Organized for: <strong className="text-black">{request.clientName}</strong> ({request.clientEmail})
            </p>

            <table className="w-full text-left border border-black my-4 border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-black">
                  <th className="p-2 font-bold uppercase text-[9px]">Attendance Headcount</th>
                  <th className="p-2 font-bold uppercase text-[9px]">Catering Pricing Format</th>
                  <th className="p-2 font-bold uppercase text-[9px] text-right">Est. Contract Value</th>
                  <th className="p-2 font-bold uppercase text-[9px] text-right">Beverages Included</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="p-2">{request.headcount} Guests</td>
                  <td className="p-2 uppercase">{(request.budgetType || 'OPEN_QUOTES').replace(/_/g, ' ')}</td>
                  <td className="p-2 text-right font-bold">
                    ${request.budgetType === 'PER_PERSON' ? ((request.budgetAmount || 0) * (request.headcount || 1)).toLocaleString() : (request.budgetAmount || 0).toLocaleString()}
                  </td>
                  <td className="p-2 text-right">{request.drinksNeeded ? 'Yes' : 'No'}</td>
                </tr>
              </tbody>
            </table>

            <div className="space-y-2">
              <h3 className="text-sm font-bold uppercase border-b border-black pb-1">Dispatch Logistics</h3>
              <p><strong>Venue Address:</strong> {request.eventAddress}</p>
              <p><strong>Service Hours:</strong> {eventDateTime.dateStr}{eventDateTime.timeStr ? ` (${eventDateTime.timeStr})` : ''}</p>
              <p><strong>Dietary Preferences:</strong> {request.dietaryPreferences?.join(', ') || 'None Specified'}</p>
            </div>

            {request.specialRequests && (
              <div className="border border-black p-4 italic my-4">
                <strong>Special Directives:</strong> {request.specialRequests}
              </div>
            )}

            {isAwarded && winningBid && (
              <div className="border-2 border-black p-4 my-4 space-y-2">
                <h3 className="text-sm font-bold uppercase">Locked Contractor Details</h3>
                <p><strong>Vendor Name:</strong> {winningBid.truckName}</p>
                <p><strong>Cuisine:</strong> {winningBid.vendorCuisine || 'Catering'}</p>
                <p><strong>Total Agreed Bid:</strong> ${(winningBid.totalBidAmount || 0).toLocaleString()}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULLSCREEN SIDE-BY-SIDE PROPOSALS COMPARISON MODAL */}
      {showCompareModal && bids.length > 1 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 rounded-2xl">
                  <Scale className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Compare Food Truck Proposals
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Side-by-side evaluation of rates, throughput, included menu items, and deposits
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close comparison modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-auto flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full border-collapse text-left text-xs min-w-[620px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 sticky top-0 z-20">
                    <th className="p-3.5 sm:p-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px] w-40 sticky left-0 bg-slate-50 dark:bg-slate-800/90 backdrop-blur-xs z-30">
                      Metric
                    </th>
                    {bids.map((bid) => {
                      const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                      return (
                        <th key={`modal-th-${bid.id}`} className={`p-3.5 sm:p-4 min-w-[200px] align-top ${isSelected ? 'bg-purple-50/70 dark:bg-purple-950/30' : ''}`}>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              {bid.vendorLogo ? (
                                <img src={bid.vendorLogo} alt={bid.truckName} className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                              ) : (
                                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-xs">
                                  {bid.truckName.charAt(0)}
                                </div>
                              )}
                              <div>
                                <h4 className="font-extrabold text-slate-900 dark:text-white text-sm leading-tight">{bid.truckName}</h4>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">{bid.vendorCuisine || 'Food Truck'}</span>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-600 text-white">
                                <Award className="w-3 h-3" /> Selected Contract
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {/* Total Bid Amount */}
                  <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                      Total Bid
                    </td>
                    {bids.map((bid) => {
                      const liveFin = getBidLiveFinancials(bid);
                      const isLowest = lowestBidAmount !== null && liveFin.liveTotalBidAmount === lowestBidAmount;
                      return (
                        <td key={`modal-tot-${bid.id}`} className="p-3.5 tabular-nums">
                          <span className="text-base font-black text-slate-900 dark:text-white block">
                            ${liveFin.liveTotalBidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          {isLowest && (
                            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded mt-0.5">
                              Lowest Price
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Per Person Rate */}
                  <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                      Per Guest Rate
                    </td>
                    {bids.map((bid) => {
                      const liveFin = getBidLiveFinancials(bid);
                      return (
                        <td key={`modal-rate-${bid.id}`} className="p-3.5 tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                          ${liveFin.livePerPersonRate.toFixed(2)} / guest
                        </td>
                      );
                    })}
                  </tr>

                  {/* Kitchen Speed */}
                  <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                      Throughput Speed
                    </td>
                    {bids.map((bid) => {
                      const speed = Number(bid.servingsPerHourRate) || 80;
                      const isFastest = highestThroughput !== null && speed === highestThroughput && speed > 0;
                      return (
                        <td key={`modal-speed-${bid.id}`} className="p-3.5">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {speed} guests / hour
                          </span>
                          {isFastest && (
                            <span className="inline-flex items-center text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded block w-fit mt-0.5">
                              Fastest Kitchen Throughput
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Deposit Required */}
                  <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-white dark:bg-slate-900 z-10">
                      Deposit Required
                    </td>
                    {bids.map((bid) => {
                      const liveFin = getBidLiveFinancials(bid);
                      const pct = bid.depositRequiredPct || 25;
                      const depositAmt = Math.round(liveFin.liveTotalBidAmount * (pct / 100));
                      return (
                        <td key={`modal-dep-${bid.id}`} className="p-3.5 tabular-nums">
                          <span className="font-bold text-slate-800 dark:text-slate-200">{pct}% upon booking</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                            (${depositAmt.toLocaleString()})
                          </span>
                        </td>
                      );
                    })}
                  </tr>

                  {/* Action Row */}
                  <tr className="bg-slate-50/60 dark:bg-slate-850/60">
                    <td className="p-3.5 font-bold text-slate-700 dark:text-slate-300 sticky left-0 bg-slate-50 dark:bg-slate-850 z-10">
                      Action
                    </td>
                    {bids.map((bid) => {
                      const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
                      return (
                        <td key={`modal-action-${bid.id}`} className="p-3.5">
                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950 px-2.5 py-1.5 rounded-xl">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Booked
                            </span>
                          ) : isAwarded ? (
                            <span className="text-xs text-slate-400">Completed</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setShowCompareModal(false);
                                setSelectedBidForBooking(bid);
                              }}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer border-none"
                            >
                              Accept & Book
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Done Comparing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERSISTENT ISOLATED PRINTING SANDBOX IFRAME */}
      <iframe 
        id="print-sandbox-iframe" 
        className="hidden" 
        style={{ display: 'none', width: 0, height: 0, border: 'none', position: 'absolute' }} 
        title="Print Sandbox"
      />
      </div>
    </div>
  );
}
