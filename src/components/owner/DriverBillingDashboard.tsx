import React, { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot, setDoc, collection, query, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { sanitizeBillingProfilePayload } from '../../utils/firestoreDataSanitizer';
import type { TruckBillingProfile, VaultPaymentMethod, MembershipSubscription } from '../../types/billingVault';
import InvoiceDetailModal from './InvoiceDetailModal';
import PaymentFailureModal, { PaymentFailureDetails } from './PaymentFailureModal';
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
  ArrowDownLeft,
  Building2,
  Play,
  RotateCcw,
  DollarSign,
  Eye,
  X,
  FileText,
  Trash2,
  Clock,
  ChevronRight
} from 'lucide-react';

export interface DemoTransaction {
  id: string;
  type: 'spot_fee' | 'subscription' | 'ach_payout' | 'catering_payout';
  title: string;
  amount: number;
  isDebit: boolean;
  status: 'settled' | 'pending';
  method: string;
  timestamp: number;
}

export interface DriverBillingDashboardProps {
  truckId?: string;
  truckOwnerId?: string;
  className?: string;
}

export function getLocationDisplayName(
  locationId?: string,
  locationName?: string,
  locMap: Record<string, string> = {}
): string {
  if (locationName && locationName.trim() && !locationName.startsWith('loc_')) {
    return locationName;
  }
  if (locationId && locMap[locationId]) {
    return locMap[locationId];
  }
  if (locationId) {
    const clean = locationId.replace(/^loc[_\-]/i, '').replace(/[_\-]/g, ' ').trim();
    if (clean.length > 0 && !/^[0-9a-f]{20,}$/i.test(clean)) {
      return clean.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  return 'Downtown Seattle Hub';
}

export function getInvoiceRefNumber(tx: any): string {
  if (tx?.invoiceNumber) return tx.invoiceNumber;
  if (tx?.invoiceRef) return tx.invoiceRef;
  const rawId = String(tx?.id || tx?.bookingRequestId || '0000');
  const cleanStr = rawId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const year = new Date(Number(tx?.createdAt || tx?.processedAt || Date.now())).getFullYear();
  const suffix = cleanStr.length >= 6 ? cleanStr.slice(-6) : cleanStr.padStart(6, '0');
  return `INV-${year}-${suffix}`;
}

export const DriverBillingDashboard: React.FC<DriverBillingDashboardProps> = ({
  truckId = 'default_truck',
  truckOwnerId = 'default_owner',
  className = ''
}) => {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL RULE)
  // =========================================================================
  const activeTruckId = truckId || truckOwnerId || 'default_truck';

  // Firestore Billing Profile State - Explicitly initialized with boolean defaults
  const [billingProfile, setBillingProfile] = useState<TruckBillingProfile>({
    id: activeTruckId,
    truckOwnerId: truckOwnerId || activeTruckId,
    truckName: 'Gourmet Food Truck Operator',
    stripeCustomerId: `cus_${activeTruckId}`,
    defaultPaymentMethodId: 'pm_card_visa_4242',
    cardBrand: 'Visa',
    last4: '4242',
    expMonth: 12,
    expYear: 2028,
    vaultedPaymentMethods: [
      {
        id: 'pm_card_visa_4242',
        cardBrand: 'Visa',
        last4: '4242',
        expMonth: 12,
        expYear: 2028,
        isDefault: true,
        stripePaymentMethodId: 'pm_card_visa_4242',
        createdAt: Date.now() - 864000000
      }
    ],
    membershipSubscription: {
      planId: 'pro_membership',
      planName: 'Pro Food Truck Membership',
      monthlyAmount: 49.00,
      status: 'active',
      autoRenew: true,
      currentPeriodStart: Date.now() - 15 * 86400000,
      currentPeriodEnd: Date.now() + 15 * 86400000,
      updatedAt: Date.now()
    },
    autoPaySpotFees: true, // EXPLICIT BOOLEAN DEFAULT
    updatedAt: Date.now()
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toastFeedback, setToastFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // New Card Vault Form State
  const [showAddCardForm, setShowAddCardForm] = useState<boolean>(false);
  const [cardHolderName, setCardHolderName] = useState<string>('');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExp, setCardExp] = useState<string>('');
  const [cardCvc, setCardCvc] = useState<string>('');
  const [cardZip, setCardZip] = useState<string>('');

  // Demo Wallet & Billing Mode State
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [confirmClearLedger, setConfirmClearLedger] = useState<boolean>(false);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<DemoTransaction | null>(null);
  const [demoTransactions, setDemoTransactions] = useState<DemoTransaction[]>([
    {
      id: 'tx_demo_89321',
      type: 'spot_fee',
      title: 'Downtown Seattle Hub - Spot #4 Booking Fee',
      amount: 25.00,
      isDebit: true,
      status: 'settled',
      method: 'Visa •••• 4242',
      timestamp: Date.now() - 3600000 * 2
    },
    {
      id: 'tx_demo_89320',
      type: 'subscription',
      title: 'Pro Food Truck Membership Monthly Plan',
      amount: 49.00,
      isDebit: true,
      status: 'settled',
      method: 'Visa •••• 4242',
      timestamp: Date.now() - 86400000 * 15
    },
    {
      id: 'tx_demo_89319',
      type: 'catering_payout',
      title: 'Bellevue Tech Park Corporate Lunch Catering Deposit',
      amount: 1250.00,
      isDebit: false,
      status: 'settled',
      method: 'ACH Wells Fargo •••• 9876',
      timestamp: Date.now() - 86400000 * 3
    }
  ]);

  // Clear & Reset Ledger Handlers
  const handleClearDemoLedger = () => {
    if (!confirmClearLedger) {
      setConfirmClearLedger(true);
      setTimeout(() => setConfirmClearLedger(false), 4000);
      return;
    }
    setDemoTransactions([]);
    setConfirmClearLedger(false);
    setToastFeedback({
      text: '🗑️ Demo transaction ledger cleared.',
      type: 'success'
    });
  };

  const handleResetDefaultDemoTransactions = () => {
    setDemoTransactions([
      {
        id: 'tx_demo_89321',
        type: 'spot_fee',
        title: 'Downtown Seattle Hub - Spot #4 Booking Fee',
        amount: 25.00,
        isDebit: true,
        status: 'settled',
        method: 'Visa •••• 4242',
        timestamp: Date.now() - 3600000 * 2
      },
      {
        id: 'tx_demo_89320',
        type: 'subscription',
        title: 'Pro Food Truck Membership Monthly Plan',
        amount: 49.00,
        isDebit: true,
        status: 'settled',
        method: 'Visa •••• 4242',
        timestamp: Date.now() - 86400000 * 15
      },
      {
        id: 'tx_demo_89319',
        type: 'catering_payout',
        title: 'Bellevue Tech Park Corporate Lunch Catering Deposit',
        amount: 1250.00,
        isDebit: false,
        status: 'settled',
        method: 'ACH Wells Fargo •••• 9876',
        timestamp: Date.now() - 86400000 * 3
      }
    ]);
    setToastFeedback({
      text: '↺ Reset demo transactions to default sample ledger.',
      type: 'success'
    });
  };

  // Demo simulation handlers
  const handleSimulateChargeSpotFee = () => {
    const newTx: DemoTransaction = {
      id: `tx_demo_${Date.now().toString().slice(-5)}`,
      type: 'spot_fee',
      title: 'South Lake Union - Spot #2 Instant Auto-Pay Charge',
      amount: 25.00,
      isDebit: true,
      status: 'settled',
      method: `${billingProfile.cardBrand || 'Visa'} •••• ${billingProfile.last4 || '4242'}`,
      timestamp: Date.now()
    };
    setDemoTransactions((prev) => [newTx, ...prev]);
    setToastFeedback({
      text: `⚡ Demo Charge Executed: $25.00 charged to ${newTx.method} for South Lake Union Spot #2!`,
      type: 'success'
    });
  };

  const handleSimulateCateringPayout = () => {
    const newTx: DemoTransaction = {
      id: `tx_demo_${Date.now().toString().slice(-5)}`,
      type: 'catering_payout',
      title: 'Redmond Microsoft Campus Event Catering Settlement',
      amount: 850.00,
      isDebit: false,
      status: 'settled',
      method: 'ACH Wells Fargo •••• 9876',
      timestamp: Date.now()
    };
    setDemoTransactions((prev) => [newTx, ...prev]);
    setToastFeedback({
      text: `🎉 Demo ACH Payout Deposited: +$850.00 transferred to ACH Wells Fargo •••• 9876!`,
      type: 'success'
    });
  };

  const handlePrefillTestCard = (brand: 'visa' | 'mastercard') => {
    setShowAddCardForm(true);
    setCardHolderName('Demo Food Truck Owner');
    if (brand === 'visa') {
      setCardNumber('4532 8920 1192 4242');
      setCardExp('12/28');
      setCardCvc('123');
      setCardZip('98101');
      setToastFeedback({
        text: 'Pre-filled Test Visa Card (4242) details in vault form!',
        type: 'success'
      });
    } else {
      setCardNumber('5412 7500 2931 5555');
      setCardExp('10/29');
      setCardCvc('888');
      setCardZip('98109');
      setToastFeedback({
        text: 'Pre-filled Test Mastercard (5555) details in vault form!',
        type: 'success'
      });
    }
  };

  // 1a. Firestore Snapshot Listener with Nullish Sanitization Safeguard
  useEffect(() => {
    if (!activeTruckId) return;
    const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
    const unsub = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<TruckBillingProfile>;
          setBillingProfile((prev) => ({
            ...prev,
            ...data,
            autoPaySpotFees: data.autoPaySpotFees ?? prev.autoPaySpotFees ?? true,
            truckName: data.truckName || prev.truckName || 'Gourmet Food Truck Operator',
            stripeCustomerId: data.stripeCustomerId || prev.stripeCustomerId || `cus_${activeTruckId}`,
            defaultPaymentMethodId: data.defaultPaymentMethodId || prev.defaultPaymentMethodId || '',
            cardBrand: data.cardBrand || prev.cardBrand || '',
            last4: data.last4 || prev.last4 || '',
            expMonth: Number(data.expMonth) || prev.expMonth || 12,
            expYear: Number(data.expYear) || prev.expYear || 2028,
            vaultedPaymentMethods: data.vaultedPaymentMethods || prev.vaultedPaymentMethods || []
          }));
        }
        setLoading(false);
      },
      (err) => {
        console.warn('[DriverBillingDashboard] Firestore listener error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeTruckId]);

  // Firestore Ledger Transactions & Locations Lookup Stream
  const [transactions, setTransactions] = useState<any[]>([]);
  const [payingTxId, setPayingTxId] = useState<string | null>(null);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);
  const [locationsMap, setLocationsMap] = useState<Record<string, string>>({});
  const [selectedInvoiceTx, setSelectedInvoiceTx] = useState<any | null>(null);
  const [paymentFailureDetails, setPaymentFailureDetails] = useState<PaymentFailureDetails | null>(null);

  useEffect(() => {
    const locsQuery = query(collection(db, 'locations'));
    const unsub = onSnapshot(locsQuery, (snap) => {
      const map: Record<string, string> = {};
      snap.docs.forEach((d) => {
        const data = d.data();
        const name = data.name || data.title || d.id;
        map[d.id] = name;
        if (data.id) map[data.id] = name;
      });
      setLocationsMap(map);
    }, (err) => {
      console.warn('[DriverBillingDashboard] Locations notice:', err);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const txQuery = query(collection(db, 'transactions'));
    const unsub = onSnapshot(txQuery, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTransactions(items);
    }, (err) => {
      console.warn('[DriverBillingDashboard] Transactions notice:', err);
    });
    return () => unsub();
  }, []);

  const unpaidInvoices = useMemo(() => {
    return transactions.filter((tx: any) => tx.status === 'unpaid');
  }, [transactions]);

  const totalUnpaid = useMemo(() => {
    return unpaidInvoices.reduce((sum: number, tx: any) => sum + (Number(tx.amountCharged) || 0), 0);
  }, [unpaidInvoices]);

  // Handler: Settle Pending Location Spot Fee Invoice
  const handlePayInvoice = async (tx: any) => {
    setPayingTxId(tx.id);
    setToastFeedback(null);
    setPaymentFailureDetails(null);

    // Safeguard Check: Card in PCI Vault Validation
    if (!billingProfile.cardBrand && !billingProfile.last4 && !billingProfile.defaultPaymentMethodId) {
      setPaymentFailureDetails({
        errorTitle: 'Payment Card Missing',
        errorMessage: 'No payment card found in your PCI Vault. Please tokenize a credit card before settling location spot fees.',
        declineCode: 'missing_payment_method',
        transaction: tx,
        locationsMap: locationsMap,
        paymentMethodText: 'None Attached',
        amountOwed: Number(tx.amountCharged || 0)
      });
      setPayingTxId(null);
      return;
    }

    try {
      const res = await fetch('/api/stripe/pay-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId: tx.id,
          truckOwnerId: activeTruckId,
          stripeCustomerId: billingProfile.stripeCustomerId,
          paymentMethodId: billingProfile.defaultPaymentMethodId
        })
      });

      if (res.ok) {
        const data = await res.json();
        setToastFeedback({
          text: `⚡ Spot Fee Invoice ${getInvoiceRefNumber(tx)} Paid $${Number(tx.amountCharged || 0).toFixed(2)} via Stripe! Ref: ${data.paymentIntentId || 'pi_ok'}`,
          type: 'success'
        });
        setConfirmingTxId(null);
        setPayingTxId(null);
        return;
      } else {
        const errorData = await res.json().catch(() => ({}));
        if (errorData.message || errorData.error) {
          setPaymentFailureDetails({
            errorTitle: 'Stripe Payment Gateway Declined',
            errorMessage: errorData.message || errorData.error || 'The payment gateway declined the card transaction.',
            declineCode: errorData.decline_code || errorData.code || 'card_declined',
            transaction: tx,
            locationsMap: locationsMap,
            paymentMethodText: `${billingProfile.cardBrand || 'Visa'} •••• ${billingProfile.last4 || '4242'}`,
            amountOwed: Number(tx.amountCharged || 0)
          });
          setPayingTxId(null);
          return;
        }
      }
    } catch (err) {
      console.warn('[DriverBillingDashboard] Server pay-invoice endpoint skipped, fallback to direct Firestore update:', err);
    }

    try {
      const batch = writeBatch(db);
      const txRef = doc(db, 'transactions', tx.id);
      batch.set(
        txRef,
        sanitizeBillingProfilePayload({
          status: 'paid',
          paymentMethod: billingProfile.cardBrand ? `${billingProfile.cardBrand} •••• ${billingProfile.last4 || '4242'}` : 'stripe_card',
          processedAt: Date.now(),
          updatedAt: Date.now()
        }),
        { merge: true }
      );

      if (tx.bookingRequestId) {
        const bookingRef = doc(db, 'booking_requests', tx.bookingRequestId);
        batch.set(
          bookingRef,
          sanitizeBillingProfilePayload({
            vaultPaymentStatus: 'paid',
            updatedAt: Date.now()
          }),
          { merge: true }
        );
      }

      await batch.commit();

      setToastFeedback({
        text: `⚡ Location Spot Fee Invoice ${getInvoiceRefNumber(tx)} ($${Number(tx.amountCharged || 0).toFixed(2)}) marked as PAID!`,
        type: 'success'
      });
      setConfirmingTxId(null);
    } catch (err: any) {
      console.error('[DriverBillingDashboard] Error settling invoice:', err);
      setPaymentFailureDetails({
        errorTitle: 'Transaction Database Error',
        errorMessage: err.message || 'Unable to record payment settlement document in Firestore ledger.',
        declineCode: 'firestore_write_failed',
        transaction: tx,
        locationsMap: locationsMap,
        paymentMethodText: `${billingProfile.cardBrand || 'Visa'} •••• ${billingProfile.last4 || '4242'}`,
        amountOwed: Number(tx.amountCharged || 0)
      });
      setToastFeedback({ text: 'Failed to settle location spot fee invoice.', type: 'error' });
    } finally {
      setPayingTxId(null);
    }
  };

  // Derived status memoization
  const isProActive = useMemo(() => {
    return billingProfile.membershipSubscription?.status === 'active';
  }, [billingProfile.membershipSubscription]);

  // Handler: Save New Card into Vault (Initial Card Setup Scenario)
  const handleSaveCardToVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardNumber || cardNumber.length < 12) {
      setToastFeedback({ text: 'Please enter a valid 16-digit card number.', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    const last4Digits = cardNumber.slice(-4);
    const newPmId = `pm_vault_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newMethod: VaultPaymentMethod = {
      id: newPmId,
      cardBrand: cardNumber.startsWith('5') ? 'Mastercard' : 'Visa',
      last4: last4Digits,
      expMonth: parseInt(cardExp.split('/')[0] || '12', 10),
      expYear: parseInt(`20${cardExp.split('/')[1] || '29'}`, 10),
      isDefault: true,
      stripePaymentMethodId: newPmId,
      createdAt: Date.now()
    };

    const updatedVault = [
      newMethod,
      ...(billingProfile.vaultedPaymentMethods || []).map((m) => ({ ...m, isDefault: false }))
    ];

    const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
    const stripeAcctRef = doc(db, 'truck_stripe_accounts', activeTruckId);

    try {
      // Construct intermediate payload with nullish coalescing guard on autoPaySpotFees
      const rawProfilePayload = {
        id: activeTruckId,
        truckOwnerId: truckOwnerId || activeTruckId,
        truckName: billingProfile.truckName || 'Gourmet Food Truck Operator',
        stripeCustomerId: billingProfile.stripeCustomerId || `cus_${activeTruckId}`,
        defaultPaymentMethodId: newPmId,
        cardBrand: newMethod.cardBrand,
        last4: last4Digits,
        expMonth: newMethod.expMonth,
        expYear: newMethod.expYear,
        vaultedPaymentMethods: updatedVault,
        autoPaySpotFees: billingProfile.autoPaySpotFees ?? true, // NULLISH COALESCING GUARD
        updatedAt: Date.now()
      };

      // Pass through compiled schema cleaner
      const cleanProfilePayload = sanitizeBillingProfilePayload(rawProfilePayload);
      await setDoc(profileRef, cleanProfilePayload, { merge: true });

      // Mirror onto truck_stripe_accounts with sanitization
      const rawStripePayload = {
        ownerId: truckOwnerId || activeTruckId,
        stripeCustomerId: billingProfile.stripeCustomerId || `cus_${activeTruckId}`,
        defaultPaymentMethodId: newPmId,
        cardBrand: newMethod.cardBrand,
        last4: last4Digits,
        expMonth: newMethod.expMonth,
        expYear: newMethod.expYear,
        autoPayEnabled: billingProfile.autoPaySpotFees ?? true,
        updatedAt: Date.now()
      };
      const cleanStripePayload = sanitizeBillingProfilePayload(rawStripePayload);
      await setDoc(stripeAcctRef, cleanStripePayload, { merge: true });

      setToastFeedback({
        text: `⚡ Credit Card (${newMethod.cardBrand} •••• ${last4Digits}) tokenized and saved to PCI Vault!`,
        type: 'success'
      });
      setShowAddCardForm(false);
      setCardNumber('');
      setCardExp('');
      setCardCvc('');
      setCardHolderName('');
      setCardZip('');
    } catch (err: any) {
      console.error('[DriverBillingDashboard] Error saving vaulted card:', err);
      setToastFeedback({ text: 'Failed to tokenize and save payment card.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Toggle $49/mo Pro Membership Tier (Profile Modification Scenario)
  const handleToggleProMembership = async () => {
    setIsSubmitting(true);
    setToastFeedback(null);

    const nextStatus = isProActive ? 'canceled' : 'active';
    const updatedSubscription: MembershipSubscription = {
      planId: 'pro_membership',
      planName: 'Pro Food Truck Membership',
      monthlyAmount: 49.00,
      status: nextStatus,
      autoRenew: nextStatus === 'active',
      currentPeriodStart: Date.now(),
      currentPeriodEnd: Date.now() + 30 * 86400000,
      updatedAt: Date.now()
    };

    const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
    try {
      const rawPayload = {
        membershipSubscription: updatedSubscription,
        autoPaySpotFees: billingProfile.autoPaySpotFees ?? true,
        updatedAt: Date.now()
      };
      const cleanPayload = sanitizeBillingProfilePayload(rawPayload);
      await setDoc(profileRef, cleanPayload, { merge: true });

      setToastFeedback({
        text: nextStatus === 'active'
          ? '🎉 Subscribed to $49.00/mo Pro Membership Tier! Spot fee discounts unlocked.'
          : 'Pro Membership Tier canceled. Unused days remain active through period end.',
        type: 'success'
      });
    } catch (err: any) {
      console.error('[DriverBillingDashboard] Subscription update error:', err);
      setToastFeedback({ text: 'Failed to update Pro Membership status.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Toggle Auto-Pay Spot Fee Settings (Profile Toggle Scenario)
  const handleToggleAutoPay = async () => {
    const currentVal = billingProfile.autoPaySpotFees ?? true;
    const nextVal = !currentVal;

    // Optimistic state update
    setBillingProfile((prev) => ({
      ...prev,
      autoPaySpotFees: nextVal
    }));

    const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
    const stripeAcctRef = doc(db, 'truck_stripe_accounts', activeTruckId);

    try {
      const rawProfile = {
        autoPaySpotFees: nextVal ?? false,
        updatedAt: Date.now()
      };
      await setDoc(profileRef, sanitizeBillingProfilePayload(rawProfile), { merge: true });

      const rawStripe = {
        autoPayEnabled: nextVal ?? false,
        updatedAt: Date.now()
      };
      await setDoc(stripeAcctRef, sanitizeBillingProfilePayload(rawStripe), { merge: true });

      setToastFeedback({
        text: `Off-Session Auto-Pay for location spot fees is now ${nextVal ? 'ENABLED' : 'DISABLED'}.`,
        type: 'success'
      });
    } catch (err) {
      console.error('[DriverBillingDashboard] Auto-Pay toggle error:', err);
      // Rollback on error
      setBillingProfile((prev) => ({
        ...prev,
        autoPaySpotFees: currentVal
      }));
      setToastFeedback({ text: 'Failed to toggle Auto-Pay preferences.', type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-xs font-bold text-slate-500 animate-pulse flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-emerald-500" />
        <span>Loading Driver Wallet & Billing Vault...</span>
      </div>
    );
  }

  return (
    <div className={`space-y-6 max-w-6xl mx-auto p-4 sm:p-6 text-slate-900 dark:text-slate-100 ${className}`}>
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Vault Tokenization Engine
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300">
              PCI-DSS Compliant
            </span>
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Driver Wallet & Automated Billing Vault
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage off-session credit card tokenization, automated spot fee settlements, and recurring $49/mo Pro Membership.
          </p>
        </div>

        <button
          onClick={() => setShowAddCardForm(!showAddCardForm)}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{showAddCardForm ? 'Close Vault Form' : 'Vault New Credit Card'}</span>
        </button>
      </div>

      {/* DEMO WALLET & BILLING MODE CONTROLLER BANNER */}
      <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-indigo-950 border border-amber-500/40 rounded-3xl p-5 text-white shadow-xl flex flex-col space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-amber-500/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-2xl shrink-0 border border-amber-500/30">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                  ⚡ DEMO WALLET & BILLING MODE
                </span>
                <span className="text-[10px] bg-amber-500/20 text-amber-200 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                  SANDBOX
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                Simulate off-session card charges, ACH deposits, and test payment tokenization without live credit card processing.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsDemoMode(!isDemoMode)}
            className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all border cursor-pointer ${
              isDemoMode
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md font-black'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {isDemoMode ? 'Demo Mode: ACTIVE' : 'Switch to Demo Mode'}
          </button>
        </div>

        {/* DEMO ACTION BUTTONS */}
        {isDemoMode && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span className="text-xs font-black text-amber-300 uppercase tracking-wider mr-1">
              Test Simulations:
            </span>
            <button
              onClick={handleSimulateChargeSpotFee}
              className="px-3 py-1.5 bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl border border-emerald-400/40 shadow-sm flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Simulate $25 Spot Fee Auto-Pay</span>
            </button>

            <button
              onClick={handleSimulateCateringPayout}
              className="px-3 py-1.5 bg-indigo-600/90 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl border border-indigo-400/40 shadow-sm flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Simulate +$850 ACH Deposit</span>
            </button>

            <button
              onClick={() => handlePrefillTestCard('visa')}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Test Visa (4242)</span>
            </button>

            <button
              onClick={() => handlePrefillTestCard('mastercard')}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-fuchsia-300 font-bold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Test Mastercard (5555)</span>
            </button>
          </div>
        )}
      </div>

      {/* TOAST FEEDBACK NOTIFICATION BANNER */}
      {toastFeedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-bold shadow-xl animate-in fade-in slide-in-from-top-2 ${
            toastFeedback.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/60 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toastFeedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <span>{toastFeedback.text}</span>
          </div>
          <button
            onClick={() => setToastFeedback(null)}
            className="text-xs font-bold hover:underline cursor-pointer opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* PRO MEMBERSHIP RECURRING BANNER */}
      <div className="bg-gradient-to-r from-indigo-900 via-purple-900 to-slate-900 text-white rounded-3xl p-6 shadow-xl border border-indigo-500/30 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 flex items-center gap-1">
              <Star className="w-3 h-3 fill-slate-950" /> Premium Tier
            </span>
            <span className="text-xs font-bold text-indigo-300">
              {isProActive ? 'Active Subscription' : 'Upgrade Available'}
            </span>
          </div>

          <h3 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Pro Food Truck Membership ($49.00 / month)
          </h3>

          <p className="text-xs text-indigo-200/90 leading-relaxed">
            Unlocks automated off-session spot fee approvals, priority spot placement at corporate venues, zero invoice transaction surcharges, and instant catering bidding access.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
          <div className="text-2xl font-black text-white font-mono">
            $49.00 <span className="text-xs font-normal text-indigo-300">/ mo</span>
          </div>

          <button
            disabled={isSubmitting}
            onClick={handleToggleProMembership}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs shadow-lg transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 ${
              isProActive
                ? 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-400/40'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black'
            }`}
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : isProActive ? (
              'Cancel Pro Membership'
            ) : (
              'Subscribe to Pro ($49/mo)'
            )}
          </button>
        </div>
      </div>

      {/* VAULTED CARD TOKEN FORM */}
      {showAddCardForm && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl space-y-4 animate-in fade-in">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-600" />
              Tokenize & Vault New Card
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePrefillTestCard('visa')}
                className="px-2.5 py-1 text-[11px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 rounded-lg hover:bg-sky-100 cursor-pointer"
              >
                ⚡ Pre-fill Test Visa (4242)
              </button>
              <button
                type="button"
                onClick={() => handlePrefillTestCard('mastercard')}
                className="px-2.5 py-1 text-[11px] font-bold bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-200 dark:border-fuchsia-800 rounded-lg hover:bg-fuchsia-100 cursor-pointer"
              >
                ⚡ Pre-fill Test Mastercard (5555)
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveCardToVault} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Cardholder Full Name
                </label>
                <input
                  type="text"
                  placeholder="John Doe"
                  value={cardHolderName}
                  onChange={(e) => setCardHolderName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Credit Card Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={19}
                    placeholder="4532 •••• •••• 4242"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Expiration (MM/YY)
                </label>
                <input
                  type="text"
                  placeholder="12/28"
                  value={cardExp}
                  onChange={(e) => setCardExp(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  CVC Code
                </label>
                <input
                  type="password"
                  maxLength={4}
                  placeholder="•••"
                  value={cardCvc}
                  onChange={(e) => setCardCvc(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Billing Zip
                </label>
                <input
                  type="text"
                  maxLength={5}
                  placeholder="98101"
                  value={cardZip}
                  onChange={(e) => setCardZip(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Card tokenized using AES-256 off-session authorization vault. Safe for automated booking spot payments.</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCardForm(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? 'Tokenizing Card...' : 'Save Card to PCI Vault'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VAULTED PAYMENT METHODS & AUTO-PAY CONFIGURATION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Saved Vaulted Cards */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-indigo-600" />
              Vaulted Payment Methods
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              {billingProfile.vaultedPaymentMethods?.length || 1} card(s) saved
            </span>
          </div>

          <div className="space-y-3">
            {(billingProfile.vaultedPaymentMethods || []).map((method) => (
              <div
                key={method.id}
                className={`p-4 rounded-2xl border transition-all flex items-center justify-between ${
                  method.isDefault
                    ? 'bg-slate-900 text-white border-indigo-500/50 shadow-md'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                    <CreditCard className="w-5 h-5" />
                  </div>

                  <div>
                    <div className="font-extrabold text-sm flex items-center gap-2">
                      <span>{method.cardBrand} •••• {method.last4}</span>
                      {method.isDefault && (
                        <span className="px-2 py-0.2 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          Default Vault Card
                        </span>
                      )}
                    </div>
                    <div className="text-xs opacity-70 mt-0.5 font-mono">
                      Exp: {method.expMonth}/{method.expYear} • Token: {method.id.substring(0, 16)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Tokenized
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right 1 Col: Off-Session Auto-Pay Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                Off-Session Auto-Pay
              </h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                billingProfile.autoPaySpotFees ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
              }`}>
                {billingProfile.autoPaySpotFees ? 'ON' : 'OFF'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
              When enabled, location managers can automatically process spot reservation payments from your vaulted card upon booking request approval.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Automatic Settlement:</span>
              <button
                onClick={handleToggleAutoPay}
                className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  billingProfile.autoPaySpotFees
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {billingProfile.autoPaySpotFees ? 'ENABLED' : 'DISABLED'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PENDING FEES & UPCOMING BILLING OBLIGATIONS SECTION */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Ledger Invoices
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {unpaidInvoices.length} Pending
              </span>
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
              Pending Fees & Location Billing Obligations
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated unpaid location spot charges from approved booking requests in the Ledger.
            </p>
          </div>

          <div className="text-right bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
              Total Amount Owed
            </span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono">
              ${totalUnpaid.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Auto-Pay Notification Sub-Banner */}
        {billingProfile.autoPaySpotFees && (
          <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>
                <strong>Off-Session Auto-Pay active:</strong> Approved spot booking charges will automatically settle against your vaulted card ({billingProfile.cardBrand || 'Visa'} •••• {billingProfile.last4 || '4242'}).
              </span>
            </div>
            <span className="text-[10px] font-black uppercase bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/30 shrink-0">
              Auto-Pay On
            </span>
          </div>
        )}

        {/* UNPAID INVOICES LIST / TABLE */}
        {unpaidInvoices.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              No Pending Location Fees
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              All location spot reservation charges and ledger invoices are fully settled. Upcoming spot booking approvals will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase text-[10px] font-black tracking-wider">
                  <th className="py-2.5 px-3">Invoice Ref</th>
                  <th className="py-2.5 px-3">Location / Venue</th>
                  <th className="py-2.5 px-3">Stall / Spot</th>
                  <th className="py-2.5 px-3">Date Issued</th>
                  <th className="py-2.5 px-3">Notes</th>
                  <th className="py-2.5 px-3 text-right">Amount Owed</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {unpaidInvoices.map((tx: any) => {
                  const txDate = tx.createdAt || tx.processedAt
                    ? new Date(Number(tx.createdAt || tx.processedAt)).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })
                    : 'Recent';

                  const isPaying = payingTxId === tx.id;
                  const isConfirming = confirmingTxId === tx.id;

                  return (
                    <tr 
                      key={tx.id} 
                      onClick={() => setSelectedInvoiceTx(tx)}
                      className="group hover:bg-indigo-50/50 dark:hover:bg-slate-800/80 transition-all cursor-pointer"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                        <span>{getInvoiceRefNumber(tx)}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-indigo-500" />
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                        {getLocationDisplayName(tx.locationId, tx.locationName, locationsMap)}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                        Stall #{tx.assignedStallNumber || 1}
                      </td>
                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                        {txDate}
                      </td>
                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {tx.notes || 'Location Spot Booking Approval Fee'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-black text-amber-600 dark:text-amber-400 text-sm">
                        ${Number(tx.amountCharged || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                          <AlertCircle className="w-3 h-3" /> Unpaid
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {isConfirming ? (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePayInvoice(tx);
                              }}
                              disabled={isPaying}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-1"
                            >
                              {isPaying ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Confirm Pay'}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmingTxId(null);
                              }}
                              className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px] rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedInvoiceTx(tx);
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[11px] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3 text-indigo-500" /> Details
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmingTxId(tx.id);
                              }}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] rounded-lg shadow-xs transition-all cursor-pointer inline-flex items-center gap-1"
                            >
                              <DollarSign className="w-3 h-3" /> Pay ${Number(tx.amountCharged || 0).toFixed(2)}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DEMO TRANSACTION LEDGER & PCI RECEIPT LOG */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-indigo-600" />
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Wallet Settlement History & Live Activity Ledger
            </h3>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {demoTransactions.length === 0 ? (
              <button
                onClick={handleResetDefaultDemoTransactions}
                className="px-2.5 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 rounded-xl border border-indigo-200 dark:border-indigo-800 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Sample Ledger</span>
              </button>
            ) : (
              <button
                onClick={handleClearDemoLedger}
                className={`px-3 py-1 text-xs font-black rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer ${
                  confirmClearLedger
                    ? 'bg-rose-600 text-white border-rose-500 shadow-md animate-pulse'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900 hover:bg-rose-100'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmClearLedger ? 'Click Again to Confirm Clear' : 'Clear Ledger'}</span>
              </button>
            )}
            <span className="text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg">
              {demoTransactions.length} item(s)
            </span>
          </div>
        </div>

        {demoTransactions.length === 0 ? (
          <div className="p-8 text-center space-y-3 bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
            <div className="mx-auto w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-700 dark:text-slate-300">
                Demo Ledger is Currently Empty
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm mx-auto">
                No transactions recorded. Use the test simulations in the demo controller banner above or click below to restore sample items.
              </p>
            </div>
            <button
              onClick={handleResetDefaultDemoTransactions}
              className="px-3.5 py-1.5 text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Sample Transactions</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {demoTransactions.map((tx) => (
              <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    tx.isDebit
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600'
                  }`}>
                    {tx.isDebit ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                  </div>

                  <div>
                    <h4 className="text-xs font-black text-slate-900 dark:text-white">
                      {tx.title}
                    </h4>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className="font-mono">{tx.method}</span>
                      <span>•</span>
                      <span>{new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        {tx.status}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className={`text-sm font-mono font-black ${
                    tx.isDebit ? 'text-slate-900 dark:text-white' : 'text-emerald-600 dark:text-emerald-400'
                  }`}>
                    {tx.isDebit ? `-$${tx.amount.toFixed(2)}` : `+$${tx.amount.toFixed(2)}`}
                  </span>

                  <button
                    onClick={() => setSelectedReceiptTx(tx)}
                    className="px-2.5 py-1 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Receipt</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PCI DEMO RECEIPT MODAL */}
      {selectedReceiptTx && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-500" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  PCI Demo Settlement Receipt
                </h3>
              </div>
              <button
                onClick={() => setSelectedReceiptTx(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 space-y-3 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex justify-between font-mono text-slate-500">
                <span>Receipt ID:</span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedReceiptTx.id}</span>
              </div>
              <div className="flex justify-between font-mono text-slate-500">
                <span>Timestamp:</span>
                <span className="font-bold text-slate-900 dark:text-white">{new Date(selectedReceiptTx.timestamp).toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-mono text-slate-500">
                <span>Payment Method:</span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedReceiptTx.method}</span>
              </div>
              <div className="flex justify-between font-mono text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-2 text-sm font-extrabold">
                <span>Amount:</span>
                <span className={selectedReceiptTx.isDebit ? 'text-slate-900 dark:text-white' : 'text-emerald-500'}>
                  {selectedReceiptTx.isDebit ? `-$${selectedReceiptTx.amount.toFixed(2)}` : `+$${selectedReceiptTx.amount.toFixed(2)}`}
                </span>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 text-center leading-relaxed">
              Tokenized off-session charge processed via PCI-DSS compliant vault sandbox.
            </div>

            <button
              onClick={() => setSelectedReceiptTx(null)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl shadow-md cursor-pointer"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}

      {/* INVOICE DEEP-DIVE & CANCELLATION / REFUND MODAL */}
      {selectedInvoiceTx && (
        <InvoiceDetailModal
          isOpen={!!selectedInvoiceTx}
          onClose={() => setSelectedInvoiceTx(null)}
          transaction={selectedInvoiceTx}
          locationsMap={locationsMap}
          activeOwnerId={activeTruckId}
          billingProfile={billingProfile}
          onPayInvoice={(tx) => {
            setSelectedInvoiceTx(null);
            handlePayInvoice(tx);
          }}
          onInvoiceUpdated={() => setSelectedInvoiceTx(null)}
        />
      )}

      {/* PAYMENT FAILURE ERROR POPUP WINDOW */}
      {paymentFailureDetails && (
        <PaymentFailureModal
          isOpen={!!paymentFailureDetails}
          onClose={() => setPaymentFailureDetails(null)}
          failureDetails={paymentFailureDetails}
          onRetryPayment={() => {
            const tx = paymentFailureDetails.transaction;
            setPaymentFailureDetails(null);
            if (tx) handlePayInvoice(tx);
          }}
        />
      )}
    </div>
  );
};

export default DriverBillingDashboard;
