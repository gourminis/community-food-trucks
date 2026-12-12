import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  DollarSign,
  ShieldCheck,
  Sparkles,
  Lock,
  CheckCircle2,
  AlertCircle,
  Utensils,
  ArrowRight,
  ArrowLeft,
  Mail,
  Phone,
  User,
  Building,
  HeartHandshake,
  Eye,
  EyeOff,
  UserCheck,
  Loader2
} from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, auth, db } from '../../firebase';
import { useTruck } from '../../hooks/useFirestore';
import { cateringService } from '../../services/cateringService';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';
import { CateringMenuPackage, UserRole } from '../../types';

interface ExclusiveTruckQrCateringFormProps {
  truckId: string;
}

const EVENT_TYPE_OPTIONS = [
  'Corporate Lunch / Meeting',
  'Company Milestone / Celebration',
  'Private Birthday / Anniversary',
  'Wedding & Reception',
  'Neighborhood Block Party',
  'School / Sports Tournament',
  'Festival / Public Event',
  'Other Custom Event'
];

export function ExclusiveTruckQrCateringForm({ truckId }: ExclusiveTruckQrCateringFormProps) {
  const [searchParams] = useSearchParams();
  const { currentUser, userProfile } = useAuth();
  const { data: truck, loading: truckLoading } = useTruck(truckId);

  const posterId = searchParams.get('posterId') || undefined;
  const posterTitle = searchParams.get('posterTitle') || undefined;

  const [packages, setPackages] = useState<CateringMenuPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('custom');

  // Form Fields
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [eventType, setEventType] = useState(EVENT_TYPE_OPTIONS[0]);
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [serviceTimeWindow, setServiceTimeWindow] = useState('11:30 AM - 1:30 PM (Lunch)');
  const [eventLocation, setEventLocation] = useState('');
  const [guestCount, setGuestCount] = useState<number>(75);
  const [budgetEstimate, setBudgetEstimate] = useState<string>('1800');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [customRequests, setCustomRequests] = useState('');

  // Status
  const [submitting, setSubmitting] = useState(false);
  const [submittedLeadId, setSubmittedLeadId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupSuccess, setSignupSuccess] = useState(false);

  useEffect(() => {
    if (currentUser || userProfile) {
      const defaultName =
        userProfile?.name ||
        currentUser?.displayName ||
        (currentUser?.email ? currentUser.email.split('@')[0] : '');
      if (defaultName && !clientName) setClientName(defaultName);
      if (currentUser?.email && !clientEmail) setClientEmail(currentUser.email);
    }
  }, [currentUser, userProfile]);

  useEffect(() => {
    if (truckId) {
      cateringService
        .getPackagesForTruck(truckId)
        .then((pkgs) => setPackages(pkgs))
        .catch(() => {});
    }
  }, [truckId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!truckId || !truck) return;

    if (!clientName.trim() || !clientEmail.trim() || !eventLocation.trim()) {
      setError('Please provide your name, email, and event location.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const numericBudget = budgetEstimate ? parseFloat(budgetEstimate.replace(/[^0-9.]/g, '')) : undefined;
      const selectedPkg = packages.find((p) => p.id === selectedPackageId);

      const notesParts = [
        `[EXCLUSIVE QR CATERING INQUIRY]`,
        `Poster Campaign: ${posterTitle || posterId || 'QR Signage Scan'}`,
        selectedPkg ? `Desired Package: "${selectedPkg.packageName}" ($${selectedPkg.basePricePerPerson}/person)` : 'Package: Custom Proposal',
        serviceTimeWindow ? `Service Window: ${serviceTimeWindow}` : '',
        companyName ? `Company/Org: ${companyName}` : '',
        dietaryNotes ? `Dietary Needs: ${dietaryNotes}` : '',
        customRequests ? `Special Requests: ${customRequests}` : ''
      ].filter(Boolean);

      const resp = await fetch('/api/catering/guest-direct-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _hp: '',
          truckId: truck.id,
          truckName: truck.name,
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim() || undefined,
          eventDate,
          eventLocation: eventLocation.trim(),
          guestCount: Number(guestCount) || 50,
          eventType,
          internalNotes: notesParts.join('\n'),
          posterId,
          posterTitle,
          dietaryNotes: dietaryNotes.trim() || undefined,
          serviceTimeWindow,
          budgetEstimate: numericBudget,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not send inquiry. Please try again.');
      }

      setSubmittedLeadId(data.id);
      setSignupPassword('');
      setSignupError(null);
      setSignupSuccess(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Error submitting direct catering inquiry:', err);
      setError(err?.message || 'Could not send inquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostSubmitSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = clientEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setSignupError('Please provide a valid email address.');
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
        cateringOrderIds: submittedLeadId ? [submittedLeadId] : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await Promise.all([
        setDoc(doc(db, 'owners', user.uid), profileData, { merge: true }),
        setDoc(doc(db, 'foodie_users', user.uid), profileData, { merge: true }),
        sendEmailVerification(user).catch(() => {}),
      ]);

      setSignupSuccess(true);
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        setSignupError('An account with this email already exists. Sign in to track your inquiries.');
      } else {
        setSignupError(err?.message || 'Could not create account. Please try again.');
      }
    } finally {
      setSignupLoading(false);
    }
  };

  if (truckLoading) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 animate-pulse space-y-6">
        <div className="h-56 bg-slate-200 rounded-3xl" />
        <div className="h-96 bg-slate-100 rounded-3xl" />
      </div>
    );
  }

  if (!truck) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Food Truck Not Found</h2>
        <p className="text-sm text-slate-600">The requested food truck could not be found.</p>
        <Link
          to="/catering"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Go to General Catering Inquiry</span>
        </Link>
      </div>
    );
  }

  const coverImage = getTruckCoverImage(truck);
  const logoImage = getTruckLogoImage(truck);

  if (submittedLeadId) {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4">
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-2xl">
          <div className="relative h-40 overflow-hidden">
            <img src={coverImage} alt={truck.name} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
          </div>

          <div className="p-8 -mt-12 relative text-center space-y-6">
            <div className="w-20 h-20 rounded-3xl bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-xl border-4 border-white">
              <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Private &amp; Exclusive Lead Transmitted</span>
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
                Inquiry Sent Directly to {truck.name}!
              </h1>
              <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                Thank you, <strong>{clientName}</strong>! Your catering request has been securely delivered to the owner of{' '}
                <strong className="text-amber-600">{truck.name}</strong>. They will prepare a personalized proposal and contact you shortly.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-left space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <span className="text-xs font-bold text-slate-500">Lead Reference ID</span>
                <span className="text-xs font-mono font-bold text-slate-900">{submittedLeadId}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block font-medium">Event Date</span>
                  <span className="font-bold text-slate-800">{eventDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Estimated Guests</span>
                  <span className="font-bold text-slate-800">{guestCount} Guests</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Event Location</span>
                  <span className="font-bold text-slate-800 truncate block">{eventLocation}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Target Truck</span>
                  <span className="font-bold text-amber-700">{truck.name}</span>
                </div>
              </div>
            </div>

            {!currentUser && !signupSuccess && (
              <form
                onSubmit={handlePostSubmitSignup}
                className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 text-left space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Create Your Free Account to Track This Proposal
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Save your inquiry with <strong>{clientEmail}</strong> so you can view updates and favorite trucks anytime.
                    </p>
                  </div>
                </div>
                {signupError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {signupError}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Choose a password (min 6 chars)"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 pr-10 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={signupLoading}
                    className="py-2.5 px-5 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {signupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                    <span>{signupLoading ? 'Creating...' : 'Create Account'}</span>
                  </button>
                </div>
              </form>
            )}

            {signupSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Account created! You can now access your saved inquiries in your Foodie Portal.</span>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to={`/trucks/${truck.id}`}
                className="w-full sm:w-auto py-3 px-6 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-2xl text-xs transition flex items-center justify-center gap-2 shadow-md"
              >
                <span>View {truck.name} Profile</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/"
                className="w-full sm:w-auto py-3 px-6 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition flex items-center justify-center"
              >
                Return to Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-8 px-2 sm:px-4">
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-2xl">
        {/* Exclusive Direct Inquiry Banner */}
        <div className="relative h-48 sm:h-56 overflow-hidden">
          <img src={coverImage} alt={truck.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-950/20" />

          <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
            <Link
              to={`/trucks/${truck.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/20 text-xs font-bold text-white hover:bg-slate-900 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Truck</span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-black uppercase tracking-wider shadow-lg">
              <Lock className="w-3.5 h-3.5" />
              <span>Exclusive Direct Inquiry</span>
            </span>
          </div>

          <div className="absolute bottom-4 left-5 right-5 flex items-end gap-4">
            <img
              src={logoImage}
              alt={truck.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-white bg-slate-900 shadow-xl shrink-0"
            />
            <div className="min-w-0 flex-1 text-white">
              <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                {truck.cuisine || 'Food Truck Catering'}
              </span>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight truncate mt-0.5">
                Book Catering with {truck.name}
              </h1>
              <p className="text-xs text-slate-300">
                Direct lead capture — Sent privately to {truck.name} only.
              </p>
            </div>
          </div>
        </div>

        {/* Lead Confidentiality Assurance Pill */}
        <div className="bg-amber-50 border-b border-amber-200/80 p-3.5 px-5 flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            <strong>100% Private Inquiry:</strong> Because you scanned {truck.name}&apos;s direct QR code, this booking request will go <strong>exclusively to this food truck</strong> and will never be broadcast to competitors.
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-6">
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Event Type & Guest Count */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-amber-500" />
                <span>Event Type *</span>
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              >
                {EVENT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-500" />
                <span>Expected Guests *</span>
              </label>
              <input
                type="number"
                min="10"
                max="2500"
                required
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>
          </div>

          {/* 2. Date, Time Window, & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-500" />
                <span>Event Date *</span>
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Service Time Window</span>
              </label>
              <input
                type="text"
                value={serviceTimeWindow}
                onChange={(e) => setServiceTimeWindow(e.target.value)}
                placeholder="e.g., 11:30 AM - 1:30 PM (Lunch)"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-500" />
              <span>Event Location / Venue Address *</span>
            </label>
            <input
              type="text"
              required
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              placeholder="e.g., 10400 NE 4th St, Bellevue, WA (Office Courtyard or Residence)"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          {/* 3. Desired Catering Package (if truck offers packages) */}
          {packages.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Preferred {truck.name} Menu Package</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedPackageId('custom')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    selectedPackageId === 'custom'
                      ? 'bg-amber-50 border-amber-500 text-slate-900 ring-2 ring-amber-500/20'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-bold text-xs block text-slate-900">Custom / Open Proposal</span>
                  <span className="text-[11px] text-slate-500">Let the chef recommend an optimal package</span>
                </button>

                {packages.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedPackageId(pkg.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selectedPackageId === pkg.id
                        ? 'bg-amber-50 border-amber-500 text-slate-900 ring-2 ring-amber-500/20'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{pkg.packageName}</span>
                      <span className="text-xs font-black text-amber-600">
                        ${pkg.basePricePerPerson}/ea
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 line-clamp-1">{pkg.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4. Estimated Budget & Dietary Requirements */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-amber-500" />
                <span>Estimated Total Budget ($)</span>
              </label>
              <input
                type="text"
                value={budgetEstimate}
                onChange={(e) => setBudgetEstimate(e.target.value)}
                placeholder="e.g., 1800"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-amber-500" />
                <span>Dietary Needs (GF, Vegan, Halal, etc.)</span>
              </label>
              <input
                type="text"
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
                placeholder="e.g., 5 Gluten-Free, 10 Vegetarian"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>
          </div>

          {/* 5. Organizer Contact Info */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 block">
              Organizer Contact Information
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Your Full Name *</span>
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g., Sarah Johnson"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>Email Address *</span>
                </label>
                <input
                  type="email"
                  required
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="sarah@company.com"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Phone Number</span>
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="(425) 555-0199"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>Company / Organization (Optional)</span>
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Tech Co. / Family Event"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Additional Event Notes or Special Requests
            </label>
            <textarea
              rows={3}
              value={customRequests}
              onChange={(e) => setCustomRequests(e.target.value)}
              placeholder="Tell the truck about parking clearance, power availability, or preferred dishes..."
              className="w-full bg-slate-50 border border-slate-300 rounded-2xl p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-2xl text-sm transition cursor-pointer flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20"
          >
            <Lock className="w-4 h-4" />
            <span>
              {submitting ? 'Sending Exclusive Lead...' : `Submit Direct Catering Inquiry to ${truck.name}`}
            </span>
          </button>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
            <span>Direct to {truck.name} owner dashboard</span>
            <Link to="/catering" className="text-indigo-600 hover:underline font-bold">
              Want multi-truck bids instead? →
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
