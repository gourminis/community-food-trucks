import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  FileText,
  Edit3,
  Truck,
  RefreshCw,
  MoreHorizontal,
  Copy,
  Check,
  Trash2,
  ShieldCheck,
  XCircle,
  Ban
} from 'lucide-react';
import { CateringRequest, CateringBid, CateringChangeOrder, CateringInvoice } from '../../types';
import { ClarificationRequestModal } from './ClarificationRequestModal';
import { RunOfShowModal } from './RunOfShowModal';
import { cateringService, isPublicEventRequest } from '../../services/cateringService';
import { OwnerEventCardCancellationUI } from '../owner/OwnerEventCardCancellationUI';

export interface CateringRequestDetailProps {
  request: CateringRequest;
  existingBid?: CateringBid | null;
  existingInvoice?: CateringInvoice | null;
  truckId: string;
  truckName: string;
  isNew?: boolean;
  isLoadingInvoice?: boolean;
  computedState?: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST';
  changeOrders?: CateringChangeOrder[];
  onBack?: () => void;
  onOpenProposalBuilder?: (req: CateringRequest, bid?: CateringBid) => void;
  onViewInvoice?: (requestId: string) => void;
  onOverrideAcceptAndCreateInvoice?: (req: CateringRequest, bid: CateringBid) => void;
  onCancelEventBid?: (requestId: string, bidId?: string) => void;
  onRequestChangeOrder?: (req: CateringRequest, bid: CateringBid) => void;
  onOpenCancellationReview?: (request: CateringRequest, bid?: CateringBid) => void;
  onCancellationUpdated?: () => void;
  onDeleteRfp?: (requestId: string) => void;
  onDeclineRfp?: (requestId: string) => void;
}

function formatEventTitle(request: CateringRequest): string {
  if (request.eventTitle && request.eventTitle.trim()) {
    return request.eventTitle.trim();
  }
  const raw = (request.eventType || '').trim();
  if (!raw || raw === 'private_catering') return 'Private Catering Event';
  if (raw === 'public_street_food' || raw === 'public_event') return 'Public Food Truck Event';
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatEventTypeLabel(eventType?: string): string {
  const raw = (eventType || '').trim();
  if (!raw || raw === 'private_catering') return 'Private Catering';
  if (raw === 'public_street_food' || raw === 'public_event') return 'Public Event';
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatFriendlyDate(request: CateringRequest): string {
  const raw = request.serviceStartTime || request.eventDate || request.serviceDate || request.targetDate;
  if (!raw) return 'Date TBD';
  const datePart = String(raw).split('T')[0];
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const localDate = new Date(year, month, day);
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return datePart;
}

function formatSingleTime(rawIso?: string, fallback24 = '11:00'): string {
  const timePart = rawIso && rawIso.includes('T') ? rawIso.split('T')[1]?.slice(0, 5) : fallback24;
  const match = (timePart || fallback24).match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timePart || fallback24;
  let hours = Number(match[1]);
  const minutes = match[2];
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${period}`;
}

function formatServiceWindow(request: CateringRequest): string {
  if (!request.serviceStartTime && !request.serviceEndTime) return 'Time TBD';
  const start = formatSingleTime(request.serviceStartTime, '11:00');
  const end = formatSingleTime(request.serviceEndTime, '14:00');
  return `${start} – ${end}`;
}

function formatBudgetDisplay(request: CateringRequest): { text: string; isSpecified: boolean } {
  if (request.budgetType === 'NO_BUDGET' || !request.budgetAmount) {
    return { text: 'Not specified', isSpecified: false };
  }
  const formatted = `$${Number(request.budgetAmount).toLocaleString()}`;
  return {
    text: request.budgetType === 'PER_PERSON' ? `${formatted} / guest` : `${formatted} total`,
    isSpecified: true,
  };
}

export const CateringRequestDetail: React.FC<CateringRequestDetailProps> = ({
  request,
  existingBid,
  existingInvoice: propExistingInvoice,
  truckId,
  truckName,
  isNew,
  isLoadingInvoice = false,
  computedState,
  changeOrders = [],
  onBack,
  onOpenProposalBuilder,
  onViewInvoice,
  onOverrideAcceptAndCreateInvoice,
  onCancelEventBid,
  onRequestChangeOrder,
  onOpenCancellationReview,
  onCancellationUpdated,
  onDeleteRfp,
  onDeclineRfp,
}) => {
  const [isClarificationModalOpen, setIsClarificationModalOpen] = useState(false);
  const [messageCount, setMessageCount] = useState<number>(0);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [existingInvoice, setExistingInvoice] = useState<CateringInvoice | null>(propExistingInvoice || null);
  const [isRunOfShowOpen, setIsRunOfShowOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (propExistingInvoice && !(propExistingInvoice as any)._isUnsavedDraft) {
      setExistingInvoice(propExistingInvoice);
      return;
    }
    if (!request.id) return;
    let isMounted = true;
    cateringService.getInvoiceByRequestId(request.id).then(inv => {
      if (!isMounted) return;
      if (inv && !(inv as any)._isUnsavedDraft) {
        setExistingInvoice(inv);
      }
    }).catch(err => {
      console.warn('Could not retrieve invoice for catering request:', err);
    });
    return () => {
      isMounted = false;
    };
  }, [request.id, propExistingInvoice]);

  useEffect(() => {
    if (!request.id) return;
    const unsubscribe = cateringService.subscribeToMessagesForRequest(request.id, (msgs) => {
      setMessageCount(msgs.length);
      const unread = msgs.filter(m => m.senderType === 'CLIENT' && !m.isRead).length;
      setUnreadCount(unread);
    });
    return () => {
      unsubscribe();
    };
  }, [request.id]);

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isMoreMenuOpen]);

  const isAwarded = computedState === 'AWARDED' || request.status === 'AWARDED';
  const isSubmitted = computedState === 'SUBMITTED' || existingBid?.status === 'SUBMITTED';
  const isDraft = computedState === 'DRAFT' || existingBid?.status === 'DRAFT';
  const isCancellationPending =
    request.status === 'cancellation_pending' ||
    String(request.status || '').toUpperCase() === 'CANCELLATION_REQUESTED';
  const isRequestNew = isNew ?? (
    request.status === 'PENDING' ||
    computedState === 'NEEDS_ATTENTION' ||
    !existingBid
  );

  const isSquareSynced = Boolean(
    existingInvoice?.isSentToSquare ||
    existingInvoice?.erpSync?.square?.externalInvoiceId ||
    existingInvoice?.squareInvoiceId ||
    existingInvoice?.externalInvoiceId
  );

  const hasOfficialOwnerInvoice = Boolean(
    existingInvoice &&
    ((existingInvoice as any).invoiceCreatedByOwner ||
      (request as any).invoiceCreatedByOwner ||
      (request as any).ownerVerifiedEvent ||
      isSquareSynced ||
      existingInvoice.status === 'ISSUED' ||
      existingInvoice.status === 'PENDING_PAYMENT' ||
      existingInvoice.status === 'DEPOSIT_PAID' ||
      existingInvoice.status === 'PAID_IN_FULL' ||
      existingInvoice.status === 'paid')
  );

  const canShowInvoiceButton = Boolean(onViewInvoice && (isAwarded || hasOfficialOwnerInvoice));
  const canShowOverrideInvoice = Boolean(
    onViewInvoice &&
    !isAwarded &&
    !hasOfficialOwnerInvoice &&
    existingBid &&
    onOverrideAcceptAndCreateInvoice
  );

  const hasMoreMenuItems = Boolean(
    (!isAwarded && onCancelEventBid) ||
    onDeclineRfp ||
    onDeleteRfp ||
    canShowOverrideInvoice
  );

  const isPublicEvent = isPublicEventRequest(request);

  const statusLabel = isCancellationPending
    ? 'Cancellation requested'
    : isAwarded
    ? 'Event booked'
    : isSubmitted
    ? isPublicEvent && existingBid?.publicEventResponseMode === 'APPLY_TO_ATTEND'
      ? 'Applied to attend ($0)'
      : isPublicEvent
      ? 'Guarantee proposal sent'
      : 'Quote sent'
    : isDraft
    ? 'Draft saved'
    : isRequestNew
    ? 'New request'
    : 'Open request';

  const statusToneClass = isCancellationPending
    ? 'text-rose-700 dark:text-rose-400'
    : isAwarded || isSubmitted
    ? 'text-emerald-700 dark:text-emerald-400'
    : isDraft
    ? 'text-blue-700 dark:text-blue-400'
    : 'text-amber-700 dark:text-amber-400';

  const statusGuidance = isAwarded
    ? 'This event is confirmed on your schedule. Use Change Order if headcount or menu items change.'
    : isSubmitted
    ? isPublicEvent && existingBid?.publicEventResponseMode === 'APPLY_TO_ATTEND'
      ? 'You applied to attend this public event at no host cost ($0 — walk-up window sales). You can still update your menu or switch to a Minimum Guarantee before the host confirms.'
      : isPublicEvent && existingBid?.publicEventResponseMode === 'MINIMUM_GUARANTEE'
      ? `Your Minimum Sales Guarantee proposal of $${Number(existingBid?.minimumGuaranteeAmount ?? existingBid?.totalBidAmount ?? 0).toLocaleString()} (Deposit Hold: $${Number(existingBid?.depositHoldAmount ?? existingBid?.totalBidAmount ?? 0).toLocaleString()}) was sent to the host.`
      : `Your quote of $${Number(existingBid?.totalBidAmount || 0).toLocaleString()} was sent to the host. You can still update it before they confirm.`
    : isDraft
    ? 'Your proposal is saved as a draft. Open it when you are ready to finish and send.'
    : isPublicEvent
    ? 'Review the public event details below, then click Respond to Public Event to either Apply to Attend ($0 no host cost) or propose a Minimum Sales Guarantee package.'
    : 'Review the event details below, then send a price quote or message the host if you have questions.';

  const eventTitle = formatEventTitle(request);
  const friendlyDate = formatFriendlyDate(request);
  const serviceWindow = formatServiceWindow(request);
  const budget = formatBudgetDisplay(request);
  const hostNotes = (request.specialRequests || request.customEventDescription || '').trim();
  const dietaryItems = (request.dietaryPreferences || []).filter(Boolean);

  const handleCopyAddress = async () => {
    if (!request.eventAddress) return;
    try {
      await navigator.clipboard.writeText(request.eventAddress);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8 animate-in fade-in duration-150">
      {/* Top Bar: Simple Back Link & Quiet Overflow Menu */}
      <div className="flex items-center justify-between gap-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors min-h-[40px] pr-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Event Requests</span>
          </button>
        ) : (
          <div />
        )}

        {hasMoreMenuItems && (
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              aria-expanded={isMoreMenuOpen}
              aria-label="More options"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MoreHorizontal className="w-4 h-4" />
              <span>More</span>
            </button>

            {isMoreMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-30">
                {canShowOverrideInvoice && existingBid && onOverrideAcceptAndCreateInvoice && (
                  <button
                    type="button"
                    disabled={isLoadingInvoice}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onOverrideAcceptAndCreateInvoice(request, existingBid);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Mark Booked &amp; Create Invoice</span>
                  </button>
                )}

                {onDeclineRfp && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onDeclineRfp(request.id);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Ban className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Pass on This Request</span>
                  </button>
                )}

                {!isAwarded && onCancelEventBid && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onCancelEventBid(request.id, existingBid?.id);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Cancel My Quote</span>
                  </button>
                )}

                {onDeleteRfp && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onDeleteRfp(request.id);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Delete Request</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Title & Clear Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            <span className={`font-semibold ${statusToneClass}`}>{statusLabel}</span>
            {request.clientName && (
              <>
                <span aria-hidden="true">·</span>
                <span>From {request.clientName}</span>
              </>
            )}
            {truckName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{truckName}</span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
            {eventTitle}
          </h1>
        </div>

        {/* Focused Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsClarificationModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
            <span>Message Host</span>
            {unreadCount > 0 ? (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                ({unreadCount} new)
              </span>
            ) : messageCount > 0 ? (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                ({messageCount})
              </span>
            ) : null}
          </button>

          {isAwarded && existingBid && onRequestChangeOrder && (
            <button
              type="button"
              onClick={() => onRequestChangeOrder(request, existingBid)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4 shrink-0" />
              <span>Change Order</span>
            </button>
          )}

          {canShowInvoiceButton && isSquareSynced && (
            <button
              type="button"
              onClick={() => setIsRunOfShowOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span>Driver Sheet</span>
            </button>
          )}

          {canShowInvoiceButton && onViewInvoice && (
            <button
              type="button"
              onClick={() => onViewInvoice(request.id)}
              disabled={isLoadingInvoice}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isLoadingInvoice ? (
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <FileText className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isLoadingInvoice
                  ? 'Loading...'
                  : hasOfficialOwnerInvoice
                  ? 'View Invoice'
                  : 'Create Invoice'}
              </span>
            </button>
          )}

          {onOpenProposalBuilder && (
            <button
              type="button"
              onClick={() => onOpenProposalBuilder(request, existingBid || undefined)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                {isPublicEvent
                  ? existingBid
                    ? 'Edit Public Event Proposal'
                    : 'Respond to Public Event'
                  : existingBid
                  ? 'Edit Price Quote'
                  : 'Send Price Quote'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Plain-English Next Step Line */}
      {!isCancellationPending && (
        <div
          className={`rounded-xl px-4 py-3.5 text-sm flex flex-wrap items-center justify-between gap-3 border ${
            isAwarded || isSubmitted
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-950 dark:text-emerald-200'
              : isDraft
              ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60 text-blue-950 dark:text-blue-200'
              : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-950 dark:text-amber-200'
          }`}
        >
          <p className="leading-relaxed">{statusGuidance}</p>
          {existingBid?.publicEventResponseMode === 'APPLY_TO_ATTEND' ? (
            <span className="font-semibold tabular-nums whitespace-nowrap text-emerald-800 dark:text-emerald-300">
              Applied to Attend: $0 Host Cost
            </span>
          ) : existingBid?.publicEventResponseMode === 'MINIMUM_GUARANTEE' ? (
            <span className="font-semibold tabular-nums whitespace-nowrap">
              Min. Guarantee: ${Number(existingBid.minimumGuaranteeAmount ?? existingBid.totalBidAmount ?? 0).toLocaleString()}
            </span>
          ) : existingBid?.totalBidAmount ? (
            <span className="font-semibold tabular-nums whitespace-nowrap">
              Your quote: ${Number(existingBid.totalBidAmount).toLocaleString()}
            </span>
          ) : null}
        </div>
      )}

      {/* Host Cancellation Review Section (Only shown when cancellation is requested) */}
      {isCancellationPending && (
        <div className="bg-rose-50 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900/60 p-6 rounded-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-rose-900 dark:text-rose-200">
                Host requested to cancel this event
              </h2>
              <p className="text-sm text-rose-800 dark:text-rose-300 leading-relaxed">
                Review the cancellation notice and choose how to handle any fee or refund.
              </p>
            </div>
            {onOpenCancellationReview && (
              <button
                type="button"
                onClick={() => onOpenCancellationReview(request, existingBid || undefined)}
                className="px-4 py-2.5 min-h-[44px] bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Review Cancellation
              </button>
            )}
          </div>

          <div className="border-t border-rose-200/70 dark:border-rose-900/50 pt-4">
            <OwnerEventCardCancellationUI
              event={{
                id: request.id,
                client_name: request.clientName,
                event_date: request.eventDate || request.serviceStartTime || '',
                location_name: request.locationName || request.eventAddress,
                status: 'cancellation_pending',
                assigned_vendor_ids: request.assigned_vendor_ids || [truckId],
                vendors_approved: request.vendors_approved || [],
                vendors_fee_approved: request.vendors_fee_approved || [],
                vendors_denied: request.vendors_denied || [],
                cancellation_reason: request.cancellationReason,
                owner_reason_notes: request.owner_reason_notes || {}
              }}
              activeVendorId={truckId}
              onVoteComplete={onCancellationUpdated}
            />
          </div>
        </div>
      )}

      {/* Essential Event Facts: One Clean Divided Strip */}
      <section
        aria-label="Event summary"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Date</div>
          <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {friendlyDate}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Serving Time</div>
          <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {serviceWindow}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Guests</div>
          <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {request.headcount ? `${request.headcount} people` : 'TBD'}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Host Budget</div>
          <div
            className={`text-base sm:text-lg font-semibold mt-1 tabular-nums ${
              budget.isSpecified
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {budget.text}
          </div>
        </div>
      </section>

      {/* Clean Structured Event Details: Single Elevation, Hairline Dividers */}
      <section
        aria-label="Event details"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800"
      >
        {/* Location */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">Location</h2>
            {request.locationName && request.locationName !== request.eventAddress && (
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {request.locationName}
              </p>
            )}
            <p className="text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
              {request.eventAddress || 'Address not provided yet'}
            </p>
          </div>

          {request.eventAddress && (
            <button
              type="button"
              onClick={handleCopyAddress}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
            >
              {copiedAddress ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Address</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Host */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">Host</h2>
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {request.clientName || 'Event Host'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {formatEventTypeLabel(request.eventType)} · Need parking, power, or setup details? Send a message.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsClarificationModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
          >
            <span>Ask a question</span>
          </button>
        </div>

        {/* Food & Allergies */}
        <div className="p-6 space-y-1.5">
          <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">Food &amp; Allergies</h2>
          {dietaryItems.length > 0 || request.drinksNeeded ? (
            <p className="text-base text-slate-900 dark:text-slate-100 leading-relaxed">
              {[
                ...dietaryItems,
                ...(request.drinksNeeded ? ['Drinks requested'] : []),
              ].join(' · ')}
            </p>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No allergies or special food requests listed.
            </p>
          )}
        </div>

        {/* Host Notes (Only shown if present) */}
        {hostNotes && (
          <div className="p-6 space-y-1.5">
            <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes from Host</h2>
            <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {hostNotes}
            </p>
          </div>
        )}

        {/* Change Orders (Only shown when awarded & present) */}
        {isAwarded && changeOrders.length > 0 && (
          <div className="p-6 space-y-3">
            <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Change Orders ({changeOrders.length})
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {changeOrders.map(co => (
                <div key={co.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="font-medium text-slate-900 dark:text-white tabular-nums">
                    Order #{co.changeOrderNumber} ·{' '}
                    <span className={co.status === 'CLIENT_APPROVED' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                      {(co.status || 'PENDING').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 tabular-nums">
                    Change: {co.deltaAmount >= 0 ? `+$${co.deltaAmount}` : `-$${Math.abs(co.deltaAmount)}`} · New total: ${co.adjustedContractTotal}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Message / Clarification Modal */}
      {isClarificationModalOpen && (
        <ClarificationRequestModal
          isOpen={isClarificationModalOpen}
          onClose={() => setIsClarificationModalOpen(false)}
          request={request}
          truckId={truckId}
          truckName={truckName}
          onOpenProposalBuilder={(req) => {
            setIsClarificationModalOpen(false);
            onOpenProposalBuilder?.(req, existingBid || undefined);
          }}
          onMessageSent={() => {
            // Live subscription updates counts automatically
          }}
        />
      )}

      {/* Driver Run of Show Modal */}
      {existingInvoice && (
        <RunOfShowModal
          isOpen={isRunOfShowOpen}
          onClose={() => setIsRunOfShowOpen(false)}
          invoice={existingInvoice}
        />
      )}
    </div>
  );
};

export default CateringRequestDetail;
