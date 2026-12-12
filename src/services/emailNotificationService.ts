import { 
  collection, 
  doc, 
  getDoc,
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Truck, Location, EmailNotification, TruckSubscription } from '../types';
import { getTruckCoverImage, getTruckLogoImage } from '../utils/defaultImages';
import { sendOutboundEmail } from './messagingTriggerService';

const NOTIFICATIONS_COLLECTION = 'emailNotifications';

export interface LocationNotificationPayload {
  truck: Truck;
  location: Location;
  date: string;
  startTime?: string;
  endTime?: string;
  triggerType: 'schedule_created' | 'schedule_updated' | 'location_update';
  customNote?: string;
}

export const emailNotificationService = {
  /**
   * Format human-readable date e.g. "Friday, Sep 18, 2026"
   */
  formatDate(dateStr: string): string {
    if (!dateStr) return 'Today';
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const dateObj = new Date(year, month - 1, day);
      return dateObj.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  },

  /**
   * Format 24h time "11:00" -> "11:00 AM"
   */
  formatTime(timeStr?: string): string {
    if (!timeStr) return '';
    try {
      const [hours, minutes] = timeStr.split(':').map(Number);
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const h = hours % 12 || 12;
      return `${h}:${String(minutes).padStart(2, '0')} ${ampm}`;
    } catch {
      return timeStr;
    }
  },

  /**
   * Build Google Maps routing link
   */
  getMapsUrl(location: Location): string {
    const query = `${location.name}, ${location.address}, Bellevue, WA`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  },

  /**
   * Synthesize a clean, responsive, high-contrast HTML email body
   */
  generateLocationEmailHtml(payload: LocationNotificationPayload, recipientEmail: string): string {
    const { truck, location, date, startTime, endTime, customNote } = payload;
    const formattedDate = this.formatDate(date);
    const timeDisplay = (startTime && endTime) 
      ? `${this.formatTime(startTime)} – ${this.formatTime(endTime)}`
      : 'Operating Hours Scheduled';
    const mapsUrl = this.getMapsUrl(location);
    const truckPhoto = getTruckCoverImage(truck);
    const logoUrl = getTruckLogoImage(truck);
    const truckProfileUrl = `${window.location.origin}/trucks/${truck.id}`;

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${truck.name} Location Update</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.6;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    
    <!-- Top Branded Header -->
    <div style="background:#0f172a;padding:24px 32px;text-align:center;border-bottom:3px solid #4f46e5;">
      <span style="display:inline-block;background:#312e81;color:#c7d2fe;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;padding:4px 12px;rounded:8px;border-radius:6px;margin-bottom:12px;">
        Bellevue Food Trucks · Live Location Alert
      </span>
      <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.02em;">
        ${truck.name} has updated their parking location!
      </h1>
      ${truck.cuisine ? `<p style="color:#94a3b8;margin:6px 0 0 0;font-size:14px;">${truck.cuisine} Specialist</p>` : ''}
    </div>

    <!-- Truck Photo Banner (if available) -->
    ${truckPhoto ? `
    <div style="width:100%;height:220px;background:#0f172a;overflow:hidden;">
      <img src="${truckPhoto}" alt="${truck.name}" style="width:100%;height:100%;object-fit:cover;display:block;" />
    </div>
    ` : ''}

    <!-- Content Body -->
    <div style="padding:32px;">
      
      <p style="font-size:15px;color:#334155;margin:0 0 20px 0;">
        Hello! You are receiving this automated alert because you subscribed to real-time updates for <strong>${truck.name}</strong>. Here is where the truck will be rolling up:
      </p>

      <!-- Location Highlight Box -->
      <div style="background:#f1f5f9;border-left:4px solid #4f46e5;border-radius:12px;padding:20px;margin-bottom:24px;">
        <div style="margin-bottom:12px;">
          <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;display:block;">New Location:</span>
          <h2 style="margin:2px 0 0 0;font-size:18px;color:#0f172a;font-weight:700;">
            ${location.name}
          </h2>
          <p style="margin:4px 0 0 0;font-size:14px;color:#475569;">
            ${location.address}, Bellevue, WA
          </p>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid #cbd5e1;">
          <div style="margin-right:24px;">
            <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;display:block;">Date:</span>
            <span style="font-size:14px;font-weight:600;color:#0f172a;">${formattedDate}</span>
          </div>
          <div>
            <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;display:block;">Hours:</span>
            <span style="font-size:14px;font-weight:600;color:#0f172a;">${timeDisplay}</span>
          </div>
        </div>
      </div>

      ${customNote ? `
      <div style="background:#fffbeb;border:1px solid #fef3c7;border-radius:10px;padding:14px 18px;margin-bottom:24px;">
        <span style="font-size:11px;font-weight:700;color:#b45309;text-transform:uppercase;display:block;margin-bottom:4px;">Note from the Truck:</span>
        <p style="margin:0;font-size:13px;color:#92400e;line-height:1.5;">${customNote}</p>
      </div>
      ` : ''}

      <!-- Action Buttons -->
      <div style="text-align:center;margin:28px 0;">
        <a href="${mapsUrl}" target="_blank" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:10px;margin-right:10px;margin-bottom:8px;box-shadow:0 2px 4px rgba(79,70,229,0.2);">
          Open in Google Maps
        </a>
        <a href="${truckProfileUrl}" target="_blank" style="display:inline-block;background:#ffffff;color:#334155;text-decoration:none;font-size:14px;font-weight:600;padding:11px 22px;border-radius:10px;border:1px solid #cbd5e1;">
          View Menu & Specialties
        </a>
      </div>

      <!-- Truck Bio snippet -->
      ${truck.description ? `
      <div style="border-top:1px solid #e2e8f0;padding-top:20px;margin-top:24px;">
        <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;display:block;margin-bottom:4px;">About ${truck.name}:</span>
        <p style="margin:0;font-size:13px;color:#64748b;line-height:1.5;">${truck.description.slice(0, 180)}...</p>
      </div>
      ` : ''}

    </div>

    <!-- Email Footer -->
    <div style="background:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
      <p style="margin:0 0 6px 0;">
        Sent automatically by <strong>Bellevue Food Trucks</strong> to <strong>${recipientEmail}</strong>.
      </p>
      <p style="margin:0;">
        To manage your subscriptions or unsubscribe, visit the truck profile at <a href="${truckProfileUrl}" style="color:#4f46e5;text-decoration:underline;">Bellevue Food Trucks</a>.
      </p>
    </div>

  </div>
</body>
</html>
    `;
  },

  /**
   * Synthesize a plain text body fallback
   */
  generateLocationEmailText(payload: LocationNotificationPayload, recipientEmail: string): string {
    const { truck, location, date, startTime, endTime, customNote } = payload;
    const formattedDate = this.formatDate(date);
    const timeDisplay = (startTime && endTime) 
      ? `${this.formatTime(startTime)} – ${this.formatTime(endTime)}`
      : 'Operating Hours Scheduled';
    const mapsUrl = this.getMapsUrl(location);

    return `
Bellevue Food Trucks · Location Alert
---------------------------------------
${truck.name} has updated their parking location!

Location: ${location.name}
Address: ${location.address}, Bellevue, WA
Date: ${formattedDate}
Hours: ${timeDisplay}
${customNote ? `Note: ${customNote}\n` : ''}

Google Maps Navigation:
${mapsUrl}

View Menu and Profile:
${window.location.origin}/trucks/${truck.id}

---------------------------------------
You received this automated alert because you subscribed to updates for ${truck.name} at ${recipientEmail}.
To manage your subscription or unsubscribe, visit ${window.location.origin}/trucks/${truck.id}
    `.trim();
  },

  /**
   * Dispatch automated welcome confirmation email to a new subscriber
   */
  async sendWelcomeNotification(truckId: string, truckName: string, recipientEmail: string): Promise<EmailNotification> {
    const notificationsRef = collection(db, NOTIFICATIONS_COLLECTION);
    const newDocRef = doc(notificationsRef);

    const subject = `Confirmed: You are now subscribed to ${truckName} location alerts!`;
    const textBody = `
Welcome to ${truckName} updates!
----------------------------------
You are now subscribed to receive automated email notifications whenever ${truckName} updates their parking location or announces a new schedule stop across Bellevue.

Truck Profile: ${window.location.origin}/trucks/${truckId}

Stay hungry,
Bellevue Food Trucks Team
    `.trim();

    const htmlBody = `
<div style="font-family:sans-serif;max-width:560px;margin:20px auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;">
  <div style="background:#0f172a;color:#ffffff;padding:20px;border-radius:10px;text-align:center;">
    <h2 style="margin:0;font-size:20px;">Subscription Confirmed!</h2>
    <p style="margin:6px 0 0 0;color:#94a3b8;font-size:13px;">Bellevue Food Trucks Automated Alerts</p>
  </div>
  <div style="padding:20px 0;color:#334155;font-size:14px;line-height:1.6;">
    <p>Hi there!</p>
    <p>You have successfully subscribed to automated updates for <strong>${truckName}</strong>.</p>
    <p>Whenever ${truckName} sets up at a new location in Bellevue or schedules upcoming stops, we will automatically send an email to <strong>${recipientEmail}</strong> with their exact parking spot, operating hours, and turn-by-turn directions.</p>
    <div style="text-align:center;margin:24px 0;">
      <a href="${window.location.origin}/trucks/${truckId}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 22px;border-radius:8px;">
        View ${truckName} Profile
      </a>
    </div>
  </div>
  <div style="border-top:1px solid #e2e8f0;padding-top:14px;font-size:11px;color:#94a3b8;text-align:center;">
    Sent automatically by Bellevue Food Trucks. You can unsubscribe at any time from the truck profile.
  </div>
</div>
    `;

    const dispatchRes = await sendOutboundEmail({
      toEmail: recipientEmail,
      subject,
      htmlBody,
      textBody,
      eventType: 'WELCOME_SUBSCRIPTION',
      metadata: { truckId, truckName },
    }).catch(() => ({ success: false }));

    const notificationData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
      id: newDocRef.id,
      truckId,
      truckName,
      recipientEmail,
      subject,
      htmlBody,
      textBody,
      locationName: 'Subscription Confirmation',
      date: new Date().toISOString().split('T')[0],
      triggerType: 'welcome_subscription',
      status: dispatchRes.success ? 'sent' : 'failed'
    };

    await setDoc(newDocRef, {
      ...notificationData,
      sentAt: serverTimestamp(),
      createdAt: serverTimestamp()
    });

    return {
      ...notificationData,
      sentAt: Timestamp.now(),
      createdAt: Timestamp.now()
    };
  },

  /**
   * Dispatches automated email notifications to all active subscribers of the food truck
   * when a location or schedule is updated.
   */
  async sendLocationUpdateNotification(
    payload: LocationNotificationPayload
  ): Promise<{ sentCount: number; notifications: EmailNotification[] }> {
    const { truck, location } = payload;
    
    // 1. Fetch active subscribers for this truck
    const subsRef = collection(db, 'truckSubscriptions');
    const q = query(
      subsRef, 
      where('truckId', '==', truck.id),
      where('active', '==', true)
    );
    const snap = await getDocs(q);
    const subscribers = snap.docs.map(d => d.data() as TruckSubscription);

    if (subscribers.length === 0) {
      return { sentCount: 0, notifications: [] };
    }

    const createdNotifications: EmailNotification[] = [];
    const subject = `🔔 ${truck.name} Location Update: Now at ${location.name} in Bellevue!`;

    // 2. Loop through each subscriber and create an EmailNotification record
    for (const sub of subscribers) {
      if (!sub.email || !sub.notifyOnLocationUpdate) continue;

      const htmlBody = this.generateLocationEmailHtml(payload, sub.email);
      const textBody = this.generateLocationEmailText(payload, sub.email);

      const dispatchRes = await sendOutboundEmail({
        toEmail: sub.email,
        subject,
        htmlBody,
        textBody,
        eventType: 'LOCATION_UPDATE_ALERT',
        metadata: { truckId: truck.id, truckName: truck.name, locationName: location.name },
      }).catch(() => ({ success: false }));

      const notifRef = doc(collection(db, NOTIFICATIONS_COLLECTION));
      const notifData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
        id: notifRef.id,
        truckId: truck.id,
        truckName: truck.name,
        recipientEmail: sub.email,
        subject,
        htmlBody,
        textBody,
        locationName: location.name,
        locationAddress: location.address || '',
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        triggerType: payload.triggerType,
        status: dispatchRes.success ? 'sent' : 'failed'
      };

      await setDoc(notifRef, {
        ...notifData,
        sentAt: serverTimestamp(),
        createdAt: serverTimestamp()
      });

      createdNotifications.push({
        ...notifData,
        sentAt: Timestamp.now(),
        createdAt: Timestamp.now()
      });
    }

    return {
      sentCount: createdNotifications.length,
      notifications: createdNotifications
    };
  },

  /**
   * Get all email notifications logged for a specific food truck
   */
  async getEmailNotificationsByTruck(truckId: string): Promise<EmailNotification[]> {
    try {
      const notifsRef = collection(db, NOTIFICATIONS_COLLECTION);
      const q = query(notifsRef, where('truckId', '==', truckId));
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as EmailNotification));

      // Sort newest first
      return list.sort((a, b) => {
        const timeA = a.sentAt?.toMillis ? a.sentAt.toMillis() : 0;
        const timeB = b.sentAt?.toMillis ? b.sentAt.toMillis() : 0;
        return timeB - timeA;
      });
    } catch (err) {
      console.warn('Error fetching email notifications for truck:', err);
      return [];
    }
  },

  /**
   * Delete an email notification record
   */
  async deleteEmailNotification(id: string): Promise<void> {
    const docRef = doc(db, NOTIFICATIONS_COLLECTION, id);
    await deleteDoc(docRef);
  },

  /**
   * Dispatches an email notification record to a truck owner for catering triggers:
   * 'new_request_dispatched' | 'bid_awarded' | 'bid_rejected' | 'cancellation_requested' | 'cancellation_resolved'
   */
  async sendCateringTriggerEmailNotification(params: {
    truckId: string;
    truckName: string;
    recipientEmail?: string;
    triggerType: 'new_request_dispatched' | 'bid_awarded' | 'bid_rejected' | 'cancellation_requested' | 'cancellation_resolved';
    title: string;
    message: string;
    requestId: string;
    eventDetails?: {
      eventType?: string;
      eventDate?: string;
      clientName?: string;
      headcount?: number;
      amount?: number;
      invoiceNumber?: string;
      cancellationReason?: string;
      penaltyAmount?: number;
    };
  }): Promise<EmailNotification> {
    const notificationsRef = collection(db, NOTIFICATIONS_COLLECTION);
    const newDocRef = doc(notificationsRef);

    let resolvedRecipientEmail = (params.recipientEmail || '').trim();
    if (!resolvedRecipientEmail && params.truckId) {
      try {
        const truckSnap = await getDoc(doc(db, 'trucks', params.truckId));
        if (truckSnap.exists()) {
          const tData = truckSnap.data() as any;
          resolvedRecipientEmail = String(
            tData?.contactEmail || tData?.email || tData?.ownerEmail || ''
          ).trim();
          if (!resolvedRecipientEmail && tData?.ownerId) {
            const ownerSnap = await getDoc(doc(db, 'owners', String(tData.ownerId)));
            if (ownerSnap.exists()) {
              resolvedRecipientEmail = String((ownerSnap.data() as any)?.email || '').trim();
            }
          }
        }
      } catch {
        // Fallback if unauthenticated
      }
    }

    const recipientEmail = resolvedRecipientEmail || `${params.truckId}@communityfoodtrucks.com`;
    const subject = params.title;
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://www.communityfoodtrucks.com';
    const htmlBody = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <h2 style="color: #0f172a; margin-top: 0;">${params.title}</h2>
        <p style="color: #334155; font-size: 15px; line-height: 1.5;">${params.message}</p>
        ${params.eventDetails ? `
          <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin: 15px 0; border: 1px solid #cbd5e1;">
            <p style="margin: 4px 0; font-size: 14px;"><strong>Event:</strong> ${params.eventDetails.eventType || 'Catering Opportunity'}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong>Client:</strong> ${params.eventDetails.clientName || 'Event Host'}</p>
            ${params.eventDetails.headcount ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Guests:</strong> ${params.eventDetails.headcount}</p>` : ''}
            ${params.eventDetails.amount !== undefined ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Amount/Budget:</strong> $${Number(params.eventDetails.amount || 0).toLocaleString()}</p>` : ''}
            ${params.eventDetails.invoiceNumber ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Invoice #:</strong> ${params.eventDetails.invoiceNumber}</p>` : ''}
          </div>
        ` : ''}
        <div style="text-align: center; margin-top: 20px;">
          <a href="${baseOrigin}/portal?tab=catering&requestId=${params.requestId}" style="display: inline-block; background: #0f172a; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px;">
            Open Catering Dashboard
          </a>
        </div>
      </div>
    `;

    let gatewaySent = false;
    if (resolvedRecipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(resolvedRecipientEmail)) {
      const dispatchRes = await sendOutboundEmail({
        toEmail: resolvedRecipientEmail,
        subject,
        htmlBody,
        textBody: params.message,
        eventType: `CATERING_${params.triggerType.toUpperCase()}`,
        metadata: { truckId: params.truckId, truckName: params.truckName, requestId: params.requestId },
      }).catch(() => ({ success: false }));
      gatewaySent = Boolean(dispatchRes.success);
    }

    const notificationData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
      id: newDocRef.id,
      truckId: params.truckId,
      truckName: params.truckName,
      recipientEmail,
      subject,
      htmlBody,
      textBody: params.message,
      locationName: params.eventDetails?.eventType || 'Catering RFP',
      date: new Date().toISOString().split('T')[0],
      triggerType: params.triggerType as any,
      status: gatewaySent ? 'sent' : 'pending'
    };

    try {
      await setDoc(newDocRef, {
        ...notificationData,
        sentAt: serverTimestamp(),
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.warn('Firestore write for catering email notification failed:', e);
    }

    return {
      ...notificationData,
      sentAt: Timestamp.now(),
      createdAt: Timestamp.now()
    };
  },

  /**
   * Dispatches automated Brevo email notification to Location Admins / Property Managers
   * when a Food Truck submits a new spot booking request
   */
  async dispatchLocationManagerSpotBookingAlert(params: {
    recipientEmail: string;
    locationName: string;
    locationAddress?: string;
    truckName: string;
    targetDate: string;
    targetTimeSlot?: string;
    organizerName?: string;
    organizerEmail?: string;
    organizerPhone?: string;
    spotFee?: number;
    bookingRequestId: string;
  }): Promise<EmailNotification> {
    const notificationsRef = collection(db, NOTIFICATIONS_COLLECTION);
    const newDocRef = doc(notificationsRef);

    const subject = `🚚 New Food Truck Spot Booking Request: ${params.truckName} at ${params.locationName}`;
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://www.communityfoodtrucks.com';
    const reviewUrl = `${baseUrl}/portal?tab=requests&reqId=${params.bookingRequestId}`;

    const formattedDate = this.formatDate(params.targetDate);
    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
        <div style="background: linear-gradient(135deg, #0f172a, #1e293b); padding: 20px; border-radius: 12px; margin-bottom: 20px; text-align: center;">
          <h1 style="color: #f59e0b; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">
            ⚡ New Spot Booking Request
          </h1>
          <p style="color: #cbd5e1; margin: 6px 0 0 0; font-size: 13px;">
            Action Required: Review and assign a stall at ${params.locationName}
          </p>
        </div>

        <div style="background: #f8fafc; padding: 18px; border-radius: 12px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
          <h3 style="margin: 0 0 12px 0; color: #0f172a; font-size: 15px; font-weight: 700;">Booking Overview</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b; width: 140px;">Food Truck:</td>
              <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${params.truckName}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">Property:</td>
              <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${params.locationName}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">Scheduled Date:</td>
              <td style="padding: 6px 0; font-weight: 700; color: #d97706;">${formattedDate}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">Time Slot:</td>
              <td style="padding: 6px 0; font-weight: 600;">${params.targetTimeSlot || 'Lunch Shift (11:00 AM - 2:30 PM)'}</td>
            </tr>
            ${params.spotFee ? `
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">Expected Spot Fee:</td>
              <td style="padding: 6px 0; font-weight: 700; color: #059669;">$${params.spotFee.toFixed(2)}</td>
            </tr>
            ` : ''}
            ${params.organizerName ? `
            <tr>
              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">Operator / Contact:</td>
              <td style="padding: 6px 0;">${params.organizerName} ${params.organizerPhone ? `(${params.organizerPhone})` : ''}</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <div style="text-align: center; margin: 28px 0 16px 0;">
          <a href="${reviewUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 15px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.15);">
            Review & Assign Stall in Dashboard →
          </a>
        </div>

        <p style="text-align: center; font-size: 12px; color: #94a3b8; margin-top: 24px;">
          Bellevue Food Trucks & Commercial Property Host Network · Automated Notification System
        </p>
      </div>
    `;

    const textSummary = `New Spot Booking Request from ${params.truckName} at ${params.locationName} for ${formattedDate}. Review at: ${reviewUrl}`;
    const dispatchRes = await sendOutboundEmail({
      toEmail: params.recipientEmail,
      subject,
      htmlBody,
      textBody: textSummary,
      eventType: 'SPOT_BOOKING_REQUEST_ALERT',
      metadata: { bookingRequestId: params.bookingRequestId, truckName: params.truckName, locationName: params.locationName },
    }).catch(() => ({ success: false }));

    const notificationData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
      id: newDocRef.id,
      truckId: params.bookingRequestId,
      truckName: params.truckName,
      recipientEmail: params.recipientEmail,
      subject,
      htmlBody,
      textBody: textSummary,
      locationName: params.locationName,
      date: params.targetDate,
      triggerType: 'location_update',
      status: dispatchRes.success ? 'sent' : 'failed'
    };

    try {
      await setDoc(newDocRef, {
        ...notificationData,
        sentAt: serverTimestamp(),
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.warn('Firestore write for spot booking email notification failed:', e);
    }

    return {
      ...notificationData,
      sentAt: Timestamp.now(),
      createdAt: Timestamp.now()
    };
  }
};
