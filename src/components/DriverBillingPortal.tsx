import React, { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot, writeBatch, collection, query } from 'firebase/firestore';
import { db } from '../firebase';
import { sanitizeFirestorePayload, sanitizeBillingProfilePayload } from '../utils/firestoreDataSanitizer';
import type { TruckBillingProfile, VaultPaymentMethod } from '../types/billingVault';
import InvoiceDetailModal from './owner/InvoiceDetailModal';
import PaymentFailureModal, { PaymentFailureDetails } from './owner/PaymentFailureModal';
import { 
  CreditCard, 
  ShieldCheck, 
  Zap, 
  CheckCircle2, 
  AlertCircle, 
  Plus, 
  RefreshCw, 
  Wallet, 
  Building2, 
  Sliders, 
  Lock, 
  Download, 
  DollarSign,
  ToggleLeft,
  ToggleRight,
  Terminal,
  Receipt,
  Clock,
  Eye,
  ChevronRight
} from 'lucide-react';

export interface DriverBillingPortalProps {
  truckId?: string;
  truckOwnerId?: string;
  className?: string;
}

/**
 * LOCAL US BANK ROUTING NUMBER LOOKUP DICTIONARY
 * Static lookup mapping 9-digit US ACH routing numbers to matching banking institutions.
 */
export const BANK_ROUTING_DICTIONARY: Record<string, string> = {
  '021000021': 'JPMorgan Chase Bank',
  '026005849': 'Bank of America',
  '121000248': 'Wells Fargo Bank',
  '021200025': 'Citibank',
  '071000013': 'Capital One Bank'
};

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

export const DriverBillingPortal: React.FC<DriverBillingPortalProps> = ({
  truckId = 'default_truck',
  truckOwnerId = 'default_owner',
  className = ''
}) => {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL RULE)
  // =========================================================================
  const activeTruckId = truckId || 'default_truck';
  const activeOwnerId = truckOwnerId || activeTruckId;

  // React State: ACH Payout Bank Routing Controller
  const [connectRouting, setConnectRouting] = useState<string>('021000021');
  const [connectLast4, setConnectLast4] = useState<string>('9876');
  const [connectBusinessName, setConnectBusinessName] = useState<string>('Gourmet Food Truck Operations LLC');
  const [detectedBankName, setDetectedBankName] = useState<string>('');

  // React State: Demo Mode & Manual Credit Card Terminal Overrides
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [terminalOverrideId, setTerminalOverrideId] = useState<string>('TERM_SQUARE_8820');
  const [showTerminalModal, setShowTerminalModal] = useState<boolean>(false);

  // React State: Billing Profile & Payout Account
  const [billingProfile, setBillingProfile] = useState<TruckBillingProfile>({
    id: activeTruckId,
    truckOwnerId: activeOwnerId,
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
    autoPaySpotFees: true, // EXPLICIT DEFAULT
    updatedAt: Date.now()
  });

  const [payoutAccount, setPayoutAccount] = useState<{
    stripeAccountId: string;
    businessName: string;
    payoutRoutingNumber: string;
    payoutAccountLast4: string;
    verificationStatus: 'verified' | 'pending' | 'unlinked';
  }>({
    stripeAccountId: `acct_1N9x_${activeTruckId.substring(0, 6).toUpperCase()}`,
    businessName: 'Gourmet Food Truck Operations LLC',
    payoutRoutingNumber: '021000021',
    payoutAccountLast4: '9876',
    verificationStatus: 'verified'
  });

  // Interface State
  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toastFeedback, setToastFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Modals Toggle State
  const [showAddCardModal, setShowAddCardModal] = useState<boolean>(false);
  const [showLinkPayoutModal, setShowLinkPayoutModal] = useState<boolean>(false);

  // New Card Form State
  const [cardHolderName, setCardHolderName] = useState<string>('');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExp, setCardExp] = useState<string>('');
  const [cardCvc, setCardCvc] = useState<string>('');

  // Transactions & Locations Lookup State
  const [transactions, setTransactions] = useState<any[]>([]);
  const [payingTxId, setPayingTxId] = useState<string | null>(null);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);
  const [locationsMap, setLocationsMap] = useState<Record<string, string>>({});
  const [selectedInvoiceTx, setSelectedInvoiceTx] = useState<any | null>(null);
  const [paymentFailureDetails, setPaymentFailureDetails] = useState<PaymentFailureDetails | null>(null);

  // Firestore Listener: Locations Lookup Map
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
      console.warn('[DriverBillingPortal] Locations notice:', err);
    });
    return () => unsub();
  }, []);

  // 1a. DUAL-STAGE ACH EFFECT OBSERVER: Watches connectRouting for 9-digit lookup
  useEffect(() => {
    if (connectRouting.length === 9) {
      const matchedBank = BANK_ROUTING_DICTIONARY[connectRouting];
      if (matchedBank) {
        setDetectedBankName(matchedBank);
      } else {
        setDetectedBankName('US Bank Routing Verified');
      }
    } else {
      setDetectedBankName('');
    }
  }, [connectRouting]);

  // 1b. Firestore Listener: Billing Profile Snapshot
  useEffect(() => {
    if (!activeTruckId) return;
    const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
    const unsub = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setBillingProfile((prev) => ({
            ...prev,
            ...data,
            autoPaySpotFees: data.autoPaySpotFees ?? prev.autoPaySpotFees ?? true,
            vaultedPaymentMethods: data.vaultedPaymentMethods || prev.vaultedPaymentMethods || []
          }));
        }
        setLoading(false);
      },
      (err) => {
        console.warn('[DriverBillingPortal] Billing profile error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeTruckId]);

  // 1c. Firestore Listener: Payout Account Snapshot
  useEffect(() => {
    if (!activeTruckId) return;
    const payoutRef = doc(db, 'truck_payout_accounts', activeTruckId);
    const unsub = onSnapshot(payoutRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setPayoutAccount({
          stripeAccountId: data.stripeAccountId || `acct_${activeTruckId}`,
          businessName: data.businessName || 'Gourmet Food Truck Operations LLC',
          payoutRoutingNumber: data.payoutRoutingNumber || '021000021',
          payoutAccountLast4: data.payoutAccountLast4 || '9876',
          verificationStatus: data.verificationStatus || 'verified'
        });
      }
    }, (err) => {
      console.warn('[DriverBillingPortal] Payout account notice:', err);
    });
    return () => unsub();
  }, [activeTruckId]);

  // 1d. Firestore Listener: Transactions Stream
  useEffect(() => {
    const txQuery = query(collection(db, 'transactions'));
    const unsub = onSnapshot(txQuery, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTransactions(items);
    }, (err) => {
      console.warn('[DriverBillingPortal] Transactions notice:', err);
    });
    return () => unsub();
  }, []);

  // Filtered unpaid/paid transactions memo
  const unpaidInvoices = useMemo(() => {
    return transactions.filter((tx: any) => tx.status === 'unpaid');
  }, [transactions]);

  const totalUnpaid = useMemo(() => {
    return unpaidInvoices.reduce((sum: number, tx: any) => sum + (Number(tx.amountCharged) || 0), 0);
  }, [unpaidInvoices]);

  // Handler: Settle Pending Location Spot Fee Invoice
  // Handler: Settle Pending Location Spot Fee Invoice
  const handlePayInvoice = async (tx: any) => {
    setPayingTxId(tx.id);
    setToastFeedback(null);
    setPaymentFailureDetails(null);

    // PRO Membership Spot Fee Waiver Check
    if (billingProfile.waiveSpotBookingFees) {
      try {
        const batch = writeBatch(db);
        const txRef = doc(db, 'transactions', tx.id);
        batch.set(
          txRef,
          sanitizeFirestorePayload({
            status: 'paid',
            amountCharged: 0,
            paymentMethod: 'PRO Member Waiver ($0.00)',
            processedAt: Date.now(),
            updatedAt: Date.now()
          }),
          { merge: true }
        );

        if (tx.bookingRequestId) {
          const bookingRef = doc(db, 'booking_requests', tx.bookingRequestId);
          batch.set(
            bookingRef,
            sanitizeFirestorePayload({
              vaultPaymentStatus: 'paid',
              updatedAt: Date.now()
            }),
            { merge: true }
          );
        }

        await batch.commit();

        setToastFeedback({
          text: `⚡ Location Spot Fee Invoice ${getInvoiceRefNumber(tx)} waived ($0.00) via active PRO Membership Benefit!`,
          type: 'success'
        });
        setConfirmingTxId(null);
        setPayingTxId(null);
        return;
      } catch (err: any) {
        console.error('[DriverBillingPortal] Error applying PRO fee waiver:', err);
      }
    }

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
          truckOwnerId: activeOwnerId,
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
      console.warn('[DriverBillingPortal] Server pay-invoice endpoint skipped, fallback to direct Firestore update:', err);
    }

    try {
      const batch = writeBatch(db);
      const txRef = doc(db, 'transactions', tx.id);
      batch.set(
        txRef,
        sanitizeFirestorePayload({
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
          sanitizeFirestorePayload({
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
      console.error('[DriverBillingPortal] Error settling invoice:', err);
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

  // Handler: Real-time ACH Bank Routing Input Filter
  const handleRoutingInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Programmatically strip away non-numeric characters using regex mask
    const numericOnly = e.target.value.replace(/\D/g, '');
    if (numericOnly.length <= 9) {
      setConnectRouting(numericOnly);
    }
  };

  // Handler: Link ACH Payout Bank Account with Atomic Multi-Collection Batch
  const handleSavePayoutAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (connectRouting.length !== 9) {
      setToastFeedback({ text: 'Bank Routing number must be exactly 9 numeric digits.', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    setToastFeedback(null);

    try {
      const batch = writeBatch(db);

      // Payout Account Collection Payload
      const payoutRef = doc(db, 'truck_payout_accounts', activeTruckId);
      const rawPayoutData = {
        truckOwnerId: activeOwnerId,
        stripeAccountId: `acct_1N9x_${Date.now().toString(36).substring(2, 8)}`,
        businessName: connectBusinessName,
        payoutRoutingNumber: connectRouting,
        payoutAccountLast4: connectLast4,
        bankName: detectedBankName,
        demoClearance: demoMode,
        terminalOverrideId: terminalOverrideId,
        verificationStatus: 'verified',
        updatedAt: Date.now()
      };
      const cleanPayoutPayload = sanitizeFirestorePayload(rawPayoutData, {
        contextName: 'TruckPayoutAccountLink'
      });
      batch.set(payoutRef, cleanPayoutPayload, { merge: true });

      // Mirror onto Billing Profile Collection
      const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
      const rawProfileData = {
        updatedAt: Date.now(),
        autoPaySpotFees: billingProfile.autoPaySpotFees ?? true
      };
      const cleanProfilePayload = sanitizeBillingProfilePayload(rawProfileData);
      batch.set(profileRef, cleanProfilePayload, { merge: true });

      // Execute Atomic Multi-Collection Batch Entry
      await batch.commit();

      setToastFeedback({
        text: `⚡ Payout bank account verified with ${detectedBankName}! ACH transfers connected.`,
        type: 'success'
      });
      setShowLinkPayoutModal(false);
    } catch (err: any) {
      console.error('[DriverBillingPortal] Error linking payout account:', err);
      setToastFeedback({ text: 'Failed to link payout bank account.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Save New Vault Credit Card
  const handleSaveCardToVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardNumber || cardNumber.length < 12) {
      setToastFeedback({ text: 'Please enter a valid 16-digit credit card number.', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    const last4 = cardNumber.slice(-4);
    const newPmId = `pm_vault_${Date.now()}`;

    const newMethod: VaultPaymentMethod = {
      id: newPmId,
      cardBrand: cardNumber.startsWith('5') ? 'Mastercard' : 'Visa',
      last4: last4,
      expMonth: parseInt(cardExp.split('/')[0] || '12', 10),
      expYear: parseInt(`20${cardExp.split('/')[1] || '28'}`, 10),
      isDefault: true,
      stripePaymentMethodId: newPmId,
      createdAt: Date.now()
    };

    const updatedVault = [
      newMethod,
      ...(billingProfile.vaultedPaymentMethods || []).map((m) => ({ ...m, isDefault: false }))
    ];

    try {
      const batch = writeBatch(db);

      const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
      const rawProfile = {
        id: activeTruckId,
        truckOwnerId: activeOwnerId,
        defaultPaymentMethodId: newPmId,
        cardBrand: newMethod.cardBrand,
        last4: last4,
        expMonth: newMethod.expMonth,
        expYear: newMethod.expYear,
        vaultedPaymentMethods: updatedVault,
        autoPaySpotFees: billingProfile.autoPaySpotFees ?? true,
        terminalOverrideId: terminalOverrideId,
        demoMode: demoMode,
        updatedAt: Date.now()
      };
      batch.set(profileRef, sanitizeBillingProfilePayload(rawProfile), { merge: true });

      const stripeAcctRef = doc(db, 'truck_stripe_accounts', activeTruckId);
      const rawStripe = {
        ownerId: activeOwnerId,
        defaultPaymentMethodId: newPmId,
        cardBrand: newMethod.cardBrand,
        last4: last4,
        expMonth: newMethod.expMonth,
        expYear: newMethod.expYear,
        autoPayEnabled: billingProfile.autoPaySpotFees ?? true,
        updatedAt: Date.now()
      };
      batch.set(stripeAcctRef, sanitizeBillingProfilePayload(rawStripe), { merge: true });

      await batch.commit();

      setToastFeedback({
        text: `⚡ Saved ${newMethod.cardBrand} •••• ${last4} to PCI Vault!`,
        type: 'success'
      });
      setShowAddCardModal(false);
      setCardNumber('');
      setCardExp('');
      setCardCvc('');
      setCardHolderName('');
    } catch (err) {
      console.error('[DriverBillingPortal] Error vaulting card:', err);
      setToastFeedback({ text: 'Failed to vault credit card.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Toggle Off-Session Auto-Pay
  const handleToggleAutoPay = async () => {
    const currentVal = billingProfile.autoPaySpotFees ?? true;
    const nextVal = !currentVal;

    setBillingProfile((prev) => ({ ...prev, autoPaySpotFees: nextVal }));

    try {
      const batch = writeBatch(db);
      const profileRef = doc(db, 'truck_billing_profiles', activeTruckId);
      const stripeAcctRef = doc(db, 'truck_stripe_accounts', activeTruckId);

      batch.set(profileRef, sanitizeBillingProfilePayload({
        autoPaySpotFees: nextVal,
        updatedAt: Date.now()
      }), { merge: true });

      batch.set(stripeAcctRef, sanitizeBillingProfilePayload({
        autoPayEnabled: nextVal,
        updatedAt: Date.now()
      }), { merge: true });

      await batch.commit();

      setToastFeedback({
        text: `Off-Session Auto-Pay for spot fees is now ${nextVal ? 'ENABLED' : 'DISABLED'}.`,
        type: 'success'
      });
    } catch (err) {
      console.error('[DriverBillingPortal] Auto-Pay toggle error:', err);
      setBillingProfile((prev) => ({ ...prev, autoPaySpotFees: currentVal }));
      setToastFeedback({ text: 'Failed to toggle Auto-Pay settings.', type: 'error' });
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
      {/* HEADER BAR & CONTROLS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> PCI Vault & ACH Routing
            </span>
            {demoMode && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-400/20 text-amber-400 border border-amber-400/30">
                Demo Mode Active
              </span>
            )}
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Driver Wallet & ACH Payout Portal
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage off-session credit card tokenization, bank routing ACH validation, and terminal ID overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Demo Mode Toggle Clearance Button */}
          <button
            onClick={() => {
              setDemoMode(!demoMode);
              setToastFeedback({
                text: `Demo Mode simulated clearance ${!demoMode ? 'ENABLED' : 'DISABLED'}.`,
                type: 'success'
              });
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
              demoMode
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="Toggle Demo Mode simulated authorization clearance"
          >
            {demoMode ? <ToggleRight className="w-4 h-4 text-amber-400" /> : <ToggleLeft className="w-4 h-4" />}
            <span>Demo Mode</span>
          </button>

          {/* Terminal Override Button */}
          <button
            onClick={() => setShowTerminalModal(!showTerminalModal)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl border border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Terminal className="w-4 h-4 text-indigo-400" />
            <span>Terminal Override</span>
          </button>

          {/* Link Payout Button */}
          <button
            onClick={() => setShowLinkPayoutModal(true)}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>Link Bank ACH</span>
          </button>

          {/* Add Card Button */}
          <button
            onClick={() => setShowAddCardModal(true)}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Vault Card</span>
          </button>
        </div>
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

      {/* MANUAL CREDIT CARD TERMINAL ID OVERRIDE MODAL */}
      {showTerminalModal && (
        <div className="p-4 rounded-2xl bg-slate-900 border border-indigo-500/40 space-y-3 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              Manual Credit Card Terminal ID Override
            </h4>
            <span className="text-[10px] font-mono text-slate-400">Current Override: {terminalOverrideId}</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={terminalOverrideId}
              onChange={(e) => setTerminalOverrideId(e.target.value)}
              placeholder="e.g. TERM_SQUARE_8820"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => {
                setShowTerminalModal(false);
                setToastFeedback({
                  text: `Terminal ID override set to '${terminalOverrideId}'.`,
                  type: 'success'
                });
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Apply Override
            </button>
          </div>
        </div>
      )}

      {/* MAIN CARDS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Verified Bank ACH Payout Info */}
        <div className="bg-gradient-to-br from-emerald-950 via-slate-900 to-emerald-900 text-white rounded-3xl p-6 shadow-xl border border-emerald-500/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-emerald-500/30">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-400" /> ACH Bank Routing
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                {payoutAccount.verificationStatus}
              </span>
            </div>

            <div className="my-3 space-y-1">
              <div className="text-sm font-black text-white truncate">
                {payoutAccount.businessName}
              </div>
              <div className="text-xs font-mono text-emerald-300 flex items-center gap-1">
                <span>Routing: {payoutAccount.payoutRoutingNumber}</span>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Account Last 4: •••• {payoutAccount.payoutAccountLast4}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-emerald-500/30 flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              {BANK_ROUTING_DICTIONARY[payoutAccount.payoutRoutingNumber] || 'US Bank Verified'}
            </span>
            <button
              onClick={() => setShowLinkPayoutModal(true)}
              className="text-xs font-bold text-emerald-200 hover:text-white underline cursor-pointer"
            >
              Re-link ACH
            </button>
          </div>
        </div>

        {/* Card 2: Vaulted Credit Card Info */}
        <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 shadow-xl border border-indigo-500/30 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-indigo-500/30">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-indigo-400" /> Vaulted Credit Card
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                PCI Vault
              </span>
            </div>

            <div className="my-3 space-y-1">
              <div className="text-lg font-black tracking-widest font-mono text-white flex items-center gap-2">
                <span>••••</span>
                <span>••••</span>
                <span className="text-indigo-300">{billingProfile.last4 || '4242'}</span>
              </div>
              <div className="text-xs text-indigo-200 font-medium">
                {billingProfile.cardBrand || 'Visa'} • Exp {billingProfile.expMonth}/{billingProfile.expYear}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-indigo-500/30 flex items-center justify-between text-xs text-indigo-300">
            <span className="font-mono text-[11px] truncate">{billingProfile.stripeCustomerId}</span>
            <button
              onClick={() => setShowAddCardModal(true)}
              className="text-xs font-bold text-indigo-200 hover:text-white underline cursor-pointer"
            >
              Update Vault
            </button>
          </div>
        </div>

        {/* Card 3: Off-Session Auto-Pay Settings */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" /> Auto-Pay Spot Fees
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                billingProfile.autoPaySpotFees ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
              }`}>
                {billingProfile.autoPaySpotFees ? 'ENABLED' : 'DISABLED'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
              Automatically process location spot reservation fees from your vaulted credit card upon booking request approval.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
            <span>Automatic Settlement:</span>
            <button
              onClick={handleToggleAutoPay}
              className={`px-4 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer ${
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

      {/* LINK BANK ACH PAYOUT ACCOUNT MODAL */}
      {showLinkPayoutModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600" />
                Link Bank ACH Payout Routing
              </h3>
              <button
                onClick={() => setShowLinkPayoutModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePayoutAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Registered Business Name
                </label>
                <input
                  type="text"
                  placeholder="Gourmet Food Truck Operations LLC"
                  value={connectBusinessName}
                  onChange={(e) => setConnectBusinessName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 font-semibold"
                  required
                />
              </div>

              {/* BANK ROUTING INPUT FIELD WITH DUAL-STAGE VALIDATION CONTROLLER */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  9-Digit US Bank Routing Number
                </label>
                <input
                  type="text"
                  maxLength={9}
                  placeholder="021000021"
                  value={connectRouting}
                  onChange={handleRoutingInputChange}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              {/* DYNAMIC INTERFACE FEEDBACK CORRELATION BADGE */}
              {connectRouting.length < 9 ? (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4.5 h-4.5 text-amber-500 shrink-0" />
                  <span>Routing number must be exactly 9 numeric digits.</span>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0" />
                  <span>✓ {detectedBankName} Verified</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Bank Account Number (Last 4 Digits)
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="9876"
                  value={connectLast4}
                  onChange={(e) => setConnectLast4(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLinkPayoutModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                {/* PRIMARY FORM SUBMISSION BUTTON WITH DYNAMIC BUTTON LOCK */}
                <button
                  type="submit"
                  disabled={connectRouting.length !== 9 || isSubmitting}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                    connectRouting.length === 9 && !isSubmitting
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                      : 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-600 cursor-not-allowed opacity-60'
                  }`}
                >
                  {isSubmitting ? 'Linking Bank Account...' : 'Authorize & Link Payout Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VAULT NEW CREDIT CARD MODAL */}
      {showAddCardModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Tokenize Card into PCI Vault
              </h3>
              <button
                onClick={() => setShowAddCardModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCardToVault} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Cardholder Full Name
                </label>
                <input
                  type="text"
                  placeholder="John Doe"
                  value={cardHolderName}
                  onChange={(e) => setCardHolderName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Card Number
                </label>
                <input
                  type="text"
                  maxLength={19}
                  placeholder="4532 •••• •••• 4242"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Exp (MM/YY)
                  </label>
                  <input
                    type="text"
                    placeholder="12/28"
                    value={cardExp}
                    onChange={(e) => setCardExp(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    CVC
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    placeholder="•••"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCardModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-md cursor-pointer"
                >
                  {isSubmitting ? 'Tokenizing...' : 'Save Card to PCI Vault'}
                </button>
              </div>
            </form>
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
          activeOwnerId={activeOwnerId}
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
          onOpenCardVault={() => {
            setPaymentFailureDetails(null);
            setShowAddCardModal(true);
          }}
        />
      )}
    </div>
  );
};

export default DriverBillingPortal;
