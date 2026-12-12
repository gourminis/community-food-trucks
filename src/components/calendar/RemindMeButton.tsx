import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bell, BellRing, Calendar, Clock, MapPin, Check, Trash2, 
  X, ExternalLink, Download, Sparkles, AlertCircle, Volume2, ShieldCheck 
} from 'lucide-react';
import { parseLocalDateTime, formatUTCForCalendar, formatTime12h, formatTimeRange12h } from '../../utils/timeUtils';

export interface EventReminderData {
  eventId: string; // unique schedule ID or identifier
  title: string;
  truckName: string;
  cuisine?: string;
  locationName: string;
  address: string;
  date: string; // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  description?: string;
}

export interface EventReminderRecord extends EventReminderData {
  leadTimeMinutes: number; // 15, 30, 60, 120, 1440
  createdAt: string;
  notificationEnabled: boolean;
}

const LOCAL_STORAGE_KEY = 'foodtruck_event_reminders_v1';

export function getSavedReminders(): EventReminderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveReminderRecord(record: EventReminderRecord): EventReminderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const current = getSavedReminders();
    const existingIndex = current.findIndex(r => r.eventId === record.eventId);
    let updated: EventReminderRecord[];
    if (existingIndex >= 0) {
      updated = [...current];
      updated[existingIndex] = record;
    } else {
      updated = [record, ...current];
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('foodtruck_reminders_changed'));
    return updated;
  } catch {
    return [];
  }
}

export function removeReminderRecord(eventId: string): EventReminderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const current = getSavedReminders();
    const updated = current.filter(r => r.eventId !== eventId);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('foodtruck_reminders_changed'));
    return updated;
  } catch {
    return [];
  }
}

interface RemindMeButtonProps {
  event: EventReminderData;
  variant?: 'button' | 'compact' | 'icon' | 'outline' | 'pill';
  buttonText?: string;
  className?: string;
}

function parseDateTime(dateStr: string, timeStr?: string, defaultHour = 11): Date {
  return parseLocalDateTime(dateStr, timeStr, defaultHour);
}

function formatISOExtended(d: Date): string {
  return d.toISOString();
}

export function RemindMeButton({
  event,
  variant = 'button',
  buttonText,
  className = ''
}: RemindMeButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [allReminders, setAllReminders] = useState<EventReminderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'set' | 'all'>('set');
  const [leadTime, setLeadTime] = useState<number>(30); // default 30 mins
  const [notifyPermission, setNotifyPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sync state with local storage
  useEffect(() => {
    const sync = () => {
      const records = getSavedReminders();
      setAllReminders(records);
    };
    sync();

    const handleCustomEvent = () => sync();
    window.addEventListener('foodtruck_reminders_changed', handleCustomEvent);
    return () => window.removeEventListener('foodtruck_reminders_changed', handleCustomEvent);
  }, []);

  const savedRecord = allReminders.find(r => r.eventId === event.eventId);
  const isReminded = Boolean(savedRecord);

  // Auto-fill lead time if already saved
  useEffect(() => {
    if (savedRecord) {
      setLeadTime(savedRecord.leadTimeMinutes);
    }
  }, [savedRecord]);

  // Handle saving reminder to local storage
  const handleSaveLocalStorage = async () => {
    let hasNotifyPermission = notifyPermission === 'granted';

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        setNotifyPermission(perm);
        hasNotifyPermission = perm === 'granted';
      } catch (err) {
        console.warn('Notification permission request failed', err);
      }
    }

    const record: EventReminderRecord = {
      ...event,
      leadTimeMinutes: leadTime,
      createdAt: new Date().toISOString(),
      notificationEnabled: hasNotifyPermission
    };

    saveReminderRecord(record);
    setToastMessage('Reminder saved to browser storage!');
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Handle removing reminder
  const handleRemoveReminder = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    removeReminderRecord(id);
    setToastMessage('Reminder removed');
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Calendar URLs
  const startDate = parseDateTime(event.date, event.startTime, 11);
  const endDate = parseDateTime(event.date, event.endTime || (event.startTime ? undefined : '2:00 PM'), 14);
  if (endDate <= startDate) {
    endDate.setTime(startDate.getTime() + 2 * 60 * 60 * 1000);
  }

  const startUtcStr = formatUTCForCalendar(startDate);
  const endUtcStr = formatUTCForCalendar(endDate);

  const calTitle = event.title || `${event.truckName} at ${event.locationName}`;
  const calDesc = event.description || `${event.truckName} (${event.cuisine || 'Food Truck'}) serving at ${event.locationName}. Address: ${event.address}.`;
  const calLoc = `${event.locationName}, ${event.address}`;

  const googleUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(calTitle)}&dates=${startUtcStr}/${endUtcStr}&details=${encodeURIComponent(calDesc)}&location=${encodeURIComponent(calLoc)}`;
  const outlookWebUrl = `https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=${encodeURIComponent(calTitle)}&startdt=${formatISOExtended(startDate)}&enddt=${formatISOExtended(endDate)}&body=${encodeURIComponent(calDesc)}&location=${encodeURIComponent(calLoc)}`;
  const yahooUrl = `https://calendar.yahoo.com/?v=60&view=d&type=20&title=${encodeURIComponent(calTitle)}&st=${startUtcStr}&et=${endUtcStr}&desc=${encodeURIComponent(calDesc)}&in_loc=${encodeURIComponent(calLoc)}`;

  const handleDownloadIcs = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Food Truck Events//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      `SUMMARY:${calTitle.replace(/\n/g, ' ')}`,
      `DESCRIPTION:${calDesc.replace(/\n/g, ' ')}`,
      `LOCATION:${calLoc.replace(/\n/g, ' ')}`,
      `DTSTART:${startUtcStr}`,
      `DTEND:${endUtcStr}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const sanitizedTitle = calTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    link.setAttribute('download', `${sanitizedTitle || 'food_truck_reminder'}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    setToastMessage('Apple/ICS Calendar file downloaded!');
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Button Trigger Styling based on variant
  const renderTriggerButton = () => {
    const isSaved = isReminded;

    if (variant === 'pill') {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
            isSaved
              ? 'bg-amber-500 text-slate-950 border border-amber-400 ring-2 ring-amber-400/30'
              : 'bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
          } ${className}`}
          title={isSaved ? 'Reminder Active - Click to Manage' : 'Set Event Reminder'}
        >
          {isSaved ? (
            <>
              <BellRing className="w-3.5 h-3.5 fill-slate-950 shrink-0" />
              <span>{buttonText || 'Reminded'}</span>
            </>
          ) : (
            <>
              <Bell className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{buttonText || 'Remind Me'}</span>
            </>
          )}
        </button>
      );
    }

    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
            isSaved
              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-extrabold'
              : 'bg-slate-100 dark:bg-slate-800/80 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
          } ${className}`}
          title={isSaved ? 'Reminder saved - Click to manage' : 'Set Event Reminder'}
        >
          {isSaved ? <BellRing className="w-3 h-3 text-amber-600 dark:text-amber-400" /> : <Bell className="w-3 h-3 text-amber-500" />}
          <span>{buttonText || (isSaved ? 'Saved' : 'Remind')}</span>
        </button>
      );
    }

    if (variant === 'icon') {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          className={`p-1.5 rounded-xl transition-all cursor-pointer relative ${
            isSaved
              ? 'bg-amber-500 text-slate-950 shadow-xs'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 hover:text-amber-900 dark:hover:bg-slate-700'
          } ${className}`}
          title={isSaved ? 'Reminder Active - Click to Manage' : 'Set Event Reminder'}
        >
          {isSaved ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          {isSaved && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 border-2 border-white dark:border-slate-900 rounded-full animate-pulse" />
          )}
        </button>
      );
    }

    if (variant === 'outline') {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
            isSaved
              ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
          } ${className}`}
        >
          {isSaved ? <BellRing className="w-3.5 h-3.5 text-amber-500" /> : <Bell className="w-3.5 h-3.5 text-amber-500" />}
          <span>{buttonText || (isSaved ? 'Reminder Set' : 'Remind Me')}</span>
        </button>
      );
    }

    // Default 'button'
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
          isSaved
            ? 'bg-amber-500 text-slate-950 border border-amber-400 ring-2 ring-amber-400/20'
            : 'bg-slate-200 dark:bg-slate-700 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200'
        } ${className}`}
        title={isSaved ? 'Reminder Active - Click to Manage' : 'Set Event Reminder'}
      >
        {isSaved ? <BellRing className="w-3.5 h-3.5 shrink-0" /> : <Bell className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
        <span>{buttonText || (isSaved ? 'Reminded' : 'Remind Me')}</span>
      </button>
    );
  };

  const formattedDateStr = new Date(event.date + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });

  return (
    <>
      {renderTriggerButton()}

      {/* REMIND ME MODAL */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(false);
          }}
        >
          <div
            className="relative bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150 text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-amber-500 text-slate-950 rounded-2xl shadow-xs">
                  <Bell className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-black leading-tight text-slate-900 dark:text-white">
                    Event Reminder
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                    Save to local browser or sync with calendar
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/40 text-xs font-black">
              <button
                type="button"
                onClick={() => setActiveTab('set')}
                className={`flex-1 py-3 text-center transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'set'
                    ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Set Reminder
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`flex-1 py-3 text-center transition-colors cursor-pointer border-b-2 flex items-center justify-center gap-1.5 ${
                  activeTab === 'all'
                    ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>My Saved Reminders</span>
                <span className="px-1.5 py-0.2 bg-amber-500 text-slate-950 rounded-full text-[10px] font-black">
                  {allReminders.length}
                </span>
              </button>
            </div>

            {/* Toast Feedback Banner */}
            {toastMessage && (
              <div className="bg-emerald-500 text-slate-950 text-xs font-black px-4 py-2 text-center animate-in fade-in duration-200 flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}

            {/* Body Content */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[60vh]">
              {activeTab === 'set' ? (
                <>
                  {/* Event Details Preview */}
                  <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-amber-700 dark:text-amber-300 tracking-wider">
                        Target Event
                      </span>
                      <span className="text-xs font-black text-amber-900 dark:text-amber-200 bg-amber-200 dark:bg-amber-900/80 px-2 py-0.5 rounded-lg">
                        {formattedDateStr}
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      {event.truckName}
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{formatTimeRange12h(event.startTime, event.endTime) || 'Scheduled'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-bold truncate">
                        <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{event.locationName}</span>
                      </div>
                    </div>
                  </div>

                  {/* 1. BROWSER LOCAL STORAGE REMINDER OPTION */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          Save to Local Browser Storage
                        </span>
                      </div>
                      {isReminded && (
                        <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30">
                          Active Reminder
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400">
                        When should we alert you?
                      </label>
                      <select
                        value={leadTime}
                        onChange={(e) => setLeadTime(Number(e.target.value))}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 outline-none"
                      >
                        <option value={15}>15 minutes before shift starts</option>
                        <option value={30}>30 minutes before shift starts</option>
                        <option value={60}>1 hour before shift starts</option>
                        <option value={120}>2 hours before shift starts</option>
                        <option value={1440}>Morning of event (1 day before)</option>
                      </select>
                    </div>

                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleSaveLocalStorage}
                        className="flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition-all cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                      >
                        <BellRing className="w-4 h-4" />
                        <span>{isReminded ? 'Update Local Reminder' : 'Save Reminder to Browser'}</span>
                      </button>

                      {isReminded && (
                        <button
                          type="button"
                          onClick={(e) => handleRemoveReminder(event.eventId, e)}
                          className="py-2.5 px-3 bg-rose-100 dark:bg-rose-950/60 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs transition-all cursor-pointer flex items-center gap-1"
                          title="Remove reminder"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 2. CALENDAR SYNC OPTIONS */}
                  <div className="space-y-2">
                    <span className="text-xs font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider block">
                      Sync to External Calendar
                    </span>

                    <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                      <a
                        href={googleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 rounded-xl transition-all flex items-center justify-between border border-slate-200 dark:border-slate-700"
                      >
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Google Calendar</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </a>

                      <button
                        type="button"
                        onClick={handleDownloadIcs}
                        className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 rounded-xl transition-all flex items-center justify-between border border-slate-200 dark:border-slate-700 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Download className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Apple / ICS</span>
                        </span>
                        <Download className="w-3.5 h-3.5 opacity-60" />
                      </button>

                      <a
                        href={outlookWebUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 rounded-xl transition-all flex items-center justify-between border border-slate-200 dark:border-slate-700"
                      >
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
                          <span>Outlook Web</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </a>

                      <a
                        href={yahooUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 rounded-xl transition-all flex items-center justify-between border border-slate-200 dark:border-slate-700"
                      >
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-purple-500 shrink-0" />
                          <span>Yahoo Calendar</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </a>
                    </div>
                  </div>
                </>
              ) : (
                /* MY SAVED REMINDERS TAB */
                <div className="space-y-3">
                  {allReminders.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                      <Bell className="w-8 h-8 text-slate-400 mx-auto" />
                      <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">No saved reminders yet</h4>
                      <p className="text-xs text-slate-500">Click 'Remind Me' on any food truck event card to save reminders locally in your browser.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                      {allReminders.map((rec) => (
                        <div
                          key={rec.eventId}
                          className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <h5 className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {rec.truckName}
                            </h5>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-bold text-amber-600 dark:text-amber-400">
                                {rec.date}
                              </span>
                              <span>•</span>
                              <span>{formatTimeRange12h(rec.startTime, rec.endTime)}</span>
                              <span>•</span>
                              <span className="truncate max-w-[140px]">{rec.locationName}</span>
                            </div>
                            <span className="inline-block text-[10px] font-black bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.2 rounded-md">
                              Alert {rec.leadTimeMinutes}m before
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleRemoveReminder(rec.eventId, e)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer shrink-0"
                            title="Remove reminder"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span className="font-bold">
                {allReminders.length} {allReminders.length === 1 ? 'event' : 'events'} saved in local browser storage
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
