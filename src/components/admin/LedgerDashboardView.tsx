import React, { useState, useEffect, useMemo, useRef } from 'react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { 
  markTransactionPaid, 
  processStripeConnectPayout,
  streamLocationPayouts,
  updateLedgerTransaction,
  archiveLedgerTransaction,
  deleteLedgerTransaction,
  sanitizeNumber, 
  type LedgerTransaction, 
  type LocationBalance, 
  type TransactionStatus, 
  type PaymentMethod,
  type StripePayoutRecord
} from '../../services/ledgerService';
import type { Location } from '../../types';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { SleekDatePicker } from '../common/SleekDatePicker';
import { 
  DollarSign, 
  CreditCard, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Search, 
  Filter, 
  ArrowLeft, 
  Building2, 
  Truck, 
  Receipt, 
  Calendar, 
  Banknote,
  Sparkles,
  TrendingUp,
  RefreshCw,
  Zap,
  ArrowUpRight,
  ShieldCheck,
  Send,
  ExternalLink,
  Edit2,
  Trash2,
  Archive,
  X,
  Save
} from 'lucide-react';

export interface LedgerDashboardViewProps {
  selectedLocationId?: string;
  locationId?: string;
  onBack?: () => void;
  className?: string;
}

/**
 * Format currency with tabular numerals
 */
function formatCurrency(amount: number): string {
  const num = sanitizeNumber(amount, 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
}

/**
 * Format timestamp cleanly
 */
function formatDate(timestamp: number): string {
  if (!timestamp) return '—';
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export const LedgerDashboardView: React.FC<LedgerDashboardViewProps> = ({
  selectedLocationId: propLocationId,
  locationId,
  onBack,
  className = ''
}) => {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL RULE)
  // =========================================================================
  const activeScopedLocId = locationId || propLocationId;
  const [selectedLocationId, setSelectedLocationId] = useState<string>(activeScopedLocId || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid' | 'processing' | 'voided'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Edit / Modify Transaction Modal State
  const [editingTx, setEditingTx] = useState<LedgerTransaction | null>(null);
  const [editAmount, setEditAmount] = useState<string>('');
  const [editStatus, setEditStatus] = useState<TransactionStatus>('unpaid');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('none');
  const [editBillingCycle, setEditBillingCycle] = useState<string>('daily');
  const [editStall, setEditStall] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  // Archive / Void / Delete Modal State
  const [archivingTx, setArchivingTx] = useState<LedgerTransaction | null>(null);
  const [archiveReason, setArchiveReason] = useState<string>('Audited by Manager');
  const [isProcessingArchive, setIsProcessingArchive] = useState<boolean>(false);

  // Sync prop changes
  useEffect(() => {
    if (activeScopedLocId) {
      setSelectedLocationId(activeScopedLocId);
    }
  }, [activeScopedLocId]);

  // Real-time snapshot state tracking
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [locationBalances, setLocationBalances] = useState<LocationBalance[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // User action state tracking
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [updatingTxId, setUpdatingTxId] = useState<string | null>(null);
  const [confirmingCashTxId, setConfirmingCashTxId] = useState<string | null>(null);

  // Date Range Filter State using react-datepicker
  const [dpStartDate, setDpStartDate] = useState<Date | null>(null);
  const [dpEndDate, setDpEndDate] = useState<Date | null>(null);
  const [activePresetLabel, setActivePresetLabel] = useState<string>('All Time');

  const handleApplyPreset = (preset: 'all' | 'this_week' | 'last_week' | 'this_month' | 'last_month') => {
    const now = new Date();
    if (preset === 'all') {
      setDpStartDate(null);
      setDpEndDate(null);
      setActivePresetLabel('All Time');
    } else if (preset === 'this_week') {
      const day = now.getDay();
      const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1);
      const start = new Date(now.getFullYear(), now.getMonth(), diffToMon, 0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      setDpStartDate(start);
      setDpEndDate(end);
      setActivePresetLabel('This Week');
    } else if (preset === 'last_week') {
      const day = now.getDay();
      const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1);
      const start = new Date(now.getFullYear(), now.getMonth(), diffToMon - 7, 0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      setDpStartDate(start);
      setDpEndDate(end);
      setActivePresetLabel('Last Week');
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      setDpStartDate(start);
      setDpEndDate(end);
      setActivePresetLabel('This Month');
    } else if (preset === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      setDpStartDate(start);
      setDpEndDate(end);
      setActivePresetLabel('Last Month');
    }
  };

  // Stripe Connect Payout Processing State
  const [showPayoutPanel, setShowPayoutPanel] = useState<boolean>(false);
  const [payoutInputAmount, setPayoutInputAmount] = useState<string>('');
  const [stripeAccountId, setStripeAccountId] = useState<string>('acct_1N9x8201A_FOODTRUCK');
  const [payoutSpeed, setPayoutSpeed] = useState<'standard' | 'instant'>('standard');
  const [isProcessingPayout, setIsProcessingPayout] = useState<boolean>(false);
  const [confirmingPayout, setConfirmingPayout] = useState<boolean>(false);
  const [payoutFeedback, setPayoutFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [payoutHistory, setPayoutHistory] = useState<StripePayoutRecord[]>([]);

  // Passive Stream for Location Payouts
  useEffect(() => {
    if (!selectedLocationId || selectedLocationId === 'all') {
      setPayoutHistory([]);
      return;
    }
    const unsub = streamLocationPayouts(selectedLocationId, (payouts) => {
      setPayoutHistory(payouts);
    });
    return () => unsub();
  }, [selectedLocationId]);

  // 1a. Listen to locations collection
  useEffect(() => {
    const locsQuery = query(collection(db, 'locations'));
    const unsub = onSnapshot(
      locsQuery, 
      (snap) => {
        const items: Location[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as Location));
        setLocations(items);
      },
      (err) => console.warn('[LedgerDashboardView] Locations snapshot error:', err)
    );
    return () => unsub();
  }, []);

  // 1b. Listen to location_balances collection
  useEffect(() => {
    const balQuery = query(collection(db, 'location_balances'));
    const unsub = onSnapshot(
      balQuery,
      (snap) => {
        const items: LocationBalance[] = snap.docs.map(d => {
          const data = d.data();
          return {
            locationId: d.id,
            managerId: data.managerId || '',
            totalRevenueEarned: sanitizeNumber(data.totalRevenueEarned, 0),
            availableBalance: sanitizeNumber(data.availableBalance, 0),
            lastPayoutDate: data.lastPayoutDate ? Number(data.lastPayoutDate) : null,
            updatedAt: data.updatedAt ? Number(data.updatedAt) : Date.now()
          };
        });
        setLocationBalances(items);
      },
      (err) => console.warn('[LedgerDashboardView] Location balances snapshot error:', err)
    );
    return () => unsub();
  }, []);

  // 1c. Listen to transactions collection
  useEffect(() => {
    const txRef = collection(db, 'transactions');
    const unsub = onSnapshot(
      txRef,
      (snap) => {
        const items: LedgerTransaction[] = snap.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            bookingRequestId: data.bookingRequestId || '',
            truckId: data.truckId || '',
            truckName: data.truckName || 'Food Truck Operator',
            locationId: data.locationId || '',
            amountCharged: sanitizeNumber(data.amountCharged, 0),
            status: (data.status as TransactionStatus) || 'unpaid',
            paymentMethod: (data.paymentMethod as PaymentMethod) || 'none',
            processedAt: data.processedAt ? Number(data.processedAt) : Date.now(),
            createdAt: data.createdAt ? Number(data.createdAt) : Date.now(),
            updatedAt: data.updatedAt ? Number(data.updatedAt) : Date.now()
          };
        });
        // Sort newest first
        items.sort((a, b) => b.processedAt - a.processedAt);
        setTransactions(items);
        setLoading(false);
      },
      (err) => {
        console.warn('[LedgerDashboardView] Transactions snapshot error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Location map lookup
  const locationMap = useMemo(() => {
    const map = new Map<string, string>();
    locations.forEach(l => map.set(l.id, l.name));
    return map;
  }, [locations]);

  // Compute timestamp bounds based on dpStartDate and dpEndDate (react-datepicker)
  const dateRangeBounds = useMemo(() => {
    let startMs: number | null = null;
    let endMs: number | null = null;

    if (dpStartDate) {
      const s = new Date(dpStartDate);
      s.setHours(0, 0, 0, 0);
      startMs = s.getTime();
    }
    if (dpEndDate) {
      const e = new Date(dpEndDate);
      e.setHours(23, 59, 59, 999);
      endMs = e.getTime();
    }

    return { startMs, endMs };
  }, [dpStartDate, dpEndDate]);

  // Aggregate balance calculations across locations segmented by date range
  const aggregateStats = useMemo(() => {
    let grossRevenue = 0;
    let availableBal = 0;
    const targetLocId = selectedLocationId;

    // Filter transactions by location AND date range bounds
    const segmentedTxs = transactions.filter(tx => {
      if (targetLocId && targetLocId !== 'all' && tx.locationId !== targetLocId) return false;
      const txTime = tx.processedAt || tx.createdAt || Date.now();
      if (dateRangeBounds.startMs !== null && txTime < dateRangeBounds.startMs) return false;
      if (dateRangeBounds.endMs !== null && txTime > dateRangeBounds.endMs) return false;
      return true;
    });

    segmentedTxs.forEach(tx => {
      grossRevenue += tx.amountCharged;
      if (tx.status === 'paid') {
        availableBal += tx.amountCharged;
      }
    });

    const pendingInvoicesCount = segmentedTxs.filter(t => t.status === 'unpaid').length;

    // If no date range bounds apply, fallback to location_balances if transaction list is empty
    if (!dpStartDate && !dpEndDate && segmentedTxs.length === 0 && locationBalances.length > 0) {
      if (targetLocId && targetLocId !== 'all') {
        const matchBal = locationBalances.find(b => b.locationId === targetLocId);
        if (matchBal) {
          grossRevenue = sanitizeNumber(matchBal.totalRevenueEarned, 0);
          availableBal = sanitizeNumber(matchBal.availableBalance, 0);
        }
      } else {
        locationBalances.forEach(bal => {
          grossRevenue += sanitizeNumber(bal.totalRevenueEarned, 0);
          availableBal += sanitizeNumber(bal.availableBalance, 0);
        });
      }
    }

    return {
      grossRevenue,
      availableBalance: availableBal,
      pendingInvoicesCount
    };
  }, [locationBalances, transactions, selectedLocationId, dateRangeBounds, dpStartDate, dpEndDate]);

  // Filtered transactions list
  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      if (selectedLocationId !== 'all' && tx.locationId !== selectedLocationId) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;

      const txTime = tx.processedAt || tx.createdAt || Date.now();
      if (dateRangeBounds.startMs !== null && txTime < dateRangeBounds.startMs) return false;
      if (dateRangeBounds.endMs !== null && txTime > dateRangeBounds.endMs) return false;

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const locName = (locationMap.get(tx.locationId) || '').toLowerCase();
        const truckName = tx.truckName.toLowerCase();
        const id = tx.id.toLowerCase();
        return truckName.includes(q) || locName.includes(q) || id.includes(q);
      }
      return true;
    });
  }, [transactions, selectedLocationId, statusFilter, dateRangeBounds, searchQuery, locationMap]);

  // Handle Manual Cash Payment logging
  const handleLogCashPayment = async (txId: string) => {
    setUpdatingTxId(txId);
    try {
      await markTransactionPaid(txId, 'manual_cash');
      setActionSuccessMessage('💵 Cash payment logged and transaction marked as Paid!');
      setConfirmingCashTxId(null);
      setTimeout(() => setActionSuccessMessage(null), 3500);
    } catch (err) {
      console.error('[LedgerDashboardView] Cash payment logging error:', err);
    } finally {
      setUpdatingTxId(null);
    }
  };

  // Handle Edit Payment Modal
  const handleOpenEditModal = (tx: LedgerTransaction) => {
    setEditingTx(tx);
    setEditAmount(tx.amountCharged.toString());
    setEditStatus(tx.status);
    setEditPaymentMethod(tx.paymentMethod);
    setEditBillingCycle(tx.billingCycle || 'daily');
    setEditStall(tx.assignedStallNumber ? tx.assignedStallNumber.toString() : '');
    setEditNotes(tx.notes || '');
  };

  const handleSaveTxEdits = async () => {
    if (!editingTx) return;
    setIsSavingEdit(true);
    try {
      await updateLedgerTransaction(editingTx.id, {
        amountCharged: parseFloat(editAmount) || 0,
        status: editStatus,
        paymentMethod: editPaymentMethod,
        billingCycle: editBillingCycle as any,
        assignedStallNumber: editStall,
        notes: editNotes
      });
      setActionSuccessMessage(`Successfully updated payment transaction #${editingTx.id}`);
      setEditingTx(null);
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('[LedgerDashboardView] Save transaction edit error:', err);
      setPayoutFeedback({ text: `Failed to update transaction: ${err?.message || 'Update failed'}`, type: 'error' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Handle Archive / Void / Delete Payment
  const handleConfirmArchive = async () => {
    if (!archivingTx) return;
    setIsProcessingArchive(true);
    try {
      await archiveLedgerTransaction(archivingTx.id, archivingTx.locationId, archiveReason);
      setActionSuccessMessage(`Successfully archived payment #${archivingTx.id} (voided & balance updated)`);
      setArchivingTx(null);
      setTimeout(() => setActionSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('[LedgerDashboardView] Archive transaction error:', err);
      setPayoutFeedback({ text: `Failed to archive payment: ${err?.message || 'Archive failed'}`, type: 'error' });
    } finally {
      setIsProcessingArchive(false);
    }
  };

  // Handle Stripe Connect Payout Execution
  const handleExecuteStripePayout = async () => {
    const targetLocId = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || '');
    const amountVal = payoutInputAmount ? sanitizeNumber(payoutInputAmount, 0) : aggregateStats.availableBalance;

    if (!targetLocId) {
      setPayoutFeedback({ text: 'Please select a specific location spot to process payout transfers.', type: 'error' });
      return;
    }

    if (amountVal <= 0) {
      setPayoutFeedback({ text: 'Please enter a valid payout amount greater than $0.00.', type: 'error' });
      return;
    }

    if (amountVal > aggregateStats.availableBalance) {
      setPayoutFeedback({
        text: `Requested transfer ($${amountVal.toFixed(2)}) exceeds current available balance ($${aggregateStats.availableBalance.toFixed(2)}).`,
        type: 'error'
      });
      return;
    }

    setIsProcessingPayout(true);
    setPayoutFeedback(null);

    try {
      const res = await processStripeConnectPayout({
        locationId: targetLocId,
        amount: amountVal,
        stripeConnectAccountId: stripeAccountId,
        payoutSpeed,
        managerId: 'location_manager'
      });

      if (res.success) {
        setPayoutFeedback({
          text: `⚡ Stripe Connect Transfer of $${res.amountTransferred?.toFixed(2)} successfully executed! Transfer Ref: ${res.stripeTransferId}`,
          type: 'success'
        });
        setConfirmingPayout(false);
        setPayoutInputAmount('');
      } else {
        setPayoutFeedback({
          text: res.error || 'Failed to complete Stripe Connect transfer.',
          type: 'error'
        });
      }
    } catch (err: any) {
      console.error('[LedgerDashboardView] Stripe Connect Payout error:', err);
      setPayoutFeedback({ text: err?.message || 'Error processing transfer.', type: 'error' });
    } finally {
      setIsProcessingPayout(false);
    }
  };

  // =========================================================================
  // 2. MAIN COMPONENT RENDER
  // =========================================================================
  return (
    <div className={`space-y-6 max-w-7xl mx-auto p-4 sm:p-6 text-zinc-100 ${className}`}>
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 transition-all cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Accounting & Payments
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5 pt-1">
              <Receipt className="w-7 h-7 text-emerald-400" />
              Automated Booking Ledger & Payout Portal
            </h1>
          </div>
        </div>

        {/* Quick Filter: Location selector */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Building2 className="w-4 h-4 text-zinc-400 shrink-0" />
          {activeScopedLocId ? (
            <span className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-black uppercase tracking-wider rounded-xl px-3.5 py-2">
              Scoped Spot: {locationMap.get(activeScopedLocId) || activeScopedLocId}
            </span>
          ) : (
            <select
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm rounded-xl px-3 py-2 font-medium focus:outline-none focus:border-emerald-500 transition-all cursor-pointer"
            >
              <option value="all">All Locations ({locations.length})</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* ACTION NOTIFICATION BANNER */}
      {actionSuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 flex items-center justify-between shadow-lg animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-semibold text-sm">{actionSuccessMessage}</span>
          </div>
          <button
            onClick={() => setActionSuccessMessage(null)}
            className="text-xs text-emerald-400 hover:text-white font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STRIPE PAYOUT TOAST NOTIFICATION BANNER */}
      {payoutFeedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-sm font-bold shadow-2xl animate-in fade-in slide-in-from-top-3 ${
            payoutFeedback.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200 shadow-emerald-950/50'
              : 'bg-rose-950/95 border-rose-500/60 text-rose-200 shadow-rose-950/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${payoutFeedback.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
              {payoutFeedback.type === 'success' ? (
                <Zap className="w-5 h-5 fill-emerald-400" />
              ) : (
                <AlertCircle className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="block font-black text-sm">
                {payoutFeedback.type === 'success' ? 'Stripe Connect Transfer Confirmed' : 'Payout Transfer Error'}
              </span>
              <span className="text-xs font-medium opacity-90">{payoutFeedback.text}</span>
            </div>
          </div>
          <button
            onClick={() => setPayoutFeedback(null)}
            className="text-xs font-black px-3 py-1.5 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer transition-all shrink-0 ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. ANALYTICS SUMMARY CARDS (THREE HIGH-CONTRAST CARDS)                     */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {/* Card 1: Gross Revenue Earned */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-zinc-700 transition-all">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-all" />
          <div className="flex items-center justify-between pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Gross Revenue Earned
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-black text-white tracking-tight tabular-nums">
            {formatCurrency(aggregateStats.grossRevenue)}
          </div>
          <p className="text-xs text-zinc-400 mt-2 flex items-center gap-1 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            {!dpStartDate && !dpEndDate
              ? 'Total lifetime earnings across all venue locations'
              : `Segment earnings for selected timeframe (${activePresetLabel})`}
          </p>
        </div>

        {/* Card 2: Available Balance & Payout Action */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-zinc-700 transition-all flex flex-col justify-between">
          <div className="absolute top-0 right-0 w-32 h-32 bg-sky-500/5 rounded-full blur-2xl group-hover:bg-sky-500/10 transition-all" />
          <div>
            <div className="flex items-center justify-between pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Available Balance
              </span>
              <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-white tracking-tight tabular-nums">
              {formatCurrency(aggregateStats.availableBalance)}
            </div>
          </div>
          
          <div className="pt-3 mt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-400 font-medium flex items-center gap-1">
              <Banknote className="w-3.5 h-3.5 text-sky-400" />
              Eligible for transfer
            </span>
            <button
              onClick={() => setShowPayoutPanel(!showPayoutPanel)}
              className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
            >
              <Zap className="w-3.5 h-3.5 fill-zinc-950" />
              <span>{showPayoutPanel ? 'Hide Payout Form' : 'Request Payout'}</span>
            </button>
          </div>
        </div>

        {/* Card 3: Pending Driver Invoices */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-zinc-700 transition-all">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition-all" />
          <div className="flex items-center justify-between pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Pending Driver Invoices
            </span>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-black text-white tracking-tight tabular-nums flex items-baseline gap-2">
            <span>{aggregateStats.pendingInvoicesCount}</span>
            <span className="text-sm font-bold text-amber-400">unpaid tickets</span>
          </div>
          <p className="text-xs text-zinc-400 mt-2 flex items-center gap-1 font-medium">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Awaiting Stripe payout or manual cash collection
          </p>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* STRIPE CONNECT PAYOUT PROCESSING MODULE                                   */}
      {/* ========================================================================= */}
      {showPayoutPanel && (
        <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-sky-950/40 border border-sky-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 animate-in fade-in slide-in-from-top-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-sky-500/20 border border-sky-500/40 text-sky-400">
                <Send className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    Stripe Connect API Engine
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Encrypted Transfer
                  </span>
                </div>
                <h3 className="text-lg font-black text-white mt-0.5 flex items-center gap-2">
                  Stripe Connect Available Balance Payout
                </h3>
              </div>
            </div>

            <button
              onClick={() => setShowPayoutPanel(false)}
              className="text-xs font-bold text-zinc-400 hover:text-white px-3 py-1.5 bg-zinc-800/80 rounded-xl cursor-pointer self-start sm:self-auto"
            >
              Dismiss
            </button>
          </div>

          {/* Feedback banner */}
          {payoutFeedback && (
            <div
              className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-bold shadow-md ${
                payoutFeedback.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/90 border-rose-500/50 text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {payoutFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <span>{payoutFeedback.text}</span>
              </div>
              <button
                onClick={() => setPayoutFeedback(null)}
                className="text-xs hover:underline cursor-pointer opacity-80"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Input 1: Destination Account */}
            <div>
              <label className="block text-xs font-extrabold text-zinc-300 uppercase tracking-wider mb-1.5">
                Linked Stripe Connect Account ID
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={stripeAccountId}
                  onChange={(e) => setStripeAccountId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-sky-300 focus:outline-none focus:border-sky-500 transition-all"
                  placeholder="acct_1N9x8201A_FOODTRUCK"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                  Active Connected
                </span>
              </div>
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Destination account on Stripe Connect express/custom account.
              </span>
            </div>

            {/* Input 2: Transfer Amount */}
            <div>
              <label className="block text-xs font-extrabold text-zinc-300 uppercase tracking-wider mb-1.5">
                Payout Amount ($ USD)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 font-bold text-sm">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={aggregateStats.availableBalance}
                  value={payoutInputAmount}
                  onChange={(e) => setPayoutInputAmount(e.target.value)}
                  placeholder={aggregateStats.availableBalance.toFixed(2)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-16 py-2.5 text-sm font-black text-white focus:outline-none focus:border-sky-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setPayoutInputAmount(aggregateStats.availableBalance.toFixed(2))}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-sky-400 hover:text-white bg-sky-950/80 border border-sky-500/40 px-2 py-1 rounded-lg cursor-pointer"
                >
                  MAX
                </button>
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Available: <strong className="text-white">${aggregateStats.availableBalance.toFixed(2)}</strong>
              </span>
            </div>

            {/* Input 3: Transfer Speed Option */}
            <div>
              <label className="block text-xs font-extrabold text-zinc-300 uppercase tracking-wider mb-1.5">
                Payout Speed & Method
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayoutSpeed('standard')}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    payoutSpeed === 'standard'
                      ? 'bg-sky-500/20 border-sky-500 text-white'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span className="block font-extrabold text-xs">Standard ACH</span>
                  <span className="block text-[9px] opacity-80">1-2 Business Days</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutSpeed('instant')}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    payoutSpeed === 'instant'
                      ? 'bg-emerald-500/20 border-emerald-500 text-white'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span className="block font-extrabold text-xs flex items-center gap-1">
                    <Zap className="w-3 h-3 text-emerald-400 fill-emerald-400" /> Instant
                  </span>
                  <span className="block text-[9px] opacity-80">Under 30 Minutes</span>
                </button>
              </div>
            </div>
          </div>

          {/* TWO-STEP CONFIRMATION ACTION BOX */}
          <div className="pt-2 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-zinc-400">
              {confirmingPayout ? (
                <span className="text-amber-300 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  Confirm transfer of ${payoutInputAmount ? Number(payoutInputAmount).toFixed(2) : aggregateStats.availableBalance.toFixed(2)} to account {stripeAccountId}?
                </span>
              ) : (
                <span>Transfers are processed immediately through Stripe Connect payout rails.</span>
              )}
            </div>

            {confirmingPayout ? (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isProcessingPayout}
                  onClick={handleExecuteStripePayout}
                  className="w-full sm:w-auto px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-700 text-zinc-950 font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  {isProcessingPayout ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Transferring via Stripe...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Confirm & Execute Payout</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isProcessingPayout}
                  onClick={() => setConfirmingPayout(false)}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={aggregateStats.availableBalance <= 0}
                onClick={() => setConfirmingPayout(true)}
                className="w-full sm:w-auto px-6 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Zap className="w-4 h-4 fill-zinc-950" />
                <span>Initiate Stripe Connect Payout</span>
              </button>
            )}
          </div>

          {/* RECENT STRIPE PAYOUT HISTORY LIST */}
          {payoutHistory.length > 0 && (
            <div className="pt-3 border-t border-zinc-800/80 space-y-2">
              <span className="text-xs font-extrabold text-zinc-400 uppercase tracking-wider block">
                Recent Stripe Connect Transfers
              </span>
              <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                {payoutHistory.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-zinc-950/80 rounded-2xl border border-zinc-800/80 text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <ArrowUpRight className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-extrabold text-white block">
                          Payout ${p.amount.toFixed(2)} ({p.payoutSpeed})
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500">
                          Ref: {p.stripeTransferId} • {p.stripeConnectAccountId}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 block">
                        {p.status}
                      </span>
                      <span className="text-[10px] text-zinc-500 block mt-0.5">
                        {formatDate(p.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. TRANSACTION LEDGER FILTER BAR & LIST TABLE                              */}
      {/* ========================================================================= */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
        {/* DATE RANGE TIME HORIZON FILTER BAR WITH REACT-DATEPICKER */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 bg-zinc-950/80 border border-zinc-800/80 rounded-xl">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 flex-wrap sm:flex-nowrap">
            <span className="text-xs font-black text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 shrink-0 pr-1">
              <Calendar className="w-4 h-4 text-emerald-400" />
              Date Horizon:
            </span>

            {/* REACT-DATEPICKER RANGE & MONTH CALENDAR */}
            <div className="relative shrink-0">
              <DatePicker
                selectsRange={true}
                startDate={dpStartDate}
                endDate={dpEndDate}
                onChange={(update: [Date | null, Date | null]) => {
                  const [start, end] = update;
                  setDpStartDate(start);
                  setDpEndDate(end);
                  if (start && end) {
                    setActivePresetLabel(`${start.toLocaleDateString()} – ${end.toLocaleDateString()}`);
                  } else if (start) {
                    setActivePresetLabel(`From ${start.toLocaleDateString()}`);
                  } else {
                    setActivePresetLabel('All Time');
                  }
                }}
                isClearable={true}
                placeholderText="📅 Custom Range / Week / Month..."
                className="px-3 py-1.5 rounded-lg bg-zinc-900 text-zinc-200 border border-zinc-700 text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer min-w-[220px]"
                dateFormat="MMM d, yyyy"
                showWeekNumbers
              />
            </div>

            {/* QUICK PRESET BUTTONS */}
            <div className="flex items-center gap-1.5 shrink-0">
              {[
                { id: 'all', label: 'All Time' },
                { id: 'this_week', label: 'This Week' },
                { id: 'last_week', label: 'Last Week' },
                { id: 'this_month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' }
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleApplyPreset(option.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    activePresetLabel === option.label || (!dpStartDate && !dpEndDate && option.id === 'all')
                      ? 'bg-emerald-500 text-zinc-950 shadow-md font-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* ACTIVE DATE SEGMENT BADGE */}
          {(dpStartDate || dpEndDate) && (
            <div className="text-[11px] text-emerald-400 font-semibold bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-lg shrink-0 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Active Segment: {activePresetLabel}
              </span>
            </div>
          )}
        </div>

        {/* FILTER CONTROLS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-zinc-800/80">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search truck operator, location, invoice ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-all"
              />
            </div>
          </div>

          {/* STATUS PILL BUTTONS */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs font-bold text-zinc-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Status:
            </span>
            {(['all', 'unpaid', 'paid', 'processing', 'voided'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-zinc-100 text-zinc-950 shadow-md font-black'
                    : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {st === 'voided' ? 'Archived' : st}
              </button>
            ))}
          </div>
        </div>

        {/* TRANSACTION LEDGER TABLE */}
        {loading ? (
          <div className="py-12 text-center text-zinc-400 flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
            <span className="text-sm font-medium">Loading ledger transactions...</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 bg-zinc-950/50 rounded-xl border border-zinc-800/60 p-6">
            <Receipt className="w-10 h-10 mx-auto text-zinc-600 pb-2" />
            <h3 className="text-base font-bold text-zinc-300">No Ledger Transactions Found</h3>
            <p className="text-xs text-zinc-500 mt-1">
              {searchQuery || statusFilter !== 'all' || selectedLocationId !== 'all'
                ? 'Try adjusting your search query or status filter.'
                : 'Transactions will automatically appear here when booking tickets are approved.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Truck Operator</th>
                  <th className="py-3 px-3">Location Spot</th>
                  <th className="py-3 px-3">Billing Cycle</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Payment Method</th>
                  <th className="py-3 px-3 text-right">Administrative Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-sm font-medium">
                {filteredTransactions.map((tx) => {
                  const isUnpaid = tx.status === 'unpaid';
                  const isPaid = tx.status === 'paid';
                  const isVoided = tx.status === 'voided';
                  const isUpdating = updatingTxId === tx.id;
                  const isConfirming = confirmingCashTxId === tx.id;
                  const locName = locationMap.get(tx.locationId) || 'Location #' + tx.locationId;

                  return (
                    <tr 
                      key={tx.id} 
                      className={`hover:bg-zinc-800/30 transition-colors group ${isVoided ? 'opacity-50 bg-zinc-950/40' : ''}`}
                    >
                      {/* Truck Name */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-emerald-400 shrink-0">
                            <Truck className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                              {tx.truckName}
                            </div>
                            <div className="text-xs text-zinc-500 font-mono">
                              ID: {tx.id}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Location Name */}
                      <td className="py-3.5 px-3 text-zinc-300">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <Building2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span>{locName}</span>
                        </div>
                      </td>

                      {/* Billing Cycle Recurrence */}
                      <td className="py-3.5 px-3 text-zinc-400 text-xs">
                        <div className="flex items-center gap-1.5 font-bold capitalize text-emerald-400 bg-emerald-950/60 border border-emerald-500/20 px-2 py-1 rounded-lg w-fit">
                          <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{tx.billingCycle ? tx.billingCycle.replace('_', ' ') : 'daily shift'}</span>
                        </div>
                      </td>

                      {/* Amount Charged */}
                      <td className="py-3.5 px-3 font-black text-white text-base tabular-nums">
                        {formatCurrency(tx.amountCharged)}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-3">
                        {isPaid && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            Paid
                          </span>
                        )}
                        {isUnpaid && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            <AlertCircle className="w-3 h-3" />
                            Unpaid
                          </span>
                        )}
                        {tx.status === 'processing' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            <Clock className="w-3 h-3" />
                            Processing
                          </span>
                        )}
                        {isVoided && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-zinc-800 text-zinc-400 border border-zinc-700">
                            <Archive className="w-3 h-3" />
                            Archived / Voided
                          </span>
                        )}
                      </td>

                      {/* Payment Method */}
                      <td className="py-3.5 px-3 text-xs text-zinc-300 capitalize">
                        {tx.paymentMethod === 'stripe' && (
                          <span className="flex items-center gap-1 text-sky-400 font-semibold">
                            <CreditCard className="w-3.5 h-3.5" /> Stripe
                          </span>
                        )}
                        {tx.paymentMethod === 'manual_cash' && (
                          <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                            <Banknote className="w-3.5 h-3.5" /> Manual Cash
                          </span>
                        )}
                        {tx.paymentMethod === 'none' && (
                          <span className="text-zinc-500 font-medium">Pending Payment</span>
                        )}
                      </td>

                      {/* Administrative Actions */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isUnpaid && (
                            isConfirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  disabled={isUpdating}
                                  onClick={() => handleLogCashPayment(tx.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-black text-xs transition-all cursor-pointer shadow-md"
                                >
                                  {isUpdating ? 'Logging...' : 'Confirm Cash'}
                                </button>
                                <button
                                  disabled={isUpdating}
                                  onClick={() => setConfirmingCashTxId(null)}
                                  className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white text-xs font-bold transition-all cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                disabled={isUpdating}
                                onClick={() => setConfirmingCashTxId(tx.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                                title="Log Cash Payment"
                              >
                                <span>💵 Cash</span>
                              </button>
                            )
                          )}

                          {/* Edit / Modify Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(tx)}
                            className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 transition-all cursor-pointer"
                            title="Edit Payment / Billing Cycle"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-sky-400" />
                          </button>

                          {/* Archive / Delete Button */}
                          {!isVoided && (
                            <button
                              type="button"
                              onClick={() => setArchivingTx(tx)}
                              className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-950/80 text-zinc-400 hover:text-rose-300 border border-zinc-700 hover:border-rose-500/50 transition-all cursor-pointer"
                              title="Archive / Void Payment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* EDIT / MODIFY PAYMENT TRANSACTION MODAL                                  */}
      {/* ========================================================================= */}
      {editingTx && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 max-w-lg w-full text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-sky-400" />
                <h3 className="text-lg font-black tracking-tight">Edit Payment & Billing Cycle</h3>
              </div>
              <button
                onClick={() => setEditingTx(null)}
                className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between">
                <div>
                  <span className="block font-black text-sm text-white">{editingTx.truckName}</span>
                  <span className="text-zinc-500 font-mono text-[10px]">Tx ID: {editingTx.id}</span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-400 border border-sky-500/30 font-bold uppercase text-[10px]">
                  {editingTx.locationId}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Amount Charged ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-black focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Payment Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="paid">Paid</option>
                    <option value="processing">Processing</option>
                    <option value="voided">Voided / Archived</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Billing Cycle Recurrence</label>
                  <select
                    value={editBillingCycle}
                    onChange={(e) => setEditBillingCycle(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="daily">Daily Shift</option>
                    <option value="weekly">Weekly Recurring</option>
                    <option value="monthly">Monthly Residency</option>
                    <option value="per_event">Per Event / Flat Rate</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Payment Method</label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as any)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="none">Pending (None)</option>
                    <option value="manual_cash">Manual Cash</option>
                    <option value="stripe">Stripe Connect</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="square_pos">Square POS</option>
                    <option value="ach">ACH Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Assigned Stall / Spot #</label>
                <input
                  type="text"
                  placeholder="e.g. Stall 3"
                  value={editStall}
                  onChange={(e) => setEditStall(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Audit Notes / Reason for Modification</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes explaining this transaction edit..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={handleSaveTxEdits}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                {isSavingEdit ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Payment Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ARCHIVE / VOID / DELETE CONFIRMATION MODAL                               */}
      {/* ========================================================================= */}
      {archivingTx && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-zinc-900 border border-rose-500/40 rounded-3xl p-6 max-w-md w-full text-white shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <Archive className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Archive & Void Payment Record</h3>
                <p className="text-xs text-zinc-400">Transaction #{archivingTx.id}</p>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed bg-rose-950/40 p-3 rounded-xl border border-rose-500/20">
              Archiving this transaction will set its status to <strong className="text-rose-400">Voided</strong> and automatically deduct <strong className="text-white">${archivingTx.amountCharged.toFixed(2)}</strong> from the location balance.
            </p>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">Reason for Archiving</label>
              <input
                type="text"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchivingTx(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessingArchive}
                onClick={handleConfirmArchive}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                {isProcessingArchive ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>Confirm Archive & Void</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LedgerDashboardView;
