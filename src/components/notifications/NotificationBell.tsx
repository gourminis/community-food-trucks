import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bell,
  Check,
  X,
  AlertTriangle,
  FileText,
  RefreshCw,
  Info,
  ExternalLink,
  MessageSquare,
  UtensilsCrossed,
  UserPlus,
  Zap,
  CheckCircle2,
  XCircle,
  MapPin,
  Calendar,
  Users,
  DollarSign,
  Trash2,
  ArrowUpRight,
  ChevronRight,
  ShieldCheck,
  Truck,
  Building
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, useAuth } from '../../firebase';
import { notificationService, CateringNotification } from '../../services/notificationService';
import { ownerNotificationService } from '../../services/ownerNotificationService';
import { adminNotificationService } from '../../services/adminNotificationService';
import { truckService } from '../../services/truckService';
import { locationService } from '../../services/locationService';
import {
  OwnerNotification,
  AdminNotification,
  BookingRequest,
  Location
} from '../../types';

export interface NotificationBellProps {
  recipientId?: string;
  role?: 'owner' | 'client' | 'all' | 'super_admin' | 'location_admin';
  variant?: 'icon' | 'pill';
  className?: string;
  onSelectNotification?: (notification: CateringNotification) => void;
  onSelectCateringRequest?: (requestId: string) => void;
  onSelectRequest?: (requestId: string) => void;
  onSelectAwardedInvoice?: (requestId: string) => void;
  onSelectCancellation?: (requestId: string) => void;
  onSelectUserJoin?: (userId?: string, email?: string) => void;
  onNavigateToTab?: (
    tab: string,
    context?: { requestId?: string; userId?: string; openCancellationModal?: boolean }
  ) => void;
}

interface UnifiedNavNotification {
  id: string;
  source: 'admin' | 'owner' | 'location_booking' | 'catering_general';
  category:
    | 'cancellation'
    | 'catering_rfp'
    | 'user_join'
    | 'dispatch'
    | 'bid_awarded'
    | 'bid_rejected'
    | 'spot_booking'
    | 'invoice_issued'
    | 'chat'
    | 'general';
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  isUrgent?: boolean;
  requestId?: string;
  userId?: string;
  linkUrl?: string;
  paymentUrl?: string;
  rawCateringNotif?: CateringNotification;
  meta?: {
    clientName?: string;
    userName?: string;
    userEmail?: string;
    userRole?: string;
    headcount?: number;
    amount?: number;
    cancellationReason?: string;
    isDispatched?: boolean;
    invoiceNumber?: string;
    invoiceId?: string;
    truckName?: string;
    locationName?: string;
    targetDate?: string;
    timeSlot?: string;
  };
}

const READ_BOOKING_NOTIFS_KEY = 'bellevue_read_location_booking_notifs';
const DISMISSED_BOOKING_NOTIFS_KEY = 'bellevue_dismissed_location_booking_notifs';

function getReadBookingIds(): Set<string> {
  try {
    const raw = localStorage.getItem(READ_BOOKING_NOTIFS_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function markBookingIdRead(id: string) {
  try {
    const set = getReadBookingIds();
    set.add(id);
    localStorage.setItem(READ_BOOKING_NOTIFS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function getDismissedBookingIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_BOOKING_NOTIFS_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function markBookingIdDismissed(id: string) {
  try {
    const set = getDismissedBookingIds();
    set.add(id);
    localStorage.setItem(DISMISSED_BOOKING_NOTIFS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  recipientId = '',
  role: propRole,
  variant = 'icon',
  className = '',
  onSelectNotification,
  onSelectCateringRequest,
  onSelectRequest,
  onSelectAwardedInvoice,
  onSelectCancellation,
  onSelectUserJoin,
  onNavigateToTab
}) => {
  const { currentUser, role: authRole, isSuperAdmin, isLocationAdmin } = useAuth();
  const navigate = useNavigate();

  // Determine effective role for the user browsing the site
  const effectivePersona: 'super_admin' | 'truck_owner' | 'location_admin' | 'client' = useMemo(() => {
    if (propRole === 'super_admin' || isSuperAdmin || authRole === 'super_admin') {
      return 'super_admin';
    }
    if (propRole === 'location_admin' || isLocationAdmin || authRole === 'location_admin') {
      return 'location_admin';
    }
    if (propRole === 'owner' || authRole === 'truck_owner') {
      return 'truck_owner';
    }
    return 'client';
  }, [propRole, isSuperAdmin, isLocationAdmin, authRole]);

  const [generalNotifications, setGeneralNotifications] = useState<CateringNotification[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [ownerNotifications, setOwnerNotifications] = useState<OwnerNotification[]>([]);
  const [pendingSpotRequests, setPendingSpotRequests] = useState<BookingRequest[]>([]);
  const [managedLocations, setManagedLocations] = useState<Location[]>([]);
  const [readBookingIds, setReadBookingIds] = useState<Set<string>>(() => getReadBookingIds());
  const [dismissedBookingIds, setDismissedBookingIds] = useState<Set<string>>(() =>
    getDismissedBookingIds()
  );
  const [resolvedTruckId, setResolvedTruckId] = useState<string>(recipientId || '');

  const [isOpen, setIsOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [activeToast, setActiveToast] = useState<CateringNotification | null>(null);

  const prevNotifIdsRef = useRef<Set<string>>(new Set());
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Reset filter when persona changes
  useEffect(() => {
    setActiveFilter('ALL');
  }, [effectivePersona]);

  // Resolve owner's primary truck ID when browsing as a truck owner outside OwnerPortal
  useEffect(() => {
    if (recipientId) {
      setResolvedTruckId(recipientId);
      return;
    }
    if (effectivePersona === 'truck_owner' && currentUser?.uid) {
      truckService
        .getTrucksByOwner(currentUser.uid)
        .then(trucks => {
          if (trucks.length > 0) {
            setResolvedTruckId(trucks[0].id);
          } else {
            setResolvedTruckId('');
          }
        })
        .catch(() => {});
    } else {
      setResolvedTruckId('');
    }
  }, [recipientId, effectivePersona, currentUser?.uid]);

  // Load locations for location_admin
  useEffect(() => {
    if (!currentUser) {
      setManagedLocations([]);
      return;
    }
    if (effectivePersona === 'location_admin' || effectivePersona === 'super_admin') {
      locationService
        .getAllLocations()
        .then(locs => setManagedLocations(locs))
        .catch(() => {});
    }
  }, [effectivePersona, currentUser]);

  // 1. Subscribe to general / chat notifications
  useEffect(() => {
    if (!currentUser) {
      setGeneralNotifications([]);
      return;
    }

    const subRole =
      effectivePersona === 'super_admin'
        ? 'all'
        : effectivePersona === 'truck_owner'
        ? 'owner'
        : 'client';
    const subRecipient =
      effectivePersona === 'truck_owner'
        ? resolvedTruckId
        : effectivePersona === 'super_admin'
        ? 'super_admin'
        : currentUser.uid || currentUser.email || recipientId;

    if (!subRecipient && !currentUser.email) {
      setGeneralNotifications([]);
      return;
    }

    const unsubscribe = notificationService.subscribeToNotifications(
      subRecipient,
      subRole,
      liveNotifications => {
        const currentIds = new Set(liveNotifications.map(n => n.id));
        const newItems = liveNotifications.filter(
          n => !prevNotifIdsRef.current.has(n.id) && !n.isRead
        );

        if (prevNotifIdsRef.current.size > 0 && newItems.length > 0) {
          setActiveToast(newItems[0]);
        }

        prevNotifIdsRef.current = currentIds;
        setGeneralNotifications(liveNotifications);
      },
      currentUser.email || ''
    );

    return () => unsubscribe();
  }, [effectivePersona, resolvedTruckId, currentUser, recipientId]);

  // 2. Subscribe to Super Admin notifications when effectivePersona === 'super_admin'
  useEffect(() => {
    if (!currentUser || effectivePersona !== 'super_admin') {
      setAdminNotifications([]);
      return;
    }
    const unsub = adminNotificationService.subscribeToNotifications(list => {
      setAdminNotifications(list);
    });
    return () => unsub();
  }, [effectivePersona, currentUser]);

  // 3. Subscribe to Truck Owner notifications when effectivePersona === 'truck_owner'
  useEffect(() => {
    if (!currentUser || effectivePersona !== 'truck_owner' || !resolvedTruckId) {
      setOwnerNotifications([]);
      return;
    }
    const unsub = ownerNotificationService.subscribeToNotifications(resolvedTruckId, list => {
      setOwnerNotifications(list);
    });
    return () => unsub();
  }, [effectivePersona, resolvedTruckId, currentUser]);

  // 4. Subscribe to Location Manager spot booking requests when effectivePersona === 'location_admin'
  useEffect(() => {
    if (effectivePersona !== 'location_admin' || !currentUser) {
      setPendingSpotRequests([]);
      return;
    }

    const myLocIds = managedLocations
      .filter(
        l =>
          l.managerUserId === currentUser.uid ||
          l.primaryManagerUid === currentUser.uid ||
          (l.coManagerUserIds && l.coManagerUserIds.includes(currentUser.uid)) ||
          l.managerEmail?.toLowerCase() === currentUser.email?.toLowerCase()
      )
      .map(l => l.id);

    try {
      const q = query(collection(db, 'booking_requests'), where('status', '==', 'pending'));
      const unsub = onSnapshot(
        q,
        snap => {
          const list: BookingRequest[] = [];
          snap.docs.forEach(d => {
            const data = { id: d.id, ...d.data() } as BookingRequest;
            if (data.requestType === 'rfp_catering_inquiry') return;
            if (myLocIds.length > 0 && data.locationId && myLocIds.includes(data.locationId)) {
              list.push(data);
            }
          });
          setPendingSpotRequests(list);
        },
        () => {}
      );
      return () => unsub();
    } catch {
      return;
    }
  }, [effectivePersona, currentUser, managedLocations]);

  // Auto-dismiss active toast after 6 seconds
  useEffect(() => {
    if (!activeToast) return;
    const timer = setTimeout(() => {
      setActiveToast(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [activeToast]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Build unified notifications list for the active persona
  const unifiedNotifications: UnifiedNavNotification[] = useMemo(() => {
    const items: UnifiedNavNotification[] = [];
    const seenRequestTypes = new Set<string>();

    if (effectivePersona === 'super_admin') {
      adminNotifications.forEach(n => {
        const cat =
          n.type === 'CANCELLATION_REQUESTED'
            ? 'cancellation'
            : n.type === 'NEW_CATERING_REQUEST'
            ? 'catering_rfp'
            : n.type === 'NEW_USER_JOIN'
            ? 'user_join'
            : 'general';
        if (n.requestId) seenRequestTypes.add(`${cat}:${n.requestId}`);
        items.push({
          id: n.id,
          source: 'admin',
          category: cat,
          title: n.title,
          message: n.message,
          createdAt: n.createdAt,
          isRead: n.isRead,
          isUrgent: n.type === 'CANCELLATION_REQUESTED' && !n.isRead,
          requestId: n.requestId,
          userId: n.userId,
          linkUrl:
            n.type === 'NEW_USER_JOIN'
              ? '/admin?tab=users'
              : n.requestId
              ? `/admin?tab=catering&requestId=${n.requestId}`
              : '/admin?tab=catering',
          meta: {
            clientName: n.eventDetails?.clientName,
            userName: n.eventDetails?.userName,
            userEmail: n.eventDetails?.userEmail,
            userRole: n.eventDetails?.userRole,
            headcount: n.eventDetails?.headcount,
            amount: n.eventDetails?.amount,
            cancellationReason: n.eventDetails?.cancellationReason,
            isDispatched: n.eventDetails?.isDispatched
          }
        });
      });
    } else if (effectivePersona === 'truck_owner') {
      ownerNotifications.forEach(n => {
        const cat =
          n.type === 'CANCELLATION_REQUESTED'
            ? 'cancellation'
            : n.type === 'BID_AWARDED'
            ? 'bid_awarded'
            : n.type === 'BID_REJECTED'
            ? 'bid_rejected'
            : 'dispatch';
        if (n.requestId) seenRequestTypes.add(`${cat}:${n.requestId}`);
        items.push({
          id: n.id,
          source: 'owner',
          category: cat,
          title: n.title,
          message: n.message,
          createdAt: n.createdAt,
          isRead: n.isRead,
          isUrgent: n.type === 'CANCELLATION_REQUESTED' && !n.isRead,
          requestId: n.requestId,
          linkUrl:
            n.type === 'CANCELLATION_REQUESTED'
              ? `/portal?tab=catering&requestId=${n.requestId}&cancellation=true`
              : `/portal?tab=catering&requestId=${n.requestId}`,
          meta: {
            clientName: n.eventDetails?.clientName,
            headcount: n.eventDetails?.headcount,
            amount: n.eventDetails?.amount,
            cancellationReason: n.eventDetails?.cancellationReason,
            invoiceNumber: n.eventDetails?.invoiceNumber
          }
        });
      });
    } else if (effectivePersona === 'location_admin') {
      pendingSpotRequests.forEach(req => {
        if (dismissedBookingIds.has(req.id)) return;
        const locObj = managedLocations.find(l => l.id === req.locationId);
        const createdIso = (req.createdAt as any)?.toDate
          ? (req.createdAt as any).toDate().toISOString()
          : new Date().toISOString();
        items.push({
          id: `spot-req-${req.id}`,
          source: 'location_booking',
          category: 'spot_booking',
          title: `📍 Pending Spot Request: ${req.truckName}`,
          message: `${req.truckName} requested a spot at ${locObj?.name || 'Managed Hub'} on ${req.targetDate} (${req.targetTimeSlot}).`,
          createdAt: createdIso,
          isRead: readBookingIds.has(req.id),
          requestId: req.id,
          linkUrl: `/admin/locations?tab=inbox&reqId=${req.id}`,
          meta: {
            truckName: req.truckName,
            locationName: locObj?.name || 'Managed Hub',
            targetDate: req.targetDate,
            timeSlot: req.targetTimeSlot
          }
        });
      });
    }

    // Append general / chat / invoice_issued notifications that aren't duplicates of rich admin/owner items
    generalNotifications.forEach(gn => {
      const cat =
        gn.type === 'chat_message'
          ? 'chat'
          : gn.type === 'cancellation_request'
          ? 'cancellation'
          : gn.type === 'invoice_issued'
          ? 'invoice_issued'
          : 'general';
      if (gn.requestId && seenRequestTypes.has(`${cat}:${gn.requestId}`) && gn.type !== 'invoice_issued') {
        return;
      }
      // For truck owners, skip undispatched cancellation notifications in generalNotifications too
      if (
        effectivePersona === 'truck_owner' &&
        gn.type === 'cancellation_request' &&
        gn.recipientRole !== 'owner'
      ) {
        return;
      }
      const resolvedPayUrl =
        gn.paymentUrl ||
        (gn.invoiceId
          ? `/api/square/pay-invoice/${encodeURIComponent(gn.invoiceId)}`
          : undefined);

      items.push({
        id: `gen-${gn.id}`,
        source: 'catering_general',
        category: cat,
        title: gn.title,
        message: gn.message,
        createdAt: gn.createdAt,
        isRead: gn.isRead,
        isUrgent: (gn.type === 'cancellation_request' || gn.type === 'invoice_issued') && !gn.isRead,
        requestId: gn.requestId,
        linkUrl: gn.linkUrl,
        paymentUrl: resolvedPayUrl,
        rawCateringNotif: gn,
        meta: {
          truckName: gn.truckName,
          amount: gn.amount,
          invoiceNumber: gn.invoiceNumber,
          invoiceId: gn.invoiceId
        }
      });
    });

    return items.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [
    effectivePersona,
    adminNotifications,
    ownerNotifications,
    pendingSpotRequests,
    managedLocations,
    readBookingIds,
    dismissedBookingIds,
    generalNotifications
  ]);

  const unreadCount = unifiedNotifications.filter(n => !n.isRead).length;
  const urgentCancelCount = unifiedNotifications.filter(
    n => !n.isRead && n.category === 'cancellation'
  ).length;
  const hasUrgentCancellation = urgentCancelCount > 0;

  const handleMarkSingleRead = async (item: UnifiedNavNotification, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      if (item.source === 'admin') {
        await adminNotificationService.markAsRead(item.id);
      } else if (item.source === 'owner') {
        await ownerNotificationService.markAsRead(item.id);
      } else if (item.source === 'location_booking' && item.requestId) {
        markBookingIdRead(item.requestId);
        setReadBookingIds(getReadBookingIds());
      } else if (item.rawCateringNotif) {
        await notificationService.markAsRead(item.rawCateringNotif.id);
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to mark notification read:', err);
    }
  };

  const handleDeleteSingle = async (item: UnifiedNavNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (item.source === 'admin') {
        await adminNotificationService.deleteNotification(item.id);
        // Also delete any duplicate general catering/system notifications for this request or user join
        const matchKeys = new Set([item.requestId, item.userId].filter(Boolean) as string[]);
        if (matchKeys.size > 0) {
          const matchingGen = generalNotifications.filter(gn => gn.requestId && matchKeys.has(gn.requestId));
          await Promise.all(matchingGen.map(gn => notificationService.deleteNotification(gn.id)));
        }
      } else if (item.source === 'owner') {
        await ownerNotificationService.deleteNotification(item.id);
        if (item.requestId) {
          const matchingGen = generalNotifications.filter(gn => gn.requestId === item.requestId);
          await Promise.all(matchingGen.map(gn => notificationService.deleteNotification(gn.id)));
        }
      } else if (item.source === 'location_booking' && item.requestId) {
        markBookingIdDismissed(item.requestId);
        setDismissedBookingIds(getDismissedBookingIds());
      } else if (item.rawCateringNotif) {
        await notificationService.deleteNotification(item.rawCateringNotif.id);
      } else if (item.id.startsWith('gen-')) {
        await notificationService.deleteNotification(item.id.replace(/^gen-/, ''));
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to delete notification:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      if (effectivePersona === 'super_admin') {
        await adminNotificationService.markAllAsRead();
      } else if (effectivePersona === 'truck_owner') {
        await ownerNotificationService.markAllAsRead(resolvedTruckId);
      } else if (effectivePersona === 'location_admin') {
        pendingSpotRequests.forEach(r => markBookingIdRead(r.id));
        setReadBookingIds(getReadBookingIds());
      }
      if (generalNotifications.length > 0) {
        await notificationService.markAllAsRead(generalNotifications);
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to mark all read:', err);
    }
  };

  const handleClearAll = async () => {
    try {
      if (effectivePersona === 'super_admin') {
        await adminNotificationService.clearAllNotifications();
      } else if (effectivePersona === 'truck_owner') {
        await ownerNotificationService.clearAllNotifications(resolvedTruckId);
      } else if (effectivePersona === 'location_admin') {
        pendingSpotRequests.forEach(r => markBookingIdDismissed(r.id));
        setDismissedBookingIds(getDismissedBookingIds());
      }
      if (generalNotifications.length > 0) {
        await notificationService.clearAllNotifications(generalNotifications);
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to clear all notifications:', err);
    }
  };

  const handleUnifiedItemClick = async (item: UnifiedNavNotification) => {
    if (!item.isRead) {
      await handleMarkSingleRead(item);
    }
    setIsOpen(false);

    // Direct Square Invoice checkout when clicking an invoice_issued alert
    if (item.category === 'invoice_issued' && item.paymentUrl) {
      window.location.assign(item.paymentUrl);
      return;
    }

    // Super Admin portal callbacks
    if (effectivePersona === 'super_admin') {
      if (item.category === 'cancellation' && item.requestId) {
        if (onSelectCancellation) {
          onSelectCancellation(item.requestId);
          return;
        }
        if (onNavigateToTab) {
          onNavigateToTab('catering', { requestId: item.requestId });
          return;
        }
      } else if (item.category === 'catering_rfp' && item.requestId) {
        if (onSelectCateringRequest) {
          onSelectCateringRequest(item.requestId);
          return;
        }
        if (onNavigateToTab) {
          onNavigateToTab('catering', { requestId: item.requestId });
          return;
        }
      } else if (item.category === 'user_join') {
        if (onSelectUserJoin) {
          onSelectUserJoin(item.userId, item.meta?.userEmail);
          return;
        }
        if (onNavigateToTab) {
          onNavigateToTab('users', { userId: item.userId });
          return;
        }
      }
    }

    // Truck Owner portal callbacks
    if (effectivePersona === 'truck_owner' && item.requestId) {
      if (item.category === 'cancellation') {
        if (onSelectCancellation) {
          onSelectCancellation(item.requestId);
          return;
        }
        if (onNavigateToTab) {
          onNavigateToTab('catering', { requestId: item.requestId, openCancellationModal: true });
          return;
        }
      } else if (item.category === 'bid_awarded' && onSelectAwardedInvoice) {
        onSelectAwardedInvoice(item.requestId);
        return;
      } else if (onSelectRequest) {
        onSelectRequest(item.requestId);
        return;
      } else if (onNavigateToTab) {
        onNavigateToTab('catering', { requestId: item.requestId });
        return;
      }
    }

    if (item.rawCateringNotif && onSelectNotification) {
      onSelectNotification(item.rawCateringNotif);
      return;
    }

    if (item.linkUrl) {
      if (item.linkUrl.startsWith('/')) {
        navigate(item.linkUrl);
      } else {
        window.location.assign(item.linkUrl);
      }
      return;
    }

    // Fallback role portal routing
    if (effectivePersona === 'super_admin') {
      navigate(item.requestId ? `/admin?tab=catering&requestId=${item.requestId}` : '/admin');
    } else if (effectivePersona === 'truck_owner') {
      navigate(item.requestId ? `/portal?tab=catering&requestId=${item.requestId}` : '/portal');
    } else if (effectivePersona === 'location_admin') {
      navigate('/admin/locations?tab=inbox');
    }
  };

  // Role-specific filter tabs
  const filterTabs = useMemo(() => {
    if (effectivePersona === 'super_admin') {
      return [
        { id: 'ALL', label: 'All Alerts', count: unifiedNotifications.length },
        {
          id: 'cancellation',
          label: '🚨 Cancellations',
          count: unifiedNotifications.filter(n => n.category === 'cancellation').length
        },
        {
          id: 'catering_rfp',
          label: '🍽️ Catering RFPs',
          count: unifiedNotifications.filter(n => n.category === 'catering_rfp').length
        },
        {
          id: 'user_join',
          label: '👤 New Users',
          count: unifiedNotifications.filter(n => n.category === 'user_join').length
        },
        {
          id: 'chat',
          label: '💬 Chats',
          count: unifiedNotifications.filter(n => n.category === 'chat').length
        }
      ];
    }
    if (effectivePersona === 'truck_owner') {
      return [
        { id: 'ALL', label: 'All Alerts', count: unifiedNotifications.length },
        {
          id: 'cancellation',
          label: '🚨 Cancellations',
          count: unifiedNotifications.filter(n => n.category === 'cancellation').length
        },
        {
          id: 'dispatch',
          label: 'Dispatches',
          count: unifiedNotifications.filter(n => n.category === 'dispatch').length
        },
        {
          id: 'bid_awarded',
          label: 'Awarded',
          count: unifiedNotifications.filter(n => n.category === 'bid_awarded').length
        },
        {
          id: 'bid_rejected',
          label: 'Rejected',
          count: unifiedNotifications.filter(n => n.category === 'bid_rejected').length
        },
        {
          id: 'chat',
          label: '💬 Chats',
          count: unifiedNotifications.filter(n => n.category === 'chat').length
        }
      ];
    }
    if (effectivePersona === 'location_admin') {
      return [
        { id: 'ALL', label: 'All Alerts', count: unifiedNotifications.length },
        {
          id: 'spot_booking',
          label: '📍 Spot Requests',
          count: unifiedNotifications.filter(n => n.category === 'spot_booking').length
        },
        {
          id: 'chat',
          label: '💬 Chats',
          count: unifiedNotifications.filter(n => n.category === 'chat').length
        },
        {
          id: 'UNREAD',
          label: 'Unread',
          count: unreadCount
        }
      ];
    }
    return [
      { id: 'ALL', label: 'All', count: unifiedNotifications.length },
      {
        id: 'invoice_issued',
        label: '💳 Invoices',
        count: unifiedNotifications.filter(n => n.category === 'invoice_issued').length
      },
      {
        id: 'chat',
        label: '💬 Chats',
        count: unifiedNotifications.filter(n => n.category === 'chat').length
      },
      { id: 'UNREAD', label: 'Unread', count: unreadCount }
    ];
  }, [effectivePersona, unifiedNotifications, unreadCount]);

  const filteredList = useMemo(() => {
    if (activeFilter === 'ALL') return unifiedNotifications;
    if (activeFilter === 'UNREAD') return unifiedNotifications.filter(n => !n.isRead);
    return unifiedNotifications.filter(n => n.category === activeFilter);
  }, [unifiedNotifications, activeFilter]);

  const formatRelativeTime = (isoString: string) => {
    if (!isoString) return '';
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins}m ago`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      return `${days}d ago`;
    } catch {
      return '';
    }
  };

  const renderBadge = (item: UnifiedNavNotification) => {
    switch (item.category) {
      case 'cancellation':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 animate-pulse">
            <AlertTriangle className="w-3 h-3 text-rose-600" />
            <span>
              {item.meta?.isDispatched === false ? 'UNDISPATCHED CANCEL' : 'CANCEL REQUEST'}
            </span>
          </span>
        );
      case 'catering_rfp':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
            <UtensilsCrossed className="w-3 h-3 text-amber-600" />
            <span>NEW CATERING RFP</span>
          </span>
        );
      case 'user_join':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-300">
            <UserPlus className="w-3 h-3 text-indigo-600" />
            <span>NEW USER JOIN</span>
          </span>
        );
      case 'dispatch':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
            <Zap className="w-3 h-3 text-amber-600" />
            <span>NEW DISPATCH</span>
          </span>
        );
      case 'bid_awarded':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>BID AWARDED</span>
          </span>
        );
      case 'bid_rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-600 border border-neutral-300">
            <XCircle className="w-3 h-3 text-neutral-500" />
            <span>BID REJECTED</span>
          </span>
        );
      case 'spot_booking':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300">
            <MapPin className="w-3 h-3 text-blue-600" />
            <span>SPOT REQUEST</span>
          </span>
        );
      case 'invoice_issued':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
            <DollarSign className="w-3 h-3 text-emerald-600" />
            <span>INVOICE ISSUED</span>
          </span>
        );
      case 'chat':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-300">
            <MessageSquare className="w-3 h-3 text-purple-600" />
            <span>DIRECT MESSAGE</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
            <Info className="w-3 h-3 text-indigo-600" />
            <span>ALERT</span>
          </span>
        );
    }
  };

  const personaHeaderInfo = useMemo(() => {
    if (effectivePersona === 'super_admin') {
      return {
        title: 'Super Admin Control Alerts',
        subtitle: 'Catering RFPs, cancellations, user joins & chats',
        pillLabel: hasUrgentCancellation ? '⚠️ Cancellation Alert' : 'Admin Alerts',
        portalLabel: 'Open Master Admin Portal',
        portalPath: '/admin',
        icon: <ShieldCheck className="w-4 h-4" />
      };
    }
    if (effectivePersona === 'truck_owner') {
      return {
        title: 'Dispatch & Cancellation Alerts',
        subtitle: 'Real-time catering dispatches, awards, chats & cancellations',
        pillLabel: hasUrgentCancellation ? '⚠️ Host Cancellation' : 'Dispatch Alerts',
        portalLabel: 'Open Truck Owner Portal',
        portalPath: '/portal',
        icon: <Truck className="w-4 h-4" />
      };
    }
    if (effectivePersona === 'location_admin') {
      return {
        title: 'Location Manager Alerts',
        subtitle: 'Pending lot spot booking requests & site messages',
        pillLabel: 'Spot Alerts',
        portalLabel: 'Open Host Spot Portal',
        portalPath: '/admin/locations',
        icon: <Building className="w-4 h-4" />
      };
    }
    return {
      title: 'Notifications & Messages',
      subtitle: 'Real-time event updates, invoices & direct chat messages',
      pillLabel: 'Alerts',
      portalLabel: 'Open Foodie Hub',
      portalPath: '/dashboard/foodie',
      icon: <Bell className="w-4 h-4" />
    };
  }, [effectivePersona, hasUrgentCancellation]);

  if (!currentUser) {
    return null;
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {/* Trigger Button: Pill variant (used inside portal headers) or Icon variant (used in top nav) */}
      {variant === 'pill' ? (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs border cursor-pointer ${
            hasUrgentCancellation
              ? 'bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white border-rose-500 shadow-rose-200 ring-4 ring-rose-500/30 animate-pulse'
              : unreadCount > 0
              ? 'bg-amber-400 hover:bg-amber-300 text-neutral-950 border-amber-500 shadow-amber-100 ring-2 ring-amber-400/20'
              : 'bg-white hover:bg-neutral-100 text-neutral-700 border-neutral-200'
          }`}
          title={
            hasUrgentCancellation
              ? 'Urgent: Event Cancellation Request Received'
              : `${personaHeaderInfo.title} (${unreadCount} unread)`
          }
        >
          <div className="relative">
            {hasUrgentCancellation ? (
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-300 opacity-75"></span>
                <AlertTriangle className="w-4 h-4 text-white relative z-10" />
              </span>
            ) : (
              <Bell
                className={`w-4 h-4 ${
                  unreadCount > 0 ? 'text-neutral-950 animate-bounce' : 'text-neutral-600'
                }`}
              />
            )}

            {unreadCount > 0 && (
              <span
                className={`absolute -top-1.5 -right-2 flex h-4 min-w-4 px-1 items-center justify-center rounded-full text-[10px] font-black text-white shadow-xs ${
                  hasUrgentCancellation
                    ? 'bg-neutral-950 border border-rose-300 text-rose-300'
                    : 'bg-rose-600'
                }`}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </div>

          <span className="hidden sm:inline">{personaHeaderInfo.pillLabel}</span>

          {unreadCount > 0 && (
            <span
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md font-bold ml-0.5 ${
                hasUrgentCancellation
                  ? 'bg-rose-950 text-rose-200 border border-rose-800'
                  : 'bg-neutral-950 text-amber-300'
              }`}
            >
              {hasUrgentCancellation ? `${urgentCancelCount} URGENT` : `${unreadCount} NEW`}
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`relative p-2 rounded-full transition-all duration-200 focus:outline-none cursor-pointer flex items-center justify-center ${
            hasUrgentCancellation
              ? 'bg-rose-600 text-white hover:bg-rose-500 ring-2 ring-rose-400/50 animate-pulse'
              : unreadCount > 0
              ? 'bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 border border-amber-500/30'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          aria-label="Notifications"
          title={
            hasUrgentCancellation
              ? 'Urgent Cancellation Request Received!'
              : `${personaHeaderInfo.title} (${unreadCount} unread)`
          }
        >
          {hasUrgentCancellation ? (
            <AlertTriangle className="w-4 h-4 text-white" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {unreadCount > 0 && (
            <span
              className={`absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full text-[10px] font-black text-white shadow-md ${
                hasUrgentCancellation ? 'bg-slate-950 border border-rose-300' : 'bg-rose-600'
              }`}
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Floating Toast Alert */}
      {activeToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-slate-900 border border-amber-500/40 rounded-xl shadow-2xl p-4 text-white flex items-start gap-3 backdrop-blur-md">
          <div
            className={`p-2 rounded-lg shrink-0 ${
              activeToast.type === 'invoice_issued' ? 'bg-emerald-500/20' : 'bg-amber-500/20'
            }`}
          >
            {activeToast.type === 'invoice_issued' ? (
              <DollarSign className="w-4 h-4 text-emerald-400" />
            ) : (
              <Bell className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                activeToast.type === 'invoice_issued' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {activeToast.type === 'chat_message'
                ? '💬 New Chat Message'
                : activeToast.type === 'invoice_issued'
                ? '💳 Official Invoice Issued'
                : 'New Notification'}
            </p>
            <h4 className="text-sm font-bold text-white truncate mt-0.5">{activeToast.title}</h4>
            <p className="text-xs text-slate-300 line-clamp-2 mt-1">{activeToast.message}</p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (activeToast.type === 'invoice_issued') {
                    const checkoutUrl =
                      activeToast.paymentUrl ||
                      (activeToast.invoiceId
                        ? `/api/square/pay-invoice/${encodeURIComponent(activeToast.invoiceId)}`
                        : activeToast.linkUrl);
                    if (checkoutUrl) {
                      window.location.assign(checkoutUrl);
                      setActiveToast(null);
                      return;
                    }
                  }
                  if (activeToast.linkUrl) {
                    navigate(activeToast.linkUrl);
                  }
                  setActiveToast(null);
                }}
                className={`px-3 py-1 font-semibold text-xs rounded-md transition-colors flex items-center gap-1 cursor-pointer ${
                  activeToast.type === 'invoice_issued'
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                }`}
              >
                <span>
                  {activeToast.type === 'invoice_issued' ? 'Pay Invoice Now' : 'View Details'}
                </span>{' '}
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setActiveToast(null)}
                className="px-2 py-1 text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveToast(null)}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Rich Control-Panel-Style Notification Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 md:w-[440px] max-w-[calc(100vw-1.5rem)] bg-white rounded-3xl shadow-2xl border border-neutral-200 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div
            className={`${
              hasUrgentCancellation
                ? 'bg-gradient-to-r from-rose-950 via-neutral-900 to-rose-950'
                : 'bg-neutral-900'
            } text-white p-4 flex items-center justify-between border-b border-neutral-800 gap-2`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  hasUrgentCancellation
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                    : 'bg-amber-400/10 text-amber-400'
                }`}
              >
                {hasUrgentCancellation ? (
                  <AlertTriangle className="w-4 h-4 animate-pulse" />
                ) : (
                  personaHeaderInfo.icon
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black font-serif text-white tracking-tight flex items-center gap-1.5 truncate">
                  <span className="truncate">{personaHeaderInfo.title}</span>
                  {hasUrgentCancellation && (
                    <span className="text-[10px] bg-rose-600 text-white font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider shrink-0">
                      Urgent
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-neutral-400 truncate">
                  {personaHeaderInfo.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Mark all read
                </button>
              )}
              {unifiedNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1"
                  title="Delete all notifications"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear all</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="bg-neutral-50 px-3 py-2 border-b border-neutral-200 flex items-center gap-1.5 overflow-x-auto text-[11px] font-semibold">
            {filterTabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                  activeFilter === tab.id
                    ? tab.id === 'cancellation'
                      ? 'bg-rose-700 text-white font-bold'
                      : 'bg-neutral-900 text-white font-bold'
                    : 'text-neutral-600 hover:bg-neutral-200/70'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[9px] px-1 py-0.2 rounded-full font-mono ${
                    activeFilter === tab.id
                      ? tab.id === 'cancellation'
                        ? 'bg-white text-rose-900 font-black'
                        : 'bg-amber-400 text-neutral-900 font-bold'
                      : tab.id === 'cancellation' && tab.count > 0
                      ? 'bg-rose-200 text-rose-800 font-black'
                      : 'bg-neutral-200 text-neutral-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Notification Cards List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-neutral-100">
            {filteredList.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="w-10 h-10 bg-neutral-100 text-neutral-400 rounded-full flex items-center justify-center mx-auto">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-neutral-800">No Notifications</p>
                <p className="text-[11px] text-neutral-500">
                  Real-time alerts for your account role will appear here automatically.
                </p>
              </div>
            ) : (
              filteredList.map(item => {
                const isCancellation = item.category === 'cancellation';
                return (
                  <div
                    key={item.id}
                    onClick={() => handleUnifiedItemClick(item)}
                    className={`p-3.5 hover:bg-amber-50/40 transition-colors cursor-pointer group relative ${
                      isCancellation && !item.isRead
                        ? 'bg-rose-50/70 border-l-4 border-l-rose-600 ring-1 ring-rose-200/50'
                        : !item.isRead
                        ? 'bg-amber-50/20 border-l-4 border-l-amber-500'
                        : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {renderBadge(item)}
                        {!item.isRead && (
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isCancellation ? 'bg-rose-600 animate-ping' : 'bg-amber-500 animate-pulse'
                            }`}
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-neutral-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={e => handleDeleteSingle(item, e)}
                          className="p-1 text-neutral-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-all cursor-pointer"
                          title="Delete notification"
                          aria-label="Delete notification"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4
                      className={`text-xs font-bold mt-1.5 transition-colors ${
                        isCancellation
                          ? 'text-rose-950 font-black'
                          : 'text-neutral-900 group-hover:text-amber-800'
                      }`}
                    >
                      {item.title}
                    </h4>

                    <p className="text-[11px] text-neutral-600 mt-1 leading-snug">{item.message}</p>

                    {/* Metadata Pill Chips */}
                    {item.meta &&
                      (item.meta.clientName ||
                        item.meta.userName ||
                        item.meta.headcount ||
                        item.meta.amount ||
                        item.meta.cancellationReason ||
                        item.meta.truckName ||
                        item.meta.locationName ||
                        item.meta.invoiceNumber) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px] text-neutral-500 bg-neutral-50 p-2 rounded-xl border border-neutral-100">
                          {item.meta.clientName && (
                            <span className="font-semibold text-neutral-700">
                              {item.meta.clientName}
                            </span>
                          )}
                          {item.meta.userName && (
                            <span className="font-semibold text-neutral-700">
                              {item.meta.userName}
                            </span>
                          )}
                          {item.meta.userRole && (
                            <span className="bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded uppercase text-[9px]">
                              {item.meta.userRole.replace('_', ' ')}
                            </span>
                          )}
                          {item.meta.headcount && (
                            <span className="flex items-center gap-0.5 text-neutral-600">
                              <Users className="w-3 h-3 text-neutral-400" />
                              {item.meta.headcount} Guests
                            </span>
                          )}
                          {item.meta.amount && (
                            <span className="flex items-center gap-0.5 font-bold text-emerald-700">
                              <DollarSign className="w-3 h-3 text-emerald-500" />$
                              {item.meta.amount.toLocaleString()}
                            </span>
                          )}
                          {item.meta.invoiceNumber && (
                            <span className="bg-amber-100 text-amber-900 font-bold px-1.5 py-0.2 rounded text-[9px]">
                              {item.meta.invoiceNumber}
                            </span>
                          )}
                          {item.meta.locationName && (
                            <span className="flex items-center gap-0.5 text-neutral-700 font-semibold">
                              <MapPin className="w-3 h-3 text-blue-500" />
                              {item.meta.locationName}
                            </span>
                          )}
                          {item.meta.targetDate && (
                            <span className="flex items-center gap-0.5 text-neutral-600">
                              <Calendar className="w-3 h-3 text-neutral-400" />
                              {item.meta.targetDate}
                            </span>
                          )}
                          {item.meta.cancellationReason && (
                            <span className="bg-rose-100 text-rose-900 font-bold px-2 py-0.5 rounded text-[10px] border border-rose-200">
                              Reason: {item.meta.cancellationReason}
                            </span>
                          )}
                        </div>
                      )}

                    {/* Action Link Footer */}
                    <div className="mt-2 flex items-center justify-between pt-1">
                      {isCancellation ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-black shadow-xs transition-colors">
                          <span>Review Cancellation</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </span>
                      ) : item.category === 'invoice_issued' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black shadow-xs transition-colors">
                          <DollarSign className="w-3 h-3" />
                          <span>Pay Invoice Now</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 group-hover:translate-x-0.5 transition-transform text-[10px] font-extrabold text-amber-700">
                          <span>Open in Control Portal</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      )}

                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={e => handleMarkSingleRead(item, e)}
                          className="text-neutral-400 hover:text-neutral-700 font-semibold text-[10px] cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Drawer Footer with Direct Control Portal Shortcut */}
          {currentUser && (
            <div className="bg-neutral-50 px-4 py-2.5 flex items-center justify-between text-[11px] font-bold text-neutral-700 border-t border-neutral-200">
              <span className="text-[10px] text-neutral-500 font-semibold">
                Role: {effectivePersona.replace('_', ' ').toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate(personaHeaderInfo.portalPath);
                }}
                className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
              >
                <span>{personaHeaderInfo.portalLabel}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

