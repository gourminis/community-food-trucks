import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail, 
  updateProfile,
  signInWithPopup,
  GoogleAuthProvider,
  OAuthProvider,
  AuthError 
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { 
  LogIn, 
  UserPlus, 
  KeyRound, 
  Mail, 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Sparkles, 
  UtensilsCrossed, 
  Heart, 
  Trophy, 
  RefreshCw
} from 'lucide-react';
import { auth, db, useAuth, markSessionEstablished } from '../firebase';
import { loginHistoryService } from '../services/loginHistoryService';
import { locationService } from '../services/locationService';
import { UserProfile, UserRole } from '../types';

type AuthMode = 'login' | 'signup' | 'forgot_password';

export function AuthPortal() {
  // 1. ALL STRUCTURAL CONTEXT HOOKS MOUNTED AT ABSOLUTE TOP
  const { currentUser, userProfile, loading: authLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Form Field States
  const [mode, setMode] = useState<AuthMode>(() => {
    const queryMode = searchParams.get('mode');
    if (queryMode === 'signup' || queryMode === 'register') return 'signup';
    if (queryMode === 'forgot' || queryMode === 'reset') return 'forgot_password';
    return 'login';
  });
  
  const [email, setEmail] = useState<string>(() => searchParams.get('email') || '');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');

  // 2. CONSTRUCT ROLE-BASED DASHBOARD ROUTING LIFECYCLE
  /**
   * Evaluates the authenticated user's profile role and immediately dispatches
   * them to their dedicated dashboard viewport.
   */
  const routeAuthenticatedUser = useCallback((profile: UserProfile | null, userEmail?: string | null) => {
    const roleVal = profile?.role || (currentUser?.emailVerified && userEmail?.toLowerCase() === 'gourminis@gmail.com' ? 'super_admin' : 'foodie');
    const rawFrom = (location.state as any)?.from;
    const redirectTarget = typeof rawFrom === 'object' ? rawFrom?.pathname : rawFrom;
    const nextQuery = searchParams.get('next');
    const rawRedirect = nextQuery || searchParams.get('redirect') || redirectTarget;

    // Strictly validate internal single-slash relative paths to prevent open redirects (e.g. //evil.com)
    const sanitizeInternalPath = (candidate: unknown): string | null => {
      if (typeof candidate !== 'string') return null;
      const trimmed = candidate.trim();
      if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return null;
      return trimmed;
    };
    const redirectQuery = sanitizeInternalPath(rawRedirect);
    const redirectLower = redirectQuery ? redirectQuery.toLowerCase() : '';

    // RULE: If the account role metadata flag evaluates explicitly to 'foodie',
    // bypass all vendor dashboard paths and redirect their browser layout straight to /dashboard/foodie
    if (roleVal === 'foodie') {
      // If redirect query was for an open consumer page, allow it; otherwise redirect to personal hub
      const isRestrictedForFoodie =
        redirectLower.startsWith('/admin') ||
        redirectLower.startsWith('/portal') ||
        redirectLower.startsWith('/owner') ||
        redirectLower.startsWith('/locations/manage') ||
        redirectLower.startsWith('/locations/dashboard');
      if (redirectQuery && !isRestrictedForFoodie) {
        navigate(redirectQuery, { replace: true });
      } else {
        navigate('/dashboard/foodie', { replace: true });
      }
    } else if (roleVal === 'super_admin') {
      navigate(redirectQuery && !redirectLower.includes('/dashboard/foodie') ? redirectQuery : '/admin', { replace: true });
    } else if (roleVal === 'location_admin') {
      navigate(redirectQuery && !redirectLower.includes('/dashboard/foodie') ? redirectQuery : '/admin/locations', { replace: true });
    } else if (roleVal === 'truck_owner') {
      navigate(redirectQuery && !redirectLower.includes('/dashboard/foodie') ? redirectQuery : '/portal', { replace: true });
    } else {
      navigate('/dashboard/foodie', { replace: true });
    }
  }, [searchParams, location.state, navigate, currentUser?.emailVerified]);

  // Sync mode with URL search params when URL changes
  useEffect(() => {
    const queryMode = searchParams.get('mode');
    if (queryMode === 'signup' && mode !== 'signup') setMode('signup');
    if (queryMode === 'login' && mode !== 'login') setMode('login');
    if (queryMode === 'forgot' && mode !== 'forgot_password') setMode('forgot_password');
  }, [searchParams, mode]);

  // Automatically route authenticated users if session is active
  useEffect(() => {
    if (currentUser && !authLoading) {
      routeAuthenticatedUser(userProfile, currentUser.email);
    }
  }, [currentUser, userProfile, authLoading, routeAuthenticatedUser]);

  // Clear errors when toggling modes
  const switchMode = (newMode: AuthMode) => {
    setMode(newMode);
    setError('');
    setSuccessMessage('');
    const params = new URLSearchParams(searchParams);
    params.set('mode', newMode);
    setSearchParams(params, { replace: true });
  };

  // Helper: Friendly Auth Error Messages
  const parseAuthError = (err: unknown): string => {
    const authError = err as AuthError;
    const code = authError?.code || '';
    const msg = authError?.message || '';

    if (code.includes('requests-from-referer') || msg.includes('requests-from-referer')) {
      return 'REFERER_BLOCKED';
    }

    switch (code) {
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Incorrect email or password. Please double check and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email address already exists. Please sign in instead.';
      case 'auth/weak-password':
        return 'Password is too weak. Please use at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Access to this account has been temporarily disabled due to many failed login attempts. Please reset your password or try again later.';
      case 'auth/operation-not-allowed':
        return 'EMAIL_PROVIDER_DISABLED';
      case 'auth/popup-blocked':
        return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
      default:
        return authError.message || 'An unexpected authentication error occurred. Please try again.';
    }
  };

  // 3. GOOGLE & APPLE OAUTH AUTHENTICATION HANDLERS
  const handleOAuthSignIn = async (providerName: 'google' | 'apple') => {
    setError('');
    setSuccessMessage('');
    setOauthLoading(providerName);

    try {
      let provider;
      if (providerName === 'google') {
        provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
      } else {
        provider = new OAuthProvider('apple.com');
        provider.addScope('email');
        provider.addScope('name');
      }

      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Preserve existing role if this user already has a profile (e.g. truck_owner / location_admin)
      let existingData: any = null;
      try {
        const existingSnap = await getDoc(doc(db, 'owners', user.uid));
        if (existingSnap.exists()) {
          existingData = existingSnap.data();
        }
      } catch (readErr) {
        console.warn('Could not read existing profile before OAuth merge:', readErr);
      }

      const isSuperAdminEmail = user.email?.toLowerCase() === 'gourminis@gmail.com';
      const assignedRole: UserRole = isSuperAdminEmail
        ? 'super_admin'
        : (existingData?.role || 'foodie');

      const nameParts = (user.displayName || '').split(' ');
      const firstName = nameParts[0] || existingData?.firstName || '';
      const lastName = nameParts.slice(1).join(' ') || existingData?.lastName || '';

      const profileData: any = {
        uid: user.uid,
        email: user.email || existingData?.email || '',
        name: existingData?.name || user.displayName || user.email?.split('@')[0] || 'Foodie Explorer',
        firstName,
        lastName,
        photoURL: user.photoURL || existingData?.photoURL || '',
        role: assignedRole,
        isAdmin: assignedRole === 'super_admin',
        assignedLocations: existingData?.assignedLocations || [],
        updatedAt: serverTimestamp(),
        ...(existingData ? {} : { createdAt: serverTimestamp() })
      };

      // Write / merge directly to 'owners' collection in Firestore
      await setDoc(doc(db, 'owners', user.uid), profileData, { merge: true });

      // Local storage cache
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(`bft_user_profile_${user.uid}`, JSON.stringify({
            ...profileData,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }));
        } catch (e) {}
      }

      markSessionEstablished(user.uid);
      loginHistoryService.recordLoginEvent({
        uid: user.uid,
        email: user.email || '',
        name: user.displayName || undefined,
        role: assignedRole,
        authMethod: providerName as any,
        status: 'success'
      }).catch(console.warn);

      await refreshProfile();
      routeAuthenticatedUser({
        ...profileData,
        createdAt: undefined as any,
        updatedAt: undefined as any
      }, user.email);

    } catch (err: unknown) {
      const authError = err as AuthError;
      if (authError.code === 'auth/popup-closed-by-user' || authError.code === 'auth/cancelled-popup-request') {
        // User intentionally dismissed the popup, ignore safely
        return;
      }
      if (authError.code === 'auth/operation-not-allowed') {
        setError(
          providerName === 'apple'
            ? 'Apple Sign-In is not enabled in Firebase Authentication for this project. Please use "Continue with Google" above or enable Apple in Firebase Console.'
            : 'Google Sign-In is not enabled in Firebase Authentication for this project. Please enable Google in Firebase Console > Authentication > Sign-in method.'
        );
      } else {
        setError(parseAuthError(err));
      }
    } finally {
      setOauthLoading(null);
    }
  };

  // 4. EMAIL/PASSWORD FORM SUBMISSION
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    // A. Password Reset Mode
    if (mode === 'forgot_password') {
      setSubmitting(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setSuccessMessage(`Password reset link sent to ${cleanEmail}. Check your inbox!`);
      } catch (err) {
        setError(parseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Password validation
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    // B. Account Creation (Signup) Mode with Automated 'foodie' Role Registration
    if (mode === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter your password.');
        return;
      }

      setSubmitting(true);
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const user = userCredential.user;

        // Update display name in Firebase Auth
        const displayName = name.trim() || cleanEmail.split('@')[0] || 'Foodie Explorer';
        try {
          await updateProfile(user, { displayName });
        } catch (profileErr) {
          console.warn('Could not update Firebase Auth profile name:', profileErr);
        }

        // AUTOMATED CONSUMER ROLE REGISTRATION:
        // Save 'role: "foodie"' directly onto their matching user profile record in Firestore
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };

        // Check if an invite code was passed via URL search parameters or form
        const inviteCode = searchParams.get('invite') || searchParams.get('code') || '';
        if (inviteCode) {
          try {
            const redeemRes = await locationService.redeemSubManagerInvite(inviteCode, user.uid, cleanEmail);
            if (redeemRes.success && redeemRes.locationId) {
              newProfileData.role = 'location_admin';
              newProfileData.assignedLocations = [redeemRes.locationId];
            }
          } catch (e) {
            console.warn('Could not redeem sub-manager invite on signup:', e);
          }
        }

        // Write directly to 'owners' / users table in Firestore
        await setDoc(doc(db, 'owners', user.uid), newProfileData);

        // Populate local cache for instant zero-latency retrieval
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(`bft_user_profile_${user.uid}`, JSON.stringify({
              ...newProfileData,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }));
          } catch (e) {}
        }

        // Refresh auth profile state
        markSessionEstablished(user.uid);
        loginHistoryService.recordLoginEvent({
          uid: user.uid,
          email: cleanEmail,
          name: name || undefined,
          role: 'foodie',
          authMethod: 'email_password',
          status: 'success'
        }).catch(console.warn);

        await refreshProfile();

        // Exact millisecond redirection to /dashboard/foodie
        routeAuthenticatedUser({
          ...newProfileData,
          createdAt: undefined as any,
          updatedAt: undefined as any
        }, cleanEmail);

      } catch (err) {
        setError(parseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // C. Standard Login Mode
    if (mode === 'login') {
      setSubmitting(true);
      try {
        const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
        const user = userCredential.user;

        // Trigger profile refresh and route immediately based on role
        markSessionEstablished(user.uid);
        const isSuperAdminEmail = cleanEmail.toLowerCase() === 'gourminis@gmail.com';
        const roleVal: UserRole = isSuperAdminEmail ? 'super_admin' : 'foodie';
        
        loginHistoryService.recordLoginEvent({
          uid: user.uid,
          email: cleanEmail,
          name: user.displayName || undefined,
          role: roleVal,
          authMethod: 'email_password',
          status: 'success'
        }).catch(console.warn);

        await refreshProfile();
        routeAuthenticatedUser(userProfile, user.email);

      } catch (err) {
        setError(parseAuthError(err));
      } finally {
        setSubmitting(false);
      }
    }
  };

  const isAnyLoading = submitting || oauthLoading !== null;

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6">
        
        {/* Top Branding & Mode Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-rose-500 text-white shadow-xl shadow-indigo-500/20 mb-2">
            <UtensilsCrossed className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {mode === 'login' && 'Sign In to Food Truck Hub'}
            {mode === 'signup' && 'Join Bellevue Foodies'}
            {mode === 'forgot_password' && 'Reset Your Password'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
            {mode === 'login' && 'Access your saved favorites, review history, and catering RFPs in one unified dashboard.'}
            {mode === 'signup' && 'Create your free diner profile to unlock instant window QR discounts and arrival alerts.'}
            {mode === 'forgot_password' && 'Enter your account email and we will send you a secure password reset link.'}
          </p>
        </div>

        {/* HIGH-CONTRAST SECURE PANEL CARD */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border-2 border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
          
          {/* Mode Switcher Tabs */}
          {mode !== 'forgot_password' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Foodie Account
              </button>
            </div>
          )}

          {/* Feedback & Error Alerts */}
          {error === 'REFERER_BLOCKED' ? (
            <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/70 border-2 border-amber-300 dark:border-amber-700 text-left text-xs space-y-3 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-bold text-amber-900 dark:text-amber-100 text-sm">
                    Google Cloud API Key Restriction Blocked
                  </h4>
                  <p className="text-amber-800 dark:text-amber-300 mt-1 leading-relaxed">
                    Google's API Gateway blocked this request because the API key has an <strong>HTTP referrer (website) restriction</strong> that doesn't match this URL or is still propagating.
                  </p>
                  
                  <div className="mt-3 p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] text-slate-700 dark:text-slate-300 space-y-2.5">
                    <p className="font-bold text-slate-900 dark:text-white">Why this happens & how to fix it in 30 seconds:</p>
                    
                    <div className="space-y-1.5 leading-relaxed">
                      <p>
                        <strong>1. Official Firebase Recommendation:</strong> In <a href={`https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`} target="_blank" rel="noopener noreferrer" className="font-bold text-indigo-600 dark:text-indigo-400 underline hover:text-indigo-800">Google Cloud Console &gt; Credentials</a>, edit the key:
                        <br />
                        <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono font-bold text-[10px] text-indigo-600 dark:text-indigo-300 break-all select-all">{firebaseConfig.apiKey}</code>
                      </p>
                      <p>
                        <strong>2. Switch Application restrictions to &ldquo;None&rdquo;:</strong>
                        <br />
                        Firebase Web API keys are public client identifiers (security is enforced by your Firestore Security Rules, not by HTTP referer headers). Selecting <strong>&ldquo;None&rdquo;</strong> under <em>Application restrictions</em> resolves this immediately.
                      </p>
                      <p>
                        <strong>3. If keeping Website restrictions:</strong> Google Cloud requires the trailing wildcard <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-[10px]">/*</code>. You must add:
                        <br />
                        <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-[10px] select-all">*.run.app/*</code> and <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-[10px] select-all">https://*.run.app/*</code>
                        <br />
                        <span className="text-[10px] text-slate-500 italic">(Without the trailing <code className="font-mono">/*</code>, sub-routes like <code className="font-mono">/auth</code> are blocked by Google).</span>
                      </p>
                      <p className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                        ⏳ <em>Note:</em> Google Cloud edge servers take 3 to 7 minutes to propagate key restriction changes.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          handleOAuthSignIn('google');
                        }}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 animate-spin-reverse" />
                        <span>Retry Google Sign-In</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setError('')}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                      >
                        Dismiss Notice
                      </button>
                      <a
                        href={`https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 rounded-xl font-bold text-xs transition-colors flex items-center gap-1"
                      >
                        Open GCP Credentials &rarr;
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : error === 'EMAIL_PROVIDER_DISABLED' ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/70 border-2 border-amber-300 dark:border-amber-700 text-left text-xs space-y-3 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2">
                  <h4 className="font-bold text-amber-900 dark:text-amber-100 text-sm">
                    Email/Password Sign-In Is Not Enabled Yet
                  </h4>
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                    Firebase Authentication only enables <strong>Google Sign-In</strong> by default. You can sign in right now with Google, or enable <strong>Email/Password</strong> in your Firebase Console.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        handleOAuthSignIn('google');
                      }}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer"
                    >
                      Continue with Google
                    </button>
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 rounded-xl font-bold text-xs transition-colors"
                    >
                      Enable in Firebase Console &rarr;
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border-2 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-start gap-3 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{error}</div>
            </div>
          ) : null}

          {successMessage && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border-2 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-start gap-3 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successMessage}</div>
            </div>
          )}

          {/* 5. GOOGLE & APPLE OAUTH BUTTONS */}
          {mode !== 'forgot_password' && (
            <div className="space-y-3">
              {/* Google OAuth Button */}
              <button
                type="button"
                onClick={() => handleOAuthSignIn('google')}
                disabled={isAnyLoading}
                className="w-full py-3 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 active:bg-slate-100 border-2 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white text-xs sm:text-sm font-bold rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {oauthLoading === 'google' ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                )}
                <span>
                  {oauthLoading === 'google'
                    ? 'Connecting with Google...'
                    : mode === 'signup'
                    ? 'Sign up with Google'
                    : 'Continue with Google'}
                </span>
              </button>

              {/* Apple OAuth Button */}
              <button
                type="button"
                onClick={() => handleOAuthSignIn('apple')}
                disabled={isAnyLoading}
                className="w-full py-3 px-4 bg-black dark:bg-slate-950 hover:bg-slate-900 active:bg-black border-2 border-black dark:border-slate-800 text-white text-xs sm:text-sm font-bold rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {oauthLoading === 'apple' ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 170 170">
                    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.74 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.66-7.79-11.88-14.24-6.43-9.88-11.43-20.73-15-32.55-3.57-11.83-5.36-22.99-5.36-33.49 0-14.37 3.52-26.24 10.56-35.62 7.04-9.38 15.86-14.15 26.46-14.31 4.79 0 10.13 1.25 16.03 3.75 5.9 2.5 9.77 3.86 11.61 4.07 2.24-.43 6.35-1.89 12.33-4.38 5.98-2.49 11.19-3.64 15.63-3.46 11.67.62 20.9 4.88 27.69 12.77-10.22 6.22-15.22 14.77-15 25.64.22 8.44 3.4 15.6 9.54 21.48 6.14 5.88 13.5 9.29 22.08 10.22-1.74 5.66-3.8 11.09-6.19 16.31zM119.22 33.74c0-7.39 2.66-14.34 7.98-20.85 5.32-6.51 11.96-10.74 19.92-12.69.22 1.3.33 2.49.33 3.58 0 7.39-2.77 14.45-8.31 21.19-5.54 6.74-12.33 11-20.37 12.77-.22-1.3-.33-2.49-.33-3.58z" />
                  </svg>
                )}
                <span>
                  {oauthLoading === 'apple'
                    ? 'Connecting with Apple...'
                    : mode === 'signup'
                    ? 'Sign up with Apple'
                    : 'Continue with Apple'}
                </span>
              </button>

              {/* Or Divider */}
              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
                <span className="flex-shrink mx-4 text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Or continue with email
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
              </div>
            </div>
          )}

          {/* Auth Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            
            {/* Name Field (Sign Up Mode Only) */}
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Full Name or Diner Nickname
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Mercer"
                    disabled={isAnyLoading}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-400 transition-all disabled:opacity-60"
                  />
                </div>
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  disabled={isAnyLoading}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-400 transition-all disabled:opacity-60"
                />
              </div>
            </div>

            {/* Password Field */}
            {mode !== 'forgot_password' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot_password')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    disabled={isAnyLoading}
                    className="w-full pl-10 pr-12 py-3 bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-400 transition-all disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Confirm Password (Sign Up Mode Only) */}
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Confirm Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    disabled={isAnyLoading}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-400 transition-all disabled:opacity-60"
                  />
                </div>
              </div>
            )}

            {/* Foodie Role Assurance Callout (Sign Up Mode) */}
            {mode === 'signup' && (
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-[11px] text-indigo-900 dark:text-indigo-200 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-indigo-700 dark:text-indigo-300">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Consumer 'Foodie' Access Tier</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-normal">
                  Your new account will be configured with Foodie status to track catering inquiries, write window reviews, and earn loyalty badges.
                </p>
              </div>
            )}

            {/* Action Submit Button */}
            <button
              type="submit"
              disabled={isAnyLoading}
              className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs sm:text-sm font-black rounded-2xl shadow-lg shadow-indigo-600/25 hover:shadow-indigo-600/35 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Sign In with Email</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : mode === 'signup' ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Create Free Foodie Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" />
                  <span>Send Password Reset Link</span>
                </>
              )}
            </button>
          </form>

          {/* Back to Login from Forgot Password */}
          {mode === 'forgot_password' && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs font-black text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                ← Return to Sign In
              </button>
            </div>
          )}
        </div>

        {/* Footer Perks Mini Strip */}
        <div className="grid grid-cols-3 gap-3 text-center text-slate-500 dark:text-slate-400 text-[11px]">
          <div className="flex flex-col items-center gap-1">
            <Heart className="w-4 h-4 text-rose-500" />
            <span>Saved Trucks</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <UtensilsCrossed className="w-4 h-4 text-indigo-500" />
            <span>RFP Tracker</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>Loyalty Badges</span>
          </div>
        </div>

      </div>
    </div>
  );
}

export default AuthPortal;
