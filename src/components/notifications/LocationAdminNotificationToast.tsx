import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../firebase';
import { useLocations } from '../../hooks/useFirestore';
import { BookingRequest } from '../../types';
import { audioChime } from '../../utils/audioChime';
import { 
  Truck, 
  MapPin, 
  Calendar, 
  Clock, 
  CheckCircle, 
  X, 
  Volume2, 
  VolumeX, 
  Bell, 
  ChevronRight,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface LocationAdminNotificationToastProps {
  onReviewRequest?: (bookingRequest: BookingRequest) => void;
}

export function LocationAdminNotificationToast({ onReviewRequest }: LocationAdminNotificationToastProps) {
  const { currentUser, role } = useAuth();
  const { data: locations } = useLocations();
  const navigate = useNavigate();

  const [activeToast, setActiveToast] = useState<BookingRequest | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => audioChime.isAudioMuted());
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });
  
  // Track already seen IDs so we only alert on genuinely new incoming items
  const seenRequestIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);
  const dismissTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Check if current user is an admin or location manager
  const isAdminOrManager = Boolean(
    currentUser && (
      role === 'super_admin' ||
      role === 'location_admin'
    )
  );

  // User's managed location IDs (empty means all if platform admin)
  const managedLocationIds = React.useMemo(() => {
    if (!currentUser) return [];
    if (role === 'super_admin') return locations.map(l => l.id);
    
    // Filter locations managed by this user
    return locations
      .filter(l => 
        l.managerUserId === currentUser.uid ||
        l.primaryManagerUid === currentUser.uid ||
        (l.coManagerUserIds && l.coManagerUserIds.includes(currentUser.uid)) ||
        l.managerEmail?.toLowerCase() === currentUser.email?.toLowerCase()
      )
      .map(l => l.id);
  }, [currentUser, role, locations]);

  // Request browser notification permission
  const handleRequestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        audioChime.unlockAudio();
      }
    } catch (e) {
      console.debug('Permission request error:', e);
    }
  }, []);

  // Toggle chime sound
  const handleToggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const newMuted = audioChime.toggleAudioMute();
    setIsMuted(newMuted);
  }, []);

  // Dismiss current toast
  const handleDismissToast = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  // Review & Approve Action: Open Dashboard / Request modal
  const handleReviewAction = useCallback((req: BookingRequest) => {
    handleDismissToast();
    if (onReviewRequest) {
      onReviewRequest(req);
    } else {
      navigate(`/admin/locations?tab=inbox&reqId=${req.id}`);
    }
  }, [onReviewRequest, navigate, handleDismissToast]);

  // Real-time Firestore onSnapshot for pending booking_requests
  useEffect(() => {
    if (!currentUser) return;

    const colRef = collection(db, 'booking_requests');
    const q = query(colRef, where('status', '==', 'pending'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const changes = snapshot.docChanges();

        if (isInitialLoadRef.current) {
          // Record existing pending request IDs on initial load so we don't spam toasts
          snapshot.docs.forEach(d => seenRequestIdsRef.current.add(d.id));
          isInitialLoadRef.current = false;
          return;
        }

        changes.forEach((change) => {
          if (change.type === 'added') {
            const reqData = { id: change.doc.id, ...change.doc.data() } as BookingRequest;

            // Ignore private catering/RFP inquiries in location admin spot booking alerts
            if (reqData.requestType === 'rfp_catering_inquiry') return;

            // Check if this request has already triggered a toast
            if (seenRequestIdsRef.current.has(reqData.id)) return;
            seenRequestIdsRef.current.add(reqData.id);

            // Verify if user manages this location (or is platform admin)
            const isRelevant = 
              role === 'super_admin' ||
              managedLocationIds.length === 0 || // Fallback if locations not assigned yet
              (reqData.locationId && managedLocationIds.includes(reqData.locationId));

            if (isRelevant) {
              // 1. Play synthesized audio chime
              audioChime.playBookingRequestChime();

              // 2. Dispatch OS Browser Notification if backgrounded
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted' &&
                document.visibilityState === 'hidden'
              ) {
                try {
                  const locObj = locations.find(l => l.id === reqData.locationId);
                  const notif = new Notification('🚚 New Food Truck Spot Request!', {
                    body: `${reqData.truckName || 'A Food Truck'} requested a spot at ${locObj?.name || 'your property'} for ${reqData.targetDate}.`,
                    icon: '/favicon.ico',
                    tag: reqData.id
                  });
                  notif.onclick = () => {
                    window.focus();
                    handleReviewAction(reqData);
                  };
                } catch (e) {
                  console.debug('Browser notification error:', e);
                }
              }

              // 3. Show In-App Toast
              setActiveToast(reqData);
            }
          }
        });
      },
      (err) => {
        console.debug('[LocationAdminNotificationToast] Snapshot warning:', err);
      }
    );

    return () => unsubscribe();
  }, [currentUser, role, managedLocationIds, locations, handleReviewAction]);

  // Auto-dismiss toast timer (12 seconds)
  useEffect(() => {
    if (!activeToast) return;

    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }

    dismissTimerRef.current = setTimeout(() => {
      setActiveToast(null);
    }, 12000);

    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [activeToast]);

  if (!activeToast) return null;

  const targetLocation = locations.find(l => l.id === activeToast.locationId);
  const locationDisplayName = targetLocation?.name || 'Commercial Hub Property';

  return (
    <aside
      aria-label="Real-time notifications"
      className="fixed bottom-5 right-5 z-50 max-w-md w-full animate-in fade-in slide-in-from-bottom-5 duration-300 pointer-events-auto"
    >
      <div 
        onClick={() => handleReviewAction(activeToast)}
        className="group relative bg-slate-900/95 text-white p-4 sm:p-5 rounded-3xl border-2 border-amber-400/80 shadow-2xl backdrop-blur-xl transition-all hover:border-amber-300 hover:scale-[1.01] cursor-pointer overflow-hidden"
      >
        {/* Glow ambient background */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-amber-500/20 rounded-full blur-2xl pointer-events-none" />
        
        {/* Header Ribbon */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              New Spot Booking Alert
            </span>
          </div>

          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {/* Audio chime toggle */}
            <button
              type="button"
              onClick={handleToggleMute}
              className={`p-1.5 rounded-xl transition-colors ${
                isMuted 
                  ? 'text-slate-400 hover:text-white bg-white/5 hover:bg-white/10' 
                  : 'text-amber-300 hover:text-amber-200 bg-amber-500/20'
              }`}
              title={isMuted ? 'Unmute notification chime' : 'Mute notification chime'}
              aria-label={isMuted ? 'Unmute notification chime' : 'Mute notification chime'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            {/* Dismiss button */}
            <button
              type="button"
              onClick={handleDismissToast}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 transition-colors"
              title="Dismiss notification"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Truck & Location Info */}
        <div className="space-y-2">
          <div>
            <h4 className="text-base font-black text-white group-hover:text-amber-300 transition-colors flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">{activeToast.truckName || 'Food Truck Operator'}</span>
            </h4>
            <p className="text-xs text-slate-300 flex items-center gap-1 mt-0.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate font-semibold">{locationDisplayName}</span>
            </p>
          </div>

          {/* Schedule Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-slate-200 font-bold flex items-center gap-1 text-[11px]">
              <Calendar className="w-3 h-3 text-amber-400" />
              {activeToast.targetDate}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-slate-200 font-bold flex items-center gap-1 text-[11px]">
              <Clock className="w-3 h-3 text-amber-400" />
              {activeToast.targetTimeSlot || 'Lunch Shift'}
            </span>
          </div>

          {activeToast.notes && (
            <p className="text-[11px] text-slate-400 line-clamp-1 italic bg-white/5 px-2.5 py-1 rounded-lg">
              "{activeToast.notes}"
            </p>
          )}
        </div>

        {/* Action Button */}
        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-medium">
            Awaiting your stall approval
          </span>
          <button
            type="button"
            onClick={() => handleReviewAction(activeToast)}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-all shadow-md group-hover:scale-105"
          >
            <span>Review & Approve</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress Countdown Bar */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10">
          <div className="h-full bg-amber-400/80 animate-[shrink_12s_linear_forwards]" />
        </div>
      </div>
    </aside>
  );
}
