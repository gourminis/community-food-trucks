import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  query, 
  where, 
  onSnapshot, 
  serverTimestamp, 
  Timestamp, 
  Unsubscribe 
} from 'firebase/firestore';
import { db } from '../firebase';
import { CateringRequest, CateringBid, CateringDispatch, EmailNotification } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

const NOTIFICATIONS_COLLECTION = 'emailNotifications';
const REQUESTS_COLLECTION = 'catering_requests';
const REQUESTS_ALIAS_COLLECTION = 'cateringRequests';
const BIDS_COLLECTION = 'cateringBids';
const DISPATCHES_COLLECTION = 'cateringDispatches';

// Track already processed transitions in current runtime session to avoid duplicate triggers
const processedTransitions = new Set<string>();

export const cateringStatusTriggerService = {
  /**
   * Format human-readable status badge text
   */
  formatStatusLabel(status: string): string {
    if (!status) return 'Pending';
    const s = status.toUpperCase();
    switch (s) {
      case 'PENDING':
        return 'Pending Dispatch';
      case 'DISPATCHED':
      case 'BIDDING_OPEN':
        return 'Bidding Open (Receiving Quotes)';
      case 'AWARDED':
      case 'SELECTED':
      case 'CONFIRMED':
      case 'ACTIVE':
        return 'Confirmed & Vendor Booked';
      case 'COMPLETED':
      case 'CLOSED':
        return 'Completed';
      case 'CANCELLATION_PENDING':
      case 'CANCELLATION_REQUEST':
      case 'CANCELLATION_REQUESTED':
        return 'Cancellation Pending Review';
      case 'CANCELLED_WITH_FEE':
        return 'Cancelled with Penalty';
      case 'CANCELLED':
        return 'Cancelled (Fully Waived)';
      default:
        return status;
    }
  },

  /**
   * Dispatch automatic status change email notifications to BOTH Customer and Truck Owner(s)
   */
  async dispatchStatusChangeNotifications(
    request: CateringRequest,
    oldStatus: string,
    newStatus: string
  ): Promise<{ customerNotificationSent: boolean; truckNotificationsCount: number }> {
    const transitionKey = `${request.id}:${oldStatus}->${newStatus}`;
    
    // Prevent double firing within the same session state
    if (processedTransitions.has(transitionKey)) {
      console.log(`[CateringStatusTrigger] Transition ${transitionKey} already processed. Skipping duplicate dispatch.`);
      return { customerNotificationSent: false, truckNotificationsCount: 0 };
    }
    processedTransitions.add(transitionKey);

    console.log(`[CateringStatusTrigger] Processing status change trigger for Request ${request.id}: "${oldStatus}" -> "${newStatus}"`);

    const formattedOld = this.formatStatusLabel(oldStatus);
    const formattedNew = this.formatStatusLabel(newStatus);
    const eventName = request.eventTitle || request.eventType || 'Catering Event';
    const clientPortalUrl = `${window.location.origin}/client-portal?token=${request.clientAccessToken || ''}`;
    const nowIsoDate = new Date().toISOString().split('T')[0];

    let customerNotificationSent = false;
    let truckNotificationsCount = 0;

    // -------------------------------------------------------------
    // 1. CUSTOMER NOTIFICATION
    // -------------------------------------------------------------
    if (request.clientEmail) {
      try {
        const notifRef = doc(collection(db, NOTIFICATIONS_COLLECTION));
        const customerSubject = `🔔 Status Update: Catering Request for "${eventName}" is now ${formattedNew}`;
        
        const customerHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Catering Request Status Change</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.6;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    
    <div style="background:#0f172a;padding:24px 32px;text-align:center;border-bottom:3px solid #4f46e5;">
      <span style="display:inline-block;background:#312e81;color:#c7d2fe;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;padding:4px 12px;border-radius:6px;margin-bottom:12px;">
        Bellevue Food Trucks · Event Vault Alert
      </span>
      <h1 style="color:#ffffff;margin:0;font-size:22px;font-weight:800;letter-spacing:-0.02em;">
        Catering Request Status Updated
      </h1>
      <p style="color:#94a3b8;margin:6px 0 0 0;font-size:14px;">
        Event: <strong>${eventName}</strong>
      </p>
    </div>

    <div style="padding:32px;">
      <p style="font-size:15px;color:#334155;margin:0 0 20px 0;">
        Hello <strong>${request.clientName || 'Valued Customer'}</strong>,
      </p>
      <p style="font-size:14px;color:#475569;margin:0 0 24px 0;">
        An automated trigger has updated the lifecycle status of your catering inquiry in the Bellevue Mobile Catering Network.
      </p>

      <!-- Status Change Box -->
      <div style="background:#f1f5f9;border-left:4px solid #4f46e5;border-radius:12px;padding:20px;margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div>
            <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;display:block;">Previous Status:</span>
            <span style="font-size:14px;font-weight:600;color:#64748b;text-decoration:line-through;">${formattedOld}</span>
          </div>
          <div style="text-align:right;">
            <span style="font-size:11px;font-weight:700;color:#4f46e5;text-transform:uppercase;letter-spacing:0.05em;display:block;">New Status:</span>
            <span style="font-size:16px;font-weight:800;color:#0f172a;">${formattedNew}</span>
          </div>
        </div>
      </div>

      <!-- Event Summary Card -->
      <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:18px;margin-bottom:24px;">
        <h3 style="margin:0 0 10px 0;font-size:14px;color:#0f172a;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">
          Event Specification Highlights
        </h3>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Location:</strong> ${request.eventAddress || 'Bellevue, WA'}</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Guest Headcount:</strong> ${request.headcount || 'N/A'} Guests</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Budget Allocation:</strong> $${(request.budgetAmount || 0).toLocaleString()}</p>
        ${request.serviceStartTime ? `<p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Scheduled Start:</strong> ${new Date(request.serviceStartTime).toLocaleString()}</p>` : ''}
      </div>

      <div style="text-align:center;margin:28px 0;">
        <a href="${clientPortalUrl}" target="_blank" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 28px;border-radius:10px;box-shadow:0 2px 4px rgba(79,70,229,0.25);">
          Open Client Event Vault
        </a>
      </div>
    </div>

    <div style="background:#f8fafc;padding:18px 32px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
      Sent automatically by <strong>Bellevue Food Trucks Cloud Trigger Engine</strong> to ${request.clientEmail}.
    </div>

  </div>
</body>
</html>
        `.trim();

        const customerText = `
Bellevue Food Trucks · Catering Status Change Alert
---------------------------------------------------
Request: ${eventName}
Client: ${request.clientName}
Status Changed: ${formattedOld} -> ${formattedNew}

Event Address: ${request.eventAddress}
Guests: ${request.headcount}

View your full request and quotes in the Client Event Vault:
${clientPortalUrl}

---------------------------------------------------
Automated Notification Trigger
        `.trim();

        const notifData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
          id: notifRef.id,
          truckId: 'system-trigger',
          truckName: 'Bellevue Catering Collective',
          recipientEmail: request.clientEmail,
          subject: customerSubject,
          htmlBody: customerHtml,
          textBody: customerText,
          locationName: request.eventAddress || 'Bellevue, WA',
          date: nowIsoDate,
          triggerType: 'catering_status_change',
          status: 'sent'
        };

        await setDoc(notifRef, {
          ...notifData,
          sentAt: serverTimestamp(),
          createdAt: serverTimestamp()
        });

        customerNotificationSent = true;
        console.log(`[CateringStatusTrigger] Customer notification email saved to emailNotifications (${notifRef.id}) for ${request.clientEmail}`);
      } catch (err) {
        console.error('[CateringStatusTrigger] Failed to create customer notification email record:', err);
      }
    }

    // -------------------------------------------------------------
    // 2. TRUCK OWNER NOTIFICATION(S)
    // -------------------------------------------------------------
    try {
      const targetTrucksMap = new Map<string, { id: string; name: string; email?: string }>();

      // A. If an awarded bid exists, resolve the winning truck
      if (request.awardedBidId) {
        try {
          const bidSnap = await getDoc(doc(db, BIDS_COLLECTION, request.awardedBidId));
          if (bidSnap.exists()) {
            const b = bidSnap.data() as CateringBid;
            targetTrucksMap.set(b.truckId, {
              id: b.truckId,
              name: b.truckName,
              email: (b as any).vendorOwnerEmail || `${b.truckId}@bellevuefoodtrucks.org`
            });
          }
        } catch (e) {
          console.warn('[CateringStatusTrigger] Could not fetch awarded bid for owner email lookup:', e);
        }
      }

      // B. If dispatches exist, fetch dispatched truck owners
      if (targetTrucksMap.size === 0) {
        try {
          const qDisp = query(collection(db, DISPATCHES_COLLECTION), where('requestId', '==', request.id));
          const dispSnap = await getDocs(qDisp);
          dispSnap.docs.forEach(d => {
            const disp = d.data() as CateringDispatch;
            if (disp.truckId) {
              targetTrucksMap.set(disp.truckId, {
                id: disp.truckId,
                name: disp.truckName || 'Partner Food Truck',
                email: `${disp.truckId}@bellevuefoodtrucks.org`
              });
            }
          });
        } catch (e) {
          console.warn('[CateringStatusTrigger] Could not query dispatches for truck owner lookup:', e);
        }
      }

      // Fallback: If no assigned trucks found, notify primary network operator
      if (targetTrucksMap.size === 0) {
        targetTrucksMap.set('truck-1', {
          id: 'truck-1',
          name: 'Bellevue Fleet Operator',
          email: 'gourminis@gmail.com'
        });
      }

      for (const [truckId, truckInfo] of targetTrucksMap.entries()) {
        const recipientEmail = truckInfo.email || `${truckId}@bellevuefoodtrucks.org`;
        const vendorSubject = `🚚 Vendor Alert: Catering Request "${eventName}" Status Changed to ${formattedNew}`;
        const ownerPortalUrl = `${window.location.origin}/owner-portal?tab=catering&requestId=${request.id}`;

        const vendorHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vendor Catering Status Trigger</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.6;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    
    <div style="background:#0f172a;padding:24px 32px;text-align:center;border-bottom:3px solid #10b981;">
      <span style="display:inline-block;background:#064e3b;color:#a7f3d0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;padding:4px 12px;border-radius:6px;margin-bottom:12px;">
        Vendor Portal · Status Trigger Alert
      </span>
      <h1 style="color:#ffffff;margin:0;font-size:22px;font-weight:800;letter-spacing:-0.02em;">
        Catering RFP Status Updated
      </h1>
      <p style="color:#94a3b8;margin:6px 0 0 0;font-size:14px;">
        Truck Partner: <strong>${truckInfo.name}</strong>
      </p>
    </div>

    <div style="padding:32px;">
      <p style="font-size:15px;color:#334155;margin:0 0 20px 0;">
        Hello <strong>${truckInfo.name} Operator</strong>,
      </p>
      <p style="font-size:14px;color:#475569;margin:0 0 24px 0;">
        The status for catering request <strong>${eventName}</strong> (Client: ${request.clientName}) has been updated in the Firestore database.
      </p>

      <div style="background:#f1f5f9;border-left:4px solid #10b981;border-radius:12px;padding:20px;margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div>
            <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;display:block;">Previous State:</span>
            <span style="font-size:14px;font-weight:600;color:#64748b;text-decoration:line-through;">${formattedOld}</span>
          </div>
          <div style="text-align:right;">
            <span style="font-size:11px;font-weight:700;color:#10b981;text-transform:uppercase;letter-spacing:0.05em;display:block;">New State:</span>
            <span style="font-size:16px;font-weight:800;color:#0f172a;">${formattedNew}</span>
          </div>
        </div>
      </div>

      <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:18px;margin-bottom:24px;">
        <h3 style="margin:0 0 10px 0;font-size:14px;color:#0f172a;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">
          Request & Client Specs
        </h3>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Client Name:</strong> ${request.clientName}</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Client Email:</strong> ${request.clientEmail}</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Address:</strong> ${request.eventAddress || 'Bellevue, WA'}</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Headcount:</strong> ${request.headcount} Guests</p>
        <p style="margin:4px 0;font-size:13px;color:#475569;"><strong>Target Budget:</strong> $${(request.budgetAmount || 0).toLocaleString()}</p>
      </div>

      <div style="text-align:center;margin:28px 0;">
        <a href="${ownerPortalUrl}" target="_blank" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 28px;border-radius:10px;box-shadow:0 2px 4px rgba(15,23,42,0.25);">
          Open Vendor Catering Dashboard
        </a>
      </div>
    </div>

    <div style="background:#f8fafc;padding:18px 32px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
      Sent automatically by <strong>Bellevue Food Trucks Cloud Trigger Engine</strong> to ${recipientEmail}.
    </div>

  </div>
</body>
</html>
        `.trim();

        const vendorText = `
Bellevue Food Trucks · Vendor Catering Trigger Alert
----------------------------------------------------
Truck: ${truckInfo.name}
Request: ${eventName}
Client: ${request.clientName} (${request.clientEmail})
Status Changed: ${formattedOld} -> ${formattedNew}

Open Vendor Catering Dashboard:
${ownerPortalUrl}

----------------------------------------------------
Automated Notification Trigger
        `.trim();

        const notifRef = doc(collection(db, NOTIFICATIONS_COLLECTION));
        const notifData: Omit<EmailNotification, 'createdAt' | 'sentAt'> = {
          id: notifRef.id,
          truckId: truckInfo.id,
          truckName: truckInfo.name,
          recipientEmail,
          subject: vendorSubject,
          htmlBody: vendorHtml,
          textBody: vendorText,
          locationName: request.eventAddress || 'Bellevue, WA',
          date: nowIsoDate,
          triggerType: 'catering_status_change',
          status: 'sent'
        };

        await setDoc(notifRef, {
          ...notifData,
          sentAt: serverTimestamp(),
          createdAt: serverTimestamp()
        });

        truckNotificationsCount++;
        console.log(`[CateringStatusTrigger] Truck owner notification saved to emailNotifications (${notifRef.id}) for ${recipientEmail}`);
      }
    } catch (err) {
      console.error('[CateringStatusTrigger] Error dispatching truck owner status notifications:', err);
    }

    return { customerNotificationSent, truckNotificationsCount };
  },

  /**
   * Automated background collection listener disabled:
   * Real-time listeners on root collections across all users cause unnecessary read spikes.
   * Status change notifications are now dispatched directly and event-driven via dispatchStatusChangeNotifications().
   */
  startTriggerListener(): Unsubscribe {
    console.log('[CateringStatusTrigger] Background collection listener disabled in favor of event-driven notification dispatch.');
    return () => {};
  }
};
