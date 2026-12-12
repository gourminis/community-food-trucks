import React, { useState } from 'react';
import { cateringService } from '../../services/cateringService';
import { 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Flame, 
  Loader2, 
  DollarSign, 
  ShieldAlert,
  MessageSquare,
  Users
} from 'lucide-react';

export interface OwnerCancellationResolution {
  id: string;
  client_name: string;
  event_date: string;
  location_name?: string;
  status: 'cancellation_pending' | 'cancelled' | 'cancelled_with_fee' | 'active';
  assigned_vendor_ids: string[];
  vendors_approved?: string[];      // Track standard approval IDs (full waiver)
  vendors_fee_approved?: string[];  // Track cancel-with-fee approval IDs
  vendors_denied?: string[];        // Track direct denial IDs
  cancellation_reason?: string;
  owner_reason_notes?: Record<string, string>; // Maps activeVendorId to their text response
}

export interface OwnerEventCardCancellationUIProps {
  event: OwnerCancellationResolution;
  activeVendorId: string;
  onVoteComplete?: () => void;
}

export function OwnerEventCardCancellationUI({
  event,
  activeVendorId,
  onVoteComplete
}: OwnerEventCardCancellationUIProps) {
  const [reasonNote, setReasonNote] = useState<string>(
    event.owner_reason_notes?.[activeVendorId] || ''
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [alertNotice, setAlertNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  if (event.status !== 'cancellation_pending') {
    return null;
  }

  const assignedVendors = event.assigned_vendor_ids || [];
  const approvedList = event.vendors_approved || [];
  const feeApprovedList = event.vendors_fee_approved || [];
  const deniedList = event.vendors_denied || [];

  const currentUserHasVoted =
    approvedList.includes(activeVendorId) ||
    feeApprovedList.includes(activeVendorId) ||
    deniedList.includes(activeVendorId);

  const currentUserCurrentVote = approvedList.includes(activeVendorId)
    ? 'APPROVED'
    : feeApprovedList.includes(activeVendorId)
    ? 'FEE_APPROVED'
    : deniedList.includes(activeVendorId)
    ? 'DENIED'
    : 'PENDING';

  const handleVoteSubmission = async (
    e: React.MouseEvent<HTMLButtonElement>,
    voteChoice: 'approve' | 'fee' | 'deny'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    if (!activeVendorId) {
      setAlertNotice({
        type: 'error',
        message: 'Authentication failure: Active vendor identity could not be verified.'
      });
      return;
    }

    setIsSubmitting(true);
    setAlertNotice(null);

    try {
      const decision =
        voteChoice === 'approve'
          ? 'accept_full'
          : voteChoice === 'fee'
          ? 'accept_penalty'
          : 'reject';

      const result = await cateringService.respondToCancellationRequest(
        event.id,
        activeVendorId,
        decision,
        { reasonNote }
      );

      setAlertNotice({
        type: 'success',
        message: result.message
      });

      if (onVoteComplete) {
        onVoteComplete();
      }
    } catch (err: any) {
      console.error('Cancellation transaction error:', err);
      setAlertNotice({
        type: 'error',
        message: err?.message || 'Transaction failed. Could not write resolution vote to Firestore.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mt-4 p-5 bg-slate-900 border-2 border-amber-500/40 rounded-2xl shadow-xl text-slate-100 space-y-4">
      {/* Banner Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
            <AlertTriangle className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <h4 className="text-sm font-black tracking-tight text-amber-400 uppercase">
              Action Required: Client Cancellation Request
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Review client grounds and submit your operator resolution vote.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-semibold text-slate-300">
            Consensus: {approvedList.length + feeApprovedList.length} / {assignedVendors.length} Resolved
          </span>
        </div>
      </div>

      {/* Inline Toast Banner */}
      {alertNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            alertNotice.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/50 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {alertNotice.type === 'success' ? (
              <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
            )}
            <span>{alertNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setAlertNotice(null);
            }}
            className="text-slate-400 hover:text-white font-bold p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Client Cancellation Reason Display */}
      {event.cancellation_reason && (
        <div className="p-3 bg-slate-800/60 border border-slate-700/80 rounded-xl text-xs space-y-1">
          <span className="font-bold text-amber-400 uppercase tracking-wider text-[10px] block">
            Client Stated Cancellation Reason:
          </span>
          <p className="text-slate-300 italic font-medium">
            "{event.cancellation_reason}"
          </p>
        </div>
      )}

      {/* Dynamic Voting Badges for Participating Trucks */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
          Participating Vendor Consensus Breakdown:
        </span>
        <div className="flex flex-wrap gap-2">
          {assignedVendors.map((vendorId) => {
            const isSelf = vendorId === activeVendorId;
            const hasApproved = approvedList.includes(vendorId);
            const hasFeeApproved = feeApprovedList.includes(vendorId);
            const hasDenied = deniedList.includes(vendorId);

            let badgeBg = 'bg-slate-800 border-slate-700 text-slate-400';
            let badgeIcon = <Loader2 className="h-3 w-3 animate-spin text-slate-400" />;
            let badgeText = 'Awaiting Vote';

            if (hasApproved) {
              badgeBg = 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300';
              badgeIcon = <CheckCircle className="h-3 w-3 text-emerald-400" />;
              badgeText = 'Full Waiver';
            } else if (hasFeeApproved) {
              badgeBg = 'bg-amber-950/70 border-amber-500/40 text-amber-300';
              badgeIcon = <DollarSign className="h-3 w-3 text-amber-400" />;
              badgeText = 'Fee Claimed';
            } else if (hasDenied) {
              badgeBg = 'bg-rose-950/70 border-rose-500/40 text-rose-300';
              badgeIcon = <XCircle className="h-3 w-3 text-rose-400" />;
              badgeText = 'Denied & Held';
            }

            return (
              <div
                key={vendorId}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badgeBg}`}
              >
                {badgeIcon}
                <span>
                  {isSelf ? 'You' : `Vendor (${vendorId.slice(0, 6)})`}: {badgeText}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Operator Reason / Response Notes Text Area */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Operator Statement & Response Notes (Optional)
        </label>
        <div className="relative">
          <textarea
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            disabled={isSubmitting}
            placeholder="Specify prep costs, inventory liquidation notes, or policy terms..."
            rows={2}
            className="w-full bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 text-xs rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:opacity-50 transition-all resize-none"
          />
          <MessageSquare className="absolute right-3 bottom-3 h-4 w-4 text-slate-600 pointer-events-none" />
        </div>
      </div>

      {/* Current Operator Vote Indicator if Voted */}
      {currentUserHasVoted && (
        <div className="p-2.5 bg-slate-800/80 border border-slate-700 rounded-xl flex items-center justify-between text-xs">
          <span className="text-slate-400">Your Current Recorded Vote:</span>
          <span className="font-bold uppercase tracking-wide text-amber-400">
            {currentUserCurrentVote === 'APPROVED' && '✓ Full Waiver Authorized'}
            {currentUserCurrentVote === 'FEE_APPROVED' && '$ Penalty Fee Claimed'}
            {currentUserCurrentVote === 'DENIED' && '✕ Contract Maintenance Requested'}
          </span>
        </div>
      )}

      {/* Direct Action Toolbar */}
      <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={(e) => handleVoteSubmission(e, 'approve')}
          disabled={isSubmitting}
          className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle className="h-4 w-4" />
          )}
          <span>Accept (Full Waiver)</span>
        </button>

        <button
          type="button"
          onClick={(e) => handleVoteSubmission(e, 'fee')}
          disabled={isSubmitting}
          className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
          ) : (
            <DollarSign className="h-4 w-4 text-slate-950" />
          )}
          <span>Cancel with Penalty Fee</span>
        </button>

        <button
          type="button"
          onClick={(e) => handleVoteSubmission(e, 'deny')}
          disabled={isSubmitting}
          className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-none"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <XCircle className="h-4 w-4" />
          )}
          <span>Deny & Hold Contract</span>
        </button>
      </div>
    </div>
  );
}
