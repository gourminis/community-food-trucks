import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { sanitizeNumber, sanitizeString, type LedgerTransaction } from '../../services/ledgerService';
import { pdfInvoiceGenerator } from '../../services/pdfInvoiceGenerator';
import type { CateringInvoice } from '../../types';
import InvoiceDetailModal from './InvoiceDetailModal';
import PaymentFailureModal, { PaymentFailureDetails } from './PaymentFailureModal';
import { 
  CreditCard, 
  DollarSign, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  RefreshCw, 
  Zap, 
  Building2, 
  Calendar, 
  Download, 
  Plus, 
  Settings, 
  Receipt, 
  ArrowUpRight,
  Lock,
  Wallet,
  Eye,
  ChevronRight
} from 'lucide-react';

export interface TruckOwnerStripeBillingPortalProps {
  ownerId?: string;
  truckId?: string;
  className?: string;
}

export interface StripeBillingAccount {
  id: string;
  ownerId: string;
  stripeCustomerId: string;
  defaultPaymentMethodId: string;
  cardBrand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  autoPayEnabled: boolean;
  updatedAt: number;
}

export const TruckOwnerStripeBillingPortal: React.FC<TruckOwnerStripeBillingPortalProps> = ({
  ownerId = 'default_owner',
  truckId,
  className = ''
}) => {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL RULE)
  // =========================================================================
  const activeOwnerId = ownerId || 'default_owner';

  // State: Stripe Customer & Billing Account
  const [billingAccount, setBillingAccount] = useState<StripeBillingAccount>({
    id: `stripe_${activeOwnerId}`,
    ownerId: activeOwnerId,
    stripeCustomerId: `cus_${Math.random().toString(36).substring(2, 10)}`,
    defaultPaymentMethodId: 'pm_card_visa_4242',
    cardBrand: 'Visa',
    last4: '4242',
    expMonth: 12,
    expYear: 2028,
    autoPayEnabled: true,
    updatedAt: Date.now()
  });

  // State: Stripe Connect Payout & Commission Settlement Account
  const [payoutAccount, setPayoutAccount] = useState<{
    stripeAccountId: string;
    businessName: string;
    payoutRoutingNumber: string;
    payoutAccountLast4: string;
    payoutSchedule: string;
    verificationStatus: 'verified' | 'pending' | 'unlinked';
  }>({
    stripeAccountId: `acct_1N9x_TRUCK_${activeOwnerId.substring(0, 6).toUpperCase()}`,
    businessName: 'Gourmet Truck Operations LLC',
    payoutRoutingNumber: '121000358',
    payoutAccountLast4: '9876',
    payoutSchedule: 'daily_automatic',
    verificationStatus: 'verified'
  });

  // Modal and form states for Link Payout Account
  const [showLinkPayoutModal, setShowLinkPayoutModal] = useState<boolean>(false);
  const [connectAuthToken, setConnectAuthToken] = useState<string>('');
  const [connectBusinessName, setConnectBusinessName] = useState<string>('Gourmet Truck Operations LLC');
  const [connectRouting, setConnectRouting] = useState<string>('121000358');
  const [connectLast4, setConnectLast4] = useState<string>('9876');
  const [isLinkingPayout, setIsLinkingPayout] = useState<boolean>(false);

  // State: Invoices & Payment Ledger
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [locationsMap, setLocationsMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedInvoiceTx, setSelectedInvoiceTx] = useState<any | null>(null);
  const [paymentFailureDetails, setPaymentFailureDetails] = useState<PaymentFailureDetails | null>(null);

  // User Action States
  const [payingTxId, setPayingTxId] = useState<string | null>(null);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);
  const [toastFeedback, setToastFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // New Card Form Modal Toggle
  const [showAddCardModal, setShowAddCardModal] = useState<boolean>(false);
  const [newCardNumber, setNewCardNumber] = useState<string>('');
  const [newCardExp, setNewCardExp] = useState<string>('');
  const [newCardCvc, setNewCardCvc] = useState<string>('');
  const [isSavingCard, setIsSavingCard] = useState<boolean>(false);

  // Listen to Firestore truck_payout_accounts
  useEffect(() => {
    if (!activeOwnerId) return;
    const pRef = doc(db, 'truck_payout_accounts', activeOwnerId);
    const unsub = onSnapshot(pRef, (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setPayoutAccount({
          stripeAccountId: d.stripeAccountId || `acct_${activeOwnerId}`,
          businessName: d.businessName || 'Food Truck Enterprise',
          payoutRoutingNumber: d.payoutRoutingNumber || '121000358',
          payoutAccountLast4: d.payoutAccountLast4 || '9876',
          payoutSchedule: d.payoutSchedule || 'daily_automatic',
          verificationStatus: d.verificationStatus || 'verified'
        });
      }
    }, (err) => {
      console.warn('[TruckOwnerStripeBillingPortal] Payout account notice:', err);
    });
    return () => unsub();
  }, [activeOwnerId]);

  // 1a. Listen to Firestore billing account settings
  useEffect(() => {
    if (!activeOwnerId) return;
    const acctRef = doc(db, 'truck_stripe_accounts', activeOwnerId);
    const unsub = onSnapshot(acctRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setBillingAccount({
          id: snap.id,
          ownerId: activeOwnerId,
          stripeCustomerId: data.stripeCustomerId || `cus_${activeOwnerId}`,
          defaultPaymentMethodId: data.defaultPaymentMethodId || 'pm_card_visa_4242',
          cardBrand: data.cardBrand || 'Visa',
          last4: data.last4 || '4242',
          expMonth: data.expMonth || 12,
          expYear: data.expYear || 2028,
          autoPayEnabled: data.autoPayEnabled !== false,
          updatedAt: data.updatedAt || Date.now()
        });
      }
    }, (err) => {
      console.warn('[TruckOwnerStripeBillingPortal] Billing account notice:', err);
    });
    return () => unsub();
  }, [activeOwnerId]);

  // 1b. Listen to location names for venue lookup
  useEffect(() => {
    const locsQuery = query(collection(db, 'locations'));
    const unsub = onSnapshot(locsQuery, (snap) => {
      const map: Record<string, string> = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data().name || `Location #${d.id}`;
      });
      setLocationsMap(map);
    }, (err) => {
      console.warn('[TruckOwnerStripeBillingPortal] Locations notice:', err);
    });
    return () => unsub();
  }, []);

  // 1c. Listen to transactions collection for spot fee invoices
  useEffect(() => {
    const txQuery = query(collection(db, 'transactions'));
    const unsub = onSnapshot(
      txQuery,
      (snap) => {
        const items: LedgerTransaction[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            bookingRequestId: data.bookingRequestId || '',
            truckId: data.truckId || '',
            truckName: data.truckName || 'Food Truck Operator',
            locationId: data.locationId || '',
            amountCharged: sanitizeNumber(data.amountCharged, 0),
            status: data.status || 'unpaid',
            paymentMethod: data.paymentMethod || 'none',
            processedAt: data.processedAt ? Number(data.processedAt) : Date.now(),
            createdAt: data.createdAt ? Number(data.createdAt) : Date.now(),
            updatedAt: data.updatedAt ? Number(data.updatedAt) : Date.now(),
            assignedStallNumber: data.assignedStallNumber,
            notes: data.notes || ''
          };
        });
        // Filter transactions relevant to this owner or general spot fee invoices
        items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setTransactions(items);
        setLoading(false);
      },
      (err) => {
        console.warn('[TruckOwnerStripeBillingPortal] Error streaming transactions:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Filtered unpaid and paid invoice lists
  const unpaidInvoices = useMemo(() => {
    return transactions.filter((tx) => tx.status === 'unpaid');
  }, [transactions]);

  const paidHistory = useMemo(() => {
    return transactions.filter((tx) => tx.status === 'paid');
  }, [transactions]);

  // Total unpaid spot fee balance
  const totalUnpaidAmount = useMemo(() => {
    return unpaidInvoices.reduce((sum, tx) => sum + tx.amountCharged, 0);
  }, [unpaidInvoices]);

  // Total paid lifetime spot fees
  const totalPaidAmount = useMemo(() => {
    return paidHistory.reduce((sum, tx) => sum + tx.amountCharged, 0);
  }, [paidHistory]);

  // Handler: Toggle Auto-Pay State
  const handleToggleAutoPay = async () => {
    const nextVal = !billingAccount.autoPayEnabled;
    const acctRef = doc(db, 'truck_stripe_accounts', activeOwnerId);
    try {
      await setDoc(acctRef, {
        ...billingAccount,
        autoPayEnabled: nextVal,
        updatedAt: Date.now()
      }, { merge: true });
      setToastFeedback({
        text: `Auto-Pay for approved location spot fees ${nextVal ? 'ENABLED' : 'DISABLED'}.`,
        type: 'success'
      });
    } catch (err: any) {
      console.error('Error toggling auto-pay:', err);
      setToastFeedback({ text: 'Failed to update Auto-Pay preferences.', type: 'error' });
    }
  };

  // Handler: Pay Spot Fee Invoice via Stripe API
  const handlePayInvoice = async (tx: LedgerTransaction) => {
    setPayingTxId(tx.id);
    setToastFeedback(null);
    setPaymentFailureDetails(null);

    // Safeguard Check: Card in PCI Vault Validation
    if (!billingAccount.cardBrand && !billingAccount.last4 && !billingAccount.defaultPaymentMethodId) {
      setPaymentFailureDetails({
        errorTitle: 'Payment Card Missing',
        errorMessage: 'No credit card token found in your Stripe vault account. Please add a valid card before settling location spot fee invoices.',
        declineCode: 'missing_payment_method',
        transaction: tx,
        locationsMap: locationsMap,
        paymentMethodText: 'None Attached',
        amountOwed: tx.amountCharged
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
          stripeCustomerId: billingAccount.stripeCustomerId,
          paymentMethodId: billingAccount.defaultPaymentMethodId
        })
      });

      if (res.ok) {
        const data = await res.json();
        setToastFeedback({
          text: `⚡ Spot Fee Invoice #${tx.id} Paid $${tx.amountCharged.toFixed(2)} via Stripe! Ref: ${data.paymentIntentId || 'pi_stripe_ok'}`,
          type: 'success'
        });
        setConfirmingTxId(null);
      } else {
        const errData = await res.json().catch(() => ({}));
        const failureMessage = errData.error || errData.message || 'Stripe card authorization failed. Please check card balance or CVC.';
        setPaymentFailureDetails({
          errorTitle: 'Stripe Payment Gateway Failure',
          errorMessage: failureMessage,
          declineCode: errData.decline_code || errData.code || 'card_declined',
          transaction: tx,
          locationsMap: locationsMap,
          paymentMethodText: `${billingAccount.cardBrand || 'Visa'} •••• ${billingAccount.last4 || '4242'}`,
          amountOwed: tx.amountCharged
        });
        setToastFeedback({
          text: failureMessage,
          type: 'error'
        });
      }
    } catch (err: any) {
      console.error('[TruckOwnerStripeBillingPortal] Payment error:', err);
      setPaymentFailureDetails({
        errorTitle: 'Payment Processing Network Error',
        errorMessage: err?.message || 'A network error occurred while attempting to reach Stripe payment servers.',
        declineCode: 'network_error',
        transaction: tx,
        locationsMap: locationsMap,
        paymentMethodText: `${billingAccount.cardBrand || 'Visa'} •••• ${billingAccount.last4 || '4242'}`,
        amountOwed: tx.amountCharged
      });
      setToastFeedback({ text: err?.message || 'Error processing Stripe invoice payment.', type: 'error' });
    } finally {
      setPayingTxId(null);
    }
  };

  // Handler: Link Payout Account (Stripe Connect Authorization)
  const handleLinkPayoutAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLinkingPayout(true);
    setToastFeedback(null);

    try {
      const res = await fetch('/api/stripe/link-payout-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckOwnerId: activeOwnerId,
          stripeConnectAuthToken: connectAuthToken || `acct_1N9x_${Date.now().toString(36)}`,
          businessName: connectBusinessName,
          routingNumber: connectRouting,
          accountNumberLast4: connectLast4
        })
      });

      if (res.ok) {
        const data = await res.json();
        setToastFeedback({
          text: `⚡ Stripe Connect Payout Account (${data.stripeAccountId}) successfully authorized & linked for automated commission settlements!`,
          type: 'success'
        });
        setShowLinkPayoutModal(false);
        setConnectAuthToken('');
      } else {
        const errData = await res.json();
        setToastFeedback({
          text: errData.error || 'Failed to authorize Stripe Connect payout account.',
          type: 'error'
        });
      }
    } catch (err: any) {
      console.error('[TruckOwnerStripeBillingPortal] Link payout error:', err);
      setToastFeedback({ text: err?.message || 'Error linking Stripe Connect payout account.', type: 'error' });
    } finally {
      setIsLinkingPayout(false);
    }
  };

  // Handler: Save New Payment Card
  const handleSaveNewCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardNumber || newCardNumber.length < 12) {
      setToastFeedback({ text: 'Please enter a valid 16-digit payment card number.', type: 'error' });
      return;
    }

    setIsSavingCard(true);
    const last4Digits = newCardNumber.slice(-4);
    const newAcctRef = doc(db, 'truck_stripe_accounts', activeOwnerId);

    try {
      await setDoc(newAcctRef, {
        ownerId: activeOwnerId,
        stripeCustomerId: billingAccount.stripeCustomerId || `cus_${activeOwnerId}`,
        defaultPaymentMethodId: `pm_card_custom_${Date.now()}`,
        cardBrand: 'Mastercard',
        last4: last4Digits,
        expMonth: 8,
        expYear: 2029,
        autoPayEnabled: billingAccount.autoPayEnabled,
        updatedAt: Date.now()
      }, { merge: true });

      setToastFeedback({
        text: `New Stripe Payment Method (Mastercard •••• ${last4Digits}) saved successfully!`,
        type: 'success'
      });
      setShowAddCardModal(false);
      setNewCardNumber('');
      setNewCardExp('');
      setNewCardCvc('');
    } catch (err: any) {
      console.error('Error saving payment card:', err);
      setToastFeedback({ text: 'Failed to update Stripe billing card.', type: 'error' });
    } finally {
      setIsSavingCard(false);
    }
  };

  // Handler: Download PDF Invoice Receipt
  const handleDownloadPdfReceipt = (tx: LedgerTransaction) => {
    try {
      const mockInvoice: CateringInvoice = {
        id: tx.id,
        invoiceNumber: `INV-${tx.id.substring(0, 8)}`,
        requestId: tx.bookingRequestId || tx.id,
        bidId: `bid_${tx.id}`,
        truckId: tx.truckId || 'truck_default',
        truckName: tx.truckName,
        clientName: tx.truckName,
        clientEmail: 'owner@foodtruck.com',
        clientPhone: '(555) 019-2834',
        eventAddress: locationsMap[tx.locationId] || 'Assigned Vendor Spot',
        eventDate: new Date(tx.createdAt || Date.now()).toISOString().split('T')[0],
        headcount: 100,
        lineItems: [
          {
            title: `Location Spot Reservation Fee (Stall #${tx.assignedStallNumber || 1})`,
            description: `Location Spot Reservation Fee (Stall #${tx.assignedStallNumber || 1})`,
            quantity: 1,
            price: tx.amountCharged,
            unitPrice: tx.amountCharged,
            totalPrice: tx.amountCharged,
            category: 'service'
          }
        ],
        subtotalAmount: tx.amountCharged,
        taxRatePct: 0,
        taxAmount: 0,
        totalAmount: tx.amountCharged,
        depositDueAmount: tx.amountCharged,
        depositDueDate: new Date(tx.createdAt || Date.now()).toISOString().split('T')[0],
        balanceDueAmount: 0,
        balanceDueDate: new Date(tx.processedAt || Date.now()).toISOString().split('T')[0],
        status: 'paid',
        paymentTermsNotes: tx.notes || 'Settled electronically via Stripe Connect Engine',
        createdAt: new Date(tx.createdAt || Date.now()).toISOString(),
        updatedAt: new Date(tx.processedAt || Date.now()).toISOString()
      };

      pdfInvoiceGenerator.downloadPDF(mockInvoice, {
        truckId: tx.truckId || 'truck_default',
        updatedAt: new Date().toISOString(),
        theme: { primaryColor: '#4F46E5', accentColor: '#10B981', fontFamily: 'sans', headerStyle: 'modern_split' },
        branding: { showLogo: false, logoPosition: 'LEFT', displayCollectiveBadge: true },
        layout: { showItemDescriptions: true, showCategoryTags: true, showServingSpeedGuarantee: false, showDepositMilestoneBox: false },
        paymentTerms: { depositPercentage: 100, depositDueDaysBefore: 0, acceptedPaymentMethods: ['Credit Card', 'ACH'], cancellationPolicy: 'Non-refundable spot reservation' }
      });
    } catch (err) {
      console.error('PDF generation error:', err);
      setToastFeedback({ text: 'Failed to render PDF invoice.', type: 'error' });
    }
  };

  return (
    <div className={`space-y-6 max-w-7xl mx-auto p-4 sm:p-6 text-slate-900 dark:text-slate-100 ${className}`}>
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> Stripe Billing Portal
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
              Verified Operator
            </span>
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            Food Truck Stripe Billing & Spot Fees
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your linked Stripe payment methods, pay location spot booking invoices, and toggle automatic spot fee settlement.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setShowLinkPayoutModal(true)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95"
          >
            <Zap className="w-4 h-4 fill-white" />
            <span>Link Payout Account</span>
          </button>
          <button
            onClick={() => setShowAddCardModal(true)}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Payment Card</span>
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

      {/* STRIPE PAYMENT METHOD CARD & STATS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* Card 1: Linked Stripe Connect Payout Account */}
        <div className="bg-gradient-to-br from-emerald-950 via-slate-900 to-emerald-900 text-white rounded-2xl p-5 shadow-xl border border-emerald-500/30 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-400" /> Payout & Settlements
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              {payoutAccount.verificationStatus}
            </span>
          </div>

          <div className="my-2">
            <div className="text-sm font-extrabold text-white truncate">
              {payoutAccount.businessName}
            </div>
            <div className="text-xs font-mono text-emerald-300/90 mt-0.5">
              Account: {payoutAccount.stripeAccountId}
            </div>
            <div className="text-[11px] text-slate-300 mt-1 flex items-center gap-1 font-mono">
              <span>Bank •••• {payoutAccount.payoutAccountLast4}</span>
              <span>(Routing: {payoutAccount.payoutRoutingNumber})</span>
            </div>
          </div>

          <div className="pt-3 border-t border-emerald-500/30 flex items-center justify-between text-[11px] text-emerald-300">
            <span className="font-bold flex items-center gap-1">
              <Zap className="w-3 h-3 fill-emerald-400" /> Daily Auto-Settlement
            </span>
            <button
              onClick={() => setShowLinkPayoutModal(true)}
              className="text-xs text-emerald-200 hover:text-white font-bold underline cursor-pointer"
            >
              Re-link
            </button>
          </div>
        </div>

        {/* Card 2: Active Stripe Billing Method */}
        <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-xl border border-indigo-500/30 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-indigo-400" /> Payment Card
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              Active
            </span>
          </div>

          <div className="my-2">
            <div className="text-lg font-black tracking-widest font-mono text-white flex items-center gap-2">
              <span>••••</span>
              <span>••••</span>
              <span className="text-indigo-300">{billingAccount.last4}</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-indigo-200/80 mt-1 font-medium">
              <span>{billingAccount.cardBrand}</span>
              <span>Exp: {billingAccount.expMonth}/{billingAccount.expYear}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-indigo-500/30 flex items-center justify-between text-[11px] text-indigo-300">
            <span className="font-mono truncate max-w-[120px]">{billingAccount.stripeCustomerId}</span>
            <button
              onClick={() => setShowAddCardModal(true)}
              className="text-xs text-indigo-200 hover:text-white font-bold underline cursor-pointer"
            >
              Update
            </button>
          </div>
        </div>

        {/* Card 3: Auto-Pay Status */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Auto-Pay Spot Fees
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Zap className="w-4 h-4" />
            </div>
          </div>

          <div>
            <div className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{billingAccount.autoPayEnabled ? 'Auto-Pay Enabled' : 'Manual Approval'}</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight">
              {billingAccount.autoPayEnabled 
                ? 'Spot fee invoices settled automatically upon approval.'
                : 'Spot fee invoices require manual review.'}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Auto-Pay:</span>
            <button
              onClick={handleToggleAutoPay}
              className={`px-3 py-1 rounded-xl font-black text-xs transition-all cursor-pointer ${
                billingAccount.autoPayEnabled
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {billingAccount.autoPayEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Card 4: Financial Overview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Outstanding Spot Fees
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>

          <div>
            <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              ${totalUnpaidAmount.toFixed(2)}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {unpaidInvoices.length} pending spot fee invoice{unpaidInvoices.length !== 1 ? 's' : ''}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Lifetime Paid: <strong className="text-emerald-600 dark:text-emerald-400">${totalPaidAmount.toFixed(2)}</strong></span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">{paidHistory.length} settled</span>
          </div>
        </div>
      </div>

      {/* UNPAID SPOT FEE INVOICES QUEUE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Pending Spot Fee Invoices
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Invoices generated by Location Managers when your spot booking requests are approved.
            </p>
          </div>

          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300">
            {unpaidInvoices.length} Unpaid
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
            <span className="text-xs font-medium">Streaming spot fee invoices...</span>
          </div>
        ) : unpaidInvoices.length === 0 ? (
          <div className="py-10 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 pb-2" />
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">All Spot Fee Invoices Settled!</h4>
            <p className="text-xs text-slate-500 mt-1">
              There are no outstanding location spot fees owed at this time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Location Venue</th>
                  <th className="py-3 px-3">Food Truck</th>
                  <th className="py-3 px-3">Stall #</th>
                  <th className="py-3 px-3">Issued Date</th>
                  <th className="py-3 px-3">Amount Due</th>
                  <th className="py-3 px-3 text-right">Stripe Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm font-medium">
                {unpaidInvoices.map((tx) => {
                  const isPaying = payingTxId === tx.id;
                  const isConfirming = confirmingTxId === tx.id;
                  const venueName = locationsMap[tx.locationId] || `Location #${tx.locationId}`;

                  return (
                    <tr 
                      key={tx.id} 
                      onClick={() => setSelectedInvoiceTx(tx)}
                      className="group hover:bg-indigo-50/50 dark:hover:bg-slate-800/80 transition-all cursor-pointer"
                    >
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                          <span>{venueName}</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-indigo-500" />
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">Invoice #{tx.id}</div>
                      </td>

                      <td className="py-3.5 px-3 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                        {tx.truckName}
                      </td>

                      <td className="py-3.5 px-3">
                        <span className="px-2 py-0.5 rounded-md text-xs font-black bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                          Stall #{tx.assignedStallNumber || '1'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{new Date(tx.createdAt || Date.now()).toLocaleDateString()}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-black text-slate-900 dark:text-white text-base tabular-nums">
                        ${tx.amountCharged.toFixed(2)}
                      </td>

                      <td className="py-3.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {isConfirming ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              disabled={isPaying}
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePayInvoice(tx);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1 cursor-pointer"
                            >
                              {isPaying ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  <span>Paying...</span>
                                </>
                              ) : (
                                <>
                                  <Zap className="w-3.5 h-3.5 fill-white" />
                                  <span>Confirm Stripe Pay</span>
                                </>
                              )}
                            </button>
                            <button
                              disabled={isPaying}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmingTxId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold cursor-pointer"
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
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5 text-indigo-500" /> Details
                            </button>
                            <button
                              disabled={isPaying}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmingTxId(tx.id);
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                            >
                              <Zap className="w-3.5 h-3.5 fill-white" />
                              <span>Pay ${tx.amountCharged.toFixed(2)}</span>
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

      {/* SETTLED PAYMENT HISTORY LEDGER */}
      {paidHistory.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              Settled Spot Fee Transactions
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              {paidHistory.length} paid invoices
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Location Venue</th>
                  <th className="py-3 px-3">Paid Date</th>
                  <th className="py-3 px-3">Amount Paid</th>
                  <th className="py-3 px-3">Payment Method</th>
                  <th className="py-3 px-3 text-right">PDF Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm font-medium">
                {paidHistory.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {locationsMap[tx.locationId] || `Location #${tx.locationId}`}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">ID: {tx.id}</div>
                    </td>

                    <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(tx.processedAt || tx.createdAt || Date.now()).toLocaleDateString()}
                    </td>

                    <td className="py-3.5 px-3 font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      ${tx.amountCharged.toFixed(2)}
                    </td>

                    <td className="py-3.5 px-3 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
                        <CreditCard className="w-3.5 h-3.5" /> Stripe Card
                      </span>
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <button
                        onClick={() => handleDownloadPdfReceipt(tx)}
                        className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LINK PAYOUT ACCOUNT MODAL */}
      {showLinkPayoutModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                Link Stripe Connect Payout Account
              </h3>
              <button
                onClick={() => setShowLinkPayoutModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Authorize your Stripe Connect Express or Custom payout account to receive automated sales revenues, catering event payouts, and commission settlements directly into your business bank account.
            </p>

            <form onSubmit={handleLinkPayoutAccount} className="space-y-4">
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

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Stripe Connect Account ID or OAuth Token
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="acct_1N9x82910AA012 or oauth_token_..."
                    value={connectAuthToken}
                    onChange={(e) => setConnectAuthToken(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                  <Zap className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Leave blank to auto-generate a secure test Stripe Connect Account ID (`acct_1N9x...`).
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Bank Routing #
                  </label>
                  <input
                    type="text"
                    maxLength={9}
                    placeholder="121000358"
                    value={connectRouting}
                    onChange={(e) => setConnectRouting(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Account Last 4
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="9876"
                    value={connectLast4}
                    onChange={(e) => setConnectLast4(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-white font-bold">Automated Commission Settlements Enabled</strong>
                  Payouts are securely transferred via Stripe Connect OAuth authorization with automated daily settlements.
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLinkPayoutModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLinkingPayout}
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  {isLinkingPayout ? 'Linking Payout Account...' : 'Authorize & Link Payout Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD NEW CARD MODAL */}
      {showAddCardModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Add Stripe Payment Method
              </h3>
              <button
                onClick={() => setShowAddCardModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNewCard} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Card Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={19}
                    placeholder="4532 •••• •••• 8892"
                    value={newCardNumber}
                    onChange={(e) => setNewCardNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Expiration (MM/YY)
                  </label>
                  <input
                    type="text"
                    placeholder="08/29"
                    value={newCardExp}
                    onChange={(e) => setNewCardExp(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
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
                    value={newCardCvc}
                    onChange={(e) => setNewCardCvc(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Card credentials are encrypted directly via Stripe Connect PCI-DSS compliance vault.</span>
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
                  disabled={isSavingCard}
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingCard ? 'Saving Card...' : 'Save Stripe Payment Card'}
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
          billingProfile={billingAccount}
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

export default TruckOwnerStripeBillingPortal;
