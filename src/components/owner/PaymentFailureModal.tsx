import React from 'react';
import { 
  AlertTriangle, 
  X, 
  CreditCard, 
  RefreshCw, 
  ShieldAlert, 
  Building2, 
  DollarSign, 
  HelpCircle, 
  ChevronRight,
  ArrowRight
} from 'lucide-react';
import { getInvoiceRefNumber, getLocationDisplayName } from '../DriverBillingPortal';

export interface PaymentFailureDetails {
  errorTitle?: string;
  errorMessage: string;
  declineCode?: string;
  transaction?: any;
  locationsMap?: Record<string, string>;
  paymentMethodText?: string;
  amountOwed?: number;
}

export interface PaymentFailureModalProps {
  isOpen: boolean;
  onClose: () => void;
  failureDetails: PaymentFailureDetails | null;
  onRetryPayment?: () => void;
  onOpenCardVault?: () => void;
}

export const PaymentFailureModal: React.FC<PaymentFailureModalProps> = ({
  isOpen,
  onClose,
  failureDetails,
  onRetryPayment,
  onOpenCardVault
}) => {
  if (!isOpen || !failureDetails) return null;

  const tx = failureDetails.transaction;
  const invoiceRef = tx ? getInvoiceRefNumber(tx) : 'N/A';
  const locationName = tx ? getLocationDisplayName(tx.locationId, tx.locationName, failureDetails.locationsMap) : 'Location Venue';
  const amount = failureDetails.amountOwed !== undefined ? failureDetails.amountOwed : Number(tx?.amountCharged || 0);

  // Common decline code helpers
  const getDeclineAdvice = (code?: string, msg?: string) => {
    const text = (code || msg || '').toLowerCase();
    if (text.includes('insufficient') || text.includes('balance')) {
      return 'Please check your bank balance or select a credit card with available credit.';
    }
    if (text.includes('expired')) {
      return 'Your vaulted card expiration date has passed. Please update your card in the PCI Vault.';
    }
    if (text.includes('auth') || text.includes('3d') || text.includes('cvc')) {
      return 'Security verification failed. Please check your card billing ZIP code or CVC.';
    }
    return 'Your card issuer or payment gateway declined this charge. Try updating your card details or contacting your bank.';
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-150">
        
        {/* HEADER ALERT BANNER */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                  Payment Failed
                </span>
                {failureDetails.declineCode && (
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    [{failureDetails.declineCode}]
                  </span>
                )}
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {failureDetails.errorTitle || 'Transaction Declined'}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close error popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* DETAILED REASON BOX */}
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl space-y-2">
          <div className="text-xs font-black text-rose-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            Declined Reason & Message
          </div>
          <p className="text-xs font-bold text-slate-900 dark:text-rose-100 leading-relaxed font-mono bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-rose-200/50 dark:border-rose-800/40">
            "{failureDetails.errorMessage}"
          </p>
          <p className="text-[11px] text-rose-700 dark:text-rose-300/90 leading-normal pt-1">
            💡 <strong>Recommendation:</strong> {getDeclineAdvice(failureDetails.declineCode, failureDetails.errorMessage)}
          </p>
        </div>

        {/* INVOICE & CARD DETAILS SUMMARY */}
        <div className="bg-slate-50 dark:bg-slate-950/80 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
            <span>Invoice Reference:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{invoiceRef}</span>
          </div>

          <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
            <span>Venue Location:</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{locationName}</span>
          </div>

          <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
            <span>Payment Method Attempted:</span>
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
              {failureDetails.paymentMethodText || 'Vault Credit Card'}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center font-black text-sm text-slate-900 dark:text-white">
            <span>Amount Owed:</span>
            <span className="font-mono text-base text-rose-600 dark:text-rose-400">
              ${amount.toFixed(2)}
            </span>
          </div>
        </div>

        {/* ACTION BUTTONS */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5">
          {onOpenCardVault && (
            <button
              onClick={() => {
                onClose();
                onOpenCardVault();
              }}
              className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <CreditCard className="w-4 h-4 text-indigo-500" />
              <span>Update Card in Vault</span>
            </button>
          )}

          {onRetryPayment && (
            <button
              onClick={() => {
                onClose();
                onRetryPayment();
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry Payment Now</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
          >
            Dismiss
          </button>
        </div>

      </div>
    </div>
  );
};

export default PaymentFailureModal;
