import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  collection,
  query,
  where,
  onSnapshot,
  getDocs
} from 'firebase/firestore';
import {
  MessageSquare,
  X,
  Volume2,
  VolumeX,
  Bell,
  Send,
  ExternalLink,
  CheckCircle2
} from 'lucide-react';
import { db, useAuth } from '../../firebase';
import { Conversation } from '../../types';
import { messagingService } from '../../services/messagingService';
import { audioChime } from '../../utils/audioChime';
import { isQuotaError, isQuotaExhausted, markQuotaExhausted } from '../../services/quotaFallbackService';

interface IncomingMessagePopup {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  truckId?: string;
  truckName?: string;
  text: string;
  receivedAt: number;
  conversation: Conversation;
}

function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') {
    try {
      return val.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof val?.seconds === 'number') {
    return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1e6);
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function LiveMessengerPopupToast() {
  const { currentUser, userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [popups, setPopups] = useState<IncomingMessagePopup[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [repliedIds, setRepliedIds] = useState<Record<string, boolean>>({});
  const [isMuted, setIsMuted] = useState<boolean>(() => audioChime.isAudioMuted());
  const [ownedTruckIds, setOwnedTruckIds] = useState<string[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });

  const currentUserRole =
    userProfile?.role ||
    role ||
    (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');

  // Track latest known message timestamp per conversation so initial load never spams popups
  const seenConvTimestampsRef = useRef<Map<string, number>>(new Map());
  const isInitialSnapshotRef = useRef<boolean>(true);
  const locationRef = useRef(location);
  locationRef.current = location;

  // Load owned truck IDs for truck owners / super admins so messages sent to a truck ID also trigger popups
  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) {
      setOwnedTruckIds([]);
      return;
    }

    if (currentUserRole !== 'truck_owner' && currentUserRole !== 'super_admin') {
      setOwnedTruckIds([]);
      return;
    }

    let cancelled = false;
    getDocs(query(collection(db, 'trucks'), where('ownerId', '==', currentUser.uid)))
      .then((snap) => {
        if (!cancelled) {
          setOwnedTruckIds(snap.docs.map((d) => d.id));
        }
      })
      .catch((err) => {
        if (isQuotaError(err)) markQuotaExhausted();
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, currentUserRole]);

  const getInboxUrl = useCallback(
    (conversationId: string) => {
      const encoded = encodeURIComponent(conversationId);
      if (currentUserRole === 'truck_owner' || currentUserRole === 'super_admin') {
        return `/portal?tab=messenger&convId=${encoded}`;
      }
      if (currentUserRole === 'foodie') {
        return `/dashboard/foodie?tab=messages&convId=${encoded}`;
      }
      return `/messenger?convId=${encoded}`;
    },
    [currentUserRole]
  );

  const handleDismiss = useCallback((popupId: string) => {
    setPopups((prev) => prev.filter((p) => p.id !== popupId));
  }, []);

  const handleOpenMessenger = useCallback(
    (popup: IncomingMessagePopup) => {
      handleDismiss(popup.id);
      navigate(getInboxUrl(popup.conversationId));
    },
    [handleDismiss, navigate, getInboxUrl]
  );

  const handleToggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = audioChime.toggleAudioMute();
    setIsMuted(nextMuted);
  }, []);

  const handleRequestBrowserPermission = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        audioChime.unlockAudio();
      }
    } catch {
      // Ignore permission prompt errors
    }
  }, []);

  const handleQuickReply = useCallback(
    async (e: React.FormEvent, popup: IncomingMessagePopup) => {
      e.preventDefault();
      e.stopPropagation();
      const draft = (replyDrafts[popup.id] || '').trim();
      if (!draft || !currentUser?.uid || sendingReplyId) return;

      setSendingReplyId(popup.id);
      try {
        const senderName =
          userProfile?.name ||
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          'User';

        const senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin' =
          currentUserRole === 'truck_owner'
            ? 'truck_owner'
            : currentUserRole === 'super_admin'
              ? 'super_admin'
              : currentUserRole === 'location_admin'
                ? 'location_admin'
                : 'foodie';

        await messagingService.sendMessage({
          conversationId: popup.conversationId,
          text: draft,
          senderId: currentUser.uid,
          senderName,
          senderRole,
          senderAvatar: currentUser.photoURL || '',
          recipientId: popup.senderId || popup.conversation.senderId || '',
          recipientName: popup.senderName || 'Participant',
          truckId: popup.truckId || popup.conversation.truckId || ''
        });

        setReplyDrafts((prev) => ({ ...prev, [popup.id]: '' }));
        setRepliedIds((prev) => ({ ...prev, [popup.id]: true }));
        setTimeout(() => {
          handleDismiss(popup.id);
        }, 1400);
      } catch (err) {
        console.error('[LiveMessengerPopupToast] Quick reply failed:', err);
      } finally {
        setSendingReplyId(null);
      }
    },
    [replyDrafts, currentUser, userProfile, currentUserRole, sendingReplyId, handleDismiss]
  );

  // Real-time Firestore listener on conversations for this signed-in user
  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) {
      setPopups([]);
      seenConvTimestampsRef.current.clear();
      isInitialSnapshotRef.current = true;
      return;
    }

    const emailLower = (currentUser.email || userProfile?.email || '').trim().toLowerCase();
    const participantKeys = Array.from(
      new Set(
        [
          currentUser.uid,
          emailLower,
          ...ownedTruckIds,
          `truck_${currentUser.uid}`
        ].filter(Boolean)
      )
    ).slice(0, 10);

    if (participantKeys.length === 0) return;

    seenConvTimestampsRef.current.clear();
    isInitialSnapshotRef.current = true;

    const q =
      participantKeys.length === 1
        ? query(collection(db, 'conversations'), where('participants', 'array-contains', participantKeys[0]))
        : query(collection(db, 'conversations'), where('participants', 'array-contains-any', participantKeys));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (isInitialSnapshotRef.current) {
          snapshot.docs.forEach((docSnap) => {
            const data = docSnap.data();
            const ts = Math.max(getTimestampMs(data.lastMessageAt), getTimestampMs(data.updatedAt));
            seenConvTimestampsRef.current.set(docSnap.id, ts);
          });
          isInitialSnapshotRef.current = false;
          return;
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added' && change.type !== 'modified') return;

          const conv = { id: change.doc.id, ...change.doc.data() } as Conversation;
          const latestTs = Math.max(getTimestampMs(conv.lastMessageAt), getTimestampMs(conv.updatedAt), Date.now());
          const prevTs = seenConvTimestampsRef.current.get(conv.id) || 0;

          // Only alert when a newer message actually arrives
          if (latestTs <= prevTs && change.type === 'modified') return;
          seenConvTimestampsRef.current.set(conv.id, latestTs);

          // Ignore messages sent by the current user themselves
          const senderId = (conv.senderId || '').trim();
          if (
            senderId === currentUser.uid ||
            (emailLower && senderId.toLowerCase() === emailLower)
          ) {
            return;
          }

          const messageText = (conv.lastMessage || '').trim();
          if (
            !messageText ||
            messageText === 'Conversation started' ||
            messageText === 'Direct live chat thread opened with foodie follower.'
          ) {
            return;
          }

          // Suppress popup ONLY if the user is actively focused inside the Live Messenger inbox page
          const loc = locationRef.current;
          const isViewingMessenger =
            document.visibilityState === 'visible' &&
            (loc.pathname.startsWith('/messenger') ||
              (loc.pathname.startsWith('/portal') && loc.search.includes('tab=messenger')) ||
              (loc.pathname.startsWith('/dashboard/foodie') && loc.search.includes('tab=messages')));

          if (isViewingMessenger) return;

          const senderName = conv.senderName || conv.truckName || 'New Message';
          const popupId = `${conv.id}_${latestTs}`;

          // 1. Play audible chime
          audioChime.playBookingRequestChime();

          // 2. Native OS Browser Notification when tab is backgrounded
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted' &&
            document.visibilityState === 'hidden'
          ) {
            try {
              const notif = new Notification(`💬 ${senderName}`, {
                body: messageText.length > 120 ? `${messageText.slice(0, 120)}...` : messageText,
                icon: '/favicon.ico',
                tag: `live_msg_${conv.id}`
              });
              notif.onclick = () => {
                window.focus();
                navigate(getInboxUrl(conv.id));
              };
            } catch {
              // Ignore browser notification errors
            }
          }

          // 3. Push in-app popup card (dedupe by conversationId, keep max 3 visible)
          setPopups((prev) => {
            const filtered = prev.filter((p) => p.conversationId !== conv.id);
            const nextPopup: IncomingMessagePopup = {
              id: popupId,
              conversationId: conv.id,
              senderId,
              senderName,
              truckId: conv.truckId,
              truckName: conv.truckName,
              text: messageText,
              receivedAt: Date.now(),
              conversation: conv
            };
            return [nextPopup, ...filtered].slice(0, 3);
          });
        });
      },
      (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.debug('[LiveMessengerPopupToast] Listener notice:', err);
        }
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid, currentUser?.email, userProfile?.email, ownedTruckIds, navigate, getInboxUrl]);

  // Auto-dismiss popups after 25 seconds (pauses while hovered or typing a quick reply)
  useEffect(() => {
    if (popups.length === 0) return;

    const timer = setInterval(() => {
      const now = Date.now();
      setPopups((prev) =>
        prev.filter((p) => {
          if (hoveredId === p.id) return true;
          if ((replyDrafts[p.id] || '').trim().length > 0) return true;
          return now - p.receivedAt < 25000;
        })
      );
    }, 2000);

    return () => clearInterval(timer);
  }, [popups.length, hoveredId, replyDrafts]);

  if (!currentUser || popups.length === 0) return null;

  return (
    <aside
      aria-label="Live Messenger incoming alerts"
      className="fixed top-16 sm:top-20 right-3 left-3 sm:left-auto sm:right-5 z-[60] sm:w-[390px] flex flex-col gap-2.5 pointer-events-none"
    >
      {popups.map((popup) => {
        const isReplied = Boolean(repliedIds[popup.id]);
        const isSending = sendingReplyId === popup.id;
        const draft = replyDrafts[popup.id] || '';

        return (
          <div
            key={popup.id}
            onMouseEnter={() => setHoveredId(popup.id)}
            onMouseLeave={() => setHoveredId((prev) => (prev === popup.id ? null : prev))}
            className="pointer-events-auto bg-white dark:bg-slate-900 rounded-2xl border-2 border-indigo-500/80 shadow-2xl shadow-indigo-950/20 overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200"
          >
            {/* Header Bar */}
            <div className="bg-gradient-to-r from-indigo-600 to-emerald-600 px-3.5 py-2 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                </span>
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider truncate">
                  New Live Message
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {browserPermission === 'default' && (
                  <button
                    type="button"
                    onClick={handleRequestBrowserPermission}
                    title="Enable desktop popup notifications even when tab is minimized"
                    className="p-1 rounded-lg hover:bg-white/20 transition-colors text-white/90"
                  >
                    <Bell className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={isMuted ? 'Unmute message chime' : 'Mute message chime'}
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors text-white/90"
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDismiss(popup.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-lg hover:bg-white/20 transition-colors text-white/90"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Message Preview */}
            <div className="p-3.5 space-y-2.5">
              <div
                onClick={() => handleOpenMessenger(popup)}
                className="flex items-start gap-2.5 cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold text-sm flex items-center justify-center shrink-0">
                  {popup.senderName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 transition-colors">
                      {popup.senderName}
                    </p>
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      Just now
                    </span>
                  </div>
                  {popup.truckName && popup.truckName !== popup.senderName && (
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      Re: {popup.truckName}
                    </p>
                  )}
                  <p className="text-xs text-slate-700 dark:text-slate-200 mt-1 line-clamp-2 leading-relaxed">
                    {popup.text}
                  </p>
                </div>
              </div>

              {/* Inline Quick Reply or Confirmation */}
              {isReplied ? (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Reply sent!</span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => handleQuickReply(e, popup)}
                  className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [popup.id]: e.target.value }))
                    }
                    placeholder="Quick reply..."
                    className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || isSending}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>{isSending ? '...' : 'Send'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMessenger(popup)}
                    title="Open full Live Messenger"
                    className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
}
