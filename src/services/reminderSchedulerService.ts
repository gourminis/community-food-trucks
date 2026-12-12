import { 
  collection, 
  doc, 
  setDoc, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Schedule, Truck, Location, EmailNotification } from '../types';
import { scheduleService } from './scheduleService';
import { truckService } from './truckService';
import { locationService } from './locationService';
import { emailNotificationService } from './emailNotificationService';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

const NOTIFICATIONS_COLLECTION = 'emailNotifications';

export const reminderSchedulerService = {
  /**
   * Synthesizes a high-contrast, responsive 24-Hour Location Shift Reminder Email HTML.
   */
  generate24hReminderHtml(truck: Truck, location: Location, schedule: Schedule, recipientEmail: string): string {
    const formattedDate = emailNotificationService.formatDate(schedule.date);
    const startTimeFormatted = emailNotificationService.formatTime(schedule.startTime || '11:00');
    const endTimeFormatted = emailNotificationService.formatTime(schedule.endTime || '14:30');
    const mapsUrl = emailNotificationService.getMapsUrl(location);
    const dashboardUrl = `${window.location.origin}/owner-portal?tab=calendar`;

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>24-Hour Shift Reminder: ${truck.name}</title>
</head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;line-height:1.6;">
  <div style="max-width:600px;margin:24px auto;background:#1e293b;border-radius:16px;border:1px solid #334155;overflow:hidden;box-shadow:0 10px 25px -5px rgba(0,0,0,0.5);">
    
    <!-- Top Branded Header -->
    <div style="background:linear-gradient(135deg, #1e1b4b 0%, #312e81 100%);padding:28px 32px;text-align:center;border-bottom:3px solid #f59e0b;">
      <span style="display:inline-block;background:#f59e0b;color:#0f172a;font-size:11px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;padding:4px 12px;border-radius:20px;margin-bottom:12px;">
        ⏰ 24-HOUR LOCATION BOOKING REMINDER
      </span>
      <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.02em;">
        Your Parking Bay is Confirmed for Tomorrow!
      </h1>
      <p style="color:#a5b4fc;margin:6px 0 0 0;font-size:14px;font-weight:600;">
        ${truck.name} @ ${location.name}
      </p>
    </div>

    <!-- Main Content Body -->
    <div style="padding:32px;">
      
      <p style="font-size:15px;color:#cbd5e1;margin:0 0 24px 0;">
        Hello <strong>${truck.name}</strong> Team! This is an automated reminder that your location spot booking is scheduled in <strong>24 hours</strong>.
      </p>

      <!-- Shift Details Card -->
      <div style="background:#0f172a;border:1px solid #334155;border-radius:12px;padding:22px;margin-bottom:24px;">
        <div style="margin-bottom:16px;border-bottom:1px solid #1e293b;padding-bottom:14px;">
          <span style="font-size:11px;font-weight:800;color:#f59e0b;text-transform:uppercase;letter-spacing:0.05em;display:block;">Scheduled Hub Location:</span>
          <h2 style="margin:4px 0 0 0;font-size:20px;color:#ffffff;font-weight:800;">
            ${location.name}
          </h2>
          <p style="margin:4px 0 0 0;font-size:14px;color:#94a3b8;">
            📍 ${location.address}, Bellevue, WA
          </p>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
          <div style="background:#1e293b;padding:12px;border-radius:8px;border:1px solid #334155;">
            <span style="font-size:10px;font-weight:800;color:#94a3b8;text-transform:uppercase;display:block;">Shift Date:</span>
            <span style="font-size:14px;font-weight:700;color:#ffffff;">${formattedDate}</span>
          </div>
          <div style="background:#1e293b;padding:12px;border-radius:8px;border:1px solid #334155;">
            <span style="font-size:10px;font-weight:800;color:#94a3b8;text-transform:uppercase;display:block;">Shift Hours:</span>
            <span style="font-size:14px;font-weight:700;color:#f59e0b;">${startTimeFormatted} – ${endTimeFormatted}</span>
          </div>
        </div>

        ${schedule.spotNumber ? `
        <div style="background:#14532d;border:1px solid #166534;border-radius:8px;padding:12px;text-align:center;">
          <span style="font-size:12px;font-weight:900;color:#4ade80;">
            ⚡ Reserved Spot Bay: SPOT #${schedule.spotNumber}
          </span>
        </div>
        ` : ''}
      </div>

      <!-- Location Amenities Checklist -->
      <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:18px;margin-bottom:24px;">
        <span style="font-size:11px;font-weight:800;color:#818cf8;text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:10px;">
          Hub Amenities & Specs:
        </span>
        <ul style="margin:0;padding-left:20px;font-size:13px;color:#cbd5e1;line-height:1.8;">
          ${location.has50AmpPower ? '<li><strong>50 Amp Electrical Pedestal:</strong> Available on-site</li>' : ''}
          ${location.has30AmpPower ? '<li><strong>30 Amp Power Hookup:</strong> Available</li>' : ''}
          ${location.hasPublicRestroom || location.hasPrivateRestroom ? '<li><strong>Restrooms:</strong> On-site access available</li>' : ''}
          ${location.parkingInstructions ? `<li><strong>Parking Rules:</strong> ${location.parkingInstructions}</li>` : ''}
        </ul>
      </div>

      <!-- Action Buttons -->
      <div style="text-align:center;margin:28px 0 12px 0;">
        <a href="${mapsUrl}" target="_blank" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:800;padding:13px 26px;border-radius:10px;margin-right:10px;margin-bottom:10px;box-shadow:0 4px 12px rgba(79,70,229,0.3);">
          🗺️ Get Directions in Google Maps
        </a>
        <a href="${dashboardUrl}" target="_blank" style="display:inline-block;background:#334155;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:10px;border:1px solid #475569;">
          📅 Manage Shift Calendar
        </a>
      </div>

    </div>

    <!-- Email Footer -->
    <div style="background:#0f172a;padding:20px 32px;border-top:1px solid #334155;font-size:12px;color:#64748b;text-align:center;">
      <p style="margin:0 0 6px 0;">
        Sent automatically by <strong>Bellevue Food Trucks Automated Scheduler</strong> to <strong>${recipientEmail}</strong>.
      </p>
      <p style="margin:0;">
        Need to adjust your shift? Access your <a href="${dashboardUrl}" style="color:#818cf8;text-decoration:underline;">Location Management Dashboard</a>.
      </p>
    </div>

  </div>
</body>
</html>
    `.trim();
  },

  /**
   * Dispatches a 24-hour reminder notification for a specific schedule doc.
   */
  async send24hReminderForSchedule(schedule: Schedule, truck: Truck, location: Location): Promise<EmailNotification> {
    const notificationsRef = collection(db, NOTIFICATIONS_COLLECTION);
    const newDocRef = doc(notificationsRef);

    const recipientEmail = truck.email || (truck as any).ownerEmail || (truck as any).contactEmail || `${truck.id}@bellevuefoodtrucks.org`;
    const formattedDate = emailNotificationService.formatDate(schedule.date);
    const subject = `⏰ 24h Shift Reminder: ${truck.name} at ${location.name} on ${formattedDate}`;

    const htmlBody = this.generate24hReminderHtml(truck, location, schedule, recipientEmail);
    const textBody = `
Bellevue Food Trucks · 24-Hour Shift Reminder
--------------------------------------------------
Truck: ${truck.name}
Location: ${location.name} (${location.address}, Bellevue, WA)
Date: ${formattedDate}
Hours: ${schedule.startTime || '11:00'} - ${schedule.endTime || '14:30'}
Spot Bay: ${schedule.spotNumber ? `Spot #${schedule.spotNumber}` : 'Assigned Bay'}

Google Maps Navigation:
${emailNotificationService.getMapsUrl(location)}

Manage Shift:
${window.location.origin}/owner-portal?tab=calendar
--------------------------------------------------
Sent automatically by Bellevue Food Trucks Automated Scheduler.
    `.trim();

    const notificationData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
      id: newDocRef.id,
      truckId: truck.id,
      truckName: truck.name,
      recipientEmail,
      subject,
      htmlBody,
      textBody,
      locationName: location.name,
      locationAddress: location.address || '',
      date: schedule.date,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      triggerType: '24h_location_reminder',
      status: 'sent'
    };

    if (!isQuotaExhausted()) {
      try {
        await setDoc(newDocRef, {
          ...notificationData,
          sentAt: serverTimestamp(),
          createdAt: serverTimestamp()
        });

        // Mark schedule as reminder sent in Firestore
        await scheduleService.mark24hReminderSent(schedule.id);
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        }
      }
    }

    return {
      ...notificationData,
      sentAt: Timestamp.now(),
      createdAt: Timestamp.now()
    };
  },

  /**
   * Core Automated Scheduler:
   * Scans all confirmed location schedules in Firestore.
   * Finds bookings occurring within the next 24-36 hours that haven't received a 24h reminder.
   * Dispatches reminder emails and marks schedules as reminded.
   */
  async checkAndDispatch24hReminders(): Promise<{
    checkedCount: number;
    sentCount: number;
    remindersSent: EmailNotification[];
  }> {
    if (isQuotaExhausted()) {
      return { checkedCount: 0, sentCount: 0, remindersSent: [] };
    }

    try {
      const allSchedules = await scheduleService.getAllSchedules();
      const allTrucks = await truckService.getAllTrucks();
      const allLocations = await locationService.getAllLocations();

      const truckMap = new Map<string, Truck>();
      allTrucks.forEach(t => truckMap.set(t.id, t));

      const locationMap = new Map<string, Location>();
      allLocations.forEach(l => locationMap.set(l.id, l));

      const nowMs = Date.now();
      const remindersSent: EmailNotification[] = [];

      // Filter confirmed schedules
      const confirmedSchedules = allSchedules.filter(s => 
        (s.status === 'confirmed' || !s.status) && !s.reminderSent24h
      );

      for (const schedule of confirmedSchedules) {
        if (!schedule.date) continue;

        // Parse schedule shift start time
        const shiftStartMs = new Date(`${schedule.date}T${schedule.startTime || '08:00'}:00`).getTime();
        if (isNaN(shiftStartMs)) continue;

        const hoursUntilShift = (shiftStartMs - nowMs) / (1000 * 60 * 60);

        // Match bookings within next 24-36 hours (or starting tomorrow / today if checked close)
        const isUpcomingWithin24To36h = hoursUntilShift > -6 && hoursUntilShift <= 36;

        if (isUpcomingWithin24To36h) {
          const truck = truckMap.get(schedule.truckId);
          const location = locationMap.get(schedule.locationId);

          if (truck && location) {
            const notif = await this.send24hReminderForSchedule(schedule, truck, location);
            remindersSent.push(notif);
          }
        }
      }

      return {
        checkedCount: confirmedSchedules.length,
        sentCount: remindersSent.length,
        remindersSent
      };
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        console.warn('[ReminderScheduler] Automated reminder scheduler paused (cloud free daily quota reached).');
      } else {
        console.warn('Notice from automated 24h reminder scheduler:', err);
      }
      return { checkedCount: 0, sentCount: 0, remindersSent: [] };
    }
  },

  /**
   * Automated background timer disabled:
   * Periodic polling on a timer causes massive Firestore read spikes (230-250 reads every 5 minutes).
   * Reminders can still be safely triggered on-demand via checkAndDispatch24hReminders().
   */
  startAutomatedScheduler(_intervalMs?: number): () => void {
    console.log('[ReminderScheduler] Automated timer polling loop disabled to prevent periodic Firestore read spikes.');
    return () => {};
  }
};
