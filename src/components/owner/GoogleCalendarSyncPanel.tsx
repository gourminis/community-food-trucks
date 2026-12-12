import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Trash2,
  X,
  UtensilsCrossed,
  MapPin,
  Clock,
  Sparkles,
  Check,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck } from '../../types';
import {
  googleCalendarService,
  initGoogleCalendarAuth,
  connectGoogleCalendar,
  getGoogleCalendarAccessToken,
  getConnectedGoogleEmail,
  clearGoogleCalendarAccessToken,
  GoogleCalendarAuthExpiredError,
  GoogleCalendarInfo,
  GoogleCalendarSyncConfig,
  DEFAULT_GOOGLE_CALENDAR_CONFIG,
  ExportableOwnerEvent,
  SyncedCalendarEventRecord,
} from '../../services/googleCalendarService';

interface GoogleCalendarSyncPanelProps {
  ownerId?: string;
  trucks: Truck[];
  activeTruckId?: string;
  mode?: 'inline' | 'modal';
  isOpen?: boolean;
  onClose?: () => void;
}

type PendingConfirmationAction =
  | {
      type: 'export';
      events: ExportableOwnerEvent[];
      createCount: number;
      updateCount: number;
      calendarId: string;
      calendarSummary: string;
    }
  | {
      type: 'delete';
      records: SyncedCalendarEventRecord[];
      calendarSummary: string;
    };

function OfficialGoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 active:bg-slate-100 text-[#1f1f1f] border border-[#747775] rounded-full text-sm font-medium shadow-xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-5 h-5 shrink-0 block"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function GoogleCalendarSyncPanel({
  ownerId,
  trucks,
  activeTruckId,
  mode = 'inline',
  isOpen = true,
  onClose,
}: GoogleCalendarSyncPanelProps) {
  const { currentUser } = useAuth();
  const effectiveUserId = ownerId || currentUser?.uid || '';

  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getGoogleCalendarAccessToken());
  const [connectedEmail, setConnectedEmail] = useState<string | null>(() => getConnectedGoogleEmail());
  const [isConnecting, setIsConnecting] = useState(false);

  const [calendars, setCalendars] = useState<GoogleCalendarInfo[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);

  const [config, setConfig] = useState<GoogleCalendarSyncConfig>(DEFAULT_GOOGLE_CALENDAR_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);

  const [events, setEvents] = useState<ExportableOwnerEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [includeAllTrucks, setIncludeAllTrucks] = useState<boolean>(trucks.length > 1);
  const [listFilter, setListFilter] = useState<'all' | 'pending' | 'catering' | 'parking_spot' | 'synced'>('all');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingConfirmationAction | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Track in-memory Google Calendar auth state
  useEffect(() => {
    const unsubscribe = initGoogleCalendarAuth(
      (user) => {
        setNeedsAuth(false);
        setConnectedEmail(getConnectedGoogleEmail() || user.email || null);
      },
      () => {
        setNeedsAuth(true);
        setConnectedEmail(null);
      }
    );
    return unsubscribe;
  }, []);

  // Load saved user sync config from Firestore / localStorage
  useEffect(() => {
    if (!effectiveUserId || (mode === 'modal' && !isOpen)) return;
    let cancelled = false;
    setLoadingConfig(true);
    googleCalendarService
      .getSyncConfig(effectiveUserId)
      .then((loaded) => {
        if (!cancelled) {
          setConfig(loaded);
        }
      })
      .catch((err) => {
        console.warn('Failed to load Google Calendar sync settings:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingConfig(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveUserId, mode, isOpen]);

  // Load user's writable Google Calendars when authenticated
  const loadWritableCalendars = useCallback(async () => {
    if (!getGoogleCalendarAccessToken()) {
      setNeedsAuth(true);
      return;
    }
    setLoadingCalendars(true);
    try {
      const list = await googleCalendarService.listWritableCalendars();
      setCalendars(list);
      // If current calendarId isn't in the list, default to primary
      if (list.length > 0 && config.calendarId !== 'primary' && !list.some((c) => c.id === config.calendarId)) {
        const primaryCal = list.find((c) => c.primary) || list[0];
        if (primaryCal && effectiveUserId) {
          const next = { ...config, calendarId: primaryCal.id, calendarSummary: primaryCal.summary };
          setConfig(next);
          googleCalendarService.saveSyncConfig(effectiveUserId, next).catch(() => {});
        }
      }
    } catch (err: any) {
      if (err instanceof GoogleCalendarAuthExpiredError) {
        setNeedsAuth(true);
        setFeedback({ type: 'info', message: err.message });
      } else {
        setFeedback({
          type: 'error',
          message: err?.message || 'Unable to load your Google Calendars. Please try refreshing.',
        });
      }
    } finally {
      setLoadingCalendars(false);
    }
  }, [config, effectiveUserId]);

  useEffect(() => {
    if (!needsAuth && (mode === 'inline' || isOpen)) {
      loadWritableCalendars();
    }
  }, [needsAuth, mode, isOpen]);

  // Load booked catering events & parking spots
  const loadExportableEvents = useCallback(async () => {
    if (trucks.length === 0) {
      setEvents([]);
      return;
    }
    setLoadingEvents(true);
    try {
      const collected = await googleCalendarService.collectExportableOwnerEvents({
        trucks,
        activeTruckId,
        includeAllTrucks: trucks.length > 1 ? includeAllTrucks : true,
        includePastEvents: config.includePastEvents,
      });
      setEvents(collected);
    } catch (err: any) {
      console.error('Failed to load owner bookings for Google Calendar export:', err);
      setFeedback({
        type: 'error',
        message: 'Could not load booked catering events and parking spots: ' + (err?.message || 'Unknown error'),
      });
    } finally {
      setLoadingEvents(false);
    }
  }, [trucks, activeTruckId, includeAllTrucks, config.includePastEvents]);

  useEffect(() => {
    if (mode === 'inline' || isOpen) {
      loadExportableEvents();
    }
  }, [mode, isOpen, loadExportableEvents]);

  const updateConfig = async (partial: Partial<GoogleCalendarSyncConfig>) => {
    const nextConfig: GoogleCalendarSyncConfig = {
      ...config,
      ...partial,
    };
    setConfig(nextConfig);
    if (effectiveUserId) {
      try {
        await googleCalendarService.saveSyncConfig(effectiveUserId, nextConfig);
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message: 'Saved setting locally, but failed to sync preferences to database: ' + (err?.message || 'Error'),
        });
      }
    }
  };

  const handleGoogleConnect = async () => {
    setIsConnecting(true);
    setFeedback(null);
    try {
      const result = await connectGoogleCalendar(currentUser?.email || undefined);
      setNeedsAuth(false);
      setConnectedEmail(result.email || result.user.email || null);
      if (effectiveUserId && (result.email || result.user.email)) {
        const updated = { ...config, connectedEmail: result.email || result.user.email || undefined };
        setConfig(updated);
        googleCalendarService.saveSyncConfig(effectiveUserId, updated).catch(() => {});
      }
      setFeedback({
        type: 'success',
        message: `Connected to Google Calendar${result.email ? ` as ${result.email}` : ''}. Choose your calendar and confirm events to export.`,
      });
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setFeedback({ type: 'info', message: 'Google sign-in popup was closed before completing authorization.' });
      } else {
        setFeedback({
          type: 'error',
          message: err?.message || 'Failed to connect Google Calendar. Please try again.',
        });
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectCalendar = () => {
    clearGoogleCalendarAccessToken();
    setNeedsAuth(true);
    setConnectedEmail(null);
    setCalendars([]);
    setFeedback({
      type: 'info',
      message: 'Disconnected active Google Calendar session. Sign in with Google whenever you want to export again.',
    });
  };

  // Evaluate sync status for each event against the currently selected calendar
  const evaluatedEvents = useMemo(() => {
    return events
      .filter((evt) => {
        if (evt.sourceType === 'catering' && !config.includeCateringEvents) return false;
        if (evt.sourceType === 'parking_spot' && !config.includeParkingSpots) return false;
        return true;
      })
      .map((evt) => {
        const record = config.syncedEvents?.[evt.sourceKey];
        const isSyncedToSelectedCal = Boolean(record && record.calendarId === config.calendarId);
        const isUpToDate = Boolean(isSyncedToSelectedCal && record?.fingerprint === evt.fingerprint);
        const needsUpdate = Boolean(isSyncedToSelectedCal && record?.fingerprint !== evt.fingerprint);
        return {
          event: evt,
          record,
          status: isUpToDate ? ('synced' as const) : needsUpdate ? ('needs_update' as const) : ('new' as const),
        };
      });
  }, [events, config.includeCateringEvents, config.includeParkingSpots, config.syncedEvents, config.calendarId]);

  const stats = useMemo(() => {
    let cateringCount = 0;
    let parkingCount = 0;
    let pendingCount = 0;
    let syncedCount = 0;
    evaluatedEvents.forEach((item) => {
      if (item.event.sourceType === 'catering') cateringCount++;
      else parkingCount++;
      if (item.status === 'synced') syncedCount++;
      else pendingCount++;
    });
    return { cateringCount, parkingCount, pendingCount, syncedCount, total: evaluatedEvents.length };
  }, [evaluatedEvents]);

  const filteredEvents = useMemo(() => {
    return evaluatedEvents.filter((item) => {
      if (listFilter === 'pending') return item.status !== 'synced';
      if (listFilter === 'synced') return item.status === 'synced';
      if (listFilter === 'catering') return item.event.sourceType === 'catering';
      if (listFilter === 'parking_spot') return item.event.sourceType === 'parking_spot';
      return true;
    });
  }, [evaluatedEvents, listFilter]);

  const pendingEventsList = useMemo(
    () => evaluatedEvents.filter((i) => i.status !== 'synced'),
    [evaluatedEvents]
  );

  // Request explicit user confirmation before exporting/updating events on Google Calendar
  const promptExportConfirmation = (targetEvents: ExportableOwnerEvent[]) => {
    if (needsAuth || !getGoogleCalendarAccessToken()) {
      setNeedsAuth(true);
      setFeedback({ type: 'info', message: 'Please sign in with Google first to export events to Google Calendar.' });
      return;
    }
    if (targetEvents.length === 0) {
      setFeedback({ type: 'info', message: 'All selected bookings are already up to date on your Google Calendar.' });
      return;
    }

    let createCount = 0;
    let updateCount = 0;
    targetEvents.forEach((evt) => {
      const rec = config.syncedEvents?.[evt.sourceKey];
      if (rec && rec.calendarId === config.calendarId) {
        if (rec.fingerprint !== evt.fingerprint) updateCount++;
      } else {
        createCount++;
      }
    });

    if (createCount === 0 && updateCount === 0) {
      setFeedback({ type: 'info', message: 'Every selected event is already synced and up to date.' });
      return;
    }

    setPendingAction({
      type: 'export',
      events: targetEvents,
      createCount,
      updateCount,
      calendarId: config.calendarId || 'primary',
      calendarSummary: config.calendarSummary || 'Primary Calendar',
    });
  };

  // Request explicit user confirmation before removing synced events from Google Calendar
  const promptDeleteConfirmation = (records: SyncedCalendarEventRecord[]) => {
    if (needsAuth || !getGoogleCalendarAccessToken()) {
      setNeedsAuth(true);
      setFeedback({ type: 'info', message: 'Please sign in with Google first to remove events from Google Calendar.' });
      return;
    }
    if (records.length === 0) return;

    setPendingAction({
      type: 'delete',
      records,
      calendarSummary: config.calendarSummary || 'Primary Calendar',
    });
  };

  // Execute confirmed Google Calendar mutation
  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setIsSyncing(true);
    setFeedback(null);

    try {
      if (action.type === 'export') {
        const result = await googleCalendarService.exportEventsToGoogleCalendar(
          action.calendarId,
          action.events,
          config.syncedEvents || {}
        );

        const nextConfig: GoogleCalendarSyncConfig = {
          ...config,
          lastSyncedAt: new Date().toISOString(),
          syncedEvents: result.updatedSyncedEvents,
        };
        setConfig(nextConfig);
        setSelectedKeys(new Set());

        if (effectiveUserId) {
          try {
            await googleCalendarService.saveSyncConfig(effectiveUserId, nextConfig);
          } catch (saveErr) {
            console.warn('Events synced to Google Calendar, but failed to persist metadata:', saveErr);
          }
        }

        const parts: string[] = [];
        if (result.created > 0) parts.push(`${result.created} created`);
        if (result.updated > 0) parts.push(`${result.updated} updated`);
        if (result.skipped > 0) parts.push(`${result.skipped} unchanged`);

        if (result.failed > 0) {
          setFeedback({
            type: 'error',
            message: `Google Calendar sync finished (${parts.join(', ')}), with ${result.failed} failure(s): ${result.errors[0] || 'Check permissions.'}`,
          });
        } else {
          setFeedback({
            type: 'success',
            message: `Google Calendar synced to "${action.calendarSummary}": ${parts.join(', ') || 'All up to date'}.`,
          });
        }
      } else if (action.type === 'delete') {
        const nextSynced = { ...(config.syncedEvents || {}) };
        let removedCount = 0;
        const errors: string[] = [];

        for (const rec of action.records) {
          try {
            await googleCalendarService.removeSyncedEventFromGoogleCalendar(rec);
            delete nextSynced[rec.sourceKey];
            removedCount++;
          } catch (err: any) {
            if (err instanceof GoogleCalendarAuthExpiredError) {
              throw err;
            }
            errors.push(`${rec.title}: ${err?.message || 'Delete failed'}`);
          }
        }

        const nextConfig: GoogleCalendarSyncConfig = {
          ...config,
          syncedEvents: nextSynced,
          lastSyncedAt: new Date().toISOString(),
        };
        setConfig(nextConfig);

        if (effectiveUserId) {
          await googleCalendarService.saveSyncConfig(effectiveUserId, nextConfig).catch(() => {});
        }

        if (errors.length > 0) {
          setFeedback({
            type: 'error',
            message: `Removed ${removedCount} event(s), but ${errors.length} failed: ${errors[0]}`,
          });
        } else {
          setFeedback({
            type: 'success',
            message: `Removed ${removedCount} exported event(s) from Google Calendar.`,
          });
        }
      }
    } catch (err: any) {
      if (err instanceof GoogleCalendarAuthExpiredError) {
        setNeedsAuth(true);
        setFeedback({ type: 'info', message: err.message });
      } else {
        setFeedback({
          type: 'error',
          message: err?.message || 'Google Calendar sync encountered an error.',
        });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const toggleSelectKey = (sourceKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(sourceKey)) next.delete(sourceKey);
      else next.add(sourceKey);
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    const visibleKeys = filteredEvents.map((i) => i.event.sourceKey);
    const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selectedKeys.has(k));
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(visibleKeys));
    }
  };

  const selectedEventsList = useMemo(
    () => evaluatedEvents.filter((i) => selectedKeys.has(i.event.sourceKey)).map((i) => i.event),
    [evaluatedEvents, selectedKeys]
  );

  if (mode === 'modal' && !isOpen) return null;

  const panelBody = (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
      {/* Header */}
      <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-start sm:items-center justify-between gap-4 border-b border-slate-800">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-6 h-6 text-indigo-300" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
                Google Calendar Integration
              </span>
              {!needsAuth ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Connected{connectedEmail ? ` · ${connectedEmail}` : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  Not Connected
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black tracking-tight mt-0.5">
              Personal Google Calendar Sync
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Export your booked catering events and confirmed parking spots directly to your Google Calendar with automatic update detection.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!needsAuth && (
            <button
              type="button"
              onClick={handleDisconnectCalendar}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Disconnect current Google Calendar session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Disconnect</span>
            </button>
          )}
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Close Google Calendar Sync"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-semibold flex items-start justify-between gap-3 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                : feedback.type === 'error'
                ? 'bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800'
                : 'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Auth Gate OR Connected Calendar Settings */}
        {needsAuth ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Connect Your Google Account</span>
              </div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                Sign in with Google to export booked catering events &amp; parking spots
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Grant calendar access to choose any of your personal or team Google Calendars and export upcoming catering contracts and street shift spots in one click. Every calendar update asks for your confirmation first.
              </p>
            </div>
            <div className="shrink-0">
              <OfficialGoogleSignInButton
                onClick={handleGoogleConnect}
                disabled={isConnecting}
                label={isConnecting ? 'Connecting...' : 'Sign in with Google'}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Target Calendar Picker */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gcal-target-select"
                  className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Target Google Calendar</span>
                </label>
                <button
                  type="button"
                  onClick={loadWritableCalendars}
                  disabled={loadingCalendars}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingCalendars ? 'animate-spin' : ''}`} />
                  <span>Refresh List</span>
                </button>
              </div>

              <select
                id="gcal-target-select"
                value={config.calendarId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  const chosen = calendars.find((c) => c.id === chosenId);
                  updateConfig({
                    calendarId: chosenId,
                    calendarSummary: chosen?.summary || (chosenId === 'primary' ? 'Primary Calendar' : chosenId),
                  });
                }}
                disabled={loadingCalendars || loadingConfig}
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                {calendars.length === 0 ? (
                  <option value={config.calendarId || 'primary'}>
                    {config.calendarSummary || 'Primary Calendar'}
                  </option>
                ) : (
                  calendars.map((cal) => (
                    <option key={cal.id} value={cal.id}>
                      {cal.summary}
                    </option>
                  ))
                )}
              </select>

              {config.lastSyncedAt && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  <span>Last synced: {new Date(config.lastSyncedAt).toLocaleString()}</span>
                </p>
              )}
            </div>

            {/* Auto-Export Preferences */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                <span>Auto-Export Preferences</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.autoExportEnabled}
                    onChange={(e) => updateConfig({ autoExportEnabled: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">Auto-detect new bookings</span>
                </label>

                <label className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.includeCateringEvents}
                    onChange={(e) => updateConfig({ includeCateringEvents: e.target.checked })}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">Booked catering events</span>
                </label>

                <label className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.includeParkingSpots}
                    onChange={(e) => updateConfig({ includeParkingSpots: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">Booked parking spots</span>
                </label>

                <label className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.includePastEvents}
                    onChange={(e) => updateConfig({ includePastEvents: e.target.checked })}
                    className="rounded border-slate-300 text-slate-600 focus:ring-slate-500"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">Include past bookings</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Auto-Export Ready Callout when connected and pending events exist */}
        {!needsAuth && config.autoExportEnabled && stats.pendingCount > 0 && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 to-amber-50 dark:from-indigo-950/40 dark:to-amber-950/30 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-indigo-600 text-white shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  Auto-Export Ready: {stats.pendingCount} booking{stats.pendingCount === 1 ? '' : 's'} queued for Google Calendar
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  New or updated booked catering events and parking spots were detected for{' '}
                  <strong>{config.calendarSummary || 'Primary Calendar'}</strong>. Review and confirm to export them now.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => promptExportConfirmation(pendingEventsList.map((i) => i.event))}
              disabled={isSyncing}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              Review &amp; Export ({stats.pendingCount})
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Booked Catering
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              {stats.cateringCount}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50">
            <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Parking Spots
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              {stats.parkingCount}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/50">
            <div className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Ready to Export
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              {stats.pendingCount}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Synced
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              {stats.syncedCount}
            </div>
          </div>
        </div>

        {/* Filter & Bulk Action Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'pending', label: `Pending (${stats.pendingCount})` },
                { id: 'catering', label: `Catering (${stats.cateringCount})` },
                { id: 'parking_spot', label: `Parking Spots (${stats.parkingCount})` },
                { id: 'synced', label: `Synced (${stats.syncedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  listFilter === tab.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {trucks.length > 1 && (
              <button
                type="button"
                onClick={() => setIncludeAllTrucks((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  includeAllTrucks
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800'
                    : 'bg-white text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                {includeAllTrucks ? `All ${trucks.length} Trucks` : 'Active Truck Only'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadExportableEvents}
              disabled={loadingEvents}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
              <span>Refresh Bookings</span>
            </button>

            {selectedEventsList.length > 0 && !needsAuth && (
              <button
                type="button"
                onClick={() => promptExportConfirmation(selectedEventsList)}
                disabled={isSyncing}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CalendarCheck2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Export Selected ({selectedEventsList.length})</span>
              </button>
            )}

            {!needsAuth && (
              <button
                type="button"
                onClick={() => promptExportConfirmation(pendingEventsList.map((i) => i.event))}
                disabled={isSyncing || stats.pendingCount === 0}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>
                  {isSyncing
                    ? 'Syncing...'
                    : stats.pendingCount > 0
                    ? `Export All Pending (${stats.pendingCount})`
                    : 'All Synced'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Bookings Table / List */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {filteredEvents.length > 0 && (
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    filteredEvents.length > 0 &&
                    filteredEvents.every((i) => selectedKeys.has(i.event.sourceKey))
                  }
                  onChange={handleToggleSelectAllVisible}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Select all visible ({filteredEvents.length})</span>
              </label>
              <span>Target: {config.calendarSummary || 'Primary Calendar'}</span>
            </div>
          )}

          {loadingEvents ? (
            <div className="p-8 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading booked catering events and parking spots...</span>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No matching bookings found
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Booked catering events (awarded RFPs or won manual/QR leads) and confirmed parking spots will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
              {filteredEvents.map(({ event, record, status }) => {
                const isCatering = event.sourceType === 'catering';
                return (
                  <div
                    key={event.sourceKey}
                    className="p-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedKeys.has(event.sourceKey)}
                        onChange={() => toggleSelectKey(event.sourceKey)}
                        className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isCatering
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        }`}
                      >
                        {isCatering ? (
                          <UtensilsCrossed className="w-4 h-4" />
                        ) : (
                          <MapPin className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {event.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              isCatering
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                                : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                            }`}
                          >
                            {event.subTypeLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {event.date} · {event.startTimeLabel} – {event.endTimeLabel}
                          </span>
                          <span className="truncate max-w-xs">{event.location}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {status === 'synced' ? (
                        <>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                            <Check className="w-3 h-3" />
                            <span>Synced</span>
                          </span>
                          {record?.htmlLink && (
                            <a
                              href={record.htmlLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
                              title="Open event in Google Calendar"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {!needsAuth && record && (
                            <button
                              type="button"
                              onClick={() => promptDeleteConfirmation([record])}
                              disabled={isSyncing}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                              title="Remove exported event from Google Calendar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => promptExportConfirmation([event])}
                          disabled={isSyncing || needsAuth}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                            status === 'needs_update'
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          {status === 'needs_update' ? 'Update Event' : 'Export'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Explicit User Confirmation Dialog before any Google Calendar create/update/delete call
  const confirmationModal =
    pendingAction && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[1000000] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setPendingAction(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2.5 rounded-xl shrink-0 ${
                      pendingAction.type === 'delete'
                        ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                        : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400'
                    }`}
                  >
                    {pendingAction.type === 'delete' ? (
                      <Trash2 className="w-5 h-5" />
                    ) : (
                      <CalendarCheck2 className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-base font-black text-slate-900 dark:text-white">
                      {pendingAction.type === 'delete'
                        ? `Remove ${pendingAction.records.length} event${pendingAction.records.length === 1 ? '' : 's'} from Google Calendar?`
                        : `Export ${pendingAction.createCount + pendingAction.updateCount} event${pendingAction.createCount + pendingAction.updateCount === 1 ? '' : 's'} to Google Calendar?`}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {pendingAction.type === 'delete'
                        ? `This will permanently delete the Google Calendar copy from "${pendingAction.calendarSummary}". Your booking inside the Owner Dashboard will remain intact.`
                        : `Target calendar: "${pendingAction.calendarSummary}" (${pendingAction.createCount} new, ${pendingAction.updateCount} update${pendingAction.updateCount === 1 ? '' : 's'}).`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 max-h-64 overflow-y-auto space-y-2 bg-slate-50/70 dark:bg-slate-950/40">
                {pendingAction.type === 'export'
                  ? pendingAction.events.map((evt) => {
                      const rec = config.syncedEvents?.[evt.sourceKey];
                      const isUpdate = Boolean(rec && rec.calendarId === pendingAction.calendarId);
                      return (
                        <div
                          key={evt.sourceKey}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {evt.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {evt.date} · {evt.startTimeLabel} – {evt.endTimeLabel} · {evt.location}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                              isUpdate
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {isUpdate ? 'Update' : 'Create'}
                          </span>
                        </div>
                      );
                    })
                  : pendingAction.records.map((rec) => (
                      <div
                        key={rec.sourceKey}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {rec.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {rec.date}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-700 shrink-0">
                          Delete
                        </span>
                      </div>
                    ))}
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPendingAction}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-black shadow-xs cursor-pointer ${
                    pendingAction.type === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {pendingAction.type === 'delete'
                    ? 'Confirm Removal'
                    : 'Confirm & Export to Google Calendar'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (mode === 'modal' && typeof document !== 'undefined') {
    return (
      <>
        {createPortal(
          <div
            className="fixed inset-0 z-[999990] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
            onClick={onClose}
          >
            <div
              className="w-full max-w-4xl"
              onClick={(e) => e.stopPropagation()}
            >
              {panelBody}
            </div>
          </div>,
          document.body
        )}
        {confirmationModal}
      </>
    );
  }

  return (
    <>
      {panelBody}
      {confirmationModal}
    </>
  );
}

/**
 * Compact toolbar trigger button that opens the Google Calendar Sync modal from any Owner Dashboard view
 */
export function GoogleCalendarQuickButton({
  ownerId,
  trucks,
  activeTruckId,
  variant = 'default',
  className = '',
}: {
  ownerId?: string;
  trucks: Truck[];
  activeTruckId?: string;
  variant?: 'default' | 'compact' | 'dark';
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean>(() => Boolean(getGoogleCalendarAccessToken()));

  useEffect(() => {
    const unsub = initGoogleCalendarAuth(
      () => setIsConnected(true),
      () => setIsConnected(false)
    );
    return unsub;
  }, []);

  const baseClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer border border-slate-700'
      : variant === 'compact'
      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer shadow-2xs'
      : 'inline-flex items-center gap-2 px-3.5 py-2.5 bg-white hover:bg-indigo-50 text-slate-800 border border-slate-300 hover:border-indigo-300 rounded-xl text-xs font-bold transition-all shadow-2xs shrink-0 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`${baseClass} ${className}`}
        title="Sync booked catering events and parking spots to your personal Google Calendar"
      >
        <CalendarCheck2 className={`w-3.5 h-3.5 shrink-0 ${isConnected ? 'text-emerald-500' : 'text-indigo-600'}`} />
        <span>Google Calendar</span>
        {isConnected && (
          <span
            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
            aria-label="Connected"
          />
        )}
      </button>

      <GoogleCalendarSyncPanel
        ownerId={ownerId}
        trucks={trucks}
        activeTruckId={activeTruckId}
        mode="modal"
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
