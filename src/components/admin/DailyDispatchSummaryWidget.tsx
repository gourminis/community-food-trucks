import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  UtensilsCrossed,
  UserPlus,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  Send,
  Calendar,
  Users,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  SlidersHorizontal
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { cateringService } from '../../services/cateringService';
import { userService } from '../../services/userService';
import { adminNotificationService } from '../../services/adminNotificationService';
import {
  CateringRequest,
  CateringDispatch,
  Truck as TruckType,
  UserProfile,
  AdminNotification
} from '../../types';

export interface DailyDispatchSummaryWidgetProps {
  trucks: TruckType[];
  users: UserProfile[];
  locationsCount?: number;
  schedulesCount?: number;
  onSelectCateringRequest: (requestId: string) => void;
  onSelectUser: (email: string) => void;
  onNavigateTab: (tabId: string) => void;
}

type SummaryFilterTab = 'ALL' | 'URGENT' | 'PENDING_RFPS' | 'SIGNUPS';

interface UrgentDispatchItem {
  id: string;
  requestId: string;
  kind: 'CANCELLATION_UNDISPATCHED' | 'CANCELLATION_DISPATCHED' | 'IMMINENT_UNDISPATCHED';
  title: string;
  clientName: string;
  eventDate: string;
  headcount: number;
  budgetDisplay: string;
  reasonOrNote: string;
  dispatchedCount: number;
  rawRequest?: CateringRequest;
}

export const DailyDispatchSummaryWidget: React.FC<DailyDispatchSummaryWidgetProps> = ({
  trucks,
  users: propUsers,
  locationsCount = 0,
  schedulesCount = 0,
  onSelectCateringRequest,
  onSelectUser,
  onNavigateTab
}) => {
  const [requests, setRequests] = useState<CateringRequest[]>([]);
  const [dispatches, setDispatches] = useState<CateringDispatch[]>([]);
  const [liveUsers, setLiveUsers] = useState<UserProfile[]>(propUsers);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<SummaryFilterTab>('ALL');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [uiAlert, setUiAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showAlert = (type: 'success' | 'error', message: string) => {
    setUiAlert({ type, message });
    setTimeout(() => {
      setUiAlert((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    if (propUsers && propUsers.length > 0) {
      setLiveUsers(propUsers);
    }
  }, [propUsers]);

  const fetchSummaryData = async () => {
    setLoading(true);
    try {
      const [allReqs, allDispatches, fetchedUsers] = await Promise.all([
        cateringService.getAllRequests(),
        cateringService.getAllDispatches(),
        userService.getAllUsers()
      ]);
      setRequests(allReqs);
      setDispatches(allDispatches);
      if (fetchedUsers.length > 0) {
        setLiveUsers(fetchedUsers);
      }
    } catch (err: any) {
      console.error('Failed to load daily dispatch summary data:', err);
      showAlert(
        'error',
        'Unable to synchronize daily dispatch summary: ' + (err?.message || 'Database connection error')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummaryData();

    // Real-time subscription to catering requests
    const unsubRequests = cateringService.subscribeToRequests((liveReqs) => {
      setRequests(liveReqs);
      setLoading(false);
    });

    // Real-time subscription to super admin notifications
    const unsubNotifs = adminNotificationService.subscribeToNotifications((notifs) => {
      setAdminNotifications(notifs);
    });

    // Real-time subscription to user signups in 'owners' collection
    let unsubUsers: (() => void) | null = null;
    try {
      unsubUsers = onSnapshot(
        collection(db, 'owners'),
        (snap) => {
          const list: UserProfile[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              uid: d.uid || docSnap.id,
              email: d.email || '',
              name: d.name || d.displayName || '',
              role: d.role || (d.isAdmin ? 'super_admin' : 'foodie'),
              createdAt: d.createdAt || null,
              updatedAt: d.updatedAt || null
            } as UserProfile);
          });
          if (list.length > 0) {
            setLiveUsers(list);
          }
        },
        (err) => {
          console.warn('Real-time owners listener fallback:', err);
        }
      );
    } catch (err) {
      console.warn('Could not attach owners snapshot listener:', err);
    }

    return () => {
      unsubRequests();
      unsubNotifs();
      if (unsubUsers) unsubUsers();
    };
  }, []);

  const verifiedTrucks = useMemo(() => {
    return trucks.filter(
      (t: any) => !Boolean(t?.isGhostTruck || t?.isGhost || t?.claimStatus === 'unclaimed_ghost')
    );
  }, [trucks]);

  // Helper to parse timestamps from Firestore Timestamp or ISO string
  const parseTimestampMs = (val: any): number => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const t = new Date(val).getTime();
      return isNaN(t) ? 0 : t;
    }
    if (typeof val?.toDate === 'function') {
      return val.toDate().getTime();
    }
    if (typeof val?.seconds === 'number') {
      return val.seconds * 1000;
    }
    return 0;
  };

  const formatShortDate = (isoOrDate: string | undefined): string => {
    if (!isoOrDate) return 'Date TBD';
    const clean = isoOrDate.split('T')[0];
    const parsed = new Date(clean + 'T12:00:00');
    if (isNaN(parsed.getTime())) return clean;
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatRelativeTime = (val: any): string => {
    const ms = parseTimestampMs(val);
    if (!ms) return 'Recently';
    const diffMins = Math.floor((Date.now() - ms) / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const formatBudget = (req: CateringRequest): string => {
    if (req.budgetType === 'NO_BUDGET') return 'Flexible budget';
    const amount = Number(req.budgetAmount || 0);
    if (req.budgetType === 'PER_PERSON') {
      return `$${amount.toLocaleString()}/guest`;
    }
    return amount > 0 ? `$${amount.toLocaleString()}` : 'TBD';
  };

  const getDispatchedCount = (req: CateringRequest): number => {
    const reqAny = req as any;
    const setIds = new Set<string>([
      ...(Array.isArray(reqAny.dispatchedTruckIds) ? reqAny.dispatchedTruckIds : []),
      ...dispatches.filter((d) => d.requestId === req.id && d.truckId).map((d) => d.truckId as string)
    ]);
    return setIds.size;
  };

  // 1. Compute Urgent Events (Cancellation Requests + Imminent Undispatched Events within 7 days)
  const urgentItems = useMemo<UrgentDispatchItem[]>(() => {
    const items: UrgentDispatchItem[] = [];
    const seenRequestIds = new Set<string>();

    // First: Any catering request with status === 'cancellation_pending' or pending cancellation status
    requests.forEach((req) => {
      const reqAny = req as any;
      const isCancelPending =
        req.status === 'cancellation_pending' ||
        req.cancellationStatus === 'pending' ||
        reqAny.cancellationStatus === 'pending_admin_review';

      if (isCancelPending && req.status !== 'CANCELLED') {
        const dispCount = getDispatchedCount(req);
        const wasDispatched =
          reqAny.isDispatchedBeforeCancellation !== false &&
          (dispCount > 0 || Boolean(req.awardedBidId) || Boolean(req.exclusiveTruckId));

        seenRequestIds.add(req.id);
        items.push({
          id: `urgent-cancel-${req.id}`,
          requestId: req.id,
          kind: wasDispatched ? 'CANCELLATION_DISPATCHED' : 'CANCELLATION_UNDISPATCHED',
          title: req.eventTitle || req.eventType || 'Catering Event',
          clientName: req.clientName || 'Event Host',
          eventDate: (req.serviceStartTime || '').split('T')[0] || 'TBD',
          headcount: Number(req.headcount || 0),
          budgetDisplay: formatBudget(req),
          reasonOrNote:
            req.cancellationReason ||
            reqAny.cancellationReason ||
            'Client requested event cancellation. Awaiting Super Admin review.',
          dispatchedCount: dispCount,
          rawRequest: req
        });
      }
    });

    // Also include any unread CANCELLATION_REQUESTED admin notifications not yet in requests list
    adminNotifications
      .filter((n) => n.type === 'CANCELLATION_REQUESTED' && !n.isRead && n.requestId)
      .forEach((n) => {
        const reqId = n.requestId!;
        if (seenRequestIds.has(reqId)) return;
        const matchedReq = requests.find((r) => r.id === reqId);
        if (matchedReq && matchedReq.status === 'CANCELLED') return;

        seenRequestIds.add(reqId);
        const isDisp = Boolean(n.eventDetails?.isDispatched);
        items.push({
          id: n.id,
          requestId: reqId,
          kind: isDisp ? 'CANCELLATION_DISPATCHED' : 'CANCELLATION_UNDISPATCHED',
          title: n.eventDetails?.eventType || n.title.replace(/^🚨\s*/, ''),
          clientName: n.eventDetails?.clientName || 'Event Host',
          eventDate: n.eventDetails?.eventDate || 'TBD',
          headcount: Number(n.eventDetails?.headcount || 0),
          budgetDisplay: n.eventDetails?.amount ? `$${Number(n.eventDetails.amount).toLocaleString()}` : 'TBD',
          reasonOrNote: n.eventDetails?.cancellationReason || n.message,
          dispatchedCount: isDisp ? 1 : 0,
          rawRequest: matchedReq
        });
      });

    // Second: Imminent undispatched events (service date within next 10 days still in PENDING status)
    const nowMs = Date.now();
    const tenDaysMs = 10 * 24 * 60 * 60 * 1000;

    requests
      .filter((req) => req.status === 'PENDING' && !seenRequestIds.has(req.id))
      .forEach((req) => {
        const startStr = (req.serviceStartTime || '').split('T')[0];
        if (!startStr) return;
        const eventMs = new Date(startStr + 'T12:00:00').getTime();
        if (isNaN(eventMs)) return;
        const diff = eventMs - nowMs;
        // Event is upcoming within 10 days or high guest count (>= 100) still undispatched
        if ((diff >= -86400000 && diff <= tenDaysMs) || (req.headcount || 0) >= 100) {
          const daysAway = Math.max(0, Math.ceil(diff / 86400000));
          seenRequestIds.add(req.id);
          items.push({
            id: `urgent-imminent-${req.id}`,
            requestId: req.id,
            kind: 'IMMINENT_UNDISPATCHED',
            title: req.eventTitle || req.eventType || 'Catering Inquiry',
            clientName: req.clientName || 'Event Host',
            eventDate: startStr,
            headcount: Number(req.headcount || 0),
            budgetDisplay: formatBudget(req),
            reasonOrNote:
              diff <= tenDaysMs && diff >= -86400000
                ? `Event scheduled in ${daysAway} day${daysAway === 1 ? '' : 's'} — Not yet dispatched to fleet`
                : `High-capacity RFP (${req.headcount} guests) awaiting initial fleet dispatch`,
            dispatchedCount: 0,
            rawRequest: req
          });
        }
      });

    return items;
  }, [requests, dispatches, adminNotifications]);

  // 2. Compute Pending Catering Requests (Awaiting Dispatch + Active Bidding)
  const pendingCateringRequests = useMemo(() => {
    return requests
      .filter((r) => r.status === 'PENDING' || r.status === 'DISPATCHED' || r.status === 'BIDDING')
      .sort((a, b) => {
        // Prioritize PENDING (undispatched) first, then newest
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
      });
  }, [requests]);

  const undispatchedCount = useMemo(
    () => requests.filter((r) => r.status === 'PENDING').length,
    [requests]
  );

  const activeBiddingCount = useMemo(
    () => requests.filter((r) => r.status === 'DISPATCHED' || r.status === 'BIDDING').length,
    [requests]
  );

  const totalPendingPipelineValue = useMemo(() => {
    return pendingCateringRequests.reduce((sum, req) => {
      const amt = Number(req.budgetAmount || 0);
      if (req.budgetType === 'PER_PERSON') {
        return sum + amt * Math.max(1, Number(req.headcount || 1));
      }
      return sum + amt;
    }, 0);
  }, [pendingCateringRequests]);

  // 3. Compute Recent User Signups (combining liveUsers + NEW_USER_JOIN notifications)
  const recentSignups = useMemo(() => {
    const mapByEmailOrId = new Map<
      string,
      {
        uid: string;
        name: string;
        email: string;
        role: string;
        createdAtMs: number;
        createdAtRaw: any;
      }
    >();

    liveUsers.forEach((u) => {
      const key = (u.email || u.uid || '').toLowerCase();
      if (!key) return;
      mapByEmailOrId.set(key, {
        uid: u.uid,
        name: u.name || u.email?.split('@')[0] || 'Platform User',
        email: u.email,
        role: u.role || 'foodie',
        createdAtMs: parseTimestampMs(u.createdAt),
        createdAtRaw: u.createdAt
      });
    });

    adminNotifications
      .filter((n) => n.type === 'NEW_USER_JOIN')
      .forEach((n) => {
        const email = n.eventDetails?.userEmail || '';
        const key = (email || n.userId || n.id).toLowerCase();
        if (!mapByEmailOrId.has(key)) {
          mapByEmailOrId.set(key, {
            uid: n.userId || n.id,
            name: n.eventDetails?.userName || email.split('@')[0] || 'New Member',
            email: email || 'No email on file',
            role: n.eventDetails?.userRole || 'foodie',
            createdAtMs: parseTimestampMs(n.createdAt),
            createdAtRaw: n.createdAt
          });
        }
      });

    return Array.from(mapByEmailOrId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [liveUsers, adminNotifications]);

  // Quick Action: Approve & Finalize Cancellation directly from widget
  const handleQuickApproveCancellation = async (item: UrgentDispatchItem) => {
    setActionBusyId(item.id);
    try {
      const targetReq = item.rawRequest || requests.find((r) => r.id === item.requestId);
      if (targetReq) {
        const updated: CateringRequest = {
          ...targetReq,
          status: 'CANCELLED',
          cancellationStatus: 'cancelled_free'
        };
        await cateringService.saveRequestDirectly(updated);
      }

      // Mark any matching admin notification as read
      const matchingNotif = adminNotifications.find(
        (n) => n.requestId === item.requestId && n.type === 'CANCELLATION_REQUESTED'
      );
      if (matchingNotif) {
        await adminNotificationService.markAsRead(matchingNotif.id);
      }

      showAlert(
        'success',
        `Approved and finalized cancellation for "${item.title}" (${item.clientName}).`
      );
      await fetchSummaryData();
    } catch (err: any) {
      console.error('Failed to approve cancellation:', err);
      showAlert('error', 'Failed to finalize cancellation: ' + (err?.message || 'Unknown error'));
    } finally {
      setActionBusyId(null);
    }
  };

  // Quick Action: Broadcast an undispatched RFP to all verified trucks
  const handleQuickBroadcastRfp = async (req: CateringRequest) => {
    if (verifiedTrucks.length === 0) {
      showAlert('error', 'No verified food trucks available for broadcast.');
      return;
    }
    setActionBusyId(req.id);
    try {
      const targetFleet = verifiedTrucks.map((t) => ({
        id: t.id,
        name: t.name,
        isGhostTruck: false
      }));
      const res = await cateringService.dispatchRequest(req.id, targetFleet, true);
      showAlert(
        'success',
        `Dispatched "${req.eventTitle || req.eventType}" to ${res.dispatchedCount} verified food truck(s).`
      );
      await fetchSummaryData();
    } catch (err: any) {
      console.error('Quick broadcast failed:', err);
      showAlert('error', 'Failed to broadcast RFP: ' + (err?.message || 'Database error'));
    } finally {
      setActionBusyId(null);
    }
  };

  const formatRoleLabel = (role: string): string => {
    switch (role) {
      case 'super_admin':
        return 'Super Admin';
      case 'truck_owner':
        return 'Truck Owner';
      case 'location_admin':
        return 'Location Manager';
      default:
        return 'Foodie / Host';
    }
  };

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }, []);

  const healthState = useMemo(() => {
    const cancelCount = urgentItems.filter((i) => i.kind !== 'IMMINENT_UNDISPATCHED').length;
    if (cancelCount > 0) {
      return {
        label: `${cancelCount} Cancellation${cancelCount === 1 ? '' : 's'} Pending Review`,
        tone: 'text-rose-700 dark:text-rose-400',
        bg: 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/60'
      };
    }
    if (undispatchedCount > 0) {
      return {
        label: `${undispatchedCount} Undispatched RFP${undispatchedCount === 1 ? '' : 's'} in Triage`,
        tone: 'text-amber-700 dark:text-amber-400',
        bg: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/60'
      };
    }
    return {
      label: 'All Dispatches Current',
      tone: 'text-emerald-700 dark:text-emerald-400',
      bg: 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60'
    };
  }, [urgentItems, undispatchedCount]);

  return (
    <section
      aria-label="Daily Dispatch Summary and Platform Health Overview"
      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden transition-all"
    >
      {/* Top Header & Platform Health Bar */}
      <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Daily Dispatch Summary
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{todayFormatted}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${healthState.tone}`}>{healthState.label}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Platform Operations &amp; Triage Overview
          </h2>
        </div>

        {/* Interactive Filter Segmented Controls & Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Filter daily summary sections"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'ALL'}
              onClick={() => setActiveFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({urgentItems.length + pendingCateringRequests.length + Math.min(recentSignups.length, 5)})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'URGENT'}
              onClick={() => setActiveFilter('URGENT')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeFilter === 'URGENT'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Urgent ({urgentItems.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'PENDING_RFPS'}
              onClick={() => setActiveFilter('PENDING_RFPS')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeFilter === 'PENDING_RFPS'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Pending RFPs ({pendingCateringRequests.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === 'SIGNUPS'}
              onClick={() => setActiveFilter('SIGNUPS')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeFilter === 'SIGNUPS'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Signups ({recentSignups.length})
            </button>
          </div>

          <button
            type="button"
            onClick={fetchSummaryData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh live dispatch telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-colors cursor-pointer"
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand Daily Dispatch Summary' : 'Collapse Daily Dispatch Summary'}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* UI Alert Banner for DB operations */}
      {uiAlert && (
        <div
          role="alert"
          className={`px-5 py-3 text-xs font-medium flex items-center justify-between border-b ${
            uiAlert.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {uiAlert.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{uiAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setUiAlert(null)}
            className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unified 5-Card Clickable Operational KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveFilter(urgentItems.length > 0 ? 'URGENT' : 'ALL')}
          className="p-3.5 sm:px-5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Urgent Action Items
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span
              className={`text-2xl font-bold font-mono tabular-nums ${
                urgentItems.length > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {urgentItems.length}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {urgentItems.filter((i) => i.kind !== 'IMMINENT_UNDISPATCHED').length} cancel ·{' '}
              {urgentItems.filter((i) => i.kind === 'IMMINENT_UNDISPATCHED').length} soon
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('PENDING_RFPS')}
          className="p-3.5 sm:px-5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Undispatched RFPs
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {undispatchedCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {activeBiddingCount} bidding
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('catering')}
          className="p-3.5 sm:px-5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Active RFP Pipeline
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              ${totalPendingPipelineValue.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {pendingCateringRequests.length} open
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('trucks')}
          className="p-3.5 sm:px-5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Fleet &amp; Hubs
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {trucks.length}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500"> / {locationsCount}</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {schedulesCount} bookings
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="p-3.5 sm:px-5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition cursor-pointer col-span-2 md:col-span-1"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            Registered Accounts
          </span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {recentSignups.length}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {verifiedTrucks.length} verified trucks
            </span>
          </div>
        </button>
      </div>

      {/* Collapsible Adaptive Workspace Body */}
      {!isCollapsed && (
        <div>
          {/* ADAPTIVE URGENT BAR: Compact slim status strip when 0 urgent items, expanded rose alert panel when > 0 or URGENT tab selected */}
          {(activeFilter === 'ALL' || activeFilter === 'URGENT') && (
            urgentItems.length === 0 && activeFilter === 'ALL' ? (
              <div className="px-5 py-2.5 bg-emerald-50/60 dark:bg-emerald-950/30 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                    All clear — 0 urgent escalations or pending cancellations.
                  </span>
                  <span className="hidden sm:inline text-emerald-700/80 dark:text-emerald-300/70">
                    Undispatched cancellations stay restricted to Super Admin.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('catering')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0"
                >
                  <span>Open Dispatch Console</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-slate-800 bg-rose-50/40 dark:bg-rose-950/20 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Urgent Events &amp; Cancellations
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {urgentItems.length} item{urgentItems.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('catering')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <span>Open Dispatch Console</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {urgentItems.length === 0 ? (
                  <div className="py-6 text-center space-y-1.5">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Zero urgent escalations or pending cancellations
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      All upcoming catering requests and host schedules are on track.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {urgentItems.slice(0, activeFilter === 'URGENT' ? 12 : 4).map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/60 space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <span
                                className={
                                  item.kind === 'IMMINENT_UNDISPATCHED'
                                    ? 'font-semibold text-amber-700 dark:text-amber-400'
                                    : 'font-semibold text-rose-600 dark:text-rose-400'
                                }
                              >
                                {item.kind === 'CANCELLATION_UNDISPATCHED'
                                  ? 'Cancellation · Undispatched RFP'
                                  : item.kind === 'CANCELLATION_DISPATCHED'
                                  ? `Cancellation · Dispatched (${item.dispatchedCount} Trucks)`
                                  : 'Imminent Event · Undispatched'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatShortDate(item.eventDate)}
                              </span>
                            </div>
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                              {item.title}
                            </h4>
                          </div>

                          <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                            {item.budgetDisplay}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>Host: {item.clientName}</span>
                          {item.headcount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.headcount} guests</span>
                            </>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {item.reasonOrNote}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {item.kind !== 'IMMINENT_UNDISPATCHED' && (
                            <button
                              type="button"
                              disabled={actionBusyId === item.id}
                              onClick={() => handleQuickApproveCancellation(item)}
                              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {actionBusyId === item.id ? 'Finalizing...' : 'Approve Cancellation'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectCateringRequest(item.requestId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>
                              {item.kind === 'IMMINENT_UNDISPATCHED'
                                ? 'Dispatch Now'
                                : 'Inspect in Console'}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {/* MAIN 2-COLUMN WORKSPACE (7/5 SPLIT: FULL-WIDTH RFPs + COMPACT SIGNUPS RAIL) */}
          {(activeFilter === 'ALL' || activeFilter === 'PENDING_RFPS' || activeFilter === 'SIGNUPS') && (
            <div
              className={`grid grid-cols-1 ${
                activeFilter === 'ALL' ? 'lg:grid-cols-12' : 'lg:grid-cols-1'
              } divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-800`}
            >
              {/* PRIMARY COLUMN (7/12): PENDING CATERING REQUESTS */}
              {(activeFilter === 'ALL' || activeFilter === 'PENDING_RFPS') && (
                <div className={`${activeFilter === 'ALL' ? 'lg:col-span-7' : ''} p-5 sm:p-6 flex flex-col justify-between space-y-4`}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <UtensilsCrossed className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Pending Catering Requests
                        </h3>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {undispatchedCount} awaiting dispatch
                      </span>
                    </div>

                    {pendingCateringRequests.length === 0 ? (
                      <div className="py-8 text-center space-y-1.5">
                        <UtensilsCrossed className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          No pending catering RFPs in queue
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          New corporate and private event inquiries will appear here in real time.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {pendingCateringRequests
                          .slice(0, activeFilter === 'PENDING_RFPS' ? 12 : 5)
                          .map((req) => {
                            const dispCount = getDispatchedCount(req);
                            const isUndispatched = req.status === 'PENDING' && dispCount === 0;
                            return (
                              <div key={req.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                      <span
                                        className={
                                          isUndispatched
                                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                                            : 'font-semibold text-indigo-600 dark:text-indigo-400'
                                        }
                                      >
                                        {isUndispatched
                                          ? 'Awaiting Triage'
                                          : `Dispatched (${dispCount} Truck${dispCount === 1 ? '' : 's'})`}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {formatShortDate(req.serviceStartTime)}
                                      </span>
                                    </div>
                                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                                      {req.eventTitle || req.eventType || 'Private Catering Event'}
                                    </h4>
                                  </div>

                                  <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                    {formatBudget(req)}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                  <span className="font-medium text-slate-700 dark:text-slate-300">{req.clientName}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {req.headcount || 0} guests
                                  </span>
                                  {req.eventAddress && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="break-words">{req.eventAddress}</span>
                                    </>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {isUndispatched && (
                                    <button
                                      type="button"
                                      disabled={actionBusyId === req.id}
                                      onClick={() => handleQuickBroadcastRfp(req)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>
                                        {actionBusyId === req.id
                                          ? 'Broadcasting...'
                                          : `Broadcast to Fleet (${verifiedTrucks.length})`}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onSelectCateringRequest(req.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    <span>Triage RFP</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {pendingCateringRequests.length} total active RFP{pendingCateringRequests.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('catering')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <span>View All Catering RFPs</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* SECONDARY RAIL (5/12): RECENT USER SIGNUPS */}
              {(activeFilter === 'ALL' || activeFilter === 'SIGNUPS') && (
                <div className={`${activeFilter === 'ALL' ? 'lg:col-span-5' : ''} p-5 sm:p-6 flex flex-col justify-between space-y-4`}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Recent User Signups
                        </h3>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {recentSignups.length} total users
                      </span>
                    </div>

                    {recentSignups.length === 0 ? (
                      <div className="py-8 text-center space-y-1.5">
                        <Users className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          No recent user registrations found
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          New truck owners, venue managers, and foodies appear here automatically.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {recentSignups
                          .slice(0, activeFilter === 'SIGNUPS' ? 12 : 5)
                          .map((user) => (
                            <div
                              key={user.uid + '-' + user.email}
                              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                                    {formatRoleLabel(user.role)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {formatRelativeTime(user.createdAtRaw)}
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {user.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {user.email}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => onSelectUser(user.email)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                              >
                                <span>Inspect</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Live RBAC directory &amp; permissions
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('users')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <span>Manage All Users</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
