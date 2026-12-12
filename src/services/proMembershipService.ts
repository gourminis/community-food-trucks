import { 
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc,
  collection,
  onSnapshot, 
  Unsubscribe,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { MembershipSubscription } from '../types/billingVault';

export interface ProMembershipFlags {
  waiveSpotBookingFees: boolean;
  advancedAnalytics: boolean;
  aiRouteOptimizer: boolean;
  squareAutoSync: boolean;
  prioritySpotQueue: boolean;
  zeroCateringCommission: boolean;
  customPdfBranding: boolean;
  [key: string]: boolean;
}

export interface CustomProBenefit {
  id: string;
  title: string;
  description: string;
  category: 'feature' | 'financial' | 'operational' | 'custom';
  enabled: boolean;
  createdAt: number;
}

export interface MembershipPlan {
  planId: string;
  planName: string;
  monthlyAmount: number;
  billingInterval?: 'monthly' | 'annual';
  description: string;
  badge: string;
  features: string[];
  flags?: Partial<ProMembershipFlags>;
  isCustom?: boolean;
  createdBy?: string;
  updatedAt: number;
}

export interface OwnerProProfile {
  truckOwnerId: string;
  isProMember: boolean;
  membershipTier: string;
  subscription?: MembershipSubscription;
  flags: ProMembershipFlags;
  customBenefits: CustomProBenefit[];
  updatedAt: number;
}

export const DEFAULT_PRO_FLAGS: ProMembershipFlags = {
  waiveSpotBookingFees: true,
  advancedAnalytics: true,
  aiRouteOptimizer: true,
  squareAutoSync: true,
  prioritySpotQueue: true,
  zeroCateringCommission: true,
  customPdfBranding: true
};

export const DEFAULT_FREE_FLAGS: ProMembershipFlags = {
  waiveSpotBookingFees: false,
  advancedAnalytics: false,
  aiRouteOptimizer: false,
  squareAutoSync: false,
  prioritySpotQueue: false,
  zeroCateringCommission: false,
  customPdfBranding: false
};

export const DEFAULT_INITIAL_PLANS: MembershipPlan[] = [
  {
    planId: 'basic',
    planName: 'Starter Free Plan',
    monthlyAmount: 0.0,
    billingInterval: 'monthly',
    description: 'Essential food truck operational tools with standard marketplace fees.',
    badge: 'Standard',
    features: [
      'Standard Street Booking ($35/spot fee)',
      'Basic Mobile Menus & Live Status',
      'Manual Catering Invoice Generator'
    ],
    flags: DEFAULT_FREE_FLAGS,
    isCustom: false,
    updatedAt: Date.now()
  },
  {
    planId: 'pro_membership',
    planName: 'Food Truck PRO Enterprise',
    monthlyAmount: 49.0,
    billingInterval: 'monthly',
    description: 'All-inclusive premium subscription with $0.00 spot fees and full Square sync.',
    badge: 'Most Popular',
    features: [
      '100% Waived Location Spot Booking Fees ($0.00)',
      'Square Web Invoices with Instant Client QR Codes',
      'Full Advanced Revenue & Footfall Analytics',
      'AI Route & Weather Demand Optimizer',
      'Priority Spot Bay Approvals on Bellevue & Kirkland Hubs',
      '0% Platform Catering Commission'
    ],
    flags: DEFAULT_PRO_FLAGS,
    isCustom: false,
    updatedAt: Date.now()
  },
  {
    planId: 'enterprise',
    planName: 'Multi-Truck Fleet VIP',
    monthlyAmount: 99.0,
    billingInterval: 'monthly',
    description: 'Dedicated fleet concierge, custom domain branding, and white-glove event matching.',
    badge: 'VIP Fleet',
    features: [
      'Everything in PRO Enterprise for Unlimited Trucks',
      'Dedicated Account Manager & Concierge',
      'Custom Domain & Brand Theming',
      'Guaranteed Prime Venue Corner Stalls'
    ],
    flags: {
      ...DEFAULT_PRO_FLAGS,
      customPdfBranding: true
    },
    isCustom: false,
    updatedAt: Date.now()
  }
];

export const PRECONFIGURED_PLANS: Record<string, MembershipPlan> = {
  basic: DEFAULT_INITIAL_PLANS[0],
  pro_membership: DEFAULT_INITIAL_PLANS[1],
  enterprise: DEFAULT_INITIAL_PLANS[2]
};

export const INITIAL_CUSTOM_BENEFITS: CustomProBenefit[] = [
  {
    id: 'free_commissary',
    title: 'Commissary Kitchen Discount',
    description: 'Partner discount on overnight food storage and greywater disposal.',
    category: 'operational',
    enabled: true,
    createdAt: Date.now() - 86400000 * 3
  },
  {
    id: 'city_permit_filing',
    title: 'Automated Municipal Permit Assist',
    description: 'Expedited King County & Bellevue Department of Transportation street-use permits.',
    category: 'operational',
    enabled: true,
    createdAt: Date.now() - 86400000 * 2
  }
];

/**
 * Utility Service to manage 'PRO Membership' subscriptions, custom plans, benefits, and feature flags in Firestore.
 * Handles real-time synchronization, modifying plans, adding custom perks, and checking active permissions.
 */
export class ProMembershipService {
  /**
   * Listen to all membership plans in Firestore in real time.
   * Automatically seeds default plans if the collection is empty.
   */
  static subscribeToPlans(callback: (plans: MembershipPlan[]) => void): Unsubscribe {
    const plansCol = collection(db, 'membership_plans');
    return onSnapshot(plansCol, async (snapshot) => {
      if (snapshot.empty) {
        // Seed default plans into Firestore so they are real editable documents
        try {
          for (const plan of DEFAULT_INITIAL_PLANS) {
            await setDoc(doc(db, 'membership_plans', plan.planId), plan, { merge: true });
          }
        } catch (err) {
          console.warn('[ProMembershipService] Error seeding default plans:', err);
        }
        callback(DEFAULT_INITIAL_PLANS);
      } else {
        const loadedPlans: MembershipPlan[] = [];
        snapshot.forEach((d) => {
          loadedPlans.push({ planId: d.id, ...(d.data() as Omit<MembershipPlan, 'planId'>) });
        });
        
        // Sort: basic first, then pro_membership, then enterprise, then custom plans by creation
        loadedPlans.sort((a, b) => {
          const orderMap: Record<string, number> = { basic: 1, pro_membership: 2, enterprise: 3 };
          const orderA = orderMap[a.planId] || 10;
          const orderB = orderMap[b.planId] || 10;
          if (orderA !== orderB) return orderA - orderB;
          return (a.monthlyAmount || 0) - (b.monthlyAmount || 0);
        });

        callback(loadedPlans);
      }
    }, (err) => {
      console.warn('[ProMembershipService] Plans listener error, fallback to defaults:', err);
      callback(DEFAULT_INITIAL_PLANS);
    });
  }

  /**
   * Add or edit/modify a membership plan in Firestore
   */
  static async saveOrUpdatePlan(plan: MembershipPlan): Promise<void> {
    const planId = plan.planId || `plan_${Date.now()}`;
    const payload: MembershipPlan = {
      ...plan,
      planId,
      monthlyAmount: Number(plan.monthlyAmount) || 0,
      updatedAt: Date.now()
    };

    const docRef = doc(db, 'membership_plans', planId);
    await setDoc(docRef, payload, { merge: true });
  }

  /**
   * Delete a custom membership plan from Firestore
   */
  static async deletePlan(planId: string): Promise<void> {
    if (!planId) return;
    const docRef = doc(db, 'membership_plans', planId);
    await deleteDoc(docRef);
  }

  /**
   * Fetch current PRO membership profile and flags for an owner
   */
  static async getProMembershipProfile(ownerId: string): Promise<OwnerProProfile> {
    if (!ownerId) {
      return {
        truckOwnerId: '',
        isProMember: false,
        membershipTier: 'basic',
        flags: DEFAULT_FREE_FLAGS,
        customBenefits: [],
        updatedAt: Date.now()
      };
    }

    try {
      const docRef = doc(db, 'truck_billing_profiles', ownerId);
      const snap = await getDoc(docRef);

      if (snap.exists()) {
        const data = snap.data();
        const sub = data.membershipSubscription as MembershipSubscription | undefined;
        const isPro = sub?.status === 'active' 
          ? (sub.planId !== 'basic' && sub.monthlyAmount > 0)
          : (data.isProMember === true);

        const savedFlags = data.proFlags || {};
        const savedCustomBenefits = (data.customBenefits as CustomProBenefit[]) || INITIAL_CUSTOM_BENEFITS;
        
        return {
          truckOwnerId: ownerId,
          isProMember: isPro,
          membershipTier: sub?.planId || (isPro ? 'pro_membership' : 'basic'),
          subscription: sub,
          flags: {
            ...(isPro ? DEFAULT_PRO_FLAGS : DEFAULT_FREE_FLAGS),
            ...savedFlags,
            waiveSpotBookingFees: data.waiveSpotBookingFees ?? savedFlags.waiveSpotBookingFees ?? isPro
          },
          customBenefits: savedCustomBenefits,
          updatedAt: data.updatedAt || Date.now()
        };
      }
    } catch (err) {
      console.warn('[ProMembershipService] Error reading profile from Firestore, using default:', err);
    }

    return {
      truckOwnerId: ownerId,
      isProMember: true,
      membershipTier: 'pro_membership',
      subscription: {
        planId: 'pro_membership',
        planName: 'Food Truck PRO Enterprise',
        monthlyAmount: 49.00,
        status: 'active',
        autoRenew: true,
        currentPeriodStart: Date.now() - 86400000 * 5,
        currentPeriodEnd: Date.now() + 86400000 * 25,
        updatedAt: Date.now()
      },
      flags: DEFAULT_PRO_FLAGS,
      customBenefits: INITIAL_CUSTOM_BENEFITS,
      updatedAt: Date.now()
    };
  }

  /**
   * Update or switch the membership subscription tier (Basic, PRO Enterprise, Enterprise, or Custom Plan)
   */
  static async updateSubscriptionPlan(
    ownerId: string,
    planId: string,
    planDetails?: {
      planName?: string;
      monthlyAmount?: number;
      autoRenew?: boolean;
      flags?: Partial<ProMembershipFlags>;
    }
  ): Promise<void> {
    if (!ownerId) return;

    // Check if plan exists in preconfigured or fetch details
    const planConfig = PRECONFIGURED_PLANS[planId];
    const planName = planDetails?.planName || planConfig?.planName || 'Custom Plan';
    const amount = planDetails?.monthlyAmount ?? (planConfig ? planConfig.monthlyAmount : 49.00);
    const isPro = planId !== 'basic' && amount > 0;
    const autoRenew = planDetails?.autoRenew ?? true;

    const subscriptionPayload: MembershipSubscription = {
      planId,
      planName,
      monthlyAmount: amount,
      status: 'active',
      autoRenew,
      currentPeriodStart: Date.now(),
      currentPeriodEnd: Date.now() + 30 * 24 * 60 * 60 * 1000,
      updatedAt: Date.now()
    };

    const targetFlags = isPro 
      ? { ...DEFAULT_PRO_FLAGS, ...(planConfig?.flags || {}), ...(planDetails?.flags || {}) }
      : { ...DEFAULT_FREE_FLAGS, ...(planDetails?.flags || {}) };

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(docRef, {
      truckOwnerId: ownerId,
      isProMember: isPro,
      membershipSubscription: subscriptionPayload,
      waiveSpotBookingFees: targetFlags.waiveSpotBookingFees ?? isPro,
      proFlags: targetFlags,
      updatedAt: Date.now()
    }, { merge: true });
  }

  /**
   * Cancel or reactivate subscription auto-renewal
   */
  static async toggleAutoRenew(ownerId: string, currentAutoRenew: boolean): Promise<boolean> {
    if (!ownerId) return !currentAutoRenew;
    const nextVal = !currentAutoRenew;

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(docRef, {
      'membershipSubscription.autoRenew': nextVal,
      updatedAt: Date.now()
    }, { merge: true });

    return nextVal;
  }

  /**
   * Update a specific PRO feature flag in Firestore
   */
  static async updateProFlag(
    ownerId: string, 
    flagKey: keyof ProMembershipFlags, 
    enabled: boolean
  ): Promise<void> {
    if (!ownerId) return;

    try {
      const docRef = doc(db, 'truck_billing_profiles', ownerId);
      const payload: Record<string, any> = {
        [`proFlags.${String(flagKey)}`]: enabled,
        updatedAt: Date.now()
      };

      if (flagKey === 'waiveSpotBookingFees') {
        payload.waiveSpotBookingFees = enabled;
      }

      await setDoc(docRef, payload, { merge: true });
    } catch (err) {
      console.error(`[ProMembershipService] Error updating flag ${String(flagKey)}:`, err);
      throw err;
    }
  }

  /**
   * Add a new custom PRO benefit
   */
  static async addCustomBenefit(
    ownerId: string,
    benefit: Omit<CustomProBenefit, 'id' | 'createdAt'>
  ): Promise<CustomProBenefit> {
    if (!ownerId) throw new Error('Missing ownerId');

    const newBenefit: CustomProBenefit = {
      ...benefit,
      id: `ben_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: Date.now()
    };

    const profile = await this.getProMembershipProfile(ownerId);
    const updatedBenefits = [...profile.customBenefits, newBenefit];

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(docRef, {
      customBenefits: updatedBenefits,
      updatedAt: Date.now()
    }, { merge: true });

    return newBenefit;
  }

  /**
   * Modify or edit an existing custom PRO benefit
   */
  static async updateCustomBenefit(
    ownerId: string,
    benefitId: string,
    updates: Partial<Omit<CustomProBenefit, 'id' | 'createdAt'>>
  ): Promise<void> {
    if (!ownerId || !benefitId) return;

    const profile = await this.getProMembershipProfile(ownerId);
    const updatedBenefits = profile.customBenefits.map(b => {
      if (b.id === benefitId) {
        return { ...b, ...updates };
      }
      return b;
    });

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(docRef, {
      customBenefits: updatedBenefits,
      updatedAt: Date.now()
    }, { merge: true });
  }

  /**
   * Delete or remove a custom benefit
   */
  static async deleteCustomBenefit(ownerId: string, benefitId: string): Promise<void> {
    if (!ownerId || !benefitId) return;

    const profile = await this.getProMembershipProfile(ownerId);
    const filteredBenefits = profile.customBenefits.filter(b => b.id !== benefitId);

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(docRef, {
      customBenefits: filteredBenefits,
      updatedAt: Date.now()
    }, { merge: true });
  }

  /**
   * Toggle spot fee waiver ($0.00 spot booking fees) directly
   */
  static async toggleSpotFeeWaiver(ownerId: string, enabled: boolean): Promise<void> {
    return this.updateProFlag(ownerId, 'waiveSpotBookingFees', enabled);
  }

  /**
   * Securely toggles the owner's PRO subscription status in Firestore:
   * 1. Updates owners/{ownerId} document with 'isPro' and 'isProMember'
   * 2. Synchronizes truck_billing_profiles/{ownerId} with isPro, isProMember, membershipSubscription, waiveSpotBookingFees, and proFlags
   */
  static async toggleProSubscription(
    ownerId: string, 
    forcedNextState?: boolean
  ): Promise<boolean> {
    if (!ownerId) throw new Error('Missing owner ID');

    // 1. Fetch current profile
    const currentProfile = await this.getProMembershipProfile(ownerId);
    const nextIsPro = forcedNextState !== undefined ? forcedNextState : !currentProfile.isProMember;

    const targetFlags = nextIsPro ? {
      ...DEFAULT_PRO_FLAGS,
      ...(currentProfile.flags || {}),
      waiveSpotBookingFees: true,
      advancedAnalytics: true
    } : {
      ...DEFAULT_FREE_FLAGS,
      waiveSpotBookingFees: false,
      advancedAnalytics: false
    };

    const targetSubscription: MembershipSubscription = {
      planId: nextIsPro 
        ? (currentProfile.subscription?.planId && currentProfile.subscription.planId !== 'basic' ? currentProfile.subscription.planId : 'pro_membership')
        : 'basic',
      planName: nextIsPro 
        ? (currentProfile.subscription?.planName && currentProfile.subscription.planId !== 'basic' ? currentProfile.subscription.planName : 'Food Truck PRO Enterprise')
        : 'Starter Free Plan',
      monthlyAmount: nextIsPro ? 49.00 : 0.00,
      status: nextIsPro ? 'active' : 'canceled',
      autoRenew: nextIsPro,
      currentPeriodStart: Date.now(),
      currentPeriodEnd: Date.now() + 30 * 24 * 60 * 60 * 1000,
      updatedAt: Date.now()
    };

    // Update truck_billing_profiles
    const billingRef = doc(db, 'truck_billing_profiles', ownerId);
    await setDoc(billingRef, {
      truckOwnerId: ownerId,
      isPro: nextIsPro,
      isProMember: nextIsPro,
      membershipTier: nextIsPro ? 'pro_membership' : 'basic',
      membershipSubscription: targetSubscription,
      waiveSpotBookingFees: nextIsPro,
      proFlags: targetFlags,
      updatedAt: Date.now()
    }, { merge: true });

    // Update owners/{ownerId} with isPro
    try {
      const ownerRef = doc(db, 'owners', ownerId);
      await setDoc(ownerRef, {
        isPro: nextIsPro,
        isProMember: nextIsPro,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('[ProMembershipService] Could not update owners collection document directly:', e);
    }

    return nextIsPro;
  }

  /**
   * Evaluate whether a feature flag is enabled for an owner
   */
  static hasProFeatureAccess(
    flagKey: keyof ProMembershipFlags, 
    profile?: OwnerProProfile | null
  ): boolean {
    if (!profile) return false;
    if (!profile.isProMember) return false;
    return profile.flags[flagKey] ?? false;
  }

  /**
   * Real-time Firestore snapshot listener for PRO membership profile and flags
   */
  static subscribeToProMembership(
    ownerId: string, 
    callback: (profile: OwnerProProfile) => void
  ): Unsubscribe {
    if (!ownerId) {
      callback({
        truckOwnerId: '',
        isProMember: false,
        membershipTier: 'basic',
        flags: DEFAULT_FREE_FLAGS,
        customBenefits: [],
        updatedAt: Date.now()
      });
      return () => {};
    }

    const docRef = doc(db, 'truck_billing_profiles', ownerId);
    return onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const sub = data.membershipSubscription as MembershipSubscription | undefined;
        const isPro = sub?.status === 'active' 
          ? (sub.planId !== 'basic' && (sub.monthlyAmount > 0 || sub.planId === 'pro_membership' || sub.planId === 'enterprise'))
          : (data.isProMember === true);

        const savedFlags = data.proFlags || {};
        const savedCustomBenefits = (data.customBenefits as CustomProBenefit[]) || INITIAL_CUSTOM_BENEFITS;

        callback({
          truckOwnerId: ownerId,
          isProMember: isPro,
          membershipTier: sub?.planId || (isPro ? 'pro_membership' : 'basic'),
          subscription: sub,
          flags: {
            ...(isPro ? DEFAULT_PRO_FLAGS : DEFAULT_FREE_FLAGS),
            ...savedFlags,
            waiveSpotBookingFees: data.waiveSpotBookingFees ?? savedFlags.waiveSpotBookingFees ?? isPro
          },
          customBenefits: savedCustomBenefits,
          updatedAt: data.updatedAt || Date.now()
        });
      } else {
        callback({
          truckOwnerId: ownerId,
          isProMember: true,
          membershipTier: 'pro_membership',
          subscription: {
            planId: 'pro_membership',
            planName: 'Food Truck PRO Enterprise',
            monthlyAmount: 49.00,
            status: 'active',
            autoRenew: true,
            currentPeriodStart: Date.now() - 86400000 * 5,
            currentPeriodEnd: Date.now() + 86400000 * 25,
            updatedAt: Date.now()
          },
          flags: DEFAULT_PRO_FLAGS,
          customBenefits: INITIAL_CUSTOM_BENEFITS,
          updatedAt: Date.now()
        });
      }
    }, (err) => {
      console.warn('[ProMembershipService] Snapshot listener error:', err);
    });
  }
}
