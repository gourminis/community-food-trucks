import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import firebaseConfig from '../firebase-applet-config.json';
import { UserProfile, UserRole } from './types';
import { userService } from './services/userService';
import { favoritesService } from './services/favoritesService';
import { queryCache, resetQueryCache } from './utils/queryCache';
import { executeHardenedLogout } from './api';
import { isQuotaError, isQuotaExhausted } from './services/quotaFallbackService';

const resolvedFirebaseConfig = {
  ...firebaseConfig,
  ...(import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN
    ? { authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN }
    : {}),
};

const app = getApps().length === 0 ? initializeApp(resolvedFirebaseConfig) : getApp();
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Global same-origin /api/* fetch interceptor: automatically injects a cryptographically
// signed Firebase ID token (Authorization: Bearer <token>) on authenticated API calls.
if (typeof window !== 'undefined' && !(window as any).__bftAuthFetchInstalled) {
  (window as any).__bftAuthFetchInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;
      const isSameOriginApi =
        rawUrl.startsWith('/api/') ||
        rawUrl === '/api' ||
        rawUrl.startsWith(`${window.location.origin}/api/`);

      if (isSameOriginApi && auth.currentUser) {
        const headers = new Headers(
          init?.headers || (input instanceof Request ? input.headers : undefined)
        );
        if (!headers.has('Authorization')) {
          const token = await auth.currentUser.getIdToken();
          if (token) {
            headers.set('Authorization', `Bearer ${token}`);
          }
        }
        return nativeFetch(input, { ...init, headers });
      }
    } catch {
      // Fall back cleanly to native fetch if token lookup fails
    }
    return nativeFetch(input, init);
  };
}

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  role: UserRole;
  realRole: UserRole;
  isRealSuperAdmin: boolean;
  isSuperAdmin: boolean;
  isLocationAdmin: boolean;
  isTruckOwner: boolean;
  isFoodie: boolean;
  isVendorOrAdmin: boolean;
  viewAsRole: UserRole | null;
  setViewAsRole: (role: UserRole | null) => void;
  simulatedRole: UserRole | null;
  setSimulatedRole: (role: UserRole | null) => void;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  revalidateSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  getAuthHeaders: () => Record<string, string>;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  userProfile: null,
  role: 'foodie',
  realRole: 'foodie',
  isRealSuperAdmin: false,
  isSuperAdmin: false,
  isLocationAdmin: false,
  isTruckOwner: false,
  isFoodie: true,
  isVendorOrAdmin: false,
  viewAsRole: null,
  setViewAsRole: () => {},
  simulatedRole: null,
  setSimulatedRole: () => {},
  loading: true,
  refreshProfile: async () => {},
  revalidateSession: async () => false,
  logout: async () => {},
  getAuthHeaders: () => ({}),
});

/**
 * Detects if the browser is running in an incognito or private browsing window
 */
export async function detectIncognitoEnvironment(): Promise<boolean> {
  try {
    // 1. Chrome / Chromium / Edge incognito check via StorageManager quota
    if (typeof navigator !== 'undefined' && 'storage' in navigator && 'estimate' in navigator.storage) {
      const { quota } = await navigator.storage.estimate();
      // Incognito mode in Chromium typically sets temporary quota <= 120MB
      if (quota && quota < 120 * 1024 * 1024) {
        return true;
      }
    }

    // 2. Safari Private Browsing check
    try {
      // @ts-ignore
      if (typeof window !== 'undefined' && window.safari !== undefined) {
        // Safari in private mode throws on openDatabase or private storage queries
        // @ts-ignore
        if (typeof window.openDatabase === 'function') {
          // @ts-ignore
          window.openDatabase(null as any, null as any, null as any, null as any);
        }
      }
    } catch {
      return true;
    }

    // 3. Firefox Private Browsing check
    if (typeof navigator !== 'undefined' && navigator.userAgent.includes('Firefox') && typeof indexedDB !== 'undefined') {
      try {
        const testDb = indexedDB.open('__incognito_test');
        testDb.onerror = () => true;
      } catch {
        return true;
      }
    }
  } catch {
    // Fallback if detection fails
  }
  return false;
}

/**
 * Records an active, user-initiated authentication session in sessionStorage for this window/tab
 */
export function markSessionEstablished(uid: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('bft_session_active_uid', uid);
      sessionStorage.setItem('bft_session_established', 'true');
      sessionStorage.setItem('bft_session_signin_time', Date.now().toString());
    }
  } catch {
    // ignore
  }
}

/**
 * Explicitly purges all client-side cached user state, local storage, session storage, and query caches upon logout
 */
export function purgeUserSessionAndQueryCache(): void {
  try {
    // 1. Clear favorites from local storage & memory
    favoritesService.purgeFavoritesCache();

    // 2. Perform hardened storage and session cache purge
    executeHardenedLogout();

    // 3. Clear any legacy dev storage and cached user profiles
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('bellevue_dev_user_profile');
      localStorage.removeItem('bellevue_simulated_role');
      
      // Remove any cached profiles from localStorage
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('bft_user_profile_') || key.startsWith('bellevue_auth_'))) {
          localStorage.removeItem(key);
        }
      }
    }

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
  } catch (err) {
    console.error('Error during logout data purge:', err);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const previousUserRef = useRef<User | null>(null);

  // Clean any old mock sessions from browser on load
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('bellevue_dev_user_profile');
      localStorage.removeItem('bellevue_simulated_role');
    }
  }, []);

  const fetchProfile = async (user: User) => {
    try {
      const profile = await userService.syncUserProfile(user);
      setUserProfile(profile);
    } catch (err) {
      if (!isQuotaError(err)) {
        console.error('Failed to sync user profile:', err);
      }
      // Fallback based on verified authenticated email only
      const isSuper = user.emailVerified === true && user.email?.toLowerCase() === 'gourminis@gmail.com';
      setUserProfile({
        uid: user.uid,
        email: user.email || '',
        name: user.displayName || user.email?.split('@')[0] || (isSuper ? 'Bellevue Super Admin' : 'Foodie Explorer'),
        role: isSuper ? 'super_admin' : 'foodie',
        isAdmin: isSuper,
        createdAt: undefined as any,
        updatedAt: undefined as any,
      });
    }
  };

  const refreshProfile = async () => {
    if (currentUser) {
      await fetchProfile(currentUser);
    }
  };

  /**
   * Forced server-side token & session re-validation against Firebase Auth
   */
  const revalidateSession = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) {
      setCurrentUser(null);
      setUserProfile(null);
      purgeUserSessionAndQueryCache();
      return false;
    }

    try {
      // Force token refresh against Firebase Auth servers to prevent stale cached credentials
      await user.reload();
      const freshToken = await user.getIdToken(true);
      if (!freshToken) {
        throw new Error('No valid token returned from Firebase Auth server');
      }
      return true;
    } catch (err: any) {
      console.warn('[AuthProvider] Forced session re-validation failed. Purging stale session:', err?.message || err);
      setCurrentUser(null);
      setUserProfile(null);
      purgeUserSessionAndQueryCache();
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
      return false;
    }
  }, []);

  /**
   * Explicit logout method to sign out and purge all local state, storage, and query caches
   */
  const logout = useCallback(async () => {
    try {
      setCurrentUser(null);
      setUserProfile(null);
      purgeUserSessionAndQueryCache();
      try {
        await signOut(auth);
      } catch (err) {
        console.error('Error in signOut:', err);
      }
    } catch (err) {
      console.error('Error during logout:', err);
    }
  }, []);

  // Auth state listener: strictly verifies authentication and enforces sign-out on incognito / stale sessions
  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          // Check for incognito or private browsing window
          const isIncognito = await detectIncognitoEnvironment();
          const isSessionEstablished = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('bft_session_active_uid') === user.uid;

          // If opened in an incognito window without having actively signed in during this window session:
          if (isIncognito && !isSessionEstablished) {
            console.warn('[AuthProvider] Incognito environment detected on fresh mount. Forcing signOut() to require explicit login.');
            if (isMounted) {
              setCurrentUser(null);
              setUserProfile(null);
            }
            purgeUserSessionAndQueryCache();
            try {
              await signOut(auth);
            } catch {
              // ignore
            }
            if (isMounted) setLoading(false);
            return;
          }

          // Forced session re-validation on mount: Verify token directly with Firebase Auth servers
          await user.reload();
          const tokenResult = await user.getIdTokenResult(true);
          const freshToken = tokenResult?.token;
          if (!freshToken) {
            throw new Error('Empty authentication token');
          }

          // Check for stale session token
          const authTime = tokenResult?.authTime ? new Date(tokenResult.authTime).getTime() : 0;
          const now = Date.now();
          const isStale = authTime > 0 && (now - authTime > 24 * 60 * 60 * 1000); // older than 24h

          if (isStale && !isSessionEstablished) {
            console.warn('[AuthProvider] Stale session token detected on mount. Forcing signOut() for security.');
            if (isMounted) {
              setCurrentUser(null);
              setUserProfile(null);
            }
            purgeUserSessionAndQueryCache();
            try {
              await signOut(auth);
            } catch {
              // ignore
            }
            if (isMounted) setLoading(false);
            return;
          }

          // Session verified for this window/tab
          markSessionEstablished(user.uid);

          if (isMounted) {
            setCurrentUser(user);
            await fetchProfile(user);
            favoritesService.loadUserFavoritesFromFirestore(user.uid).catch(console.warn);
          }
        } catch (authErr: any) {
          console.warn('[AuthProvider] Cached session token verification rejected by Firebase Auth:', authErr?.message || authErr);
          if (isMounted) {
            setCurrentUser(null);
            setUserProfile(null);
          }
          purgeUserSessionAndQueryCache();
          try {
            await signOut(auth);
          } catch {
            // ignore
          }
        }
      } else {
        if (isMounted) {
          setCurrentUser(null);
          setUserProfile(null);
        }
        purgeUserSessionAndQueryCache();
      }
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Dedicated Logout Effect: Detects transition from logged in to logged out and purges state
  useEffect(() => {
    const wasLoggedIn = previousUserRef.current !== null;
    const isNowLoggedOut = currentUser === null;

    if (wasLoggedIn && isNowLoggedOut) {
      setUserProfile(null);
      setViewAsRoleState(null);
      purgeUserSessionAndQueryCache();
    }

    previousUserRef.current = currentUser;
  }, [currentUser]);

  // View-As / Impersonation Mode (Secured: ONLY active for verified Super Admins)
  const [viewAsRole, setViewAsRoleState] = useState<UserRole | null>(null);

  // Real, tamper-proof role derived strictly from verified Firebase user & Firestore profile
  const realRole: UserRole = currentUser
    ? (userProfile?.role ||
        (currentUser.emailVerified === true && currentUser.email?.toLowerCase() === 'gourminis@gmail.com'
          ? 'super_admin'
          : 'foodie'))
    : 'foodie';

  // Strict check: Only genuine super_admin accounts have view-as capability
  const isRealSuperAdmin = !!currentUser && realRole === 'super_admin';

  // Secure setter: strictly rejects non-super-admins
  const setViewAsRole = useCallback((targetRole: UserRole | null) => {
    if (!isRealSuperAdmin) {
      console.warn('Unauthorized: Persona switcher / View-As mode is strictly restricted to verified Super Admins.');
      return;
    }
    setViewAsRoleState(targetRole);
  }, [isRealSuperAdmin]);

  // Backward-compatible alias
  const setSimulatedRole = setViewAsRole;
  const simulatedRole = viewAsRole;

  // Clear viewAsRole automatically if session becomes unauthenticated or not super_admin
  useEffect(() => {
    if (!isRealSuperAdmin && viewAsRole !== null) {
      setViewAsRoleState(null);
    }
  }, [isRealSuperAdmin, viewAsRole]);

  // Effective role: If a verified Super Admin is actively previewing another role, adopt that role for UI auditing
  const role: UserRole = (isRealSuperAdmin && viewAsRole) ? viewAsRole : realRole;

  // Authorization checks based on effective role for UI previewing
  const isSuperAdmin = !!currentUser && role === 'super_admin';
  const isLocationAdmin = !!currentUser && (role === 'location_admin' || role === 'super_admin');
  const isTruckOwner = !!currentUser && role === 'truck_owner';
  const isFoodie = !currentUser || role === 'foodie';
  const isVendorOrAdmin = !!currentUser && (isTruckOwner || isLocationAdmin || isSuperAdmin);

  // Auth headers are attached cryptographically via Authorization: Bearer <Firebase ID Token>
  // by the same-origin /api/* fetch interceptor; avoid emitting spoofable client role headers.
  const getAuthHeaders = (): Record<string, string> => {
    return {};
  };

  return (
    <AuthContext.Provider value={{ 
      currentUser, 
      userProfile, 
      role, 
      realRole,
      isRealSuperAdmin,
      isSuperAdmin, 
      isLocationAdmin, 
      isTruckOwner,
      isFoodie,
      isVendorOrAdmin,
      viewAsRole,
      setViewAsRole,
      simulatedRole,
      setSimulatedRole,
      loading,
      refreshProfile,
      revalidateSession,
      logout,
      getAuthHeaders
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

