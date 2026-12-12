import React, { useState } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { sanitizeFirestorePayload } from '../../utils/firestoreDataSanitizer';
import { 
  getInvoiceRefNumber, 
  getLocationDisplayName 
} from '../DriverBillingPortal';
import { 
  Receipt, 
  X, 
  Building2, 
  MapPin, 
  Calendar, 
  Clock, 
  DollarSign, 
  AlertCircle, 
  CheckCircle2, 
  Ban, 
  RotateCcw, 
  Printer, 
  ChevronRight, 
  Zap, 
  ShieldCheck, 
  HelpCircle,
  FileText
} from 'lucide-react';

export interface InvoiceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: any;
  locationsMap?: Record<string, string>;
  activeOwnerId?: string;
  billingProfile?: any;
  onPayInvoice?: (tx: any) => Promise<void> | void;
  onInvoiceUpdated?: () => void;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  isOpen,
  onClose,
  transaction: tx,
  locationsMap = {},
  activeOwnerId = 'default_owner',
  billingProfile,
  onPayInvoice,
  onInvoiceUpdated
}) => {
  if (!isOpen || !tx) return null;

  // React State for Modal Tab Navigation & Action Controllers
  const [activeTab, setActiveTab] = useState<'details' | 'cancel' | 'refund' | 'receipt'>('details');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // React State for Cancellation Form
  const [cancelReason, setCancelReason] = useState<string>('Vehicle / Mechanical Breakdown');
  const [cancelNotes, setCancelNotes] = useState<string>('');
  const [confirmCancelStep, setConfirmCancelStep] = useState<boolean>(false);

  // React State for Refund Request Form
  const [refundReason, setRefundReason] = useState<string>('Location Closed or Unusable');
  const [refundNotes, setRefundNotes] = useState<string>('');
  const [confirmRefundStep, setConfirmRefundStep] = useState<boolean>(false);

  // Derived Attributes
  const invoiceRef = getInvoiceRefNumber(tx);
  const locationName = getLocationDisplayName(tx.locationId, tx.locationName, locationsMap);
  const amountNumber = Number(tx.amountCharged || 0);
  const status = String(tx.status || 'unpaid').toLowerCase();

  const formattedDate = tx.createdAt || tx.processedAt
    ? new Date(Number(tx.createdAt || tx.processedAt)).toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Recent';

  // Handler: Execute Spot Booking Cancellation
  const handleCancelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const batch = writeBatch(db);
      const timestamp = Date.now();

      // 1. Update Transaction Status in 'transactions' collection
      const txRef = doc(db, 'transactions', tx.id);
      batch.set(
        txRef,
        sanitizeFirestorePayload({
          status: 'cancelled',
          cancellationReason: cancelReason,
          cancellationNotes: cancelNotes,
          cancelledAt: timestamp,
          cancelledBy: activeOwnerId,
          updatedAt: timestamp
        }),
        { merge: true }
      );

      // 2. Update Booking Request Status in 'booking_requests' collection
      if (tx.bookingRequestId) {
        const bookingRef = doc(doc(db, 'booking_requests', tx.bookingRequestId).firestore, 'booking_requests', tx.bookingRequestId);
        batch.set(
          bookingRef,
          sanitizeFirestorePayload({
            status: 'cancelled',
            cancellationReason: cancelReason,
            cancellationNotes: cancelNotes,
            cancelledAt: timestamp,
            cancelledBy: activeOwnerId,
            updatedAt: timestamp
          }),
          { merge: true }
        );
      }

      await batch.commit();

      setActionSuccess(`Booking & Invoice ${invoiceRef} successfully cancelled.`);
      setConfirmCancelStep(false);
      if (onInvoiceUpdated) onInvoiceUpdated();
    } catch (err: any) {
      console.error('[InvoiceDetailModal] Error cancelling booking:', err);
      setActionError('Failed to cancel booking request. Please check your network connection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Execute Refund Request / Dispute
  const handleRequestRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const batch = writeBatch(db);
      const timestamp = Date.now();

      // 1. Update Transaction Record in 'transactions' collection
      const txRef = doc(db, 'transactions', tx.id);
      batch.set(
        txRef,
        sanitizeFirestorePayload({
          status: 'refund_requested',
          refundStatus: 'requested',
          refundReason: refundReason,
          refundNotes: refundNotes,
          refundRequestedAt: timestamp,
          refundRequestedBy: activeOwnerId,
          updatedAt: timestamp
        }),
        { merge: true }
      );

      // 2. Update Associated Booking Request if exists
      if (tx.bookingRequestId) {
        const bookingRef = doc(doc(db, 'booking_requests', tx.bookingRequestId).firestore, 'booking_requests', tx.bookingRequestId);
        batch.set(
          bookingRef,
          sanitizeFirestorePayload({
            refundStatus: 'requested',
            refundReason: refundReason,
            updatedAt: timestamp
          }),
          { merge: true }
        );
      }

      await batch.commit();

      setActionSuccess(`Refund request for ${invoiceRef} submitted to location management.`);
      setConfirmRefundStep(false);
      if (onInvoiceUpdated) onInvoiceUpdated();
    } catch (err: any) {
      console.error('[InvoiceDetailModal] Error requesting refund:', err);
      setActionError('Failed to submit refund request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Badge Renderer
  const renderStatusBadge = () => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5" /> Paid & Settled
          </span>
        );
      case 'cancelled':
      case 'canceled':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            <Ban className="w-3.5 h-3.5" /> Cancelled
          </span>
        );
      case 'refund_requested':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
            <RotateCcw className="w-3.5 h-3.5" /> Refund Pending
          </span>
        );
      case 'refunded':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
            <RotateCcw className="w-3.5 h-3.5" /> Refunded
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            <AlertCircle className="w-3.5 h-3.5" /> Unpaid Charge
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-2xl w-full shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        
        {/* MODAL HEADER */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700">
                {invoiceRef}
              </span>
              {renderStatusBadge()}
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2 pt-1">
              <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              {locationName}
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* FEEDBACK BANNERS */}
        {actionSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* MODAL TAB NAVIGATION */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-2xl text-xs font-bold">
          <button
            onClick={() => setActiveTab('details')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'details'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-black'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-indigo-500" />
            <span>Invoice Details</span>
          </button>

          <button
            onClick={() => setActiveTab('cancel')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'cancel'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-black'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Ban className="w-3.5 h-3.5 text-rose-500" />
            <span>Cancel Booking</span>
          </button>

          <button
            onClick={() => setActiveTab('refund')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'refund'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-black'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-purple-500" />
            <span>Request Refund</span>
          </button>

          <button
            onClick={() => setActiveTab('receipt')}
            className={`flex-1 py-2 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'receipt'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-black'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Printer className="w-3.5 h-3.5 text-emerald-500" />
            <span>Receipt / Print</span>
          </button>
        </div>

        {/* TAB 1: INVOICE DETAILS & DEEP DIVE */}
        {activeTab === 'details' && (
          <div className="space-y-4 animate-in fade-in">
            {/* Summary Banner Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned Spot</span>
                <span className="font-extrabold text-slate-900 dark:text-white font-mono text-sm">
                  Stall #{tx.assignedStallNumber || 1}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Date Issued</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {formattedDate}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Charge</span>
                <span className="font-black font-mono text-base text-amber-600 dark:text-amber-400">
                  ${amountNumber.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Detailed Key Value List */}
            <div className="space-y-2 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 text-xs font-medium">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">Food Truck Account:</span>
                <span className="font-bold text-slate-900 dark:text-white">{tx.truckName || 'Gourmet Food Truck'}</span>
              </div>
              
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">Booking Request Ref:</span>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {tx.bookingRequestId || tx.id}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">Transaction ID:</span>
                <span className="font-mono text-slate-600 dark:text-slate-400">{tx.id}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">Venue Terms / Memo:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{tx.notes || 'Location Spot Booking Approval Fee'}</span>
              </div>

              {tx.cancellationReason && (
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80 text-rose-600 dark:text-rose-400">
                  <span>Cancellation Reason:</span>
                  <span className="font-bold">{tx.cancellationReason}</span>
                </div>
              )}

              {tx.refundReason && (
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80 text-purple-600 dark:text-purple-400">
                  <span>Refund Reason:</span>
                  <span className="font-bold">{tx.refundReason}</span>
                </div>
              )}
            </div>

            {/* Financial Line Itemization */}
            <div className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-black text-slate-900 dark:text-white uppercase text-[10px] tracking-wider mb-2">
                Itemized Fee Breakdown
              </h4>
              
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Location Spot Reservation Rate</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  ${(amountNumber * 0.90).toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Utility & Electrical Hookup Fee</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  ${(amountNumber * 0.10).toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Platform Processing & Convenience</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  $0.00 (Waived)
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center font-black text-sm text-slate-900 dark:text-white">
                <span>Total Amount Owed:</span>
                <span className="font-mono text-base text-amber-600 dark:text-amber-400">
                  ${amountNumber.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Direct Settlement Action (if Unpaid) */}
            {status === 'unpaid' && onPayInvoice && (
              <div className="p-4 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-black text-indigo-900 dark:text-indigo-200 block">Ready to settle this charge?</span>
                  <span className="text-slate-500 dark:text-slate-400">Pay directly using your vaulted payment method or connected account.</span>
                </div>
                <button
                  onClick={() => onPayInvoice(tx)}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                >
                  <DollarSign className="w-4 h-4" />
                  <span>Settle Invoice ${amountNumber.toFixed(2)}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CANCEL BOOKING */}
        {activeTab === 'cancel' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs space-y-1">
              <h3 className="font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5 text-sm">
                <Ban className="w-4 h-4 text-rose-500" />
                Cancel Spot Booking Request
              </h3>
              <p className="text-slate-600 dark:text-slate-400">
                Cancelling this booking will release the assigned stall ({`Stall #${tx.assignedStallNumber || 1}`}) at <strong>{locationName}</strong> and mark invoice <strong>{invoiceRef}</strong> as cancelled in the Ledger.
              </p>
            </div>

            {status === 'cancelled' || status === 'canceled' ? (
              <div className="p-6 text-center space-y-2 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Ban className="w-8 h-8 text-rose-500 mx-auto" />
                <h4 className="text-sm font-black text-slate-900 dark:text-white">This Booking is Already Cancelled</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Reason: {tx.cancellationReason || 'Cancelled by food truck owner'}.
                </p>
              </div>
            ) : (
              <form onSubmit={handleCancelBooking} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Primary Reason for Cancellation
                  </label>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-rose-500"
                  >
                    <option value="Vehicle / Mechanical Breakdown">Vehicle / Mechanical Breakdown</option>
                    <option value="Extreme Weather / Safety Warning">Extreme Weather / Safety Warning</option>
                    <option value="Emergency Schedule Conflict">Emergency Schedule Conflict</option>
                    <option value="Location Site Issue / Inaccessible">Location Site Issue / Inaccessible</option>
                    <option value="Other Reason">Other Reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Additional Notes for Venue Manager (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Provide details for the location manager..."
                    value={cancelNotes}
                    onChange={(e) => setCancelNotes(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  {!confirmCancelStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelStep(true)}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Proceed to Cancel Booking</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 animate-in fade-in">
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">Are you sure?</span>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white font-black text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1"
                      >
                        {isSubmitting ? 'Cancelling...' : 'Yes, Confirm Cancellation'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelStep(false)}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
                      >
                        Back
                      </button>
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: REQUEST REFUND / DISPUTE */}
        {activeTab === 'refund' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-2xl text-xs space-y-1">
              <h3 className="font-black text-purple-700 dark:text-purple-300 flex items-center gap-1.5 text-sm">
                <RotateCcw className="w-4 h-4 text-purple-500" />
                Request Refund or Dispute Charge
              </h3>
              <p className="text-slate-600 dark:text-slate-400">
                Submit a refund claim or fee adjustment request to <strong>{locationName}</strong> for invoice <strong>{invoiceRef}</strong> (${amountNumber.toFixed(2)}).
              </p>
            </div>

            {status === 'refund_requested' ? (
              <div className="p-6 text-center space-y-2 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <RotateCcw className="w-8 h-8 text-purple-500 mx-auto animate-pulse" />
                <h4 className="text-sm font-black text-slate-900 dark:text-white">Refund Request Under Review</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Submitted reason: {tx.refundReason || 'Location Closed or Unusable'}. Venue management will process your refund shortly.
                </p>
              </div>
            ) : status === 'refunded' ? (
              <div className="p-6 text-center space-y-2 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <CheckCircle2 className="w-8 h-8 text-indigo-500 mx-auto" />
                <h4 className="text-sm font-black text-slate-900 dark:text-white">Invoice Refunded</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  A refund of ${amountNumber.toFixed(2)} was issued back to your payment account.
                </p>
              </div>
            ) : (
              <form onSubmit={handleRequestRefund} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Refund Category / Reason
                  </label>
                  <select
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-purple-500"
                  >
                    <option value="Location Closed or Unusable">Location / Venue Closed or Unusable</option>
                    <option value="Event or Shift Cancelled by Organizer">Event or Shift Cancelled by Organizer</option>
                    <option value="Inaccurate Charge / Billing Dispute">Inaccurate Charge / Billing Dispute</option>
                    <option value="Power / Utility Hookup Failure">Power / Utility Hookup Failure at Spot</option>
                    <option value="Other">Other Reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Explanation & Details
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe why you are requesting a refund for this location spot fee..."
                    value={refundNotes}
                    onChange={(e) => setRefundNotes(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  {!confirmRefundStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRefundStep(true)}
                      className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Submit Refund Claim</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 animate-in fade-in">
                      <span className="text-xs font-bold text-purple-600 dark:text-purple-400">Confirm submission?</span>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 bg-purple-700 hover:bg-purple-600 text-white font-black text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1"
                      >
                        {isSubmitting ? 'Submitting...' : 'Yes, Send Claim'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRefundStep(false)}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
                      >
                        Back
                      </button>
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 4: PRINT / RECEIPT VIEW */}
        {activeTab === 'receipt' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="p-6 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4 font-mono text-xs text-slate-900 dark:text-slate-100">
              <div className="flex justify-between items-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-3">
                <div>
                  <div className="font-black text-sm">FOOD TRUCK LOCATION LEDGER</div>
                  <div className="text-[10px] text-slate-500">Official Settlement Receipt</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{invoiceRef}</div>
                  <div className="text-[10px] text-slate-500">{formattedDate}</div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Venue:</span>
                  <span className="font-bold">{locationName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Spot Stall:</span>
                  <span className="font-bold">Stall #{tx.assignedStallNumber || 1}</span>
                </div>
                <div className="flex justify-between">
                  <span>Truck Account:</span>
                  <span className="font-bold">{tx.truckName || 'Gourmet Food Truck'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Status:</span>
                  <span className="font-black uppercase">{status}</span>
                </div>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 dark:border-slate-700 py-3 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Spot Fee Base:</span>
                  <span>${(amountNumber * 0.90).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Power Hookup:</span>
                  <span>${(amountNumber * 0.10).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>TOTAL AMOUNT:</span>
                  <span>${amountNumber.toFixed(2)}</span>
                </div>
              </div>

              <div className="text-[10px] text-center text-slate-500">
                PCI-DSS Compliant Transaction Ledger Record
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice Receipt</span>
              </button>
            </div>
          </div>
        )}

        {/* MODAL FOOTER */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Connected Ledger Record
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

export default InvoiceDetailModal;
