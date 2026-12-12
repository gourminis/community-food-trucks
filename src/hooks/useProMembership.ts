import { useState, useEffect, useCallback } from 'react';
import { 
  ProMembershipService, 
  OwnerProProfile, 
  ProMembershipFlags, 
  CustomProBenefit,
  MembershipPlan,
  DEFAULT_INITIAL_PLANS,
  DEFAULT_FREE_FLAGS 
} from '../services/proMembershipService';

/**
 * Custom React Hook to consume and manipulate PRO Membership Subscriptions, Plans & Feature Flags in real-time.
 */
export function useProMembership(ownerId?: string) {
  const activeOwnerId = ownerId || 'demo_owner_1';

  const [profile, setProfile] = useState<OwnerProProfile>({
    truckOwnerId: activeOwnerId,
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
    flags: DEFAULT_FREE_FLAGS,
    customBenefits: [],
    updatedAt: Date.now()
  });

  const [plans, setPlans] = useState<MembershipPlan[]>(DEFAULT_INITIAL_PLANS);
  const [loading, setLoading] = useState<boolean>(true);

  // 1. Subscribe to owner's membership profile
  useEffect(() => {
    if (!activeOwnerId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubProfile = ProMembershipService.subscribeToProMembership(activeOwnerId, (updatedProfile) => {
      setProfile(updatedProfile);
      setLoading(false);
    });

    return () => unsubProfile();
  }, [activeOwnerId]);

  // 2. Subscribe to membership plans from Firestore
  useEffect(() => {
    const unsubPlans = ProMembershipService.subscribeToPlans((loadedPlans) => {
      setPlans(loadedPlans);
    });

    return () => unsubPlans();
  }, []);

  /**
   * Check feature permission
   */
  const hasAccess = useCallback((flagKey: keyof ProMembershipFlags): boolean => {
    return ProMembershipService.hasProFeatureAccess(flagKey, profile);
  }, [profile]);

  /**
   * Toggle feature flag in Firestore
   */
  const toggleFlag = useCallback(async (flagKey: keyof ProMembershipFlags, newValue?: boolean): Promise<void> => {
    const currentVal = profile.flags[flagKey] ?? false;
    const targetVal = newValue !== undefined ? newValue : !currentVal;

    // Optimistic UI update
    setProfile(prev => ({
      ...prev,
      flags: {
        ...prev.flags,
        [flagKey]: targetVal
      }
    }));

    try {
      await ProMembershipService.updateProFlag(activeOwnerId, flagKey, targetVal);
    } catch (err) {
      // Revert on error
      setProfile(prev => ({
        ...prev,
        flags: {
          ...prev.flags,
          [flagKey]: currentVal
        }
      }));
      throw err;
    }
  }, [activeOwnerId, profile]);

  /**
   * Switch or modify subscription plan
   */
  const switchPlan = useCallback(async (
    planId: string,
    planDetails?: {
      planName?: string;
      monthlyAmount?: number;
      autoRenew?: boolean;
      flags?: Partial<ProMembershipFlags>;
    }
  ): Promise<void> => {
    await ProMembershipService.updateSubscriptionPlan(activeOwnerId, planId, planDetails);
  }, [activeOwnerId]);

  /**
   * Add or Edit a Membership Plan in Firestore
   */
  const savePlan = useCallback(async (plan: MembershipPlan): Promise<void> => {
    await ProMembershipService.saveOrUpdatePlan(plan);
  }, []);

  /**
   * Remove a custom Membership Plan from Firestore
   */
  const removePlan = useCallback(async (planId: string): Promise<void> => {
    await ProMembershipService.deletePlan(planId);
  }, []);

  /**
   * Toggle subscription auto-renew
   */
  const toggleAutoRenew = useCallback(async (): Promise<boolean> => {
    const current = profile.subscription?.autoRenew ?? true;
    return await ProMembershipService.toggleAutoRenew(activeOwnerId, current);
  }, [activeOwnerId, profile.subscription?.autoRenew]);

  /**
   * Add a custom benefit
   */
  const addBenefit = useCallback(async (
    benefit: Omit<CustomProBenefit, 'id' | 'createdAt'>
  ): Promise<CustomProBenefit> => {
    return await ProMembershipService.addCustomBenefit(activeOwnerId, benefit);
  }, [activeOwnerId]);

  /**
   * Edit or update an existing custom benefit
   */
  const updateBenefit = useCallback(async (
    benefitId: string,
    updates: Partial<Omit<CustomProBenefit, 'id' | 'createdAt'>>
  ): Promise<void> => {
    await ProMembershipService.updateCustomBenefit(activeOwnerId, benefitId, updates);
  }, [activeOwnerId]);

  /**
   * Remove a custom benefit
   */
  const removeBenefit = useCallback(async (benefitId: string): Promise<void> => {
    await ProMembershipService.deleteCustomBenefit(activeOwnerId, benefitId);
  }, [activeOwnerId]);

  /**
   * Securely toggles the owner's PRO subscription status in Firestore
   */
  const toggleProSubscription = useCallback(async (forcedState?: boolean): Promise<boolean> => {
    const nextState = forcedState !== undefined ? forcedState : !profile.isProMember;
    // Optimistic state update
    setProfile(prev => ({
      ...prev,
      isProMember: nextState,
      flags: nextState ? {
        ...prev.flags,
        waiveSpotBookingFees: true,
        advancedAnalytics: true
      } : {
        ...prev.flags,
        waiveSpotBookingFees: false,
        advancedAnalytics: false
      }
    }));

    try {
      const result = await ProMembershipService.toggleProSubscription(activeOwnerId, forcedState);
      return result;
    } catch (err) {
      // Revert on error
      setProfile(prev => ({ ...prev, isProMember: !nextState }));
      throw err;
    }
  }, [activeOwnerId, profile.isProMember, profile.flags]);

  return {
    profile,
    isPro: profile.isProMember,
    tier: profile.membershipTier,
    subscription: profile.subscription,
    flags: profile.flags,
    customBenefits: profile.customBenefits,
    plans,
    hasAccess,
    toggleFlag,
    toggleProSubscription,
    switchPlan,
    savePlan,
    removePlan,
    toggleAutoRenew,
    addBenefit,
    updateBenefit,
    removeBenefit,
    loading
  };
}
