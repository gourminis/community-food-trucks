import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, Download, ExternalLink, X, ChevronDown } from 'lucide-react';
import { parseLocalDateTime, formatUTCForCalendar, formatTime12h } from '../../utils/timeUtils';

export interface CalendarEventData {
  title: string;
  description?: string;
  location?: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:MM or HH:MM AM/PM
  endTime?: string; // HH:MM or HH:MM AM/PM
}

interface AddToCalendarButtonProps {
  event: CalendarEventData;
  variant?: 'button' | 'dropdown' | 'compact' | 'icon' | 'outline';
  buttonText?: string;
  className?: string;
}

function parseDateTime(dateStr: string, timeStr?: string, defaultHour = 11): Date {
  return parseLocalDateTime(dateStr, timeStr, defaultHour);
}

function formatISOExtended(d: Date): string {
  return d.toISOString();
}

export function AddToCalendarButton({
  event,
  variant = 'button',
  buttonText = 'Add to Calendar',
  className = ''
}: AddToCalendarButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const startDate = parseDateTime(event.date, event.startTime, 11);
  const endDate = parseDateTime(event.date, event.endTime || (event.startTime ? undefined : '2:00 PM'), 14);

  // Fallback: Ensure endDate is after startDate
  if (endDate <= startDate) {
    endDate.setTime(startDate.getTime() + 2 * 60 * 60 * 1000); // Default +2 hours
  }

  const startUtcStr = formatUTCForCalendar(startDate);
  const endUtcStr = formatUTCForCalendar(endDate);

  const title = event.title || 'Food Truck Event';
  const description = event.description || 'Scheduled food truck stop in Bellevue, WA.';
  const location = event.location || 'Bellevue, WA';

  // Calendar URLs
  const googleUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${startUtcStr}/${endUtcStr}&details=${encodeURIComponent(description)}&location=${encodeURIComponent(location)}`;
  const outlookWebUrl = `https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=${encodeURIComponent(title)}&startdt=${formatISOExtended(startDate)}&enddt=${formatISOExtended(endDate)}&body=${encodeURIComponent(description)}&location=${encodeURIComponent(location)}`;
  const office365Url = `https://outlook.office.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=${encodeURIComponent(title)}&startdt=${formatISOExtended(startDate)}&enddt=${formatISOExtended(endDate)}&body=${encodeURIComponent(description)}&location=${encodeURIComponent(location)}`;
  const yahooUrl = `https://calendar.yahoo.com/?v=60&view=d&type=20&title=${encodeURIComponent(title)}&st=${startUtcStr}&et=${endUtcStr}&desc=${encodeURIComponent(description)}&in_loc=${encodeURIComponent(location)}`;

  // Download .ics File for Apple Calendar / Outlook Desktop / General ICS
  const handleDownloadIcs = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Bellevue Food Trucks//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      `SUMMARY:${title.replace(/\n/g, ' ')}`,
      `DESCRIPTION:${description.replace(/\n/g, ' ')}`,
      `LOCATION:${location.replace(/\n/g, ' ')}`,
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
    const sanitizedTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    link.setAttribute('download', `${sanitizedTitle || 'food_truck_event'}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
    setIsOpen(false);
  };

  // Base button styles according to variant
  let buttonStyle = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-2xs ';
  
  if (variant === 'compact') {
    buttonStyle += 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900 ';
  } else if (variant === 'outline') {
    buttonStyle += 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-50 ';
  } else if (variant === 'icon') {
    buttonStyle = 'p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-slate-700 transition-all cursor-pointer ';
  } else {
    // Default 'button'
    buttonStyle += 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white shadow-xs hover:shadow-sm ';
  }

  return (
    <div className={`relative inline-block text-left ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        className={buttonStyle}
        title="Add to Calendar (Google, Apple, Outlook, Yahoo)"
      >
        <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        {variant !== 'icon' && (
          <>
            <span>{downloaded ? 'Added!' : buttonText}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </>
        )}
      </button>

      {/* Unclipped Centered Modal Popup rendered directly into document.body (Never hidden in background) */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[999999] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(false);
          }}
        >
          <div 
            className="relative bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 rounded-xl">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">Add to Calendar</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{title}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />
                  <span className="font-bold">Google Calendar</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600 transition-colors" />
              </a>

              <button
                type="button"
                onClick={handleDownloadIcs}
                className="w-full text-left flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-slate-900 dark:bg-white shrink-0" />
                  <span className="font-bold">Apple Calendar (.ics)</span>
                </div>
                {downloaded ? <Check className="w-4 h-4 text-emerald-600" /> : <Download className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />}
              </button>

              <a
                href={outlookWebUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-sky-600 shrink-0" />
                  <span className="font-bold">Outlook.com</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
              </a>

              <a
                href={office365Url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-indigo-600 shrink-0" />
                  <span className="font-bold">Office 365</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
              </a>

              <a
                href={yahooUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-purple-600 shrink-0" />
                  <span className="font-bold">Yahoo Calendar</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
              </a>
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

/**
 * Helper to download a single combined .ics file for multiple schedules (e.g. all shifts at a location)
 */
export function downloadLocationScheduleIcs(
  locationName: string,
  events: CalendarEventData[]
) {
  if (!events || events.length === 0) return;

  const icsEvents = events.map(evt => {
    const startDate = parseDateTime(evt.date, evt.startTime, 11);
    const endDate = parseDateTime(evt.date, evt.endTime || (evt.startTime ? undefined : '2:00 PM'), 14);
    if (endDate <= startDate) {
      endDate.setTime(startDate.getTime() + 2 * 60 * 60 * 1000);
    }

    const startUtcStr = formatUTCForCalendar(startDate);
    const endUtcStr = formatUTCForCalendar(endDate);

    return [
      'BEGIN:VEVENT',
      `SUMMARY:${(evt.title || 'Food Truck Stop').replace(/\n/g, ' ')}`,
      `DESCRIPTION:${(evt.description || '').replace(/\n/g, ' ')}`,
      `LOCATION:${(evt.location || locationName).replace(/\n/g, ' ')}`,
      `DTSTART:${startUtcStr}`,
      `DTEND:${endUtcStr}`,
      'STATUS:CONFIRMED',
      'END:VEVENT'
    ].join('\r\n');
  }).join('\r\n');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bellevue Food Trucks//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    icsEvents,
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const sanitized = locationName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  link.setAttribute('download', `bellevue_schedules_${sanitized}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}
