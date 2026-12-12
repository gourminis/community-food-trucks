import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  DollarSign, 
  Calendar, 
  Clock, 
  Scale, 
  FileText, 
  Percent, 
  Info, 
  X,
  ArrowRight,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { CateringRequest, CateringBid } from '../../types';
import { cateringService } from '../../services/cateringService';

export interface CateringCancellationReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest;
  bid?: CateringBid;
  activeVendorId: string;
  onCompleted: (result?: { finalStatus: string; message: string }) => void;
}

export function CateringCancellationReviewModal({
  isOpen,
  onClose,
  request,
  bid,
  activeVendorId,
  onCompleted
}: CateringCancellationReviewModalProps) {
  const [penaltyAmount, setPenaltyAmount] = useState<number>(0);
  const [reasonNote, setReasonNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  
  // Native two-step click confirmation states (Zero window.confirm, 100% sandbox compliant)
  const [confirmAction, setConfirmAction] = useState<'WAIVE' | 'PENALTY' | 'REJECT' | null>(null);

  // Derive contract total
  const contractTotal = bid?.totalBidAmount || request.budgetAmount || 0;

  // Calculate days notice
  const requestedDate = request.cancellationRequestedAt 
    ? new Date(request.cancellationRequestedAt) 
    : new Date();
  const eventDate = request.serviceStartTime 
    ? new Date(request.serviceStartTime) 
    : request.eventDate 
    ? new Date(request.eventDate)
    : new Date();

  const timeDiff = eventDate.getTime() - requestedDate.getTime();
  const daysNotice = Math.max(0, Math.ceil(timeDiff / (1000 * 3600 * 24)));

  // Contract Cancellation Tier Definitions:
  // - 30+ days: 0% penalty
  // - 15 to 29 days: 25% penalty
  // - 8 to 14 days: 50% penalty
  // - < 8 days: 100% penalty
  let penaltyPercent = 0;
  let bracketLabel = '';
  let bracketDescription = '';

  if (daysNotice >= 30) {
    penaltyPercent = 0;
    bracketLabel = '30+ Days Notice Bracket';
    bracketDescription = '0% standard penalty. Full waiver recommended under standard contract terms.';
  } else if (daysNotice >= 15) {
    penaltyPercent = 25;
    bracketLabel = '15 - 29 Days Notice Bracket';
    bracketDescription = '25% penalty fee of the total contracted amount applies.';
  } else if (daysNotice >= 8) {
    penaltyPercent = 50;
    bracketLabel = '8 - 14 Days Notice Bracket';
    bracketDescription = '50% penalty fee of the total contracted amount applies due to short notice.';
  } else {
    penaltyPercent = 100;
    bracketLabel = 'Under 8 Days Notice Bracket';
    bracketDescription = '100% penalty fee applies. Non-refundable short notice window.';
  }

  const standardCalculatedFee = Number(((contractTotal * penaltyPercent) / 100).toFixed(2));

  // Auto-fill standard fee on mount or when request changes
  useEffect(() => {
    setPenaltyAmount(standardCalculatedFee);
    setReasonNote(request.owner_reason_notes?.[activeVendorId] || '');
    setConfirmAction(null);
    setErrorText(null);
  }, [request, activeVendorId, standardCalculatedFee]);

  if (!isOpen) return null;

  // Final Action Handler
  const handleExecuteResolution = async (action: 'WAIVE' | 'PENALTY' | 'REJECT') => {
    setIsSubmitting(true);
    setErrorText(null);

    try {
      let decision: 'accept_full' | 'accept_penalty' | 'reject' = 'accept_full';
      let finalPenalty = 0;

      if (action === 'WAIVE') {
        decision = 'accept_full';
        finalPenalty = 0;
      } else if (action === 'PENALTY') {
        decision = 'accept_penalty';
        finalPenalty = penaltyAmount;
      } else if (action === 'REJECT') {
        decision = 'reject';
        finalPenalty = 0;
      }

      const result = await cateringService.respondToCancellationRequest(
        request.id,
        activeVendorId,
        decision,
        {
          penaltyAmount: finalPenalty,
          reasonNote: reasonNote || `Cancellation resolved via ${action.toLowerCase()} decision.`
        }
      );

      onCompleted(result);
      onClose();
    } catch (err: any) {
      console.error('Error submitting cancellation review decision:', err);
      setErrorText(err?.message || 'Failed to submit response. Please check database permissions.');
    } finally {
      setIsSubmitting(false);
      setConfirmAction(null);
    }
  };

  const refundAmount = Math.max(0, Number((contractTotal - penaltyAmount).toFixed(2)));

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs flex justify-end z-[999] overflow-hidden">
      {/* Click outside to close backdrop overlay */}
      <div className="absolute inset-0 cursor-pointer" onClick={onClose} />

      {/* Slide-out Drawer Panel */}
      <div className="relative bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-xl h-full shadow-2xl flex flex-col z-10 animate-slide-in-right overflow-hidden">
        
        {/* Header */}
        <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-neutral-50 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-600 rounded-2xl">
              <Scale className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white font-serif">
                Cancellation Review Desk
              </h3>
              <p className="text-xs text-slate-500">
                Evaluate contractual penalty terms and submit resolution
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Container */}
        <div className="p-6 md:p-8 space-y-6 overflow-y-auto flex-1">
          
          {/* Error Banner */}
          {errorText && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200">
              <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Failed to Record Resolution:</strong>
                <p className="mt-0.5">{errorText}</p>
              </div>
            </div>
          )}

          {/* Event Context Card */}
          <div className="p-5 bg-neutral-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Awarded Event Contract
              </span>
              <span className="text-xs font-mono font-bold bg-slate-200/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded">
                Ref: {request.id.slice(0, 8)}
              </span>
            </div>
            <div>
              <h4 className="font-bold text-slate-950 dark:text-white font-serif text-base">
                {request.eventTitle || request.eventType}
              </h4>
              <p className="text-xs text-slate-500">Host: {request.clientName} ({request.clientEmail})</p>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200/50 dark:border-slate-800/50 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400 block">Event Date</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-amber-500" />
                  {eventDate.toLocaleDateString('en-US', { dateStyle: 'medium' })}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400 block">Event Contract Value</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <DollarSign className="h-3.5 w-3.5" />
                  {contractTotal.toLocaleString()} USD
                </span>
              </div>
            </div>
          </div>

          {/* Timeline Analysis & Contract Rule */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Contract Terms & Timeline Analysis
            </h4>
            
            <div className="p-5 bg-slate-50 dark:bg-slate-800/30 border border-slate-150 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400">Host Requested Cancel On:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-blue-500" />
                    {requestedDate.toLocaleDateString('en-US', { dateStyle: 'medium' })}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400">Contractual Notice Time:</span>
                  <span className="font-extrabold text-amber-600 dark:text-amber-400 block text-sm">
                    {daysNotice} Days Notice
                  </span>
                </div>
              </div>

              {/* Bracket Progress indicator */}
              <div className="space-y-2 border-t border-slate-200/50 dark:border-slate-800/50 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Percent className="h-3.5 w-3.5 text-amber-500" />
                    <span>Contract Bracket: <strong className="text-amber-600">{bracketLabel}</strong></span>
                  </span>
                  <span className="font-black text-amber-600">{penaltyPercent}% Penalty</span>
                </div>
                <p className="text-[11px] text-slate-500 italic">
                  {bracketDescription}
                </p>
              </div>

              {/* Reason Given */}
              {request.cancellationReason && (
                <div className="p-3.5 bg-amber-50/50 dark:bg-amber-950/10 border border-amber-200/50 dark:border-amber-950/30 rounded-xl text-xs space-y-1">
                  <span className="font-bold text-amber-800 dark:text-amber-400 text-[10px] uppercase tracking-wider block">
                    Host Stated Cancellation Reason:
                  </span>
                  <p className="text-slate-600 dark:text-slate-300 italic">
                    "{request.cancellationReason}"
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Calculator Section */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Interactive Penalty Calculator & Overrides
            </h4>

            <div className="p-5 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl space-y-5 shadow-xs">
              
              {/* Slider for Manual Overrides */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Adjust Retained Penalty Fee Amount:
                  </label>
                  <span className="font-black text-slate-900 dark:text-white bg-neutral-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-sm">
                    ${penaltyAmount.toLocaleString()} USD
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={contractTotal}
                  step="1"
                  value={penaltyAmount}
                  onChange={(e) => setPenaltyAmount(Number(e.target.value))}
                  className="w-full h-2 bg-neutral-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <span>$0 (Full Waiver)</span>
                  <span className="text-amber-600">Standard: ${standardCalculatedFee.toLocaleString()}</span>
                  <span>Full Contract: ${contractTotal.toLocaleString()}</span>
                </div>
              </div>

              {/* Ledger Breakdown */}
              <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Original Contract Total:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">${contractTotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
                  <span className="flex items-center gap-1 font-medium">
                    Retained Penalty Amount:
                  </span>
                  <span className="font-bold">-${penaltyAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center border-t border-slate-200 dark:border-slate-800 pt-2.5 text-emerald-600 dark:text-emerald-400 text-sm">
                  <span className="font-black uppercase tracking-wider">Estimated Client Refund:</span>
                  <span className="font-extrabold text-base">${refundAmount.toLocaleString()} USD</span>
                </div>
              </div>
            </div>
          </div>

          {/* Operator Statement Response Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-400">
              Operator Response Notes & Explanations (Client Facing)
            </label>
            <textarea
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              disabled={isSubmitting}
              placeholder="State any food prep/inventory costs, booking fee terms, or waiver goodwill messages to display in the host resolution..."
              rows={3}
              className="w-full bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 border border-slate-200 dark:border-slate-800 text-xs rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:opacity-50 transition-all resize-none"
            />
          </div>

          {/* Two-step click confirmation panels (Highly secure, replaces window.confirm) */}
          {confirmAction && (
            <div className="p-5 bg-amber-500/10 border-2 border-amber-500/30 rounded-2xl space-y-3.5 animate-in slide-in-from-bottom duration-150">
              <div className="flex items-start gap-2.5">
                <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-extrabold text-amber-950 dark:text-amber-400 uppercase tracking-wider">
                    Confirm Cancellation Decision
                  </h4>
                  <p className="text-xs text-amber-900 dark:text-amber-200/80 mt-1">
                    {confirmAction === 'WAIVE' && 'You are waiving all penalty fees. The contract will be cancelled and the host will receive a full refund of any deposit.'}
                    {confirmAction === 'PENALTY' && `You are enforcing a penalty fee of $${penaltyAmount.toLocaleString()}. The contract will be cancelled and the remaining balance will be refunded.`}
                    {confirmAction === 'REJECT' && 'You are declining the cancellation. The contract will remain active and the client must maintain terms as agreed.'}
                  </p>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleExecuteResolution(confirmAction)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer border-none"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Yes, Confirm & Submit</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmAction(null)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer border-none"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Footer actions when no confirmation is active */}
        {!confirmAction && (
          <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3 bg-neutral-50 dark:bg-slate-900/40">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setConfirmAction('WAIVE')}
              className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Full Waiver (0% Penalty)</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setConfirmAction('PENALTY')}
              className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-neutral-950 font-black text-xs rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
            >
              <DollarSign className="h-4 w-4" />
              <span>Cancel With Penalty Fee</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setConfirmAction('REJECT')}
              className="flex-1 py-3 px-4 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-extrabold text-xs rounded-2xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
            >
              <XCircle className="h-4 w-4" />
              <span>Deny & Maintain Contract</span>
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
