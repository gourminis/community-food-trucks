import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { db, useAuth } from '../firebase';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from '../services/quotaFallbackService';

export function OwnerDashboardView() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [pendingActionCount, setPendingActionCount] = useState(0);

  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) return;

    try {
      const q = query(
        collection(db, "catering_events"),
        where("status", "==", "cancellation_pending")
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        let count = 0;
        snapshot.forEach((doc) => {
          const data = doc.data();
          const eventType = data.eventType || 'private_catering';
          if (eventType === 'public_street_food') return; // Exclude public street food from catering cancellation desk

          const vendorIds = data.assigned_vendor_ids || [];
          const approved = data.vendors_approved || [];
          const denied = data.vendors_denied || [];

          if (
            vendorIds.includes(currentUser.uid) &&
            !approved.includes(currentUser.uid) &&
            !denied.includes(currentUser.uid)
          ) {
            count++;
          }
        });
        setPendingActionCount(count);
      }, (error) => {
        if (isQuotaError(error)) {
          markQuotaExhausted();
        }
      });

      return () => unsubscribe();
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
    }
  }, [currentUser?.uid]);

  return (
    <div className="space-y-6">
      {/* Urgent Action Required: Client Cancellation Requests Pending */}
      {pendingActionCount > 0 && (
        <div className="mb-6 p-4 bg-amber-950/40 border-2 border-amber-500 rounded-xl shadow-lg animate-pulse flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500 rounded-lg text-slate-900">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-amber-400 text-sm sm:text-base">Urgent Action Required: Client Cancellation Requests Pending</h4>
              <p className="text-xs text-slate-300 mt-0.5">
                You have {pendingActionCount} multi-truck catering event(s) awaiting your operational confirmation vote.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/portal?tab=catering')}
            className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 border border-transparent text-xs font-semibold rounded-lg text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors shadow-sm focus:outline-none"
          >
            Open Cancellation Desk
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Placeholder for other dashboard content */}
      <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">Dashboard Overview</h3>
        <p className="text-sm text-slate-600 mt-2">Welcome to your owner dashboard. Use the sidebar to manage your trucks, locations, and catering opportunities.</p>
      </div>
    </div>
  );
}
