import React, { useState, useEffect, useMemo } from 'react';
import { 
  CreditCard, 
  ShieldCheck, 
  Zap, 
  CheckCircle2, 
  AlertCircle, 
  Star, 
  Lock, 
  Plus, 
  Sparkles, 
  RefreshCw, 
  Wallet, 
  Receipt, 
  ArrowUpRight, 
  Building2, 
  QrCode, 
  ExternalLink, 
  Share2, 
  Copy, 
  Check, 
  Calendar, 
  Layers, 
  Settings, 
  DollarSign, 
  HelpCircle, 
  FileText, 
  Sliders,
  Edit2,
  Trash2,
  X,
  Tag,
  CheckCircle,
  PlusCircle,
  CheckSquare
} from 'lucide-react';
import { doc, onSnapshot, collection, query } from 'firebase/firestore';
import { db, useAuth } from '../../firebase';
import DriverBillingPortal from '../DriverBillingPortal';
import { OwnerSquareIntegrationTab } from './OwnerSquareIntegrationTab';
import type { TruckBillingProfile, VaultPaymentMethod, MembershipSubscription } from '../../types/billingVault';
import { useProMembership } from '../../hooks/useProMembership';
import { 
  MembershipPlan, 
  CustomProBenefit, 
  DEFAULT_INITIAL_PLANS,
  DEFAULT_PRO_FLAGS,
  DEFAULT_FREE_FLAGS 
} from '../../services/proMembershipService';

export interface OwnerMasterPaymentPortalProps {
  ownerId?: string;
  truckId?: string;
  initialTab?: 'spot_fees' | 'pro_subscription' | 'square_catering';
}

export const OwnerMasterPaymentPortal: React.FC<OwnerMasterPaymentPortalProps> = ({
  ownerId,
  truckId,
  initialTab = 'spot_fees'
}) => {
  const { currentUser } = useAuth();
  const activeOwnerId = ownerId || currentUser?.uid || 'demo_owner_1';
  const activeTruckId = truckId || 'truck_001';

  // PRO Membership Service Hook (Fully Reactive via Firestore Snapshot)
  const { 
    profile: proProfile,
    isPro, 
    tier, 
    subscription: activeSubscription, 
    flags, 
    customBenefits, 
    plans,
    toggleFlag, 
    toggleProSubscription,
    switchPlan, 
    savePlan,
    removePlan,
    toggleAutoRenew, 
    addBenefit, 
    updateBenefit, 
    removeBenefit, 
    loading: proLoading 
  } = useProMembership(activeOwnerId);

  // Navigation State
  const [activeTab, setActiveTab] = useState<'spot_fees' | 'pro_subscription' | 'square_catering'>(initialTab);

  // Firestore Data State
  const [billingProfile, setBillingProfile] = useState<Partial<TruckBillingProfile>>({
    truckOwnerId: activeOwnerId,
    truckName: 'Gourmet Food Truck Operator',
    stripeCustomerId: `cus_${activeOwnerId}`,
    autoPaySpotFees: true,
    cardBrand: 'Visa',
    last4: '4242',
    expMonth: 12,
    expYear: 2028
  });

  const [transactions, setTransactions] = useState<any[]>([]);
  const [squareInvoices, setSquareInvoices] = useState<any[]>([]);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Modal State: Select & Switch Plan
  const [showPlanModal, setShowPlanModal] = useState<boolean>(false);
  const [selectedPlanTier, setSelectedPlanTier] = useState<string>('pro_membership');
  const [isUpdatingPlan, setIsUpdatingPlan] = useState<boolean>(false);

  // Modal State: Add or Edit Plan Tier
  const [showPlanEditorModal, setShowPlanEditorModal] = useState<boolean>(false);
  const [isNewPlan, setIsNewPlan] = useState<boolean>(false);
  const [planFormData, setPlanFormData] = useState<MembershipPlan>({
    planId: '',
    planName: '',
    monthlyAmount: 49.00,
    billingInterval: 'monthly',
    description: '',
    badge: 'Custom',
    features: [],
    flags: { ...DEFAULT_PRO_FLAGS },
    isCustom: true,
    updatedAt: Date.now()
  });
  const [newFeatureText, setNewFeatureText] = useState<string>('');
  const [isSavingPlanData, setIsSavingPlanData] = useState<boolean>(false);
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);

  // Modal State: Add / Edit Custom Benefit
  const [showBenefitModal, setShowBenefitModal] = useState<boolean>(false);
  const [editingBenefitId, setEditingBenefitId] = useState<string | null>(null);
  const [benefitTitle, setBenefitTitle] = useState<string>('');
  const [benefitDescription, setBenefitDescription] = useState<string>('');
  const [benefitCategory, setBenefitCategory] = useState<'feature' | 'financial' | 'operational' | 'custom'>('feature');
  const [isSavingBenefit, setIsSavingBenefit] = useState<boolean>(false);
  const [confirmDeleteBenefitId, setConfirmDeleteBenefitId] = useState<string | null>(null);

  // Toast Feedback State
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Firestore Subscriptions for Billing and Invoices
  useEffect(() => {
    if (!activeOwnerId) return;

    // 1. Truck Billing Profile
    const profileRef = doc(db, 'truck_billing_profiles', activeOwnerId);
    const unsubProfile = onSnapshot(profileRef, (snap) => {
      if (snap.exists()) {
        setBillingProfile((prev) => ({ ...prev, ...snap.data() }));
      }
    }, (err) => {
      console.warn('[OwnerMasterPaymentPortal] Profile snapshot notice:', err);
    });

    // 2. Transactions
    const txQuery = query(collection(db, 'transactions'));
    const unsubTx = onSnapshot(txQuery, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTransactions(items);
    }, (err) => {
      console.warn('[OwnerMasterPaymentPortal] Tx snapshot notice:', err);
    });

    // 3. Catering Invoices / Square Invoices (merge both catering_invoices & cateringInvoices)
    const invMap = new Map<string, any>();
    const updateMergedInvoices = () => {
      setSquareInvoices(Array.from(invMap.values()));
    };

    const cateringQuery = query(collection(db, 'catering_invoices'));
    const unsubCatering = onSnapshot(cateringQuery, (snap) => {
      snap.docs.forEach((d) => invMap.set(d.id, { id: d.id, ...d.data() }));
      updateMergedInvoices();
    }, (err) => {
      console.warn('[OwnerMasterPaymentPortal] Catering snapshot notice:', err);
    });

    const cateringCamelQuery = query(collection(db, 'cateringInvoices'));
    const unsubCateringCamel = onSnapshot(cateringCamelQuery, (snap) => {
      snap.docs.forEach((d) => invMap.set(d.id, { id: d.id, ...d.data() }));
      updateMergedInvoices();
    }, (err) => {
      console.warn('[OwnerMasterPaymentPortal] Catering camelCase snapshot notice:', err);
    });

    return () => {
      unsubProfile();
      unsubTx();
      unsubCatering();
      unsubCateringCamel();
    };
  }, [activeOwnerId]);

  // Synchronize plan selection with active subscription tier
  useEffect(() => {
    if (activeSubscription?.planId) {
      setSelectedPlanTier(activeSubscription.planId);
    }
  }, [activeSubscription?.planId]);

  // Current Plan Configuration lookup
  const currentPlanConfig = useMemo(() => {
    const activeId = activeSubscription?.planId || tier || 'pro_membership';
    const found = plans.find(p => p.planId === activeId);
    if (found) return found;
    return DEFAULT_INITIAL_PLANS[1];
  }, [plans, tier, activeSubscription?.planId]);

  // Computed Summaries
  const unpaidSpotFees = useMemo(() => {
    return transactions
      .filter((tx: any) => tx.status === 'unpaid')
      .reduce((sum: number, tx: any) => sum + (Number(tx.amountCharged) || 0), 0);
  }, [transactions]);

  const totalSquareInvoiceVolume = useMemo(() => {
    return squareInvoices.reduce((sum: number, inv: any) => sum + (Number(inv.totalAmount || inv.amount) || 0), 0);
  }, [squareInvoices]);

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedLink(url);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  // Plan Selection Handler
  const handleSavePlan = async () => {
    setIsUpdatingPlan(true);
    try {
      const chosenPlan = plans.find(p => p.planId === selectedPlanTier);
      await switchPlan(selectedPlanTier, chosenPlan ? {
        planName: chosenPlan.planName,
        monthlyAmount: chosenPlan.monthlyAmount,
        flags: chosenPlan.flags
      } : undefined);
      showToast(`🎉 Subscription plan updated to ${chosenPlan?.planName || selectedPlanTier}!`);
      setShowPlanModal(false);
    } catch (err: any) {
      console.error('Error changing subscription plan:', err);
      showToast(err.message || 'Failed to update plan.', 'error');
    } finally {
      setIsUpdatingPlan(false);
    }
  };

  // Plan Form: Add New Plan
  const handleOpenAddPlan = () => {
    setIsNewPlan(true);
    setPlanFormData({
      planId: `plan_${Date.now()}`,
      planName: '',
      monthlyAmount: 39.00,
      billingInterval: 'monthly',
      description: '',
      badge: 'Custom Perk',
      features: [
        '100% Waived Spot Booking Fees ($0.00)',
        'Square POS Invoicing & QR Checkout',
        'Advanced Revenue Analytics'
      ],
      flags: {
        ...DEFAULT_PRO_FLAGS
      },
      isCustom: true,
      updatedAt: Date.now()
    });
    setNewFeatureText('');
    setShowPlanEditorModal(true);
  };

  // Plan Form: Edit Existing Plan
  const handleOpenEditPlan = (plan: MembershipPlan) => {
    setIsNewPlan(false);
    setPlanFormData({
      ...plan,
      features: [...(plan.features || [])],
      flags: {
        ...(plan.flags || DEFAULT_PRO_FLAGS)
      }
    });
    setNewFeatureText('');
    setShowPlanEditorModal(true);
  };

  // Save Plan to Firestore
  const handleSavePlanForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planFormData.planName.trim()) {
      showToast('Please enter a plan name.', 'error');
      return;
    }

    setIsSavingPlanData(true);
    try {
      await savePlan({
        ...planFormData,
        planName: planFormData.planName.trim(),
        monthlyAmount: Number(planFormData.monthlyAmount) || 0,
        description: planFormData.description.trim(),
        badge: planFormData.badge.trim() || 'Custom',
        updatedAt: Date.now()
      });

      // If the edited plan is the currently active plan, refresh active subscription details
      if (activeSubscription?.planId === planFormData.planId) {
        await switchPlan(planFormData.planId, {
          planName: planFormData.planName.trim(),
          monthlyAmount: Number(planFormData.monthlyAmount) || 0,
          flags: planFormData.flags
        });
      }

      showToast(isNewPlan ? '✨ New membership plan created in Firestore!' : '✅ Subscription plan updated in Firestore!');
      setShowPlanEditorModal(false);
    } catch (err: any) {
      console.error('Error saving plan:', err);
      showToast(err.message || 'Failed to save plan.', 'error');
    } finally {
      setIsSavingPlanData(false);
    }
  };

  // Delete Plan
  const handleDeletePlan = async (planId: string) => {
    if (confirmDeletePlanId !== planId) {
      setConfirmDeletePlanId(planId);
      setTimeout(() => setConfirmDeletePlanId(null), 5000);
      return;
    }

    try {
      await removePlan(planId);
      setConfirmDeletePlanId(null);
      showToast('🗑️ Plan removed from available subscriptions.');
    } catch (err: any) {
      console.error('Error deleting plan:', err);
      showToast('Failed to delete plan.', 'error');
    }
  };

  // Add Feature bullet to Plan Form
  const handleAddFeatureToPlan = () => {
    if (!newFeatureText.trim()) return;
    setPlanFormData(prev => ({
      ...prev,
      features: [...prev.features, newFeatureText.trim()]
    }));
    setNewFeatureText('');
  };

  // Remove Feature bullet from Plan Form
  const handleRemoveFeatureFromPlan = (idx: number) => {
    setPlanFormData(prev => ({
      ...prev,
      features: prev.features.filter((_, i) => i !== idx)
    }));
  };

  // Auto-Renew Toggle Handler
  const handleToggleAutoRenew = async () => {
    try {
      const nextVal = await toggleAutoRenew();
      showToast(`Subscription auto-renewal is now ${nextVal ? 'ENABLED' : 'PAUSED'}.`);
    } catch (err: any) {
      console.error('Error toggling auto-renew:', err);
      showToast('Could not update auto-renew preference.', 'error');
    }
  };

  // Custom Benefit Modal Handlers
  const handleOpenAddBenefit = () => {
    setEditingBenefitId(null);
    setBenefitTitle('');
    setBenefitDescription('');
    setBenefitCategory('feature');
    setShowBenefitModal(true);
  };

  const handleOpenEditBenefit = (benefit: CustomProBenefit) => {
    setEditingBenefitId(benefit.id);
    setBenefitTitle(benefit.title);
    setBenefitDescription(benefit.description);
    setBenefitCategory(benefit.category);
    setShowBenefitModal(true);
  };

  const handleSaveBenefit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!benefitTitle.trim()) return;

    setIsSavingBenefit(true);
    try {
      if (editingBenefitId) {
        await updateBenefit(editingBenefitId, {
          title: benefitTitle.trim(),
          description: benefitDescription.trim(),
          category: benefitCategory
        });
        showToast('✅ Benefit updated successfully!');
      } else {
        await addBenefit({
          title: benefitTitle.trim(),
          description: benefitDescription.trim(),
          category: benefitCategory,
          enabled: true
        });
        showToast('✨ New custom PRO benefit created!');
      }
      setShowBenefitModal(false);
    } catch (err: any) {
      console.error('Error saving custom benefit:', err);
      showToast(err.message || 'Failed to save benefit.', 'error');
    } finally {
      setIsSavingBenefit(false);
    }
  };

  const handleDeleteBenefit = async (benefitId: string) => {
    if (confirmDeleteBenefitId !== benefitId) {
      setConfirmDeleteBenefitId(benefitId);
      setTimeout(() => setConfirmDeleteBenefitId(null), 5000);
      return;
    }

    try {
      await removeBenefit(benefitId);
      setConfirmDeleteBenefitId(null);
      showToast('🗑️ Custom benefit removed.');
    } catch (err: any) {
      console.error('Error deleting benefit:', err);
      showToast('Failed to delete benefit.', 'error');
    }
  };

  const handleToggleBenefitActive = async (benefit: CustomProBenefit) => {
    try {
      await updateBenefit(benefit.id, { enabled: !benefit.enabled });
      showToast(`Benefit "${benefit.title}" is now ${!benefit.enabled ? 'ACTIVE' : 'INACTIVE'}.`);
    } catch (err: any) {
      console.error('Error toggling benefit:', err);
      showToast('Failed to toggle benefit status.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8 text-slate-900 dark:text-slate-100">
      
      {/* TOAST FEEDBACK BANNER */}
      {toastMessage && (
        <div className={`p-4 rounded-2xl flex items-center justify-between shadow-lg border transition-all animate-in fade-in slide-in-from-top-4 ${
          toastMessage.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/80 dark:border-rose-900 dark:text-rose-200'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/80 dark:border-emerald-900 dark:text-emerald-200'
        }`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{toastMessage.text}</span>
          </div>
          <button 
            onClick={() => setToastMessage(null)}
            className="p-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TOP HEADER & TITLE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-wider">
            <Wallet className="w-4 h-4" />
            <span>Unified Food Truck Financial Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Master Owner Payment Portal
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Streamlined 3-part portal for Food Truck Owners to settle location spot fees, configure active PRO subscription benefits, and issue Square client catering invoices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>PCI-DSS Vault Encrypted</span>
          </span>
        </div>
      </div>

      {/* 3 TOP KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        
        {/* KPI 1: Spot Fees Ledger */}
        <div 
          onClick={() => setActiveTab('spot_fees')}
          className={`p-5 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'spot_fees'
              ? 'bg-amber-500/10 border-amber-500/40 ring-2 ring-amber-500/20 shadow-lg'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Zap className="w-4 h-4" />
              1. Location Spot Fees
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-600 dark:text-amber-400">
              {flags.waiveSpotBookingFees ? '100% Waived' : (unpaidSpotFees > 0 ? 'Pending Payment' : 'Settled')}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
              {flags.waiveSpotBookingFees ? '$0.00' : `$${unpaidSpotFees.toFixed(2)}`}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {flags.waiveSpotBookingFees 
                ? '⚡ Spot reservation fee waived ($0.00) via active PRO Membership.' 
                : 'Unpaid location spot reservation fees via PCI vault card.'}
            </p>
          </div>
        </div>

        {/* KPI 2: PRO Membership Subscription */}
        <div 
          onClick={() => setActiveTab('pro_subscription')}
          className={`p-5 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'pro_subscription'
              ? 'bg-indigo-500/10 border-indigo-500/40 ring-2 ring-indigo-500/20 shadow-lg'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-indigo-500 text-indigo-500" />
              2. PRO Membership
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              {isPro ? `${currentPlanConfig.badge || 'PRO'}` : 'Free Tier'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
              ${(activeSubscription?.monthlyAmount ?? currentPlanConfig.monthlyAmount).toFixed(2)} / mo
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {currentPlanConfig.planName} with live benefit controls.
            </p>
          </div>
        </div>

        {/* KPI 3: Square Catering Invoices */}
        <div 
          onClick={() => setActiveTab('square_catering')}
          className={`p-5 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'square_catering'
              ? 'bg-emerald-500/10 border-emerald-500/40 ring-2 ring-emerald-500/20 shadow-lg'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-emerald-500" />
              3. Square Catering
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              {flags.squareAutoSync ? 'Square Sync On' : 'Square Standby'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
              ${totalSquareInvoiceVolume.toFixed(2)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Client catering invoices synced with Square payment links & QR.
            </p>
          </div>
        </div>

      </div>

      {/* PORTAL TAB NAVIGATION BAR */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('spot_fees')}
          className={`px-5 py-3 rounded-xl font-black text-xs transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'spot_fees'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span>Location Spot Fee Ledger</span>
        </button>

        <button
          onClick={() => setActiveTab('pro_subscription')}
          className={`px-5 py-3 rounded-xl font-black text-xs transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'pro_subscription'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Star className="w-4 h-4" />
          <span>PRO Subscription & Benefits</span>
          {customBenefits.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {customBenefits.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('square_catering')}
          className={`px-5 py-3 rounded-xl font-black text-xs transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'square_catering'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Square Invoices & QR Links</span>
        </button>
      </div>

      {/* TAB CONTENT PANELS */}
      
      {/* TAB 1: SPOT FEE LEDGER & PCI VAULT */}
      {activeTab === 'spot_fees' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-4 flex items-center justify-between text-xs border ${
            flags.waiveSpotBookingFees
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/20 text-amber-800 dark:text-amber-300'
          }`}>
            <div className="flex items-center gap-2 font-semibold">
              <Zap className="w-4 h-4 shrink-0" />
              <span>
                {flags.waiveSpotBookingFees
                  ? '⚡ PRO Member Benefit Active: All spot reservation fees are 100% Waived ($0.00).'
                  : 'Settle daily venue spot booking fees or configure off-session Auto-Pay.'}
              </span>
            </div>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              Vaulted Card: {billingProfile.cardBrand || 'Visa'} •••• {billingProfile.last4 || '4242'}
            </span>
          </div>

          <DriverBillingPortal truckOwnerId={activeOwnerId} truckId={activeTruckId} />
        </div>
      )}

      {/* TAB 2: PRO MEMBERSHIP SUBSCRIPTION & EDITABLE BENEFITS */}
      {activeTab === 'pro_subscription' && (
        <div className="space-y-6">
          
          {/* SUBSCRIPTION HERO CARD WITH LIVE PLAN EDIT BUTTON */}
          <div className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-purple-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
            <div className="space-y-2 z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-white/20 text-white backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 fill-white" />
                <span>{currentPlanConfig.planName.toUpperCase()}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black">
                {isPro ? 'Unlimited Booking Approvals & Zero Commissions' : 'Starter Food Truck Operations'}
              </h2>
              <p className="text-xs sm:text-sm text-indigo-100 max-w-xl">
                {currentPlanConfig.description}
              </p>
              
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 ${
                  activeSubscription?.autoRenew 
                    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30'
                    : 'bg-amber-400/20 text-amber-200 border border-amber-400/30'
                }`}>
                  <RefreshCw className="w-3 h-3" />
                  Auto-Renew: {activeSubscription?.autoRenew ? 'Active (Monthly)' : 'Paused'}
                </span>
                <button
                  onClick={handleToggleAutoRenew}
                  className="text-[11px] text-white/80 hover:text-white underline font-semibold cursor-pointer"
                >
                  {activeSubscription?.autoRenew ? 'Pause Auto-Renew' : 'Resume Auto-Renew'}
                </button>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-center shrink-0 z-10 w-full md:w-auto">
              <div className="text-xs uppercase font-bold text-indigo-200">Current Rate</div>
              <div className="text-3xl font-black mt-1">
                ${(activeSubscription?.monthlyAmount ?? currentPlanConfig.monthlyAmount).toFixed(2)} 
                <span className="text-sm font-medium text-indigo-200">/ mo</span>
              </div>
              <div className="text-[11px] text-indigo-200 mt-1">
                Next billing: {new Date(activeSubscription?.currentPeriodEnd || (Date.now() + 86400000 * 30)).toLocaleDateString()}
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <button 
                  onClick={async () => {
                    setIsUpdatingPlan(true);
                    try {
                      await toggleProSubscription();
                    } catch (e) {
                      console.error('Failed to toggle PRO:', e);
                    } finally {
                      setIsUpdatingPlan(false);
                    }
                  }}
                  disabled={isUpdatingPlan}
                  className={`w-full py-2.5 px-4 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    isPro 
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950' 
                      : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                  }`}
                  title={isPro ? 'Pause PRO Membership and restore free starter tier' : 'Activate PRO Membership and waive spot fees'}
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>{isUpdatingPlan ? 'Updating Subscription...' : (isPro ? 'Toggle PRO Off (Pause Membership)' : '⚡ Toggle PRO On ($0.00 Spot Fees)')}</span>
                </button>
                <button 
                  onClick={() => setShowPlanModal(true)}
                  className="w-full py-2 px-4 bg-white/20 hover:bg-white/30 text-white font-bold text-xs rounded-xl border border-white/30 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
                  <span>Switch / Select Plan Tier</span>
                </button>
                <button 
                  onClick={() => handleOpenEditPlan(currentPlanConfig)}
                  className="w-full py-2 px-4 bg-white/10 hover:bg-white/20 text-indigo-100 font-medium text-xs rounded-xl border border-white/20 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Active Plan Details</span>
                </button>
              </div>
            </div>
          </div>

          {/* PLANS MANAGER: AVAILABLE SUBSCRIPTION PLANS IN FIRESTORE */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-wider">
                  <Star className="w-4 h-4 fill-indigo-500 text-indigo-500" />
                  <span>Subscription Plans Catalog</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  Available Food Truck Membership Plans
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add new membership tiers, edit pricing and included features, or modify active subscriptions.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={handleOpenAddPlan}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Add New Plan</span>
                </button>
              </div>
            </div>

            {/* PLANS GRID */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {plans.map((plan) => {
                const isCurrentActive = (activeSubscription?.planId || tier) === plan.planId;

                return (
                  <div
                    key={plan.planId}
                    className={`rounded-2xl p-5 border flex flex-col justify-between transition-all ${
                      isCurrentActive
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-500 shadow-md ring-2 ring-indigo-400/30'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                            {plan.badge || 'Plan'}
                          </span>
                          <h4 className="font-black text-base text-slate-900 dark:text-white mt-1">
                            {plan.planName}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-black text-xl text-slate-900 dark:text-white">
                            ${plan.monthlyAmount.toFixed(2)}
                          </span>
                          <span className="text-[11px] text-slate-500 block">/ mo</span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {plan.description}
                      </p>

                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Included Benefits:
                        </span>
                        {plan.features?.map((feat, idx) => (
                          <div key={idx} className="flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditPlan(plan)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                          title="Edit plan details in Firestore"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {plan.planId !== 'basic' && plan.planId !== 'pro_membership' && (
                          <button
                            onClick={() => handleDeletePlan(plan.planId)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                              confirmDeletePlanId === plan.planId
                                ? 'bg-rose-600 text-white animate-pulse'
                                : 'text-slate-400 hover:text-rose-600 bg-slate-100 dark:bg-slate-800'
                            }`}
                            title="Delete custom plan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{confirmDeletePlanId === plan.planId ? 'Confirm?' : ''}</span>
                          </button>
                        )}
                      </div>

                      {isCurrentActive ? (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Active Plan
                        </span>
                      ) : (
                        <button
                          onClick={async () => {
                            try {
                              await switchPlan(plan.planId, {
                                planName: plan.planName,
                                monthlyAmount: plan.monthlyAmount,
                                flags: plan.flags
                              });
                              showToast(`🎉 Switched subscription to ${plan.planName}!`);
                            } catch (err: any) {
                              showToast(err.message || 'Failed to switch plan', 'error');
                            }
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
                        >
                          Select Plan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* DYNAMIC PRO FEATURE UNLOCKS & SPOT FEE WAIVER CONFIGURATOR */}
          <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 rounded-3xl p-6 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-wider">
                  <Sliders className="w-4 h-4" />
                  <span>Interactive Permissions Matrix</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  Toggle Owner Portal Feature Gates in Real-Time
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 self-start sm:self-auto">
                ⚡ Real-time Firestore Sync
              </span>
            </div>

            {/* BENEFIT 1: SPOT BOOKING FEE WAIVER TOGGLE */}
            <div className={`p-5 rounded-2xl border transition-all ${
              flags.waiveSpotBookingFees 
                ? 'bg-emerald-500/10 border-emerald-500/30' 
                : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Zap className={`w-5 h-5 ${flags.waiveSpotBookingFees ? 'text-emerald-500' : 'text-slate-400'}`} />
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      Waive Location Spot Booking Fees ($0.00 Spot Charges)
                    </h4>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    When enabled, all venue spot booking fees across Bellevue Marketplace, Kirkland Waterfront, and municipal lots are 100% waived for your food truck.
                  </p>
                </div>

                <button
                  onClick={() => toggleFlag('waiveSpotBookingFees')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 ${
                    flags.waiveSpotBookingFees
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                  }`}
                >
                  {flags.waiveSpotBookingFees ? '⚡ Waived ($0.00)' : 'Enable Fee Waiver'}
                </button>
              </div>
            </div>

            {/* FEATURE UNLOCKS MATRIX */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* UNLOCK 1: SQUARE INVOICE & QR SYNC */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">Square Web Invoices & QR Links</h5>
                    <p className="text-[11px] text-slate-500">Auto-fill customer catering quotes with payment URLs</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleFlag('squareAutoSync')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    flags.squareAutoSync
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {flags.squareAutoSync ? 'Unlocked' : 'Disabled'}
                </button>
              </div>

              {/* UNLOCK 2: AI ROUTE & LOCATION REVENUE OPTIMIZER */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">AI Route & Menu Optimizer</h5>
                    <p className="text-[11px] text-slate-500">AI predictions for weather and high-foot-traffic drops</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleFlag('aiRouteOptimizer')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    flags.aiRouteOptimizer
                      ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/30'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {flags.aiRouteOptimizer ? 'Unlocked' : 'Disabled'}
                </button>
              </div>

              {/* UNLOCK 3: PRIORITY SPOT APPROVAL QUEUE */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                    <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">VIP Priority Spot Queue</h5>
                    <p className="text-[11px] text-slate-500">Fast-track spot clearance on Bellevue & Kirkland stalls</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleFlag('prioritySpotQueue')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    flags.prioritySpotQueue
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {flags.prioritySpotQueue ? 'Unlocked' : 'Disabled'}
                </button>
              </div>

              {/* UNLOCK 4: ZERO CATERING COMMISSION */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">0% Platform Catering Commission</h5>
                    <p className="text-[11px] text-slate-500">Keep 100% of marketplace catering bid earnings</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleFlag('zeroCateringCommission')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    flags.zeroCateringCommission
                      ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 hover:bg-purple-500/30'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {flags.zeroCateringCommission ? 'Unlocked' : 'Disabled'}
                </button>
              </div>

              {/* UNLOCK 5: ADVANCED ANALYTICS */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-between gap-3 md:col-span-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900 dark:text-white">Advanced Owner Portal Analytics</h5>
                    <p className="text-[11px] text-slate-500">Real-time revenue telemetry, conversion tracking & spot comparison breakdown</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleFlag('advancedAnalytics')}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    flags.advancedAnalytics
                      ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300 hover:bg-sky-500/30'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {flags.advancedAnalytics ? 'Unlocked' : 'Disabled'}
                </button>
              </div>

            </div>
          </div>

          {/* CUSTOM PRO BENEFITS MANAGEMENT (ADD, EDIT, MODIFY, DELETE) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-wider">
                  <Tag className="w-4 h-4" />
                  <span>Custom Benefit Builder</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  Custom Membership Benefits & Operational Perks
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Create, edit, or adjust specific contract perks, commissary credits, and vendor allowances.
                </p>
              </div>

              <button
                onClick={handleOpenAddBenefit}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Benefit</span>
              </button>
            </div>

            {customBenefits.length === 0 ? (
              <div className="text-center py-8 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <Sparkles className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-400">No custom benefits added yet.</p>
                <button
                  onClick={handleOpenAddBenefit}
                  className="mt-3 text-xs text-indigo-600 dark:text-indigo-400 font-black hover:underline cursor-pointer"
                >
                  + Add your first custom perk
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customBenefits.map((benefit) => (
                  <div
                    key={benefit.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      benefit.enabled
                        ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                        : 'bg-slate-100/50 dark:bg-slate-900/40 border-slate-200/60 opacity-60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CheckCircle2 className={`w-4 h-4 ${benefit.enabled ? 'text-emerald-500' : 'text-slate-400'}`} />
                          {benefit.title}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {benefit.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {benefit.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-xs">
                      <button
                        onClick={() => handleToggleBenefitActive(benefit)}
                        className={`text-[11px] font-bold cursor-pointer ${
                          benefit.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {benefit.enabled ? '● Active Benefit' : '○ Disabled'}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleOpenEditBenefit(benefit)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                          title="Edit Benefit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteBenefit(benefit.id)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            confirmDeleteBenefitId === benefit.id
                              ? 'bg-rose-600 text-white font-bold text-[10px] px-2'
                              : 'text-slate-400 hover:text-rose-600 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                          }`}
                          title="Delete Benefit"
                        >
                          {confirmDeleteBenefitId === benefit.id ? 'Confirm Delete?' : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* TAB 3: SQUARE CATERING INVOICES & CLIENT QR LINKS */}
      {activeTab === 'square_catering' && (
        <div className="space-y-6">
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-300">
            <div className="flex items-center gap-2 font-semibold">
              <QrCode className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Auto-fill catering invoices onto the Square website, generate client payment links, and display scannable QR codes.</span>
            </div>
            <a 
              href="https://squareup.com/dashboard/invoices" 
              target="_blank" 
              rel="noreferrer"
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <span>Open Square Dashboard</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <OwnerSquareIntegrationTab ownerId={activeOwnerId} />
        </div>
      )}

      {/* MODAL 1: SWITCH / SELECT SUBSCRIPTION PLAN */}
      {showPlanModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 overflow-y-auto p-4 flex items-center justify-center animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Subscription Tier Settings
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  Select Food Truck Membership Plan
                </h3>
              </div>
              <button 
                onClick={() => setShowPlanModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {plans.map((plan) => {
                const isSelected = selectedPlanTier === plan.planId;

                return (
                  <div
                    key={plan.planId}
                    onClick={() => setSelectedPlanTier(plan.planId)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 ring-2 ring-indigo-400/40 shadow-sm'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-slate-900 dark:text-white">{plan.planName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {plan.badge || 'Plan'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-black text-base text-slate-900 dark:text-white">
                          ${plan.monthlyAmount.toFixed(2)}
                        </span>
                        <span className="text-[11px] text-slate-500"> / mo</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {plan.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {plan.features?.map((feat, idx) => (
                        <span 
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        >
                          ✓ {feat}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowPlanModal(false);
                  handleOpenAddPlan();
                }}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Create Custom Plan</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isUpdatingPlan}
                  onClick={handleSavePlan}
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isUpdatingPlan ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating Plan in Firestore...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Apply Subscription Plan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD OR EDIT SUBSCRIPTION PLAN (FIRESTORE SYNCED) */}
      {showPlanEditorModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 overflow-y-auto p-4 flex items-center justify-center animate-in fade-in">
          <form 
            onSubmit={handleSavePlanForm}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {isNewPlan ? 'Create New Plan' : 'Modify Subscription Plan'}
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {isNewPlan ? 'Add Subscription Plan' : `Edit: ${planFormData.planName || 'Plan'}`}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowPlanEditorModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Plan Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={planFormData.planName}
                    onChange={(e) => setPlanFormData(prev => ({ ...prev, planName: e.target.value }))}
                    placeholder="e.g. VIP Food Truck Elite"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Monthly Amount ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={planFormData.monthlyAmount}
                    onChange={(e) => setPlanFormData(prev => ({ ...prev, monthlyAmount: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Badge Label
                  </label>
                  <input
                    type="text"
                    value={planFormData.badge}
                    onChange={(e) => setPlanFormData(prev => ({ ...prev, badge: e.target.value }))}
                    placeholder="e.g. Most Popular, Pro Tier"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Billing Cycle
                  </label>
                  <select
                    value={planFormData.billingInterval || 'monthly'}
                    onChange={(e: any) => setPlanFormData(prev => ({ ...prev, billingInterval: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="monthly">Monthly ($/mo)</option>
                    <option value="annual">Annual ($/yr)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Description / Pitch
                </label>
                <textarea
                  rows={2}
                  value={planFormData.description}
                  onChange={(e) => setPlanFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Summary of what is included in this membership tier..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {/* FEATURES BULLETS */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Included Plan Features & Perks
                </label>
                
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={newFeatureText}
                    onChange={(e) => setNewFeatureText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFeatureToPlan();
                      }
                    }}
                    placeholder="Type feature bullet and press Add..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeatureToPlan}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    + Add
                  </button>
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {planFormData.features?.map((feat, idx) => (
                    <div 
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        {feat}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFeatureFromPlan(idx)}
                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* DEFAULT PRO FEATURE GATES */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 space-y-2">
                <span className="text-[11px] font-black uppercase text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <Sliders className="w-3.5 h-3.5" /> Automatic Permissions for this Plan:
                </span>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={planFormData.flags?.waiveSpotBookingFees ?? true}
                      onChange={(e) => setPlanFormData(prev => ({
                        ...prev,
                        flags: { ...(prev.flags || {}), waiveSpotBookingFees: e.target.checked }
                      }))}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">Waive Spot Fees ($0.00)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={planFormData.flags?.squareAutoSync ?? true}
                      onChange={(e) => setPlanFormData(prev => ({
                        ...prev,
                        flags: { ...(prev.flags || {}), squareAutoSync: e.target.checked }
                      }))}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">Square Invoices & QR</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={planFormData.flags?.advancedAnalytics ?? true}
                      onChange={(e) => setPlanFormData(prev => ({
                        ...prev,
                        flags: { ...(prev.flags || {}), advancedAnalytics: e.target.checked }
                      }))}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">Advanced Analytics</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={planFormData.flags?.aiRouteOptimizer ?? true}
                      onChange={(e) => setPlanFormData(prev => ({
                        ...prev,
                        flags: { ...(prev.flags || {}), aiRouteOptimizer: e.target.checked }
                      }))}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">AI Route Optimizer</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPlanEditorModal(false)}
                className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingPlanData}
                className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingPlanData ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving to Firestore...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{isNewPlan ? 'Create Plan' : 'Save Plan Changes'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: ADD OR EDIT CUSTOM BENEFIT */}
      {showBenefitModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 overflow-y-auto p-4 flex items-center justify-center animate-in fade-in">
          <form 
            onSubmit={handleSaveBenefit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {editingBenefitId ? 'Modify Benefit' : 'Create Custom Perk'}
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {editingBenefitId ? 'Edit PRO Benefit' : 'Add New PRO Benefit'}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowBenefitModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Benefit Title *
                </label>
                <input
                  type="text"
                  required
                  value={benefitTitle}
                  onChange={(e) => setBenefitTitle(e.target.value)}
                  placeholder="e.g. Free Overnight Commissary Parking"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Category
                </label>
                <select
                  value={benefitCategory}
                  onChange={(e: any) => setBenefitCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="feature">Platform Feature</option>
                  <option value="financial">Financial / Fee Discount</option>
                  <option value="operational">Operational & Logistics</option>
                  <option value="custom">Custom Contract Perk</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Description / Terms *
                </label>
                <textarea
                  rows={3}
                  required
                  value={benefitDescription}
                  onChange={(e) => setBenefitDescription(e.target.value)}
                  placeholder="e.g. Partner discount with Bellevue commissary for clean water & refrigeration storage."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowBenefitModal(false)}
                className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingBenefit}
                className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingBenefit ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving to Firestore...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{editingBenefitId ? 'Save Changes' : 'Create Benefit'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};

export default OwnerMasterPaymentPortal;
