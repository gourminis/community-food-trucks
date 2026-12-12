import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider 
} from 'firebase/auth';
import { 
  runTransaction, 
  doc, 
  setDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth, useAuth } from '../../firebase';
import { NotificationBell } from '../notifications/NotificationBell';
import { 
  CheckCircle2, Clock, MapPin, Users, DollarSign, Utensils, 
  ShieldCheck, Star, Sparkles, Award, AlertCircle, ArrowLeft, 
  Phone, Mail, Calendar, Info, RefreshCw, FileText, Check, 
  Printer, Coffee, HeartHandshake, Zap, ChevronRight, HelpCircle,
  MessageSquare, Download, History, Edit3, Lock, ShieldAlert,
  UserCheck, AlertTriangle
} from 'lucide-react';
import { CateringRequest, CateringBid, CateringChangeOrder, CateringInvoice } from '../../types';
import { createGoogleCalendarUrl, downloadIcsFile } from '../../utils/calendarSync';
import { cateringService, isBidAcceptedOrAwarded } from '../../services/cateringService';
import { RfpClientLiveChatDrawer } from './RfpClientLiveChatDrawer';

export interface OrderPortalProps {
  token: string;
  request: CateringRequest;
  bids: CateringBid[];
  changeOrders: CateringChangeOrder[];
  onRefresh: () => Promise<void>;
  isAwarded: boolean;
  winningBid: CateringBid | null;
  isMessagingOpen: boolean;
  setIsMessagingOpen: (open: boolean) => void;
  showChangeOrderModal: boolean;
  setShowChangeOrderModal: (open: boolean) => void;
  viewInvoice: CateringInvoice | null;
  setViewInvoice: (inv: CateringInvoice | null) => void;
  loadingInvoice: boolean;
  handleOpenInvoiceForBid: (targetBid?: CateringBid | null) => Promise<void>;
  setSelectedBidForBooking: (bid: CateringBid | null) => void;
}

export function OrderPortal({
  token,
  request,
  bids,
  changeOrders,
  onRefresh,
  isAwarded,
  winningBid,
  isMessagingOpen,
  setIsMessagingOpen,
  showChangeOrderModal,
  setShowChangeOrderModal,
  viewInvoice,
  setViewInvoice,
  loadingInvoice,
  handleOpenInvoiceForBid,
  setSelectedBidForBooking,
}: OrderPortalProps) {
  const { currentUser } = useAuth();

  // Onboarding registration state
  const [onboardingEmail, setOnboardingEmail] = useState('');
  const [onboardingPassword, setOnboardingPassword] = useState('');
  const [onboardingName, setOnboardingName] = useState('');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [onboardingSuccess, setOnboardingSuccess] = useState(false);
  const [onboardingLoading, setOnboardingLoading] = useState(false);

  // Cancellation state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReasonPreset, setCancelReasonPreset] = useState<string>('Event rescheduled or venue conflict');
  const [cancelReasonCustom, setCancelReasonCustom] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [alertNotice, setAlertNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [cancellingBidId, setCancellingBidId] = useState<string | null>(null);

  const isOwnerInvoiceCreated = Boolean(
    (request as any)?.invoiceCreatedByOwner ||
    (request as any)?.ownerVerifiedEvent ||
    (winningBid as any)?.invoiceCreatedByOwner ||
    (viewInvoice &&
      ((viewInvoice as any).invoiceCreatedByOwner ||
        viewInvoice.isSentToSquare ||
        viewInvoice.erpSync?.square?.externalInvoiceId))
  );

  const handleCancelBid = async (bid: CateringBid) => {
    if (!request?.id || cancellingBidId) return;
    setCancellingBidId(bid.id);
    try {
      await cateringService.cancelEventBidForTruck(request.id, bid.truckId, bid.id);
      setAlertNotice({
        type: 'success',
        message: `Cancelled event bid from ${bid.truckName} and removed it from their RFP pipeline.`,
      });
      await onRefresh();
    } catch (err: any) {
      setAlertNotice({
        type: 'error',
        message: err?.message || 'Unable to cancel event bid.',
      });
    } finally {
      setCancellingBidId(null);
    }
  };

  const printSummary = () => {
    window.print();
  };

  const handleOpenCancellationModal = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowCancelModal(true);
  };

  const handleSubmitCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEventId = request?.id;
    const finalReason = cancelReasonCustom.trim() || cancelReasonPreset;
    const userIdentifier = auth.currentUser?.email || request?.clientEmail || request?.clientName || 'Event Host';

    if (!targetEventId) {
      setAlertNotice({ type: 'error', message: "Cancellation Failed: Active order session could not be verified." });
      return;
    }

    setIsSubmitting(true);
    setErrorBanner(null);

    try {
      const result = await cateringService.requestEventCancellation(
        targetEventId,
        finalReason,
        userIdentifier,
        request?.clientAccessToken
      );

      setShowCancelModal(false);
      setAlertNotice({ 
        type: 'success', 
        message: "Cancellation request submitted successfully. Real-time alert dispatched to food truck owners' Notification Center and email dispatch log." 
      });
      await onRefresh();
    } catch (error: any) {
      console.error("Cancellation Request Error:", error);
      setErrorBanner(error?.message || "An unexpected database synchronization error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignup = async () => {
    setOnboardingLoading(true);
    setOnboardingError(null);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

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

      setOnboardingSuccess(true);
      setAlertNotice({ type: 'success', message: "Successfully created and linked your Bellevue Foodie Account!" });
      await onRefresh();
    } catch (err: any) {
      console.error("Google Onboarding failed:", err);
      setOnboardingError(err.message || "OAuth Authentication failed. Please try again.");
    } finally {
      setOnboardingLoading(false);
    }
  };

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
        cateringOrderIds: [request.id], // Preserves and links active catering order history record pointer
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      setOnboardingSuccess(true);
      setAlertNotice({ type: 'success', message: "Account created and linked successfully! Welcome to your Private Event Vault." });
      await onRefresh();
    } catch (err: any) {
      console.error("Email Onboarding failed:", err);
      setOnboardingError(err.message || "Account compilation failed. Email may already be in use.");
    } finally {
      setOnboardingLoading(false);
    }
  };

  const getNormalizedInquiryStatus = (rawStatus?: string): 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled' | 'Cancellation Pending' => {
    if (!rawStatus) return 'Pending';
    const s = rawStatus.toUpperCase();
    if (s === 'CANCELLATION_PENDING') {
      return 'Cancellation Pending';
    }
    if (s === 'COMPLETED' || s === 'CLOSED') {
      return 'Completed';
    }
    if (s === 'AWARDED' || s === 'SELECTED' || s === 'CONFIRMED' || s === 'BOOKED') {
      return 'Confirmed';
    }
    if (s === 'CANCELLED' || s === 'CANCELLED_WITH_FEE') {
      return 'Cancelled';
    }
    return 'Pending';
  };

  const normalizedStatus = getNormalizedInquiryStatus(request.status);

  return (
    <div className="space-y-8 pb-16 print:p-0 print:space-y-4 relative">
      {alertNotice && (
        <div className={`p-4 mb-4 text-sm rounded-lg border transition-all ${
          alertNotice.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-800 text-emerald-200' 
            : 'bg-rose-950/40 border-rose-800 text-rose-200'
        }`}>
          <div className="flex justify-between items-center">
            <span>{alertNotice.message}</span>
            <button type="button" onClick={() => setAlertNotice(null)} className="font-bold ml-2 hover:opacity-70">✕</button>
          </div>
        </div>
      )}

      {/* 1. PRINTING FIX CSS LAYER */}
      <style>{`
        @media print {
          body, html {
            background: #ffffff !important;
            color: #0c0a09 !important;
            font-size: 11px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          nav, footer, .print\\:hidden, button, .onboarding-card, .cancellation-action-wrapper, .no-print, [role="button"] {
            display: none !important;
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
            <p>Access Token: {token.substring(0, 12)}...</p>
          </div>
        </div>
      </div>

      {/* Top Breadcrumb & Status Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <Link
          to="/catering"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Catering Intake</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <NotificationBell recipientId={request.id} role="client" />
          <button
            onClick={() => setIsMessagingOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Ask Trucks a Question</span>
          </button>

          {bids.length > 0 && (
            <button
              onClick={() => handleOpenInvoiceForBid(winningBid)}
              disabled={loadingInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-neutral-950 rounded-xl text-xs font-black transition-colors shadow-xs cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{loadingInvoice ? 'Loading...' : isAwarded && isOwnerInvoiceCreated ? 'Print Official Invoice & Receipt' : 'Quote Summary'}</span>
            </button>
          )}

          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Proposals</span>
          </button>

          <button
            onClick={printSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-indigo-600" />
            <span>Print Event Brief</span>
          </button>
        </div>
      </div>

      {/* Main Event Overview Card */}
      <header id="printable-event-brief" className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs relative overflow-hidden print:border-slate-300 print:p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                Client Event Vault
              </span>

              {/* Primary Normalized Status Indicator Badge */}
              <span className={`text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full flex items-center gap-1.5 border shadow-2xs ${
                normalizedStatus === 'Confirmed'
                  ? 'bg-purple-100 text-purple-900 border-purple-300'
                  : normalizedStatus === 'Completed'
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : normalizedStatus === 'Cancelled'
                  ? 'bg-rose-100 text-rose-900 border-rose-300'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}>
                {normalizedStatus === 'Confirmed' && <Award className="h-3.5 w-3.5 text-purple-700" />}
                {normalizedStatus === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
                {normalizedStatus === 'Cancelled' && <AlertTriangle className="h-3.5 w-3.5 text-rose-700" />}
                {normalizedStatus === 'Pending' && <Clock className="h-3.5 w-3.5 text-amber-700" />}
                <span>Status: {normalizedStatus.toUpperCase()}</span>
              </span>

              {request.status === 'BIDDING_OPEN' && (
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-indigo-600" />
                  <span>{bids.length} Bids Received</span>
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              {request.eventType}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Organized by <strong className="text-slate-800">{request.clientName}</strong> ({request.clientEmail})
            </p>
          </div>

          {/* Budget metric box */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between lg:justify-end gap-6">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Target Budget</span>
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                ${request.budgetType === 'PER_PERSON' ? ((request.budgetAmount || 0) * (request.headcount || 1)).toLocaleString() : (request.budgetAmount || 0).toLocaleString()}
              </div>
              <span className="text-xs text-indigo-600 font-medium">
                {request.budgetType === 'PER_PERSON' ? `$${request.budgetAmount || 0}/guest target` : 'Flat total cap'}
              </span>
            </div>

            <div className="w-px h-10 bg-slate-200"></div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Guest Count</span>
              <div className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-1.5">
                <Users className="h-5 w-5 text-indigo-600" />
                <span>{request.headcount}</span>
              </div>
              <span className="text-xs text-slate-500 font-medium">Attendees</span>
            </div>
          </div>
        </div>

        {/* Detailed Logistics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-slate-100 text-xs text-slate-600">
          <div className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-800 block">Venue Location</span>
              <span>{request.eventAddress}</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-800 block">Service Schedule</span>
              <span>
                {request.serviceStartTime.replace('T', ' at ')} - {request.serviceEndTime.split('T')[1] || request.serviceEndTime}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Utensils className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-800 block">Dietary & Beverages</span>
              <span>
                {request.dietaryPreferences && request.dietaryPreferences.length > 0 ? request.dietaryPreferences.join(', ') : 'Standard Menu'}
                {request.drinksNeeded ? ' • Drinks Included' : ''}
              </span>
            </div>
          </div>
        </div>

        {request.specialRequests && (
          <div className="mt-4 p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-amber-900 flex items-start gap-2">
            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Special Instructions:</strong> {request.specialRequests}
            </div>
          </div>
        )}

        {/* Explicit Inquiry Status Lifecycle Pipeline */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 mt-6 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200/80">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Inquiry Status:</span>
              <span className={`text-xs font-black px-3 py-1 rounded-full uppercase tracking-wide flex items-center gap-1.5 shadow-2xs ${
                normalizedStatus === 'Confirmed'
                  ? 'bg-purple-600 text-white'
                  : normalizedStatus === 'Completed'
                  ? 'bg-emerald-600 text-white'
                  : normalizedStatus === 'Cancelled'
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}>
                {normalizedStatus === 'Confirmed' && <Award className="h-3.5 w-3.5" />}
                {normalizedStatus === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5" />}
                {normalizedStatus === 'Cancelled' && <ShieldAlert className="h-3.5 w-3.5" />}
                {normalizedStatus === 'Pending' && <Clock className="h-3.5 w-3.5" />}
                <span>{normalizedStatus}</span>
              </span>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">
              Firestore DB Status: <code className="bg-slate-200 px-1.5 py-0.5 rounded text-slate-800 font-bold">{request.status}</code>
            </span>
          </div>

          {/* 3-Stage Visual Pipeline */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Stage 1: Pending */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              normalizedStatus === 'Pending'
                ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400/20 shadow-xs'
                : 'bg-white border-slate-200 opacity-80'
            }`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                    normalizedStatus === 'Pending' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-white'
                  }`}>
                    {normalizedStatus !== 'Pending' ? '✓' : '1'}
                  </div>
                  <span>1. Pending</span>
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  normalizedStatus === 'Pending' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {normalizedStatus === 'Pending' ? 'Current State' : 'Completed'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                Inquiry submitted & dispatched. Food trucks reviewing specs to send custom quotes.
              </p>
            </div>

            {/* Stage 2: Confirmed */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              normalizedStatus === 'Confirmed'
                ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-400/20 shadow-xs'
                : normalizedStatus === 'Completed'
                ? 'bg-white border-slate-200 opacity-80'
                : 'bg-white border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                    normalizedStatus === 'Confirmed'
                      ? 'bg-purple-600 text-white'
                      : normalizedStatus === 'Completed'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}>
                    {normalizedStatus === 'Completed' ? '✓' : '2'}
                  </div>
                  <span>2. Confirmed</span>
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  normalizedStatus === 'Confirmed'
                    ? 'bg-purple-100 text-purple-800'
                    : normalizedStatus === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-500'
                }`}>
                  {normalizedStatus === 'Confirmed' ? 'Current State' : normalizedStatus === 'Completed' ? 'Completed' : 'Next Step'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                Food truck bid selected & awarded. Logistics, location, headcount & schedule locked.
              </p>
            </div>

            {/* Stage 3: Completed */}
            <div className={`p-3.5 rounded-xl border transition-all ${
              normalizedStatus === 'Completed'
                ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400/20 shadow-xs'
                : 'bg-white border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                    normalizedStatus === 'Completed' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}>
                    3
                  </div>
                  <span>3. Completed</span>
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  normalizedStatus === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                }`}>
                  {normalizedStatus === 'Completed' ? 'Current State' : 'Final Step'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                On-site event catering completed successfully. Final billing & feedback recorded.
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* 2. MULTI-TRUCK CANCELLATION WARNING ELEMENT (ONLY VISIBLE AFTER EVENT BID IS AWARDED) */}
      {isAwarded && request.status !== 'CANCELLED' && request.status !== 'cancelled' && request.status !== 'cancelled_with_fee' && request.status !== 'cancellation_pending' && (
        <section className="cancellation-action-wrapper bg-rose-50 border border-rose-200 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-600 mt-0.5 shrink-0" />
            <div>
              <h4 className="text-sm font-bold text-rose-900">Need to Cancel or Postpone Your Booking?</h4>
              <p className="text-xs text-rose-700 mt-0.5">
                Submitting a formal cancellation notifies all matched food trucks to unlock your slot and review fee policies.
                {errorBanner && (
                  <div className="mt-3 p-2 bg-rose-100 text-rose-800 text-[11px] rounded-lg border border-rose-200 font-semibold">
                    {errorBanner}
                  </div>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenCancellationModal}
            disabled={isSubmitting}
            className="w-full sm:w-auto shrink-0 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
          >
            {isSubmitting ? 'Processing request...' : 'Request Event Cancellation'}
          </button>
        </section>
      )}

      {/* Cancellation Pending Notification Screen */}
      {request.status === 'cancellation_pending' && (
        <section className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-6 text-xs text-amber-950 space-y-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-200/80 rounded-xl text-amber-900">
              <Clock className="h-5 w-5 animate-spin" />
            </div>
            <div>
              <h4 className="font-black text-sm uppercase tracking-tight text-amber-950">
                Cancellation Request Submitted & Pending Operator Review
              </h4>
              <p className="text-amber-800 text-xs mt-0.5">
                Dispatched to food truck operators' Notification Center & Email Dispatch.
              </p>
            </div>
          </div>

          <div className="bg-white/80 p-3.5 rounded-2xl border border-amber-200 text-amber-900 space-y-1">
            <p><strong>Reason provided:</strong> "{request.cancellationReason || 'Event conflict / client request'}"</p>
            {request.cancellationRequestedAt && (
              <p className="text-[11px] text-amber-700">
                Requested on: {new Date(request.cancellationRequestedAt).toLocaleString()}
              </p>
            )}
          </div>
          <p className="text-amber-800 leading-relaxed">
            The food truck owners are reviewing your request to determine full fee waiver or applicable deposit retention policies. You will be updated here as soon as confirmation syncs from the owner dashboard.
          </p>
        </section>
      )}

      {/* 3. HYBRID ONBOARDING ACCOUNT FLOW CTA CARD */}
      {!currentUser && !onboardingSuccess && (
        <section className="onboarding-card bg-gradient-to-br from-indigo-50 to-slate-50 border border-indigo-200/80 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6 print:hidden">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-indigo-100 text-indigo-700 rounded-2xl shrink-0">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900">Secure This Event Proposal to Your Profile</h3>
              <p className="text-xs text-slate-500 mt-1">
                Save your event brief, log future vendor requests, track real-time proposals, and chat securely. Create a free foodie account in seconds.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            {/* Standard Email Signup Form */}
            <form onSubmit={handleEmailSignup} className="space-y-4">
              <span className="text-xs font-black uppercase text-indigo-900 block tracking-wider">
                Create Account with Email
              </span>

              {onboardingError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-[11px] rounded-xl flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
                  <span>{onboardingError}</span>
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter your name"
                    value={onboardingName}
                    onChange={(e) => setOnboardingName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    placeholder="Enter email address"
                    value={onboardingEmail}
                    onChange={(e) => setOnboardingEmail(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="Minimum 6 characters"
                    value={onboardingPassword}
                    onChange={(e) => setOnboardingPassword(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={onboardingLoading}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {onboardingLoading ? 'Registering...' : 'Register & Link Order'}
              </button>
            </form>

            {/* Social Google Signup Interface */}
            <div className="space-y-4 md:border-l md:border-slate-200 md:pl-8 flex flex-col justify-center h-full">
              <span className="text-xs font-black uppercase text-indigo-900 block tracking-wider">
                Or Continue Instantly
              </span>
              <p className="text-xs text-slate-500 leading-relaxed">
                Connect via your verified Google credentials. Your active event brief token history pointer will automatically merge with your new user record!
              </p>

              <button
                type="button"
                onClick={handleGoogleSignup}
                disabled={onboardingLoading}
                className="w-full py-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl shadow-2xs text-xs font-bold text-slate-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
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

      {/* Onboarding Success Banner */}
      {currentUser && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-4 text-xs text-emerald-900 flex items-center gap-2.5 print:hidden">
          <UserCheck className="h-5 w-5 text-emerald-600 shrink-0" />
          <div>
            Logged in securely as <span className="font-extrabold">{currentUser.email}</span>. Your active catering history pointer is preserved and synchronized.
          </div>
        </div>
      )}

      {/* Confirmed Winning Vendor Banner if Booked */}
      {isAwarded && winningBid && (
        <section className="booked-vendor-card bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg border border-purple-800">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Confirmed & Locked In</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {winningBid.truckName} is Selected for Your Event!
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                The food truck has been notified and locked into your date. Total contract amount: <strong>${(winningBid.totalBidAmount || 0).toLocaleString()}</strong> ({winningBid.perPersonRate ? `$${winningBid.perPersonRate}/person` : ''}).
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2 print:hidden">
                {isOwnerInvoiceCreated ? (
                  <button
                    onClick={() => handleOpenInvoiceForBid(winningBid)}
                    disabled={loadingInvoice}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 rounded-xl text-xs font-black transition-all shadow-md active:scale-95 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" />
                    <span>{loadingInvoice ? 'Generating...' : 'Print Official Invoice & Receipt'}</span>
                  </button>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/20 text-amber-200 border border-amber-400/40 rounded-xl text-xs font-bold">
                      <Clock className="h-4 w-4 text-amber-300 shrink-0" />
                      <span>Awaiting Food Truck Owner Verification & Official Invoice</span>
                    </span>
                    <button
                      onClick={() => handleOpenInvoiceForBid(winningBid)}
                      disabled={loadingInvoice}
                      className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all border border-white/20 active:scale-95 cursor-pointer"
                    >
                      <FileText className="h-4 w-4" />
                      <span>{loadingInvoice ? 'Loading...' : 'View Quote Summary'}</span>
                    </button>
                  </>
                )}
                <button
                  onClick={printSummary}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all border border-white/20 active:scale-95 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Full Event Brief</span>
                </button>
                <button
                  onClick={() => {
                    const gcalUrl = createGoogleCalendarUrl({
                      title: `Catering: ${winningBid.truckName} for ${request.clientName}`,
                      description: `Confirmed Food Truck Catering by ${winningBid.truckName} for ${request.eventType} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${winningBid.totalBidAmount}`,
                      location: request.eventAddress,
                      startDateTime: request.serviceStartTime || new Date().toISOString(),
                      endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                      truckName: winningBid.truckName,
                      clientName: request.clientName
                    });
                    window.open(gcalUrl, '_blank', 'noopener,noreferrer');
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-indigo-600/60 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold transition-all border border-indigo-400/40 active:scale-95 shadow-2xs cursor-pointer"
                  title="Add this catering event directly to your Google Calendar"
                >
                  <Calendar className="h-4 w-4 text-indigo-200" />
                  <span>Add to Google Calendar</span>
                </button>
                <button
                  onClick={() => {
                    downloadIcsFile({
                      title: `Catering: ${winningBid.truckName} for ${request.clientName}`,
                      description: `Confirmed Food Truck Catering by ${winningBid.truckName} for ${request.eventType} (${request.headcount} guests).\nLocation: ${request.eventAddress}\nTotal Contract: $${winningBid.totalBidAmount}`,
                      location: request.eventAddress,
                      startDateTime: request.serviceStartTime || new Date().toISOString(),
                      endDateTime: request.serviceEndTime || new Date(Date.now() + 3 * 3600000).toISOString(),
                      truckName: winningBid.truckName,
                      clientName: request.clientName
                    });
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800/80 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all border border-slate-600/40 active:scale-95 shadow-2xs cursor-pointer"
                  title="Download .ics event file for Apple Calendar or Microsoft Outlook"
                >
                  <Download className="h-4 w-4 text-slate-300" />
                  <span>Download .ics Calendar</span>
                </button>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/15 p-4 rounded-2xl text-xs space-y-2 shrink-0">
              <span className="text-slate-300 block font-semibold">Vendor Day-of Dispatch</span>
              <div className="flex items-center gap-2 text-white font-bold">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Bellevue Verified Contractor</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Arrival guaranteed 45 mins prior to service.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Contract Change Orders / Amendments Section */}
      {isAwarded && winningBid && changeOrders.length > 0 && (
        <section className="bg-white border-2 border-purple-200 rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-purple-100 text-purple-700 rounded-2xl shrink-0">
                <History className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">Contract Change Orders & Modifications</h3>
                  {changeOrders.some(co => co.status === 'PENDING_CLIENT_APPROVAL') && (
                    <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-xs font-bold animate-pulse">
                      Pending Your Approval
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Formal amendments proposed for menu, headcount, or schedule adjustments.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowChangeOrderModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Review Change Orders ({changeOrders.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {changeOrders.map(co => (
              <div key={co.id} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <span>CO #{co.changeOrderNumber}: {co.explanationNotes || co.reasonCode}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    Impact: {(co.deltaAmount || 0) >= 0 ? `+$${(co.deltaAmount || 0).toLocaleString()}` : `-$${Math.abs(co.deltaAmount || 0).toLocaleString()}`} (New Total: ${(co.adjustedContractTotal || 0).toLocaleString()})
                  </span>
                </div>

                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                  co.status === 'CLIENT_APPROVED' 
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                    : co.status === 'CLIENT_REJECTED'
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}>
                  {co.status === 'CLIENT_APPROVED' ? 'Approved & Applied' : co.status === 'CLIENT_REJECTED' ? 'Declined' : 'Pending Review'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section Title: Proposals Comparison Box */}
      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <span>Catering Quote Comparison Box</span>
            <span className="text-xs px-2.5 py-0.5 bg-slate-200 text-slate-700 rounded-full font-bold">
              {bids.length} {bids.length === 1 ? 'Quote' : 'Quotes'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Review custom line items, per-guest rates, and kitchen throughput capacity. Click "Accept & Book" to confirm a food truck.
          </p>
        </div>

        {bids.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-4 shadow-xs">
            <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
              <Clock className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Waiting for Food Truck Proposals</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Your inquiry is currently in the dispatch queue. Food trucks are preparing custom line-item quotes based on your headcount and budget. Quotes usually arrive within 1-4 hours.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {bids.map((bid) => {
              const isSelected = isBidAcceptedOrAwarded(bid.status) || request.awardedBidId === bid.id;
              const isRejected = isAwarded && !isSelected;

              return (
                <div
                   key={bid.id}
                  className={`bg-white rounded-3xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                    isSelected
                      ? 'border-2 border-purple-500 shadow-lg ring-4 ring-purple-100'
                      : isRejected
                      ? 'border-slate-200 opacity-60 bg-slate-50/80 print:hidden'
                      : 'border-slate-200/90 shadow-sm hover:border-indigo-300 hover:shadow-md'
                  }`}
                >
                  {/* Selected Ribbon */}
                  {isSelected && (
                    <div className="bg-purple-600 text-white text-[11px] font-bold uppercase tracking-wider py-1.5 px-4 text-center flex items-center justify-center gap-1.5">
                      <Award className="h-3.5 w-3.5" />
                      <span>Winning Contract Selected</span>
                    </div>
                  )}

                  <div className="p-6 sm:p-7 space-y-6">
                    {/* Header: Truck Info & Total Bid */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        {bid.vendorLogo ? (
                          <img
                            src={bid.vendorLogo}
                            alt={bid.truckName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shadow-2xs"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-lg shadow-2xs">
                            {bid.truckName.charAt(0)}
                          </div>
                        )}

                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-lg font-bold text-slate-900">{bid.truckName}</h3>
                            {bid.vendorRating && (
                              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {bid.vendorRating}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-medium">
                            {bid.vendorCuisine || 'Bellevue Certified Food Truck'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Total Bid</span>
                        <div className="text-2xl font-black text-slate-900">
                          ${(bid.totalBidAmount || 0).toLocaleString()}
                        </div>
                        {bid.perPersonRate && (
                          <span className="text-xs font-semibold text-indigo-600 block">
                            ${bid.perPersonRate} / guest
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Operational Highlights Badges */}
                    <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-xs">
                      <div className="flex items-center gap-2 text-slate-700">
                        <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                        <div>
                          <span className="font-bold block">Speed Guarantee</span>
                          <span className="text-slate-500">{bid.servingsPerHourRate || 80} guests / hour</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-slate-700">
                        <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                        <div>
                          <span className="font-bold block">Deposit Required</span>
                          <span className="text-slate-500">{bid.depositRequiredPct || 25}% upon booking</span>
                        </div>
                      </div>
                    </div>

                    {/* Proposal Pitch Notes */}
                    {bid.proposalNotes && (
                      <div className="text-xs text-slate-600 bg-indigo-50/50 p-3.5 rounded-2xl border border-indigo-100/80 leading-relaxed">
                        <strong className="text-indigo-900 block font-semibold mb-1">Chef's Proposal Notes:</strong>
                        "{bid.proposalNotes}"
                      </div>
                    )}

                    {/* Line Items Breakdown Table */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                        Included Menu & Services ({bid.lineItems.length} Items)
                      </span>

                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-slate-50/40">
                        {bid.lineItems.map((item, idx) => (
                          <div key={idx} className="p-3 text-xs flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800">{item.title}</span>
                                {item.category && (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-600 uppercase font-semibold">
                                    {item.category}
                                  </span>
                                )}
                              </div>
                              {item.description && (
                                <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>
                              )}
                            </div>
                            <span className="font-bold text-slate-800 shrink-0">${item.price}/guest</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="p-4 sm:p-6 bg-slate-50/90 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
                    <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleOpenInvoiceForBid(bid)}
                        disabled={loadingInvoice}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5 text-amber-500" />
                        <span>{isSelected && isOwnerInvoiceCreated ? 'Print Official Invoice & Receipt' : 'Quote Summary'}</span>
                      </button>

                      {!isAwarded && (
                        <button
                          type="button"
                          onClick={() => handleCancelBid(bid)}
                          disabled={cancellingBidId === bid.id}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer disabled:opacity-50"
                          title="Cancel this event bid and remove it from the food truck owner's RFP pipeline"
                        >
                          <span>{cancellingBidId === bid.id ? 'Cancelling...' : 'Cancel Event Bid'}</span>
                        </button>
                      )}
                    </div>

                    {isSelected ? (
                      <div className="w-full sm:flex-1 py-2.5 px-4 bg-purple-100 text-purple-800 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-purple-200">
                        <CheckCircle2 className="h-4 w-4 text-purple-700" />
                        <span>Booked For Your Event</span>
                      </div>
                    ) : isAwarded ? (
                      <div className="w-full sm:flex-1 py-2.5 px-4 text-slate-400 font-medium text-xs text-center">
                        Another vendor selected
                      </div>
                    ) : (
                      <button
                        onClick={() => setSelectedBidForBooking(bid)}
                        className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-colors group cursor-pointer"
                      >
                        <span>Accept & Book Truck</span>
                        <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Event Cancellation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-100 text-rose-700 rounded-2xl shrink-0">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight">
                    Request Event Cancellation
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Notify food truck operators and submit grounds for review.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitCancellation} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Primary Cancellation Reason
                </label>
                <select
                  value={cancelReasonPreset}
                  onChange={(e) => setCancelReasonPreset(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  <option value="Event rescheduled or venue conflict">Event rescheduled or venue conflict</option>
                  <option value="Severe weather / outdoor condition hazard">Severe weather / outdoor condition hazard</option>
                  <option value="Headcount reduction / event downsized">Headcount reduction / event downsized</option>
                  <option value="Budget reallocation / sponsor change">Budget reallocation / sponsor change</option>
                  <option value="Client emergency / unforeseen circumstance">Client emergency / unforeseen circumstance</option>
                  <option value="Other">Other / custom explanation</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Additional Notes or Explanation (Optional)
                </label>
                <textarea
                  rows={3}
                  value={cancelReasonCustom}
                  onChange={(e) => setCancelReasonCustom(e.target.value)}
                  placeholder="Provide context for the food truck team (e.g. proposed reschedule dates, details on emergency)..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-rose-500 focus:outline-none placeholder:text-slate-400"
                />
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                  <span>How This Works:</span>
                </p>
                <p>
                  Submitting this request sends an instant alert to the food truck operator's Notification Center and email dispatch. The operator will review your request and confirm either a full waiver or applicable penalty fee per contract terms.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors"
                >
                  Keep Booking
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl transition-all shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? 'Submitting...' : 'Confirm Cancellation Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unified Real-time Bidirectional Live Chat & RFP Question Drawer */}
      <RfpClientLiveChatDrawer
        isOpen={isMessagingOpen}
        onClose={() => setIsMessagingOpen(false)}
        request={request}
        initialTruckId={winningBid?.truckId}
        initialTruckName={winningBid?.truckName}
        bids={bids}
      />
    </div>
  );
}
