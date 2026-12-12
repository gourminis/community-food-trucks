import React, { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { cateringService } from '../../services/cateringService';
import { CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from '../../services/quotaFallbackService';

interface CateringEvent {
  id: string;
  client_name: string;
  event_date: string;
  status: 'cancellation_pending' | 'cancelled' | 'active';
  assigned_vendor_ids: string[];
  cancellation_reason?: string;
  cancellation_requested_at?: string;
  // Flat storage arrays to track responses cleanly without nested object mapping bugs
  vendors_approved?: string[];
  vendors_denied?: string[];
}

export default function OwnerCancellationQueue({ activeVendorId }: { activeVendorId: string }) {
  const [pendingEvents, setPendingEvents] = useState<CateringEvent[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [alertNotice, setAlertNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    if (!activeVendorId || isQuotaExhausted()) return;

    // Direct, flat query for pending cancellations
    try {
      const q = query(
        collection(db, 'catering_events'),
        where('status', '==', 'cancellation_pending')
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const events: CateringEvent[] = [];
        snapshot.forEach((docSnapshot) => {
          const data = docSnapshot.data() as CateringEvent & { isDispatchedBeforeCancellation?: boolean };
          if (data.isDispatchedBeforeCancellation === false) return;
          // Verify current truck vendor is assigned to the event array before displaying
          if (data.assigned_vendor_ids && data.assigned_vendor_ids.includes(activeVendorId)) {
            events.push({ ...data, id: docSnapshot.id });
          }
        });
        setPendingEvents(events);
      }, (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn("Firestore real-time subscription notice:", err);
        }
      });

      return () => unsubscribe();
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
    }
  }, [activeVendorId]);

  const handleProcessVote = async (eventId: string, isApproval: boolean) => {
    if (!activeVendorId || isSubmitting) return;
    setIsSubmitting(eventId);
    setErrorBanner(null);

    try {
      const choice = isApproval ? 'approve' : 'deny';
      const result = await cateringService.onUpdateEventTransaction(
        eventId,
        activeVendorId,
        choice
      );
      
      setAlertNotice({ type: 'success', message: result.message });
    } catch (error: any) {
      console.error("Transaction processing error:", error);
      setAlertNotice({ type: 'error', message: error?.message || "Database synchronization transaction timed out." });
    } finally {
      setIsSubmitting(null);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto bg-slate-900 text-slate-100 rounded-xl shadow-2xl">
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

      <div className="flex items-center space-x-3 border-b border-slate-800 pb-4 mb-6">
        <AlertTriangle className="h-6 w-6 text-amber-500" />
        <h2 className="text-xl font-bold tracking-tight">Vendor Multi-Truck Cancellation Desk</h2>
      </div>

      {errorBanner && (
        <div className="mb-6 p-4 bg-rose-950/40 border border-rose-800 text-rose-200 rounded-lg text-sm">
          {errorBanner}
        </div>
      )}

      {pendingEvents.length === 0 ? (
        <div className="text-center py-12 text-slate-500 border border-dashed border-slate-800 rounded-xl">
          No pending client cancellation requests require authorization.
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {pendingEvents.map((event) => {
            const hasApproved = event.vendors_approved?.includes(activeVendorId);
            const hasDenied = event.vendors_denied?.includes(activeVendorId);

            return (
              <div key={event.id} className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="font-semibold text-lg text-slate-200">{event.client_name}</h3>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      Awaiting Response
                    </span>
                  </div>
                  
                  <div className="space-y-1.5 text-sm text-slate-400 mb-4">
                    <p><strong className="text-slate-300">Event Date:</strong> {new Date(event.event_date).toLocaleDateString()}</p>
                    <p><strong className="text-slate-300">Tracking Reference:</strong> <span className="font-mono text-xs text-indigo-400">{event.id}</span></p>
                    {event.cancellation_reason && (
                      <p className="mt-3 p-3 bg-slate-900/60 rounded border border-slate-800 text-slate-300 italic">
                        "{event.cancellation_reason}"
                      </p>
                    )}
                  </div>

                  <div className="border-t border-slate-900 pt-4 mb-5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">Consensus Status Monitor</h4>
                    <div className="flex flex-wrap gap-2">
                      {event.assigned_vendor_ids?.map((vendorId) => {
                        const approved = event.vendors_approved?.includes(vendorId);
                        const denied = event.vendors_denied?.includes(vendorId);

                        return (
                          <div key={vendorId} className="flex items-center space-x-1.5 bg-slate-900 px-2.5 py-1 rounded border border-slate-800 text-xs">
                            <span className="text-slate-400 font-mono">Truck {vendorId.substring(0,4)}</span>
                            {approved && <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />}
                            {denied && <XCircle className="h-3.5 w-3.5 text-rose-500" />}
                            {!approved && !denied && <Clock className="h-3.5 w-3.5 text-amber-500 animate-pulse" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-3 pt-3 border-t border-slate-900">
                  <button
                    type="button"
                    disabled={isSubmitting !== null || hasDenied}
                    onClick={() => handleProcessVote(event.id, false)}
                    className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-rose-800 rounded-lg text-sm font-medium text-rose-200 bg-rose-950/20 hover:bg-rose-900/30 focus:outline-none disabled:opacity-40 transition-colors"
                  >
                    Reject & Maintain
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting !== null || hasApproved}
                    onClick={() => handleProcessVote(event.id, true)}
                    className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none disabled:opacity-40 transition-colors"
                  >
                    Authorize Release
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
