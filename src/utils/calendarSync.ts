export interface CalendarEventDetails {
  title: string;
  description: string;
  location: string;
  startDateTime: string; // ISO or YYYY-MM-DDTHH:mm:ss
  endDateTime: string;   // ISO or YYYY-MM-DDTHH:mm:ss
  clientName?: string;
  clientEmail?: string;
  truckName?: string;
  portalUrl?: string;
}

function formatGoogleDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) {
      // Fallback to today + 2 hours
      const now = new Date();
      return now.toISOString().replace(/-|:|\.\d+/g, '');
    }
    return d.toISOString().replace(/-|:|\.\d+/g, '');
  } catch {
    return new Date().toISOString().replace(/-|:|\.\d+/g, '');
  }
}

/**
 * Builds an active Google Calendar Template URL
 */
export function generateGoogleCalendarUrl(details: CalendarEventDetails): string {
  const start = formatGoogleDate(details.startDateTime);
  const end = formatGoogleDate(details.endDateTime);

  const fullDescription = [
    details.description,
    '',
    '----------------------------------------',
    `Event Organized via: Bellevue Food Trucks Collective`,
    details.truckName ? `Assigned Food Truck: ${details.truckName}` : '',
    details.clientName ? `Client Organizer: ${details.clientName}` : '',
    details.clientEmail ? `Contact Email: ${details.clientEmail}` : '',
    details.portalUrl ? `Direct Management Vault: ${details.portalUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: details.title,
    dates: `${start}/${end}`,
    details: fullDescription,
    location: details.location,
  });

  if (details.clientEmail) {
    params.append('add', details.clientEmail);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Formats a valid RFC 5545 iCalendar (.ics) string buffer
 */
export function generateICalendarData(details: CalendarEventDetails): string {
  const uid = `bftc-event-${Date.now()}@communityfoodtrucks.com`;
  const nowStr = formatGoogleDate(new Date().toISOString());
  const startStr = formatGoogleDate(details.startDateTime);
  const endStr = formatGoogleDate(details.endDateTime);

  const cleanDescription = (details.description || '')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

  const cleanLocation = (details.location || '')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bellevue Food Trucks Collective//Catering Dispatch Engine//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStr}`,
    `DTSTART:${startStr}`,
    `DTEND:${endStr}`,
    `SUMMARY:${details.title}`,
    `DESCRIPTION:${cleanDescription}\\n\\nOrganized with Bellevue Food Trucks Marketplace.`,
    `LOCATION:${cleanLocation}`,
    'STATUS:CONFIRMED',
    details.clientEmail ? `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=${details.clientName || 'Client'}:mailto:${details.clientEmail}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

/**
 * Initiates browser download of .ics calendar file
 */
export function downloadICalFile(details: CalendarEventDetails, fileName?: string): void {
  const icsData = generateICalendarData(details);
  const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || `catering-event-${Date.now()}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const createGoogleCalendarUrl = generateGoogleCalendarUrl;
export const downloadIcsFile = downloadICalFile;
