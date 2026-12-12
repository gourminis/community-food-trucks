import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Truck, 
  Sparkles, 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle, 
  Lock, 
  Mail, 
  User, 
  Phone, 
  MapPin, 
  UtensilsCrossed, 
  Globe, 
  ShieldCheck, 
  ArrowRight,
  Loader2
} from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, useAuth, markSessionEstablished } from '../firebase';
import { truckService } from '../services/truckService';
import { loginHistoryService } from '../services/loginHistoryService';
import { useDebouncedCallback } from '../hooks/useDebounce';

const CUISINE_OPTIONS = [
  'Tacos & Mexican',
  'Burgers & Sliders',
  'Barbecue & Smoked Meats',
  'Asian Fusion & Bowls',
  'Mediterranean & Gyros',
  'Pizza & Italian',
  'Sandwiches & Paninis',
  'Seafood & Fish Tacos',
  'Desserts & Ice Cream',
  'Coffee & Bakery',
  'Vegan & Plant-Based',
  'Other / Specialty'
];

const PUGET_SOUND_CITIES = [
  'Bellevue',
  'Seattle',
  'Redmond',
  'Kirkland',
  'Renton',
  'Issaquah',
  'Bothell',
  'Lynnwood',
  'Tacoma',
  'Everett'
];

export function RegisterTruckPage() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();

  // Form states
  const [ownerName, setOwnerName] = useState(currentUser?.displayName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [password, setPassword] = useState('');
  const [truckName, setTruckName] = useState('');
  const [cuisine, setCuisine] = useState('Tacos & Mexican');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Bellevue');
  const [homeBaseAddress, setHomeBaseAddress] = useState('');
  const [homeBaseZip, setHomeBaseZip] = useState('98107');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');

  // Draft state with 300ms debounce per Rule 1
  const [draftSaved, setDraftSaved] = useState(false);
  const { run: debouncedDraftSave, flush: flushDraftSave } = useDebouncedCallback(
    (draft: Record<string, string>) => {
      try {
        localStorage.setItem('bft_truck_signup_draft', JSON.stringify(draft));
        setDraftSaved(true);
        setTimeout(() => setDraftSaved(false), 2000);
      } catch (e) {}
    },
    300
  );

  // Restore draft if available
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bft_truck_signup_draft');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.truckName && !truckName) setTruckName(parsed.truckName);
        if (parsed.cuisine && !cuisine) setCuisine(parsed.cuisine);
        if (parsed.phone && !phone) setPhone(parsed.phone);
        if (parsed.city && !city) setCity(parsed.city);
        if (parsed.homeBaseAddress && !homeBaseAddress) setHomeBaseAddress(parsed.homeBaseAddress);
        if (parsed.homeBaseZip && !homeBaseZip) setHomeBaseZip(parsed.homeBaseZip);
        if (parsed.description && !description) setDescription(parsed.description);
        if (parsed.website && !website) setWebsite(parsed.website);
      }
    } catch (e) {}
  }, []);

  const handleFieldChange = (setter: (val: string) => void, field: string, val: string) => {
    setter(val);
    debouncedDraftSave({
      truckName: field === 'truckName' ? val : truckName,
      cuisine: field === 'cuisine' ? val : cuisine,
      phone: field === 'phone' ? val : phone,
      city: field === 'city' ? val : city,
      homeBaseAddress: field === 'homeBaseAddress' ? val : homeBaseAddress,
      homeBaseZip: field === 'homeBaseZip' ? val : homeBaseZip,
      description: field === 'description' ? val : description,
      website: field === 'website' ? val : website,
    });
  };

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Instant bypass of debounce on definitive submit
    flushDraftSave({ truckName, cuisine, phone, city, description, website });

    if (!truckName.trim()) {
      setError('Please provide your Food Truck name.');
      return;
    }
    if (!phone.trim()) {
      setError('Please enter a contact phone number.');
      return;
    }

    setSubmitting(true);
    try {
      let uid = currentUser?.uid;

      // If user is not logged in, create Firebase account with truck_owner role
      if (!currentUser) {
        if (!email.trim() || !password) {
          setError('Please provide both email and a password (min 6 characters) to create your owner account.');
          setSubmitting(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          setSubmitting(false);
          return;
        }

        const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        uid = cred.user.uid;

        // Set display name in Firebase Auth
        if (ownerName.trim()) {
          try {
            await updateProfile(cred.user, { displayName: ownerName.trim() });
          } catch (e) {}
        }

        // Create owner profile in Firestore
        const newProfile = {
          uid,
          email: email.trim().toLowerCase(),
          name: ownerName.trim() || truckName.trim(),
          role: 'truck_owner',
          isAdmin: false,
          phone: phone.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'owners', uid), newProfile);
        markSessionEstablished(uid);

        loginHistoryService.recordLoginEvent({
          uid,
          email: email.trim().toLowerCase(),
          name: ownerName.trim() || undefined,
          role: 'truck_owner',
          authMethod: 'email_password',
          status: 'success'
        }).catch(console.warn);
      }

      // Create new Truck profile in Firestore
      const newTruckId = await truckService.createTruck({
        name: truckName.trim(),
        ownerId: uid || 'anonymous',
        cuisine,
        contactEmail: email.trim().toLowerCase() || currentUser?.email || '',
        contactPhone: phone.trim(),
        city: city || 'Bellevue',
        homeBaseAddress: homeBaseAddress.trim() || undefined,
        homeBaseCity: city || 'Bellevue',
        homeBaseState: 'WA',
        homeBaseZip: homeBaseZip.trim() || '98107',
        homeBaseConfig: {
          address: homeBaseAddress.trim() || '5420 Ballard Ave NW',
          city: city || 'Bellevue',
          state: 'WA',
          zip: homeBaseZip.trim() || '98107',
          defaultTravelRatePerMile: 2.50,
          defaultFreeRadiusMiles: 15,
          defaultIsRoundTrip: true,
          minTravelFee: 50,
        },
        bio: description.trim() || `${cuisine} food truck serving the Greater Puget Sound community.`,
        website: website.trim() || '',
        verified: false,
        active: true,
      } as any);

      // Clean draft
      try {
        localStorage.removeItem('bft_truck_signup_draft');
      } catch (e) {}

      setSuccess(true);
      setTimeout(() => {
        navigate('/portal?tab=trucks');
      }, 1500);

    } catch (err: any) {
      console.error('Registration failed:', err);
      if (err.code === 'auth/email-already-in-use') {
        setError('This email is already registered. Please sign in or use a different email address.');
      } else if (err.code === 'auth/weak-password') {
        setError('Please use a stronger password (at least 6 characters).');
      } else {
        setError(err.message || 'Failed to complete registration. Please check your network and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12">
      {/* Top Breadcrumb & Return Link */}
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* Main Header Card */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 text-white p-8 sm:p-10 shadow-xl border border-indigo-700/50 mb-8 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold uppercase tracking-wider mb-4 border border-indigo-400/30">
            <Truck className="w-3.5 h-3.5" />
            <span>Puget Sound Food Truck Operator Network</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-3">
            Register Your Food Truck
          </h1>
          <p className="text-sm sm:text-base text-indigo-200 leading-relaxed">
            Get booked for lucrative corporate catering, join high-foot-traffic property lots, and broadcast your live GPS shifts across Bellevue and Seattle.
          </p>
        </div>

        {/* Decorative background glow */}
        <div className="absolute -right-16 -bottom-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Registration Form */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 shadow-md">
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-300 flex items-start gap-3 text-sm animate-in fade-in">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="flex-1 font-medium">{error}</div>
          </div>
        )}

        {success && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-300 flex items-center gap-3 text-sm animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="flex-1 font-bold">Registration successful! Launching your Vendor Portal...</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* STEP 1: OWNER ACCOUNT CREDENTIALS (Only if not logged in) */}
          {!currentUser ? (
            <div className="space-y-4">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>1. Owner Account Credentials</span>
                </h2>
                <p className="text-xs text-slate-500">
                  You'll use this email and password to log in and manage your truck, calendar, and catering bids.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@myfoodtruck.com"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Create Password * (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/40 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-200">
                <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>
                  Logged in as <strong>{currentUser.email}</strong>. This new truck will be attached to your account.
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: FOOD TRUCK PROFILE DETAILS */}
          <div className="space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>1. Food Truck Profile</span>
              </h2>
              <p className="text-xs text-slate-500">
                Tell customers and event organizers about your mobile culinary concept.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Food Truck / Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={truckName}
                  onChange={(e) => handleFieldChange(setTruckName, 'truckName', e.target.value)}
                  placeholder="e.g. Pacific Coast Tacos"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Cuisine Category *
                </label>
                <select
                  value={cuisine}
                  onChange={(e) => handleFieldChange(setCuisine, 'cuisine', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                >
                  {CUISINE_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Business Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => handleFieldChange(setPhone, 'phone', e.target.value)}
                  placeholder="(425) 555-0199"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Primary Base City *
                </label>
                <select
                  value={city}
                  onChange={(e) => handleFieldChange(setCity, 'city', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                >
                  {PUGET_SOUND_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Home Base / Commissary Street Address (Optional)
                </label>
                <input
                  type="text"
                  value={homeBaseAddress}
                  onChange={(e) => handleFieldChange(setHomeBaseAddress, 'homeBaseAddress', e.target.value)}
                  placeholder="e.g. 5420 Ballard Ave NW"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Home Base ZIP Code
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={homeBaseZip}
                  onChange={(e) => handleFieldChange(setHomeBaseZip, 'homeBaseZip', e.target.value)}
                  placeholder="98107"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Website or Instagram Link (Optional)
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => handleFieldChange(setWebsite, 'website', e.target.value)}
                  placeholder="https://instagram.com/myfoodtruck"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Truck Bio & Specialties (Optional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => handleFieldChange(setDescription, 'description', e.target.value)}
                  placeholder="Share what makes your food truck unique, top signature dishes, or catering minimums..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {draftSaved && <span>Draft auto-saved</span>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-8 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registering Truck...</span>
                </>
              ) : (
                <>
                  <span>Complete Registration & Open Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
