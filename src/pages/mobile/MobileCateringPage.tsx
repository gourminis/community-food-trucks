import React, { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  UtensilsCrossed,
  Users,
  DollarSign,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  PartyPopper,
  Building2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  UserCheck,
} from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, auth, db } from '../../firebase';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { MobileAppShell } from '../../components/mobile/MobileAppShell';
import { MobileDraggableBlockWrapper } from '../../components/mobile/MobileDraggableBlockWrapper';
import { bookingRequestService } from '../../services/bookingRequestService';
import { cateringService } from '../../services/cateringService';
import { adwordsTrackingService } from '../../services/adwordsTrackingService';
import { useUtmTracker } from '../../hooks/useUtmTracker';
import { MobileBlockConfig } from '../../services/mobileBuilderService';
import { sendOutboundEmail } from '../../services/messagingTriggerService';
import { UserRole } from '../../types';

const EVENT_PRESET_TYPES = [
  'Corporate Lunch & Learn',
  'Company Milestone / Happy Hour',
  'Wedding & Reception',
  'Private Birthday / Party',
  'Public Street Festival',
  'School / Sports Tournament',
];

const DIETARY_CHIPS = [
  'Vegetarian Options',
  'Vegan Options',
  'Gluten-Free Options',
  'Halal Certified',
  'Dairy-Free Options',
  'Nut-Free Prep',
];

interface MobileCateringPageProps {
  embeddedInStudio?: boolean;
}

export const MobileCateringPage: React.FC<MobileCateringPageProps> = ({
  embeddedInStudio = false,
}) => {
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { config, reorderPageBlocks } = useMobileLayout();
  const { getUtmPayload, markConverted } = useUtmTracker();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [eventTypeCategory, setEventTypeCategory] = useState<'PRIVATE_CATERING' | 'PUBLIC_EVENT'>(
    'PRIVATE_CATERING'
  );
  const [eventType, setEventType] = useState(EVENT_PRESET_TYPES[0]);
  const [serviceDate, setServiceDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000 * 7);
    return tomorrow.toISOString().split('T')[0];
  });
  const [serviceStartTime, setServiceStartTime] = useState('11:30');
  const [serviceEndTime, setServiceEndTime] = useState('14:00');
  const [headcount, setHeadcount] = useState<number>(85);
  const [headcountInput, setHeadcountInput] = useState<string>('85');
  const [budgetPerPerson, setBudgetPerPerson] = useState<number>(24);
  const [venueCity, setVenueCity] = useState('Bellevue');
  const [venueStreet, setVenueStreet] = useState('');
  const [dietary, setDietary] = useState<string[]>(['Vegetarian Options', 'Gluten-Free Options']);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{ id: string; token: string } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [emailingLink, setEmailingLink] = useState(false);
  const [emailedLink, setEmailedLink] = useState(false);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupSuccess, setSignupSuccess] = useState(false);

  const scrollToMobileTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.documentElement?.scrollTo?.({ top: 0, behavior: 'smooth' });
    document.body?.scrollTo?.({ top: 0, behavior: 'smooth' });
    const mobileCanvas = document.getElementById('mobile-app-scroll-canvas');
    if (mobileCanvas) {
      mobileCanvas.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setStep(nextStep);
    setTimeout(scrollToMobileTop, 20);
  };

  useEffect(() => {
    const typeParam = searchParams.get('type');
    const guestsParam = searchParams.get('guests');
    const budgetParam = searchParams.get('budget');
    if (typeParam === 'public') {
      setEventTypeCategory('PUBLIC_EVENT');
      setEventType('Public Street Festival');
    } else if (typeParam === 'private') {
      setEventTypeCategory('PRIVATE_CATERING');
    }
    if (guestsParam && !isNaN(Number(guestsParam))) {
      const parsedGuests = Math.max(1, Number(guestsParam));
      setHeadcount(parsedGuests);
      setHeadcountInput(String(parsedGuests));
    }
    if (budgetParam && !isNaN(Number(budgetParam))) {
      setBudgetPerPerson(Math.max(12, Number(budgetParam)));
    }
  }, [searchParams]);

  const totalBudgetEstimate = useMemo(() => headcount * budgetPerPerson, [headcount, budgetPerPerson]);
  const recommendedTrucks = useMemo(() => Math.max(1, Math.ceil(headcount / 110)), [headcount]);

  const toggleDietary = (tag: string) => {
    setDietary((prev) => (prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]));
  };

  const handleSubmitMobileRfp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!clientName.trim() || !clientEmail.includes('@') || clientPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter your name, valid email, and 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const clientToken = `tk_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const fullAddress = venueStreet.trim()
        ? `${venueStreet.trim()}, ${venueCity}, WA 98004`
        : `${venueCity}, WA 98004`;

      let finalId = '';
      let finalToken = clientToken;

      if (!currentUser) {
        const guestResp = await fetch('/api/catering/guest-rfp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _hp: '',
            clientName: clientName.trim(),
            clientEmail: clientEmail.trim(),
            clientPhone: clientPhone.trim(),
            eventAddress: fullAddress,
            venueStreet: venueStreet.trim() || `${venueCity} Event Venue`,
            venueSuite: '',
            venueCity,
            venueState: 'WA',
            venueZip: '98004',
            eventType,
            eventTitle: eventType,
            eventTypeCategory,
            serviceDate,
            serviceStartTime,
            serviceEndTime,
            headcount,
            budgetType: 'PER_PERSON',
            budgetAmount: budgetPerPerson,
            calculatedTotalBudget: totalBudgetEstimate,
            calculatedPerPersonRate: budgetPerPerson,
            drinksNeeded: true,
            dietaryPreferences: dietary,
            parkingDetails: 'Standard mobile access',
            speedOfService: headcount >= 150 ? 'accelerated' : 'standard',
            organizationName: organizationName.trim(),
            specialRequests: specialRequests.trim(),
          }),
        });
        const guestJson = await guestResp.json().catch(() => ({}));
        if (!guestResp.ok) {
          throw new Error(guestJson?.error || 'Unable to submit request. Please try again.');
        }
        finalId = guestJson.id;
        finalToken = guestJson.clientAccessToken || clientToken;
      } else {
        const bookingReq = await bookingRequestService.createRfpBookingRequest({
          eventDesignation: eventTypeCategory,
          eventType,
          targetDate: serviceDate,
          serviceStartTime,
          serviceEndTime,
          additionalTimeSlots: [],
          eventAddress: fullAddress,
          venueStreet: venueStreet.trim() || `${venueCity} Event Venue`,
          venueSuite: '',
          venueCity,
          venueState: 'WA',
          venueZip: '98004',
          headcount,
          budgetType: 'PER_PERSON',
          budgetAmount: budgetPerPerson,
          calculatedTotalBudget: totalBudgetEstimate,
          calculatedPerPersonRate: budgetPerPerson,
          dietaryPreferences: dietary,
          parkingDetails: 'Standard mobile access',
          loadInInstructions: '',
          speedOfService: headcount >= 150 ? 'accelerated' : 'standard',
          acceleratedThroughput: headcount >= 150,
          specialRequests: specialRequests.trim(),
          organizerName: clientName.trim(),
          organizerEmail: clientEmail.trim(),
          organizerPhone: clientPhone.trim(),
          organizationName: organizationName.trim(),
          clientAccessToken: clientToken,
          utmAttribution: getUtmPayload(),
        });

        const cateringReq = await cateringService.createInquiry({
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim(),
          eventAddress: fullAddress,
          venueStreet: venueStreet.trim() || `${venueCity} Event Venue`,
          venueSuite: '',
          venueCity,
          venueState: 'WA',
          venueZip: '98004',
          eventType: eventTypeCategory === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering',
          eventTypeCategory,
          eventTitle: eventType,
          target_budget: totalBudgetEstimate,
          min_trucks_required: recommendedTrucks,
          headcount,
          budgetType: 'PER_PERSON',
          budgetAmount: budgetPerPerson,
          serviceStartTime: `${serviceDate}T${serviceStartTime}`,
          serviceEndTime: `${serviceDate}T${serviceEndTime}`,
          drinksNeeded: true,
          dietaryPreferences: dietary,
          specialRequests: specialRequests.trim(),
          utmAttribution: getUtmPayload(),
        });

        finalId = cateringReq.id || bookingReq.id;
        finalToken = cateringReq.clientAccessToken || clientToken;
      }

      adwordsTrackingService.fireCateringLeadConversion(totalBudgetEstimate, finalId);
      markConverted(finalId);

      setCreatedResult({ id: finalId, token: finalToken });
      setSignupPassword('');
      setSignupError(null);
      setSignupSuccess(false);
    } catch (err: any) {
      console.error('Mobile Catering RFP error:', err);
      setErrorMsg(err?.message || 'Unable to submit request. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMobilePostSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = clientEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setSignupError('Valid email address is required.');
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError('Password must be at least 6 characters.');
      return;
    }
    setSignupLoading(true);
    setSignupError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, signupPassword);
      const user = cred.user;
      const displayName = clientName.trim() || cleanEmail.split('@')[0] || 'Catering Client';
      await updateProfile(user, { displayName }).catch(() => {});

      const assignedRole: UserRole = cleanEmail === 'gourminis@gmail.com' ? 'super_admin' : 'foodie';
      const nameParts = displayName.split(' ');
      const profileData: any = {
        uid: user.uid,
        email: cleanEmail,
        name: displayName,
        firstName: nameParts[0] || '',
        lastName: nameParts.slice(1).join(' ') || '',
        role: assignedRole,
        isAdmin: assignedRole === 'super_admin',
        assignedLocations: [],
        cateringOrderIds: createdResult?.id ? [createdResult.id] : [],
        clientAccessTokens: createdResult?.token ? [createdResult.token] : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await Promise.all([
        setDoc(doc(db, 'owners', user.uid), profileData, { merge: true }),
        setDoc(doc(db, 'foodie_users', user.uid), profileData, { merge: true }),
        sendEmailVerification(user).catch(() => {}),
        ...(createdResult?.id
          ? [
              updateDoc(doc(db, 'catering_requests', createdResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: createdResult.token,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
              updateDoc(doc(db, 'cateringRequests', createdResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: createdResult.token,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
            ]
          : []),
      ]);
      setSignupSuccess(true);
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        setSignupError('An account already exists for this email. Sign in to view your bids.');
      } else {
        setSignupError(err?.message || 'Could not create account. Please try again.');
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const pageBlocks = config.pages.catering || [];
  const cardRadius = config.globalPhysics.cardRadiusPx;
  const minTouch = config.globalPhysics.minTouchTargetPx;

  const renderBlock = (block: MobileBlockConfig) => {
    switch (block.type) {
      case 'catering_hero_badge':
        if (step > 1 && !embeddedInStudio) return null;
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-slate-900 text-white border border-slate-800 p-4 space-y-2 shadow-md"
          >
            <div className="text-[11px] font-semibold text-amber-400">
              {block.badgeText || '100% Free For Organizers · Itemized Quotes'}
            </div>
            <h1 className="text-lg font-extrabold tracking-tight leading-snug">{block.title}</h1>
            {block.subtitle && <p className="text-xs text-slate-300">{block.subtitle}</p>}
          </div>
        );

      case 'catering_category_pills':
        if (step > 1 && !embeddedInStudio) return null;
        return (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEventTypeCategory('PRIVATE_CATERING');
                setEventType('Corporate Lunch & Learn');
              }}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch + 16}px`,
              }}
              className={`p-3 text-left border transition-all flex flex-col justify-between cursor-pointer ${
                eventTypeCategory === 'PRIVATE_CATERING'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <PartyPopper className="w-4 h-4 mb-1" />
              <div>
                <div className="text-xs font-extrabold">Private / Corporate</div>
                <div className="text-[10px] opacity-80">Host-sponsored catering</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setEventTypeCategory('PUBLIC_EVENT');
                setEventType('Public Street Festival');
              }}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch + 16}px`,
              }}
              className={`p-3 text-left border transition-all flex flex-col justify-between cursor-pointer ${
                eventTypeCategory === 'PUBLIC_EVENT'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Building2 className="w-4 h-4 mb-1" />
              <div>
                <div className="text-xs font-extrabold">Public Event / Fair</div>
                <div className="text-[10px] opacity-80">Attendee-pay or minimum</div>
              </div>
            </button>
          </div>
        );

      case 'catering_interactive_wizard':
        if (createdResult) {
          return (
            <div
              style={{ borderRadius: `${cardRadius}px` }}
              className="bg-white dark:bg-slate-900 border border-emerald-500/40 p-5 text-center space-y-4 shadow-md"
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  RFP Dispatched to Fleet!
                </h2>
                <p className="text-xs text-slate-500">
                  Matching food trucks have been notified and will send itemized quotes to{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{clientEmail}</strong>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-left space-y-2">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Your Secure Client Access URL
                </div>
                <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-200 break-all select-all">
                  {`${window.location.origin}/catering/view/${createdResult.token}`}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/catering/view/${createdResult.token}`
                      );
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2500);
                    }}
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full py-2 px-3 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedToken ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedToken ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={emailingLink}
                    onClick={async () => {
                      const shareUrl = `${window.location.origin}/catering/view/${createdResult.token}`;
                      const subject = `Your Catering RFP & Bid Comparison Link (${eventType})`;
                      const plainBody = `Hi ${clientName || 'there'},\n\nYour Catering RFP is live! View and compare incoming proposals here:\n\n${shareUrl}`;
                      if (!clientEmail) {
                        window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
                        return;
                      }
                      setEmailingLink(true);
                      try {
                        await sendOutboundEmail({
                          toEmail: clientEmail.trim(),
                          subject,
                          htmlBody: `<p>Hi <strong>${clientName || 'Host'}</strong>,</p><p>Your Catering RFP is live! Open your secure link below:</p><p><a href="${shareUrl}">${shareUrl}</a></p>`,
                          textBody: plainBody,
                          eventType: 'CATERING_MAGIC_LINK_SHARE',
                        });
                        setEmailedLink(true);
                        setTimeout(() => setEmailedLink(false), 3500);
                      } catch {
                        window.location.href = `mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
                      } finally {
                        setEmailingLink(false);
                      }
                    }}
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full py-2 px-3 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {emailingLink ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : emailedLink ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>{emailingLink ? 'Sending...' : emailedLink ? 'Email Sent!' : 'Email Link'}</span>
                  </button>
                </div>
              </div>

              {!currentUser && !signupSuccess && (
                <form
                  onSubmit={handleMobilePostSignup}
                  className="p-3.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-left space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Create Free Account to Track Bids
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        Set a password for <strong>{clientEmail}</strong> to manage proposals &amp; chat with trucks.
                      </div>
                    </div>
                  </div>
                  {signupError && (
                    <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-semibold">
                      {signupError}
                    </div>
                  )}
                  <div className="relative">
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Create password (min 6 characters)"
                      style={{ minHeight: `${minTouch}px` }}
                      className="w-full px-3 pr-10 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={signupLoading}
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {signupLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                    <span>{signupLoading ? 'Creating Account...' : 'Save Request & Create Account'}</span>
                  </button>
                </form>
              )}

              {signupSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>Account created &amp; linked to your catering request!</span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Link
                  to={`/catering/view/${createdResult.token}`}
                  style={{ minHeight: `${minTouch}px` }}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  <span>Open Live Bid Tracking Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          );
        }

        return (
          <form
            onSubmit={handleSubmitMobileRfp}
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs"
          >
            {/* Header + Live Estimate */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {step === 1
                    ? 'Guests, Budget & Occasion'
                    : step === 2
                    ? 'Date, City & Dietary Needs'
                    : 'Where Should We Send Quotes?'}
                </h2>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  ${totalBudgetEstimate.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500">
                  {headcount} guests · {recommendedTrucks} {recommendedTrucks === 1 ? 'truck' : 'trucks'}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: GUESTS, BUDGET & OCCASION */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Select Event Occasion
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {EVENT_PRESET_TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setEventType(t)}
                        className={`p-2.5 rounded-xl text-left text-[11px] font-bold border transition-colors cursor-pointer ${
                          eventType === t
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Headcount Open Input + Slider */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Expected Headcount</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={headcountInput}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '');
                          setHeadcountInput(raw);
                          const parsed = parseInt(raw, 10);
                          if (!isNaN(parsed) && parsed > 0) {
                            setHeadcount(parsed);
                          }
                        }}
                        onBlur={() => {
                          const parsed = parseInt(headcountInput, 10);
                          if (isNaN(parsed) || parsed < 1) {
                            setHeadcount(1);
                            setHeadcountInput('1');
                          } else {
                            setHeadcount(parsed);
                            setHeadcountInput(String(parsed));
                          }
                        }}
                        placeholder="Enter guests"
                        className="w-20 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right font-mono tabular-nums font-extrabold text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <span className="text-[11px] font-bold text-slate-500">Guests</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={600}
                    step={5}
                    value={Math.min(600, Math.max(15, headcount))}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setHeadcount(val);
                      setHeadcountInput(String(val));
                    }}
                    className="w-full accent-indigo-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Per-Person Budget Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Target Budget Per Person</span>
                    </span>
                    <span className="font-mono tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                      ${budgetPerPerson} / guest
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={50}
                    step={1}
                    value={budgetPerPerson}
                    onChange={(e) => setBudgetPerPerson(Number(e.target.value))}
                    className="w-full accent-emerald-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  style={{ minHeight: `${minTouch}px` }}
                  className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Next: Date, Location & Dietary</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* STEP 2: DATE, CITY & DIETARY */}
            {step === 2 && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Event Date
                    </label>
                    <input
                      type="date"
                      value={serviceDate}
                      onChange={(e) => setServiceDate(e.target.value)}
                      style={{ minHeight: `${minTouch}px` }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      City / Hub
                    </label>
                    <select
                      value={venueCity}
                      onChange={(e) => setVenueCity(e.target.value)}
                      style={{ minHeight: `${minTouch}px` }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      <option value="Bellevue">Bellevue, WA</option>
                      <option value="Redmond">Redmond, WA</option>
                      <option value="Kirkland">Kirkland, WA</option>
                      <option value="Seattle">Seattle, WA</option>
                      <option value="Renton">Renton / Kent, WA</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Venue Address or Office Campus (Optional)
                  </label>
                  <input
                    type="text"
                    value={venueStreet}
                    onChange={(e) => setVenueStreet(e.target.value)}
                    placeholder="e.g. 10400 NE 4th St or Meydenbauer Park"
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                    Dietary Accommodations Needed
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DIETARY_CHIPS.map((tag) => {
                      const active = dietary.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleDietary(tag)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {tag.replace(' Options', '')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    style={{ minHeight: `${minTouch}px` }}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    style={{ minHeight: `${minTouch}px` }}
                    className="py-2.5 px-3 rounded-xl bg-indigo-600 text-white font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>Next Step</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: CONTACT & INSTANT DISPATCH */}
            {step === 3 && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Alex Morgan"
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Work or Personal Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="alex@company.com"
                      style={{ minHeight: `${minTouch}px` }}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Mobile Number (for SMS Quote Alerts) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="(425) 555-0199"
                      style={{ minHeight: `${minTouch}px` }}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Company / Organization (Optional)
                  </label>
                  <input
                    type="text"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="e.g. Bellevue Tech Summit"
                    style={{ minHeight: `${minTouch}px` }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    style={{ minHeight: `${minTouch}px` }}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ minHeight: `${minTouch}px` }}
                    className="col-span-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Dispatching...</span>
                      </>
                    ) : (
                      <>
                        <UtensilsCrossed className="w-4 h-4" />
                        <span>{block.ctaLabel || 'Dispatch Quote to Fleet'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Full-Width Bottom Progress Bar */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>Completion Progress</span>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {Math.round((step / 3) * 100)}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-emerald-500 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${Math.round((step / 3) * 100)}%` }}
                />
              </div>
            </div>
          </form>
        );

      case 'catering_guarantee_cards':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-slate-900 text-slate-200 border border-slate-800 p-4 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{block.title}</span>
            </div>
            <div className="space-y-1.5 text-[11px] text-slate-400">
              <div>• Itemized per-person & total packages with WA DOR destination tax pre-calculated</div>
              <div>• Pre-verified $2M commercial general liability COI certificates on file</div>
              <div>• High-throughput speed-of-service guarantee (80–110 guests served per hour per truck)</div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <MobileAppShell
      pageTitle="Mobile Catering Quotes"
      showBackButton
      embeddedInStudio={embeddedInStudio}
    >
      {pageBlocks.map((block, idx) => (
        <MobileDraggableBlockWrapper
          key={block.id}
          pageKey="catering"
          block={block}
          index={idx}
          totalBlocks={pageBlocks.length}
          interactiveStudioMode={embeddedInStudio}
          onDragStartIndex={(i) => setDragFromIdx(i)}
          onDragEnterIndex={(targetIdx) => {
            if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
              reorderPageBlocks('catering', dragFromIdx, targetIdx);
              setDragFromIdx(targetIdx);
            }
          }}
          onDragEndBlock={() => setDragFromIdx(null)}
        >
          {renderBlock(block)}
        </MobileDraggableBlockWrapper>
      ))}
    </MobileAppShell>
  );
};
