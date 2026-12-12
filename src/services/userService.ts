import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { 
  User, 
  EmailAuthProvider, 
  reauthenticateWithCredential, 
  verifyBeforeUpdateEmail, 
  updatePassword as fbUpdatePassword,
  updateProfile as fbUpdateProfile
} from 'firebase/auth';
import { db } from '../firebase';
import { UserProfile, UserRole, OwnerSquareConfig } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';
import { siteActivityService } from './siteActivityService';
import { adminNotificationService } from './adminNotificationService';
import { notificationService } from './notificationService';

const OWNERS_COLLECTION = 'owners';

export const userService = {
  /**
   * Get user profile by UID
   */
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    // Check cached profile first in localStorage
    const cachedStr = typeof localStorage !== 'undefined' ? localStorage.getItem(`bft_user_profile_${uid}`) : null;
    let cachedProfile: UserProfile | null = null;
    if (cachedStr) {
      try {
        cachedProfile = JSON.parse(cachedStr);
      } catch (e) {}
    }

    if (isQuotaExhausted()) {
      return cachedProfile;
    }

    try {
      const docRef = doc(db, OWNERS_COLLECTION, uid);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return cachedProfile;
      
      const data = snap.data();
      const isSusp = data.isSuspended === true || data.status === 'suspended';
      const profile: UserProfile = {
        uid: data.uid || uid,
        email: data.email || '',
        name: data.name || '',
        firstName: data.firstName || '',
        lastName: data.lastName || '',
        photoURL: data.photoURL || '',
        role: data.role || (data.isAdmin ? 'super_admin' : 'foodie'),
        status: data.status || (isSusp ? 'suspended' : 'active'),
        isSuspended: isSusp,
        suspensionReason: data.suspensionReason || '',
        suspendedAt: data.suspendedAt || '',
        suspendedBy: data.suspendedBy || '',
        adminNotes: data.adminNotes || '',
        isAdmin: data.isAdmin || data.role === 'super_admin',
        isPro: data.isPro === true || data.isProMember === true,
        isProMember: data.isPro === true || data.isProMember === true,
        assignedLocations: data.assignedLocations || [],
        phone: data.phone || '',
        squareConfig: data.squareConfig || undefined,
        foodiePreferences: data.foodiePreferences || undefined,
        createdAt: data.createdAt || Timestamp.now(),
        updatedAt: data.updatedAt || Timestamp.now(),
      } as UserProfile;

      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify(profile));
        } catch (e) {}
      }

      return profile;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        console.warn(`[userService:getUserProfile] Quota limit reached. Serving cached profile.`);
        return cachedProfile;
      }
      console.error('Error fetching user profile:', err);
      return cachedProfile;
    }
  },

  /**
   * Ensure user profile exists upon sign in
   */
  async syncUserProfile(user: User): Promise<UserProfile> {
    const isSuperAdminEmail = user.email?.toLowerCase() === 'gourminis@gmail.com';
    const existing = await this.getUserProfile(user.uid);

    if (existing) {
      // If email is configured as super admin and not yet flagged, upgrade it
      if (isSuperAdminEmail && existing.role !== 'super_admin') {
        const updatedRole: UserRole = 'super_admin';
        const updatedProfile: UserProfile = { ...existing, role: updatedRole, isAdmin: true };
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(`bft_user_profile_${user.uid}`, JSON.stringify(updatedProfile));
          } catch (e) {}
        }

        if (!isQuotaExhausted()) {
          try {
            await updateDoc(doc(db, OWNERS_COLLECTION, user.uid), {
              role: updatedRole,
              isAdmin: true,
              updatedAt: serverTimestamp()
            });
          } catch (err) {
            if (isQuotaError(err)) {
              markQuotaExhausted();
            }
          }
        }
        return updatedProfile;
      }
      return existing;
    }

    // Split displayName if available
    const nameParts = (user.displayName || '').trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Create new profile with default 'foodie' role
    const initialRole: UserRole = isSuperAdminEmail ? 'super_admin' : 'foodie';
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      name: user.displayName || user.email?.split('@')[0] || (isSuperAdminEmail ? 'Bellevue Super Admin' : 'Foodie Explorer'),
      firstName,
      lastName,
      photoURL: user.photoURL || '',
      role: initialRole,
      isAdmin: initialRole === 'super_admin',
      assignedLocations: [],
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`bft_user_profile_${user.uid}`, JSON.stringify(newProfile));
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        await setDoc(doc(db, OWNERS_COLLECTION, user.uid), {
          uid: user.uid,
          email: user.email || '',
          name: newProfile.name,
          firstName,
          lastName,
          photoURL: user.photoURL || '',
          role: initialRole,
          isAdmin: initialRole === 'super_admin',
          assignedLocations: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        siteActivityService.logActivityEvent({
          type: 'user_registration',
          title: 'New User Registered',
          description: `${newProfile.name} (${user.email || user.uid}) created an account with role ${initialRole}.`,
          actorEmail: user.email || undefined,
          actorUid: user.uid,
          targetModule: 'users'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Failed to write profile doc to Firestore:', err);
        }
      }
    }

    // Trigger Super Admin notification for New User Join
    try {
      adminNotificationService.triggerNotification({
        id: `admin-user-join-${user.uid}`,
        type: 'NEW_USER_JOIN',
        title: `👤 New User Joined: ${newProfile.name}`,
        message: `${newProfile.name} (${user.email || 'No email'}) joined the platform as a ${initialRole.replace('_', ' ')}.`,
        userId: user.uid,
        eventDetails: {
          userName: newProfile.name,
          userEmail: user.email || '',
          userRole: initialRole
        }
      }).catch(() => {});

      notificationService.createNotification({
        recipientId: 'super_admin',
        recipientRole: 'all',
        type: 'system_alert',
        title: `👤 New User Joined: ${newProfile.name}`,
        message: `${newProfile.name} (${user.email || 'New Member'}) registered an account (${initialRole.replace('_', ' ')}).`,
        requestId: user.uid,
        linkUrl: `/admin?tab=users`
      }).catch(() => {});
    } catch {
      // non-blocking
    }

    return newProfile;
  },

  /**
   * Update personal profile information (First/Last name, phone, photoURL)
   */
  async updateProfileInfo(
    uid: string, 
    data: { 
      firstName?: string; 
      lastName?: string; 
      name?: string; 
      phone?: string; 
      photoURL?: string; 
    },
    user?: User | null
  ): Promise<void> {
    // Derive compound name if not explicitly passed
    let displayName = data.name;
    if (!displayName && (data.firstName || data.lastName)) {
      displayName = `${data.firstName || ''} ${data.lastName || ''}`.trim();
    }

    const payload: any = {
      updatedAt: new Date().toISOString()
    };

    if (displayName) payload.name = displayName;
    if (data.firstName !== undefined) payload.firstName = data.firstName.trim();
    if (data.lastName !== undefined) payload.lastName = data.lastName.trim();
    if (data.phone !== undefined) payload.phone = data.phone.trim();
    if (data.photoURL !== undefined) payload.photoURL = data.photoURL;

    // Update local cache
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({ ...prev, ...payload }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await updateDoc(docRef, {
          ...payload,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Failed to update profile doc in Firestore:', err);
        }
      }
    }

    // Sync Firebase Auth profile if user instance provided
    if (user && (displayName || data.photoURL)) {
      try {
        await fbUpdateProfile(user, {
          displayName: displayName || user.displayName,
          photoURL: data.photoURL || user.photoURL
        });
      } catch (authErr) {
        console.warn('Could not sync Auth profile:', authErr);
      }
    }
  },

  /**
   * Update Foodie specific preferences (Display name, email, phone, avatar, notifications, privacy, dietary)
   */
  async updateFoodieSettings(
    uid: string,
    data: {
      name?: string;
      email?: string;
      phone?: string;
      photoURL?: string;
      foodiePreferences?: import('../types').FoodiePreferences;
    },
    user?: User | null
  ): Promise<void> {
    const payload: any = {
      updatedAt: new Date().toISOString()
    };

    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.email !== undefined) payload.email = data.email.trim();
    if (data.phone !== undefined) payload.phone = data.phone.trim();
    if (data.photoURL !== undefined) payload.photoURL = data.photoURL;
    if (data.foodiePreferences !== undefined) payload.foodiePreferences = data.foodiePreferences;

    // Update local cache
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({ ...prev, ...payload }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await updateDoc(docRef, {
          ...payload,
          updatedAt: serverTimestamp()
        });

        // Also update users collection if it exists
        try {
          const userDocRef = doc(db, 'users', uid);
          await updateDoc(userDocRef, {
            ...payload,
            updatedAt: serverTimestamp()
          });
        } catch (usersErr) {
          // Silent fallback if users collection is not used
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Failed to update foodie settings in Firestore:', err);
        }
      }
    }

    // Sync Firebase Auth profile if user instance provided
    if (user && (data.name || data.photoURL)) {
      try {
        await fbUpdateProfile(user, {
          displayName: data.name || user.displayName,
          photoURL: data.photoURL !== undefined ? data.photoURL : user.photoURL
        });
      } catch (authErr) {
        console.warn('Could not sync Auth profile:', authErr);
      }
    }
  },

  /**
   * Updates food truck owner's linked Square API configuration
   */
  async updateSquareConfig(uid: string, squareConfig: Partial<OwnerSquareConfig>): Promise<void> {
    let mergedSquareConfig: Partial<OwnerSquareConfig> = { ...squareConfig };
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          mergedSquareConfig = { ...(prev.squareConfig || {}), ...squareConfig };
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({ ...prev, squareConfig: mergedSquareConfig }));
        } else {
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({ uid, squareConfig: mergedSquareConfig }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await setDoc(docRef, {
          uid,
          squareConfig: mergedSquareConfig,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Notice saving Square config to Firestore:', err);
        }
      }
    }
  },

  /**
   * Secure Email Change Workflow:
   * 1. Re-authenticate user with current password
   * 2. Trigger verifyBeforeUpdateEmail (sends verification link to new email address)
   */
  async initiateSecureEmailChange(user: User, currentPassword: string, newEmail: string): Promise<void> {
    if (!user.email) {
      throw new Error('Current user email is not found.');
    }

    const trimmedNew = newEmail.trim().toLowerCase();
    if (trimmedNew === user.email.toLowerCase()) {
      throw new Error('New email address must be different from your current email.');
    }

    // Step 1: Re-authenticate to verify ownership
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);

    // Step 2: Send verification email to the new address before applying the change
    await verifyBeforeUpdateEmail(user, trimmedNew);
  },

  /**
   * Update password with required re-authentication
   */
  async updatePasswordSecure(user: User, currentPassword: string, newPassword: string): Promise<void> {
    if (!user.email) {
      throw new Error('Current user email is not found.');
    }

    // Re-authenticate first
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);

    // Update password
    await fbUpdatePassword(user, newPassword);
  },

  /**
   * Super Admin: Fetch all registered users across all platform collections
   * (owners, users, login_history, foodie_subscribers, truckSubscriptions, userFavorites, trucks, locations)
   * so no registered user or foodie is ever missed.
   */
  async getAllUsers(): Promise<UserProfile[]> {
    if (isQuotaExhausted()) {
      return [];
    }

    try {
      const [
        ownersRes,
        usersRes,
        loginsRes,
        foodieSubsRes,
        truckSubsRes,
        favoritesRes,
        trucksRes,
        locationsRes
      ] = await Promise.allSettled([
        getDocs(collection(db, OWNERS_COLLECTION)),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'login_history')),
        getDocs(collection(db, 'foodie_subscribers')),
        getDocs(collection(db, 'truckSubscriptions')),
        getDocs(collection(db, 'userFavorites')),
        getDocs(collection(db, 'trucks')),
        getDocs(collection(db, 'locations'))
      ]);

      const userMap = new Map<string, UserProfile>();
      const emailToUidMap = new Map<string, string>();
      const truckOwnerUids = new Set<string>();
      const locationManagerUids = new Map<string, Set<string>>();

      // 0. Index truck owners and location managers first so roles & hub assignments are accurate
      if (trucksRes.status === 'fulfilled') {
        trucksRes.value.docs.forEach(tDoc => {
          const td = tDoc.data();
          if (td.ownerId && td.ownerId !== 'anonymous' && !String(td.ownerId).startsWith('ghost_')) {
            truckOwnerUids.add(td.ownerId);
          }
          if (td.claimedByUid) {
            truckOwnerUids.add(td.claimedByUid);
          }
        });
      }

      if (locationsRes.status === 'fulfilled') {
        locationsRes.value.docs.forEach(lDoc => {
          const ld = lDoc.data();
          const mgrUids = [
            ld.managerUserId,
            ld.primaryManagerUid,
            ld.assignedAdminUid,
            ...(Array.isArray(ld.coManagerUserIds) ? ld.coManagerUserIds : [])
          ].filter(Boolean);

          mgrUids.forEach((mUid: string) => {
            if (!locationManagerUids.has(mUid)) {
              locationManagerUids.set(mUid, new Set());
            }
            locationManagerUids.get(mUid)!.add(lDoc.id);
          });
        });
      }

      const upsertUserRecord = (
        rawUid: string,
        rawEmail: string,
        sourceName: string,
        partial: Partial<UserProfile>,
        isFromMasterOwners: boolean = false
      ) => {
        const cleanEmail = (rawEmail || '').trim().toLowerCase();
        let uid = (rawUid || '').trim();

        // Check if we already know this user by email
        if (cleanEmail && emailToUidMap.has(cleanEmail)) {
          const existingUid = emailToUidMap.get(cleanEmail)!;
          // Prefer real Firebase Auth UID over synthetic email-based ID
          if (!uid || uid.startsWith('sub_') || uid.startsWith('email_') || userMap.has(existingUid)) {
            uid = existingUid;
          }
        }

        if (!uid && cleanEmail) {
          uid = `foodie_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
        }
        if (!uid) return;

        if (cleanEmail) {
          emailToUidMap.set(cleanEmail, uid);
        }

        const existing = userMap.get(uid);
        const isSuperEmail = cleanEmail === 'gourminis@gmail.com';

        // Determine intelligent role
        let resolvedRole: UserRole = partial.role || existing?.role || 'foodie';
        if (isSuperEmail || partial.isAdmin === true || existing?.isAdmin === true || resolvedRole === 'super_admin') {
          resolvedRole = 'super_admin';
        } else if (!partial.role && !existing?.role) {
          if (locationManagerUids.has(uid)) {
            resolvedRole = 'location_admin';
          } else if (truckOwnerUids.has(uid)) {
            resolvedRole = 'truck_owner';
          } else {
            resolvedRole = 'foodie';
          }
        }

        const assignedLocs = Array.from(new Set([
          ...(existing?.assignedLocations || []),
          ...(partial.assignedLocations || []),
          ...(locationManagerUids.get(uid) ? Array.from(locationManagerUids.get(uid)!) : [])
        ]));

        const sources = Array.from(new Set([
          ...(existing?.registrationSources || []),
          sourceName
        ]));

        const isSusp = partial.isSuspended !== undefined
          ? partial.isSuspended
          : (partial.status === 'suspended' ? true : (existing?.isSuspended ?? false));

        const statusVal = partial.status || existing?.status || (isSusp ? 'suspended' : 'active');

        const displayName = (
          partial.name ||
          existing?.name ||
          `${partial.firstName || existing?.firstName || ''} ${partial.lastName || existing?.lastName || ''}`.trim() ||
          (cleanEmail ? cleanEmail.split('@')[0] : '') ||
          'Registered User'
        );

        const nameParts = displayName.split(' ');
        const firstName = partial.firstName ?? existing?.firstName ?? nameParts[0] ?? '';
        const lastName = partial.lastName ?? existing?.lastName ?? nameParts.slice(1).join(' ') ?? '';

        const merged: UserProfile = {
          uid,
          email: cleanEmail || existing?.email || '',
          name: displayName,
          firstName,
          lastName,
          phone: partial.phone || existing?.phone || '',
          photoURL: partial.photoURL || existing?.photoURL || '',
          role: resolvedRole,
          status: statusVal,
          isSuspended: isSusp,
          suspensionReason: partial.suspensionReason ?? existing?.suspensionReason ?? '',
          suspendedAt: partial.suspendedAt ?? existing?.suspendedAt ?? '',
          suspendedBy: partial.suspendedBy ?? existing?.suspendedBy ?? '',
          adminNotes: partial.adminNotes ?? existing?.adminNotes ?? '',
          isAdmin: resolvedRole === 'super_admin' || partial.isAdmin === true || existing?.isAdmin === true,
          isPro: partial.isPro ?? partial.isProMember ?? existing?.isPro ?? false,
          isProMember: partial.isPro ?? partial.isProMember ?? existing?.isProMember ?? false,
          assignedLocations: assignedLocs,
          squareConfig: partial.squareConfig || existing?.squareConfig,
          foodiePreferences: partial.foodiePreferences || existing?.foodiePreferences,
          lastLoginAt: partial.lastLoginAt || existing?.lastLoginAt,
          authMethod: partial.authMethod || existing?.authMethod,
          registrationSources: sources,
          needsMasterSync: isFromMasterOwners ? false : (existing?.needsMasterSync ?? true),
          createdAt: partial.createdAt || existing?.createdAt || Timestamp.now(),
          updatedAt: partial.updatedAt || existing?.updatedAt || Timestamp.now(),
        };

        if (sources.includes('owners')) {
          merged.needsMasterSync = false;
        }

        userMap.set(uid, merged);
      };

      // 1. Primary 'owners' collection
      if (ownersRes.status === 'fulfilled') {
        ownersRes.value.docs.forEach(d => {
          const data = d.data();
          if (data.status === 'removed') return;
          const explicitRole: UserRole | undefined = data.role || (data.isAdmin ? 'super_admin' : undefined);
          upsertUserRecord(
            d.id,
            data.email || '',
            'owners',
            {
              name: data.name || '',
              firstName: data.firstName,
              lastName: data.lastName,
              phone: data.phone || '',
              photoURL: data.photoURL || '',
              role: explicitRole,
              status: data.status,
              isSuspended: data.isSuspended === true || data.status === 'suspended',
              suspensionReason: data.suspensionReason,
              suspendedAt: data.suspendedAt,
              suspendedBy: data.suspendedBy,
              adminNotes: data.adminNotes,
              isAdmin: data.isAdmin === true || data.role === 'super_admin',
              isPro: data.isPro === true || data.isProMember === true,
              isProMember: data.isPro === true || data.isProMember === true,
              assignedLocations: Array.isArray(data.assignedLocations) ? data.assignedLocations : [],
              squareConfig: data.squareConfig,
              foodiePreferences: data.foodiePreferences,
              lastLoginAt: data.lastLoginAt,
              authMethod: data.authMethod,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            },
            true
          );
        });
      }

      // 2. Secondary 'users' collection (Foodie settings & legacy profiles)
      if (usersRes.status === 'fulfilled') {
        usersRes.value.docs.forEach(d => {
          const data = d.data();
          if (data.status === 'removed') return;
          upsertUserRecord(
            d.id,
            data.email || '',
            'users',
            {
              name: data.name || data.displayName || '',
              firstName: data.firstName,
              lastName: data.lastName,
              phone: data.phone || '',
              photoURL: data.photoURL || '',
              role: data.role || 'foodie',
              status: data.status,
              isSuspended: data.isSuspended,
              foodiePreferences: data.foodiePreferences,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            }
          );
        });
      }

      // 3. 'login_history' collection (Captures every Firebase Auth user who ever logged in or signed up)
      if (loginsRes.status === 'fulfilled') {
        loginsRes.value.docs.forEach(d => {
          const data = d.data();
          if (!data.uid && !data.email) return;
          const tsIso = data.timestamp?.toDate
            ? data.timestamp.toDate().toISOString()
            : (typeof data.timestamp === 'string' ? data.timestamp : undefined);
          upsertUserRecord(
            data.uid || '',
            data.email || '',
            'login_history',
            {
              name: data.name || '',
              role: data.role || 'foodie',
              authMethod: data.authMethod,
              lastLoginAt: tsIso,
              createdAt: data.timestamp || Timestamp.now(),
            }
          );
        });
      }

      // 4. 'foodie_subscribers' collection (Subscribed foodie users)
      if (foodieSubsRes.status === 'fulfilled') {
        foodieSubsRes.value.docs.forEach(d => {
          const data = d.data();
          if (!data.email && !data.uid) return;
          upsertUserRecord(
            data.uid || data.userId || `sub_${d.id}`,
            data.email || '',
            'foodie_subscribers',
            {
              name: data.name || '',
              phone: data.phone || '',
              role: 'foodie',
              foodiePreferences: data.neighborhood ? { neighborhood: data.neighborhood } : undefined,
            }
          );
        });
      }

      // 5. 'truckSubscriptions' collection (Foodies subscribed to specific food trucks)
      if (truckSubsRes.status === 'fulfilled') {
        truckSubsRes.value.docs.forEach(d => {
          const data = d.data();
          if (!data.email && !data.userId) return;
          upsertUserRecord(
            data.userId || '',
            data.email || '',
            'truckSubscriptions',
            {
              name: data.name || '',
              role: 'foodie',
            }
          );
        });
      }

      // 6. 'userFavorites' collection (Authenticated foodies who favorited trucks)
      if (favoritesRes.status === 'fulfilled') {
        favoritesRes.value.docs.forEach(d => {
          const data = d.data();
          const favUid = data.userId || d.id;
          if (!favUid || favUid === 'anonymous') return;
          upsertUserRecord(
            favUid,
            data.userEmail || data.email || '',
            'userFavorites',
            {
              name: data.userName || '',
              role: 'foodie',
            }
          );
        });
      }

      // 7. 'trucks' collection (Ensure all non-ghost truck owners are represented)
      if (trucksRes.status === 'fulfilled') {
        trucksRes.value.docs.forEach(tDoc => {
          const td = tDoc.data();
          const ownerUid = td.ownerId;
          const ownerEmail = td.contactEmail || td.email || td.claimedByEmail || '';
          if (ownerUid && ownerUid !== 'anonymous' && !String(ownerUid).startsWith('ghost_') && !td.isGhost) {
            upsertUserRecord(
              ownerUid,
              ownerEmail,
              'trucks',
              {
                name: td.ownerName || `${td.name} Owner`,
                phone: td.contactPhone || td.phone || '',
                role: 'truck_owner',
              }
            );
          }
        });
      }

      // 8. 'locations' collection (Ensure all assigned property/location managers are represented)
      if (locationsRes.status === 'fulfilled') {
        locationsRes.value.docs.forEach(lDoc => {
          const ld = lDoc.data();
          const mgrUid = ld.managerUserId || ld.primaryManagerUid || ld.assignedAdminUid || '';
          const mgrEmail = ld.managerEmail || ld.assignedAdminEmail || '';
          if (mgrUid || mgrEmail) {
            upsertUserRecord(
              mgrUid,
              mgrEmail,
              'locations',
              {
                name: ld.contactName || ld.managerName || `${ld.name} Manager`,
                phone: ld.contactPhone || '',
                role: 'location_admin',
                assignedLocations: [lDoc.id],
              }
            );
          }
        });
      }

      return Array.from(userMap.values());
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.error('Error getting all users:', err);
      }
      return [];
    }
  },

  /**
   * Super Admin: Reconcile & persist any discovered users (from login_history, foodie_subscribers, users, etc.)
   * directly into the master 'owners' collection so they have a canonical master profile record.
   */
  async reconcileMissingUsersToMasterDirectory(usersToSync?: UserProfile[]): Promise<number> {
    if (isQuotaExhausted()) return 0;
    try {
      const targetList = usersToSync || (await this.getAllUsers()).filter(u => u.needsMasterSync);
      let syncedCount = 0;

      for (const u of targetList) {
        if (!u.uid) continue;
        const docRef = doc(db, OWNERS_COLLECTION, u.uid);
        const payload: Record<string, any> = {
          uid: u.uid,
          email: u.email || '',
          name: u.name || 'Registered User',
          firstName: u.firstName || '',
          lastName: u.lastName || '',
          phone: u.phone || '',
          photoURL: u.photoURL || '',
          role: u.role || 'foodie',
          status: u.status || 'active',
          isSuspended: u.isSuspended === true,
          isAdmin: u.role === 'super_admin' || u.isAdmin === true,
          isPro: u.isPro === true,
          isProMember: u.isPro === true,
          assignedLocations: u.assignedLocations || [],
          registrationSources: Array.from(new Set([...(u.registrationSources || []), 'owners'])),
          updatedAt: serverTimestamp(),
        };
        if (u.foodiePreferences) payload.foodiePreferences = u.foodiePreferences;
        if (u.adminNotes) payload.adminNotes = u.adminNotes;

        await setDoc(docRef, payload, { merge: true });
        syncedCount++;
      }

      if (syncedCount > 0) {
        siteActivityService.logActivityEvent({
          type: 'user_registration',
          title: 'Master User Directory Reconciled',
          description: `Synchronized ${syncedCount} discovered user account(s) into the master RBAC directory.`,
          targetModule: 'users'
        }).catch(() => {});
      }

      return syncedCount;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.error('[userService:reconcileMissingUsersToMasterDirectory] Error:', err);
        throw err;
      }
      return 0;
    }
  },

  /**
   * Super Admin: Create a new user profile record directly in the master directory
   */
  async createUserAccountByAdmin(data: {
    uid?: string;
    email: string;
    name: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    photoURL?: string;
    role: UserRole;
    status?: 'active' | 'suspended' | 'pending';
    isPro?: boolean;
    assignedLocations?: string[];
    adminNotes?: string;
    foodiePreferences?: import('../types').FoodiePreferences;
  }): Promise<UserProfile> {
    const cleanEmail = data.email.trim().toLowerCase();
    const uid = (data.uid && data.uid.trim()) || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const nameParts = (data.name || '').trim().split(' ');
    const firstName = data.firstName ?? nameParts[0] ?? '';
    const lastName = data.lastName ?? nameParts.slice(1).join(' ') ?? '';
    const isSusp = data.status === 'suspended';

    const newProfile: UserProfile = {
      uid,
      email: cleanEmail,
      name: data.name.trim() || cleanEmail.split('@')[0] || 'New User',
      firstName,
      lastName,
      phone: (data.phone || '').trim(),
      photoURL: data.photoURL || '',
      role: data.role,
      status: data.status || 'active',
      isSuspended: isSusp,
      adminNotes: data.adminNotes || '',
      isAdmin: data.role === 'super_admin',
      isPro: data.isPro === true,
      isProMember: data.isPro === true,
      assignedLocations: data.assignedLocations || [],
      foodiePreferences: data.foodiePreferences,
      registrationSources: ['owners'],
      needsMasterSync: false,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        const firestorePayload: Record<string, any> = {
          uid,
          email: newProfile.email,
          name: newProfile.name,
          firstName: newProfile.firstName,
          lastName: newProfile.lastName,
          phone: newProfile.phone,
          photoURL: newProfile.photoURL,
          role: newProfile.role,
          status: newProfile.status,
          isSuspended: newProfile.isSuspended,
          adminNotes: newProfile.adminNotes,
          isAdmin: newProfile.isAdmin,
          isPro: newProfile.isPro,
          isProMember: newProfile.isProMember,
          assignedLocations: newProfile.assignedLocations,
          registrationSources: ['owners'],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (newProfile.foodiePreferences) {
          firestorePayload.foodiePreferences = newProfile.foodiePreferences;
        }
        await setDoc(docRef, firestorePayload, { merge: true });

        siteActivityService.logActivityEvent({
          type: 'user_registration',
          title: 'Admin Created User Account',
          description: `Created user ${newProfile.name} (${newProfile.email}) with role ${newProfile.role.toUpperCase()}.`,
          actorUid: uid,
          actorEmail: newProfile.email,
          targetModule: 'users'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:createUserAccountByAdmin] Error:', err);
          throw err;
        }
      }
    }

    return newProfile;
  },

  /**
   * Super Admin: Update a user's role and assigned locations
   */
  async updateUserRole(
    uid: string, 
    role: UserRole, 
    assignedLocations: string[] = []
  ): Promise<void> {
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({
            ...prev,
            role,
            isAdmin: role === 'super_admin',
            assignedLocations
          }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await setDoc(docRef, {
          uid,
          role,
          isAdmin: role === 'super_admin',
          assignedLocations,
          updatedAt: serverTimestamp()
        }, { merge: true });

        try {
          const userDocRef = doc(db, 'users', uid);
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            await updateDoc(userDocRef, {
              role,
              isAdmin: role === 'super_admin',
              assignedLocations,
              updatedAt: serverTimestamp()
            });
          }
        } catch (e) {}

        siteActivityService.logActivityEvent({
          type: 'user_registration',
          title: 'User Role Updated',
          description: `User UID ${uid} role updated to ${role.replace('_', ' ').toUpperCase()}.`,
          actorUid: uid,
          targetModule: 'users'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          throw err;
        }
      }
    }
  },

  /**
   * Super Admin: Override and update any or all user profile attributes
   */
  async updateUserAdmin(uid: string, updates: Partial<UserProfile>): Promise<void> {
    const cleaned: Record<string, any> = {};
    Object.entries(updates).forEach(([k, v]) => {
      if (v !== undefined && k !== 'createdAt' && k !== 'updatedAt' && k !== 'needsMasterSync') {
        cleaned[k] = v;
      }
    });

    if (cleaned.role) {
      cleaned.isAdmin = cleaned.role === 'super_admin';
    }
    if (cleaned.isPro !== undefined) {
      cleaned.isProMember = cleaned.isPro;
    }
    if (cleaned.status !== undefined) {
      cleaned.isSuspended = cleaned.status === 'suspended';
    } else if (cleaned.isSuspended !== undefined) {
      cleaned.status = cleaned.isSuspended ? 'suspended' : 'active';
    }

    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({
            ...prev,
            ...cleaned
          }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await setDoc(docRef, {
          uid,
          ...cleaned,
          updatedAt: serverTimestamp()
        }, { merge: true });

        // Also keep 'users' collection in sync if record exists there
        try {
          const userDocRef = doc(db, 'users', uid);
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            await setDoc(userDocRef, {
              ...cleaned,
              updatedAt: serverTimestamp()
            }, { merge: true });
          }
        } catch (e) {}
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:updateUserAdmin] Error updating user:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Super Admin: Suspend or Reactivate a user account
   */
  async setUserSuspensionStatus(
    uid: string,
    suspend: boolean,
    reason?: string,
    adminEmail?: string
  ): Promise<void> {
    const status = suspend ? 'suspended' : 'active';
    const suspensionReason = suspend ? (reason?.trim() || 'Suspended by Master Administrator') : '';
    const suspendedAt = suspend ? new Date().toISOString() : '';
    const suspendedBy = suspend ? (adminEmail || 'Super Admin') : '';

    await this.updateUserAdmin(uid, {
      status,
      isSuspended: suspend,
      suspensionReason,
      suspendedAt,
      suspendedBy,
    });

    siteActivityService.logActivityEvent({
      type: 'user_registration',
      title: suspend ? 'User Account Suspended' : 'User Account Reactivated',
      description: suspend
        ? `User UID ${uid} was suspended (${suspensionReason}).`
        : `User UID ${uid} was restored to active status.`,
      actorUid: uid,
      actorEmail: adminEmail,
      targetModule: 'users'
    }).catch(() => {});
  },

  /**
   * Securely toggles or sets the PRO subscription 'isPro' status on the owner document in Firestore
   */
  async toggleProSubscription(uid: string, nextIsPro?: boolean): Promise<boolean> {
    const current = await this.getUserProfile(uid);
    const targetState = nextIsPro !== undefined ? nextIsPro : !(current?.isPro ?? false);

    // Update local cache immediately
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedStr = localStorage.getItem(`bft_user_profile_${uid}`);
        if (cachedStr) {
          const prev = JSON.parse(cachedStr);
          localStorage.setItem(`bft_user_profile_${uid}`, JSON.stringify({
            ...prev,
            isPro: targetState,
            isProMember: targetState
          }));
        }
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, OWNERS_COLLECTION, uid);
        await setDoc(docRef, {
          isPro: targetState,
          isProMember: targetState,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:toggleProSubscription] Firestore update error:', err);
          throw err;
        }
      }
    }

    return targetState;
  },

  /**
   * Super Admin: Delete user profile from Firestore and local storage,
   * with optional truck ownership and hub management reassignment
   */
  async deleteUserProfile(
    uid: string,
    options?: {
      email?: string;
      transferTrucksToUid?: string;
      transferLocationsToUid?: string;
    }
  ): Promise<void> {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(`bft_user_profile_${uid}`);
      } catch (e) {}
    }

    if (!isQuotaExhausted()) {
      try {
        // 1. If user owns trucks and transferTrucksToUid is specified, transfer them
        if (options?.transferTrucksToUid) {
          try {
            const trucksSnap = await getDocs(collection(db, 'trucks'));
            const truckUpdates: Promise<any>[] = [];
            trucksSnap.docs.forEach(tDoc => {
              if (tDoc.data().ownerId === uid) {
                truckUpdates.push(updateDoc(tDoc.ref, {
                  ownerId: options.transferTrucksToUid,
                  updatedAt: serverTimestamp()
                }));
              }
            });
            await Promise.all(truckUpdates);
          } catch (e) {
            console.warn('Could not transfer owned trucks during user deletion:', e);
          }
        }

        // 2. Delete from owners collection
        const ownerDocRef = doc(db, OWNERS_COLLECTION, uid);
        await deleteDoc(ownerDocRef);

        // 3. Delete from users collection if present
        try {
          const userDocRef = doc(db, 'users', uid);
          await deleteDoc(userDocRef);
        } catch (e) {}

        // 4. Clean up foodie_subscribers if synthetic sub_ ID or matching email
        try {
          if (uid.startsWith('sub_')) {
            await deleteDoc(doc(db, 'foodie_subscribers', uid.replace(/^sub_/, '')));
          }
          if (options?.email) {
            const cleanEmail = options.email.trim().toLowerCase();
            const subsSnap = await getDocs(collection(db, 'foodie_subscribers'));
            const delPromises: Promise<any>[] = [];
            subsSnap.docs.forEach(sDoc => {
              if ((sDoc.data().email || '').trim().toLowerCase() === cleanEmail) {
                delPromises.push(deleteDoc(sDoc.ref));
              }
            });
            await Promise.all(delPromises);
          }
        } catch (e) {}

        siteActivityService.logActivityEvent({
          type: 'user_registration',
          title: 'User Account Removed',
          description: `User account ${options?.email || uid} was permanently removed from the platform.`,
          actorUid: uid,
          targetModule: 'users'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:deleteUserProfile] Error deleting user:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Super Admin: Delete a manager and safely reassign or transfer their managed hubs to a successor
   */
  async deleteManagerAndTransferHubs(managerUid: string, successorUid?: string): Promise<{ transferredHubs: number }> {
    let transferredHubs = 0;

    if (!isQuotaExhausted()) {
      try {
        // 1. Fetch all locations in Firestore
        const locsSnap = await getDocs(collection(db, 'locations'));
        const batchPromises: Promise<any>[] = [];

        for (const locDoc of locsSnap.docs) {
          const locData = locDoc.data();
          const isPrimary = locData.managerUserId === managerUid || locData.primaryManagerUid === managerUid || locData.assignedAdminUid === managerUid;
          const coManagers: string[] = Array.isArray(locData.coManagerUserIds) ? locData.coManagerUserIds : [];
          const isCoManager = coManagers.includes(managerUid);

          if (isPrimary || isCoManager) {
            transferredHubs++;
            const updates: Record<string, any> = {
              updatedAt: serverTimestamp()
            };

            if (isPrimary) {
              if (successorUid) {
                updates.managerUserId = successorUid;
                updates.primaryManagerUid = successorUid;
              } else {
                updates.managerUserId = null;
                updates.primaryManagerUid = null;
              }
            }

            if (isCoManager) {
              const updatedCoManagers = coManagers.filter(id => id !== managerUid);
              if (successorUid && !updatedCoManagers.includes(successorUid) && updates.managerUserId !== successorUid) {
                updatedCoManagers.push(successorUid);
              }
              updates.coManagerUserIds = updatedCoManagers;
            }

            batchPromises.push(updateDoc(locDoc.ref, updates));
          }
        }

        await Promise.all(batchPromises);

        // 2. If successorUid provided, add transferred hub IDs to successor's profile
        if (successorUid) {
          const successorProfile = await this.getUserProfile(successorUid);
          if (successorProfile) {
            const locsSnapAfter = await getDocs(collection(db, 'locations'));
            const successorAssigned: string[] = [];
            locsSnapAfter.forEach(d => {
              const data = d.data();
              if (data.managerUserId === successorUid || data.primaryManagerUid === successorUid || (Array.isArray(data.coManagerUserIds) && data.coManagerUserIds.includes(successorUid))) {
                successorAssigned.push(d.id);
              }
            });
            const merged = Array.from(new Set([...(successorProfile.assignedLocations || []), ...successorAssigned]));
            await this.updateUserRole(successorUid, successorProfile.role, merged);
          }
        }

        // 3. Delete manager profile
        await this.deleteUserProfile(managerUid);
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:deleteManagerAndTransferHubs] Error:', err);
          throw err;
        }
      }
    } else {
      await this.deleteUserProfile(managerUid);
    }

    return { transferredHubs };
  },

  /**
   * Super Admin: Update primary & co-manager assignments for a location
   */
  async updateLocationManagerAssignments(
    locationId: string, 
    primaryManagerUid: string | null, 
    coManagerUids: string[]
  ): Promise<void> {
    if (!isQuotaExhausted()) {
      try {
        const locRef = doc(db, 'locations', locationId);
        await updateDoc(locRef, {
          managerUserId: primaryManagerUid || null,
          primaryManagerUid: primaryManagerUid || null,
          coManagerUserIds: coManagerUids,
          updatedAt: serverTimestamp()
        });

        // Also sync all users' assignedLocations
        const allUsers = await this.getAllUsers();
        for (const u of allUsers) {
          const shouldHave = (primaryManagerUid === u.uid) || coManagerUids.includes(u.uid);
          const currentHas = (u.assignedLocations || []).includes(locationId);
          if (shouldHave !== currentHas) {
            const next = shouldHave 
              ? [...(u.assignedLocations || []), locationId] 
              : (u.assignedLocations || []).filter(id => id !== locationId);
            await this.updateUserRole(u.uid, u.role, next);
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[userService:updateLocationManagerAssignments] Error:', err);
          throw err;
        }
      }
    }
  }
};
