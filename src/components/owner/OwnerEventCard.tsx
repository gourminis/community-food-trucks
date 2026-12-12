import React, { useState } from 'react';
import { cateringService } from '../../services/cateringService';
import { 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Loader2, 
  DollarSign, 
  Users, 
  MessageSquare,
  MapPin,
  Calendar,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export interface OwnerEventCardData {
  id: string;
  client_name: string;
  event_date: string;
  location_name: string;
  total_payout_share: number;
  status: 'cancellation_pending' | 'cancelled' | 'cancelled_with_fee' | 'active';
  assigned_vendor_ids: string[];
  vendors_approved?: string[];
  vendors_fee_approved?: string[];
  vendors_denied?: string[];
  cancellation_reason?: string;
  owner_reason_notes?: Record<string, string>;
}

export interface OwnerEventCardProps {
  event: OwnerEventCardData;
  activeVendorId: string;
  onOpenCancellationDesk?: () => void;
  onVoteComplete?: () => void;
}

export function OwnerEventCard({ 
  event, 
  activeVendorId, 
  onOpenCancellationDesk,
  onVoteComplete
}: OwnerEventCardProps) {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [alertNotice, setAlertNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [ownerReasonText, setOwnerReasonText] = useState<string>(
    event.owner_reason_notes?.[activeVendorId] || ''
  );
  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(
    event.status === 'cancellation_pending'
  );

  const assignedList = event?.assigned_vendor_ids ?? [];
  const approvedList = event?.vendors_approved ?? [];
  const feeApprovedList = event?.vendors_fee_approved ?? [];
  const deniedList = event?.vendors_denied ?? [];

  const totalTrucks = assignedList.length;
  const approvalsCount = approvedList.length;
  const feeApprovalsCount = feeApprovedList.length;
  const totalResolvedCount = approvedList.length + feeApprovedList.length + deniedList.length;

  const isApproved = approvedList.includes(activeVendorId);
  const isFeeApproved = feeApprovedList.includes(activeVendorId);
  const isDenied = deniedList.includes(activeVendorId);
  const hasVoted = isApproved || isFeeApproved || isDenied;

  const currentUserVoteLabel = isApproved
    ? '✓ Full Waiver Authorized'
    : isFeeApproved
    ? '$ Penalty Fee Claimed'
    : isDenied
    ? '✕ Contract Maintenance Requested'
    : 'Pending Response';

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
      const result = await cateringService.onUpdateEventTransaction(
        event.id,
        activeVendorId,
        voteChoice,
        ownerReasonText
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
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm transition-all hover:shadow-md overflow-hidden">
      {/* Cancellation Banner Header */}
      {event.status === 'cancellation_pending' && (
        <div className="p-3 bg-amber-500/10 border-b border-amber-500/20 text-amber-500 text-xs font-semibold flex justify-between items-center animate-pulse">
          <span className="flex items-center gap-1.5 font-bold tracking-tight">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            CLIENT CANCELLATION REQUESTED
          </span>
          <div className="flex items-center gap-2">
            {onOpenCancellationDesk && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenCancellationDesk();
                }}
                className="px-2.5 py-1 bg-amber-500 text-slate-950 font-bold uppercase rounded hover:bg-amber-400 transition-colors tracking-wider text-[10px]"
              >
                Cancellation Desk
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsPanelOpen((prev) => !prev);
              }}
              className="p-1 hover:bg-amber-500/20 rounded text-amber-600 transition-colors"
              title={isPanelOpen ? "Collapse Panel" : "Expand Review Panel"}
            >
              {isPanelOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Primary Event Details Body */}
      <div className="p-5 space-y-3">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 leading-snug">{event.client_name}</h3>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-1">
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.location_name}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {event.event_date}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Payout Share</p>
            <p className="text-base font-black text-slate-900">${event.total_payout_share.toFixed(2)}</p>
          </div>
        </div>

        {/* Global Event Status Pill */}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-medium text-slate-500">Event Status:</span>
          {event.status === 'active' && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Active Contract
            </span>
          )}
          {event.status === 'cancellation_pending' && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
              Cancellation Pending
            </span>
          )}
          {event.status === 'cancelled' && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
              Cancelled (Full Waiver)
            </span>
          )}
          {event.status === 'cancelled_with_fee' && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
              Cancelled (With Fee)
            </span>
          )}
        </div>

        {/* Consensus Metric Progress Indicator */}
        {event.status === 'cancellation_pending' && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-500 flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                Vendor Consensus
              </span>
              <span className="text-slate-900 font-bold">
                {approvedList.length + feeApprovedList.length + deniedList.length} of {assignedList.length} responded
              </span>
            </div>

            {/* Miniature Consensus Bar */}
            <div className="flex gap-1.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              {event.assigned_vendor_ids.map((id) => {
                const isApp = approvedList.includes(id);
                const isFeeApp = feeApprovedList.includes(id);
                const isDen = deniedList.includes(id);

                let barColor = 'bg-slate-200';
                if (isApp) barColor = 'bg-emerald-500';
                if (isFeeApp) barColor = 'bg-amber-500';
                if (isDen) barColor = 'bg-rose-500';

                return (
                  <div
                    key={id}
                    className={`h-full flex-1 transition-all ${barColor}`}
                    title={
                      isApp ? 'Approved Waiver' :
                      isFeeApp ? 'Approved with Fee' :
                      isDen ? 'Denied' : 'Pending'
                    }
                  />
                );
              })}
            </div>

            {/* Recorded Operator Vote Summary */}
            {hasVoted && (
              <div className="text-[11px] font-bold flex items-center gap-1 mt-1">
                {isApproved && <span className="text-emerald-600 flex items-center gap-1"><CheckCircle className="h-3.5 w-3.5" /> {currentUserVoteLabel}</span>}
                {isFeeApproved && <span className="text-amber-600 flex items-center gap-1"><DollarSign className="h-3.5 w-3.5" /> {currentUserVoteLabel}</span>}
                {isDenied && <span className="text-rose-600 flex items-center gap-1"><XCircle className="h-3.5 w-3.5" /> {currentUserVoteLabel}</span>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-Action Cancellation Form Panel Overlay */}
      {event.status === 'cancellation_pending' && isPanelOpen && (
        <div className="p-4 bg-slate-900 border-t border-amber-500/30 text-slate-100 space-y-4">
          {/* Inline Notification Banner */}
          {alertNotice && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
                alertNotice.type === 'success'
                  ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
                  : 'bg-rose-950/80 border-rose-500/50 text-rose-200'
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

          {/* Client Cancellation Reason Callout */}
          {event.cancellation_reason && (
            <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-xl text-xs space-y-1">
              <span className="font-bold text-amber-400 uppercase tracking-wider text-[10px] block">
                Client Stated Reason for Cancellation:
              </span>
              <p className="text-slate-200 italic">
                "{event.cancellation_reason}"
              </p>
            </div>
          )}

          {/* Detailed Participating Vendor Breakdown Badges */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Vendor Consensus Status:
            </span>
            <div className="flex flex-wrap gap-2">
              {event.assigned_vendor_ids.map((vId) => {
                const isSelf = vId === activeVendorId;
                const isApp = approvedList.includes(vId);
                const isFeeApp = feeApprovedList.includes(vId);
                const isDen = deniedList.includes(vId);

                let badgeStyle = 'bg-slate-800 border-slate-700 text-slate-400';
                let label = 'Awaiting Vote';

                if (isApp) {
                  badgeStyle = 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300';
                  label = 'Full Waiver';
                } else if (isFeeApp) {
                  badgeStyle = 'bg-amber-950/80 border-amber-500/50 text-amber-300';
                  label = 'Fee Claimed';
                } else if (isDen) {
                  badgeStyle = 'bg-rose-950/80 border-rose-500/50 text-rose-300';
                  label = 'Denied & Maintained';
                }

                return (
                  <div
                    key={vId}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 ${badgeStyle}`}
                  >
                    <span>
                      {isSelf ? 'You' : `Vendor (${vId.slice(0, 5)})`}: {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reason Note Text Area */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
              Operator Response Notes & Terms (Optional)
            </label>
            <div className="relative">
              <textarea
                value={ownerReasonText}
                onChange={(e) => setOwnerReasonText(e.target.value)}
                disabled={isSubmitting}
                placeholder="Detail prep costs, inventory notes, or contract policy terms..."
                rows={2}
                className="w-full bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-500 text-xs rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:opacity-50 transition-all resize-none"
              />
              <MessageSquare className="absolute right-3 bottom-3 h-4 w-4 text-slate-600 pointer-events-none" />
            </div>
          </div>

          {/* Action Buttons Toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={(e) => handleVoteSubmission(e, 'approve')}
              disabled={isSubmitting}
              className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-sm border-none cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              <span>Accept (Waiver)</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleVoteSubmission(e, 'fee')}
              disabled={isSubmitting}
              className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-sm border-none cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
              ) : (
                <DollarSign className="h-4 w-4 text-slate-950" />
              )}
              <span>Cancel with Fee</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleVoteSubmission(e, 'deny')}
              disabled={isSubmitting}
              className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-sm border-none cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              <span>Deny & Hold</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
