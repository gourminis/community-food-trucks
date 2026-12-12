import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot
} from 'firebase/firestore';
import { db } from '../../firebase';
import { cateringService } from '../../services/cateringService';
import { 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Calendar, 
  Loader2 
} from 'lucide-react';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from '../../services/quotaFallbackService';

interface CateringEvent {
  id: string;
  client_name: string;
  event_date: string;
  status: 'cancellation_pending' | 'cancelled' | 'active';
  vendor_cancellation_approvals: Record<string, 'pending' | 'approved' | 'denied'>;
  cancellation_reason?: string;
  total_payout_share: number;
  assigned_vendor_ids: string[];
}

interface OwnerCancellationQueueProps {
  activeVendorId: string;
}

export function OwnerCancellationQueue({ activeVendorId }: OwnerCancellationQueueProps) {
  const [events, setEvents] = useState<CateringEvent[]>([]);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [alertNotice, setAlertNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!activeVendorId || isQuotaExhausted()) return;

    try {
      const q = query(
        collection(db, 'catering_events'),
        where('status', '==', 'cancellation_pending')
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const pendingEvents: CateringEvent[] = [];
        snapshot.forEach((doc) => {
          const data = doc.data() as CateringEvent & { isDispatchedBeforeCancellation?: boolean };
          if (data.isDispatchedBeforeCancellation === false) return;
          if (!Array.isArray(data.assigned_vendor_ids) || !data.assigned_vendor_ids.includes(activeVendorId)) return;
          // Client-side filter for active vendor
          if (data.vendor_cancellation_approvals && data.vendor_cancellation_approvals[activeVendorId]) {
            pendingEvents.push({ ...data, id: doc.id });
          }
        });
        setEvents(pendingEvents);
      }, (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        }
      });

      return () => unsubscribe();
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
    }
  }, [activeVendorId]);

  const handleVote = async (eventId: string, decision: 'approved' | 'denied') => {
    setLoading((prev) => ({ ...prev, [eventId]: true }));
    setAlertNotice(null);
    try {
      const resolutionDecision = decision === 'approved' ? 'accept_full' : 'reject';
      const result = await cateringService.respondToCancellationRequest(
        eventId,
        activeVendorId,
        resolutionDecision
      );
      setAlertNotice({ type: 'success', message: result.message });
    } catch (error) {
      console.error('Transaction failed:', error);
      setAlertNotice({ type: 'error', message: 'Failed to process cancellation vote. Please try again.' });
    } finally {
      setLoading((prev) => ({ ...prev, [eventId]: false }));
    }
  };

  if (events.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
        <p>No pending cancellation requests found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {alertNotice && (
        <div className={`p-4 mb-4 text-sm rounded-lg border transition-all ${
          alertNotice.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-800 text-emerald-200' 
            : 'bg-rose-950/40 border-rose-800 text-rose-200'
        }`}>
          <div className="flex justify-between items-center">
            <span>{alertNotice.message}</span>
            <button type="button" onClick={() => setAlertNotice(null)} className="font-bold ml-2 hover:opacity-70">✕</button>
          </div>
        </div>
      )}

      <h2 className="text-xl font-bold text-slate-900">Cancellation Approval Queue</h2>
      <div className="grid gap-4">
        {events.map((event) => (
          <div key={event.id} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-semibold text-lg text-slate-900">{event.client_name}</h3>
                <div className="flex items-center gap-4 text-sm text-slate-500 mt-1">
                  <span className="flex items-center gap-1"><Calendar size={16} /> {event.event_date}</span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-500">Payout Share</p>
                <p className="font-bold text-slate-900">${event.total_payout_share.toFixed(2)}</p>
              </div>
            </div>

            {event.cancellation_reason && (
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-sm text-slate-700">
                <p className="font-medium">Reason:</p>
                {event.cancellation_reason}
              </div>
            )}

            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">Vendor Consensus:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(event.vendor_cancellation_approvals).map(([vId, status]) => (
                  <span 
                    key={vId}
                    className={`px-2 py-1 rounded text-xs font-bold ${
                      status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 
                      status === 'denied' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {vId === activeVendorId ? 'You' : vId.substring(0, 6)}: {status.toUpperCase()}
                  </span>
                ))}
              </div>
            </div>

            {event.vendor_cancellation_approvals[activeVendorId] === 'pending' && (
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => handleVote(event.id, 'approved')}
                  disabled={loading[event.id]}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-sm transition disabled:opacity-50"
                >
                  {loading[event.id] ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                  Authorize Cancellation
                </button>
                <button
                  onClick={() => handleVote(event.id, 'denied')}
                  disabled={loading[event.id]}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold text-sm transition disabled:opacity-50"
                >
                  {loading[event.id] ? <Loader2 className="animate-spin" size={16} /> : <XCircle size={16} />}
                  Reject & Maintain
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
