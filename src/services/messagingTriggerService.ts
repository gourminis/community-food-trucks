import { collection, addDoc, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { PRELOADED_EMAIL_TEMPLATES, EmailTemplateDefinition } from '../data/emailTemplatesData';

export interface MessagingGatewayConfig {
  emailProvider: 'CUSTOM_SMTP' | 'RESEND' | 'SENDGRID' | 'BREVO' | 'SIMULATION';
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  resendApiKey?: string;
  sendgridApiKey?: string;
  brevoApiKey?: string;
  brevoSmtpLogin?: string;
  fromName: string;
  fromEmail: string;
  replyToEmail?: string;
  smsProvider: 'TWILIO' | 'TELNYX' | 'FIREBASE_WEB_PUSH' | 'SIMULATION';
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  twilioFromPhone?: string;
  fcmServiceAccountJson?: string;
  updatedAt?: string;
}

export const DEFAULT_GATEWAY_CONFIG: MessagingGatewayConfig = {
  emailProvider: 'SIMULATION',
  smtpHost: 'mail.communityfoodtrucks.com',
  smtpPort: 465,
  smtpSecure: true,
  smtpUser: 'no-reply@communityfoodtrucks.com',
  fromName: 'CommunityFoodTrucks.com',
  fromEmail: 'catering@bellevuefoodtrucks.com',
  replyToEmail: 'support@bellevuefoodtrucks.com',
  smsProvider: 'SIMULATION',
  updatedAt: new Date().toISOString()
};

/**
 * Fetch the active messaging gateway configuration from Firestore system_settings/messaging_gateway
 * (Super Admin only; guests and regular users rely on server-side env configuration).
 */
export async function getGatewayConfig(): Promise<MessagingGatewayConfig> {
  const currentEmail = auth.currentUser?.email?.toLowerCase();
  if (currentEmail !== 'gourminis@gmail.com') {
    return DEFAULT_GATEWAY_CONFIG;
  }
  try {
    const docRef = doc(db, 'system_settings', 'messaging_gateway');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as MessagingGatewayConfig;
    }
  } catch (err) {
    console.warn('Could not read gateway config from Firestore, using defaults', err);
  }
  return DEFAULT_GATEWAY_CONFIG;
}

/**
 * Render template placeholders like {{clientName}}, {{magicLink}}, {{bidTotal}}, etc.
 */
export function renderTemplatePlaceholders(text: string, replacements: Record<string, any>): string {
  if (!text) return '';
  let rendered = text;
  Object.keys(replacements).forEach((key) => {
    const val = replacements[key] !== undefined && replacements[key] !== null ? String(replacements[key]) : '';
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
    rendered = rendered.replace(regex, val);
  });
  return rendered;
}

/**
 * Send Email via Backend API or fallback logging
 */
export async function sendOutboundEmail(params: {
  toEmail: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  eventType?: string;
  metadata?: Record<string, any>;
}): Promise<{ success: boolean; provider?: string; messageId?: string; error?: string }> {
  const config = await getGatewayConfig();
  let dispatchResult: any = { success: false };

  // Try server-side API call
  try {
    const res = await fetch('/api/messaging/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gatewayConfig: config,
        to: params.toEmail,
        subject: params.subject,
        html: params.htmlBody,
        text: params.textBody || params.subject
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      console.log('✅ Outbound email delivered via server endpoint:', data);
      dispatchResult = data;
    } else {
      console.warn('⚠️ Server email dispatch rejected:', data);
      dispatchResult = { success: false, error: data.error || 'Server rejected email dispatch', ...data };
    }
  } catch (e: any) {
    console.warn('Server endpoint send-email offline or unreachable:', e);
    dispatchResult = { success: false, error: e.message || 'Network error reaching backend' };
  }

  // Log audit record in Firestore email_notifications for signed-in sessions
  if (auth.currentUser) {
    try {
      await addDoc(collection(db, 'email_notifications'), {
        recipientEmail: params.toEmail,
        subject: params.subject,
        htmlBody: params.htmlBody,
        textBody: params.textBody || params.subject,
        eventType: params.eventType || 'GENERAL_NOTIFICATION',
        status: dispatchResult.success ? 'sent' : 'failed',
        errorReason: dispatchResult.error || null,
        messageId: dispatchResult.messageId || null,
        metadata: params.metadata || {},
        providerUsed: dispatchResult.provider || config.emailProvider,
        sentAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      });
    } catch {
      // Non-critical audit write (restricted to vendors/admins)
    }
  }

  return dispatchResult;
}

/**
 * Dispatch an official Test Email with live connectivity feedback
 */
export interface TestEmailDispatchResult {
  success: boolean;
  message: string;
  provider?: string;
  messageId?: string;
  error?: string;
  errorCode?: string;
  responseCode?: number;
  command?: string;
  smtpResponse?: string;
  accepted?: string[];
  rejected?: string[];
  envelope?: { from?: string; to?: string[] };
  warnings?: string[];
  transcript?: string[];
  durationMs?: number;
  guidance?: string;
}

export interface EmailDispatchLogEntry {
  id: string;
  timestamp: string;
  action: 'SEND' | 'TEST_SEND' | 'SMTP_VERIFY';
  provider: string;
  host?: string;
  port?: number;
  secure?: boolean;
  from?: string;
  to?: string;
  subject?: string;
  status: 'SENT' | 'VERIFIED' | 'FAILED' | 'SIMULATED';
  durationMs: number;
  messageId?: string;
  smtpResponse?: string;
  accepted?: string[];
  rejected?: string[];
  error?: string;
  errorCode?: string;
  responseCode?: number;
  command?: string;
  warnings?: string[];
  transcript?: string[];
}

export async function sendTestEmail(
  recipientEmail: string,
  customConfig?: MessagingGatewayConfig,
  customSubject?: string,
  customHtml?: string
): Promise<TestEmailDispatchResult> {
  try {
    const res = await fetch('/api/messaging/send-test-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientEmail: recipientEmail.trim(),
        gatewayConfig: customConfig,
        subject: customSubject,
        html: customHtml
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return {
        success: true,
        message: data.message || `Test email accepted for ${recipientEmail}!`,
        provider: data.provider,
        messageId: data.messageId,
        smtpResponse: data.smtpResponse,
        accepted: data.accepted,
        rejected: data.rejected,
        envelope: data.envelope,
        warnings: data.warnings,
        transcript: data.transcript,
        durationMs: data.durationMs,
      };
    } else {
      return {
        success: false,
        message: data.error || 'Failed to dispatch test email',
        error: data.error,
        errorCode: data.errorCode,
        responseCode: data.responseCode,
        command: data.command,
        smtpResponse: data.smtpResponse,
        guidance: data.guidance,
        warnings: data.warnings,
        transcript: data.transcript,
        durationMs: data.durationMs,
        provider: data.provider
      };
    }
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Network error connecting to test email endpoint',
      error: err.message
    };
  }
}

export async function verifySmtpConnection(
  gatewayConfig: MessagingGatewayConfig
): Promise<TestEmailDispatchResult> {
  try {
    const res = await fetch('/api/messaging/verify-smtp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gatewayConfig })
    });
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(res.ok && data.success),
      message: data.message || data.error || 'SMTP verification completed',
      provider: 'CUSTOM_SMTP',
      error: data.error,
      errorCode: data.errorCode,
      responseCode: data.responseCode,
      command: data.command,
      smtpResponse: data.smtpResponse,
      guidance: data.guidance,
      warnings: data.warnings,
      transcript: data.transcript,
      durationMs: data.durationMs,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Network error verifying SMTP connection',
      error: err.message,
    };
  }
}

export async function fetchEmailDispatchLogs(): Promise<EmailDispatchLogEntry[]> {
  try {
    const res = await fetch('/api/messaging/logs');
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    return Array.isArray(data.logs) ? data.logs : [];
  } catch {
    return [];
  }
}

/**
 * Verify Brevo API credentials and diagnose key type
 */
export async function verifyBrevoCredentials(
  apiKey: string,
  fromEmail?: string,
  smtpLogin?: string
): Promise<{ isValid: boolean; keyType?: string; message: string; verifiedSenders?: string[]; isSenderVerified?: boolean; guidance?: string }> {
  try {
    const res = await fetch('/api/messaging/verify-brevo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, fromEmail, smtpLogin })
    });
    const data = await res.json().catch(() => ({}));
    return data;
  } catch (err: any) {
    return {
      isValid: false,
      message: err.message || 'Network error executing Brevo verification'
    };
  }
}

/**
 * Send SMS via Backend API or fallback logging
 */
export async function sendOutboundSms(params: {
  toPhone: string;
  smsBody: string;
  eventType?: string;
  metadata?: Record<string, any>;
}) {
  if (!params.toPhone) return;
  const config = await getGatewayConfig();

  try {
    await fetch('/api/messaging/send-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gatewayConfig: config,
        to: params.toPhone,
        message: params.smsBody
      })
    });
  } catch (e) {
    console.warn('Server send-sms endpoint offline:', e);
  }

  if (auth.currentUser) {
    try {
      await addDoc(collection(db, 'sms_outbound_queue'), {
        recipientPhone: params.toPhone,
        messageBody: params.smsBody,
        eventType: params.eventType || 'GENERAL_SMS',
        status: 'sent',
        providerUsed: config.smsProvider,
        sentAt: new Date().toISOString()
      });
    } catch {
      // Non-critical audit write (restricted to vendors/admins)
    }
  }
}

/**
 * Universal Event Dispatcher — Call this anywhere in the app to trigger email & SMS!
 */
export async function triggerNotificationEvent(
  eventType:
    | 'WELCOME_DINER'
    | 'VENDOR_REGISTERED'
    | 'CATERING_RFP_CREATED'
    | 'VENDOR_BID_SUBMITTED'
    | 'CATERING_CONTRACT_AWARDED'
    | 'INVOICE_ISSUED'
    | 'SCHEDULE_BOOKED'
    | 'PERMIT_EXPIRING'
    | 'UTM_PROPOSAL_CORPORATE'
    | 'UTM_PROPOSAL_WEDDING'
    | 'UTM_PROPOSAL_FESTIVAL',
  payload: Record<string, any>
) {
  let templateId = 'welcome_foodie';
  if (eventType === 'WELCOME_DINER') templateId = 'welcome_foodie';
  else if (eventType === 'VENDOR_REGISTERED') templateId = 'vendor_registration';
  else if (eventType === 'CATERING_RFP_CREATED') templateId = 'catering_rfp_received';
  else if (eventType === 'VENDOR_BID_SUBMITTED') templateId = 'vendor_bid_submitted';
  else if (eventType === 'CATERING_CONTRACT_AWARDED') templateId = 'catering_contract_awarded';
  else if (eventType === 'INVOICE_ISSUED') templateId = 'catering_invoice_issued';
  else if (eventType === 'SCHEDULE_BOOKED') templateId = 'schedule_booking_confirmed';
  else if (eventType === 'PERMIT_EXPIRING') templateId = 'compliance_permit_expiring';
  else if (eventType === 'UTM_PROPOSAL_CORPORATE') templateId = 'utm_proposal_corporate';
  else if (eventType === 'UTM_PROPOSAL_WEDDING') templateId = 'utm_proposal_wedding';
  else if (eventType === 'UTM_PROPOSAL_FESTIVAL') templateId = 'utm_proposal_festival';

  let template = PRELOADED_EMAIL_TEMPLATES.find((t) => t.id === templateId) || PRELOADED_EMAIL_TEMPLATES[0];
  try {
    const savedSnap = await getDoc(doc(db, 'marketing_templates', templateId));
    if (savedSnap.exists()) {
      const savedData = savedSnap.data() as Partial<typeof template>;
      template = { ...template, ...savedData, id: templateId };
    }
  } catch {
    // Fallback cleanly to preloaded template when unauthenticated or offline
  }

  const recipientEmail = payload.clientEmail || payload.ownerEmail || payload.recipientEmail || payload.userEmail;
  const recipientPhone = payload.clientPhone || payload.ownerPhone || payload.recipientPhone;

  if (!recipientEmail) {
    console.warn('Cannot dispatch email event: missing recipientEmail in payload', payload);
    return;
  }

  const renderedSubject = renderTemplatePlaceholders(template.defaultSubject, payload);
  const renderedHtml = renderTemplatePlaceholders(template.htmlBody, payload);
  const renderedSms = renderTemplatePlaceholders(template.smsBody, payload);

  await sendOutboundEmail({
    toEmail: recipientEmail,
    subject: renderedSubject,
    htmlBody: renderedHtml,
    eventType: eventType,
    metadata: payload
  });

  if (recipientPhone) {
    await sendOutboundSms({
      toPhone: recipientPhone,
      smsBody: renderedSms,
      eventType: eventType,
      metadata: payload
    });
  }

  // Handle UTM-targeted automatic proposal follow-up if applicable
  if (eventType === 'CATERING_RFP_CREATED') {
    const utmCampaign = (payload.utmCampaign || payload.utm_campaign || '').toLowerCase();
    const utmSource = (payload.utmSource || payload.utm_source || '').toLowerCase();
    const eventTypeCategory = (payload.eventTypeCategory || payload.eventType || '').toLowerCase();

    let utmTemplateId: string | null = null;
    if (utmCampaign.includes('corporate') || utmCampaign.includes('tech') || utmSource.includes('linkedin') || eventTypeCategory.includes('corporate')) {
      utmTemplateId = 'utm_proposal_corporate';
    } else if (utmCampaign.includes('wedding') || utmCampaign.includes('reception') || utmSource.includes('instagram') || eventTypeCategory.includes('private')) {
      utmTemplateId = 'utm_proposal_wedding';
    } else if (utmCampaign.includes('festival') || utmCampaign.includes('community') || utmCampaign.includes('park')) {
      utmTemplateId = 'utm_proposal_festival';
    }

    if (utmTemplateId) {
      const utmTpl = PRELOADED_EMAIL_TEMPLATES.find((t) => t.id === utmTemplateId);
      if (utmTpl) {
        const utmSubject = renderTemplatePlaceholders(utmTpl.defaultSubject, payload);
        const utmHtml = renderTemplatePlaceholders(utmTpl.htmlBody, payload);
        await sendOutboundEmail({
          toEmail: recipientEmail,
          subject: utmSubject,
          htmlBody: utmHtml,
          eventType: 'AUTOMATED_UTM_FOLLOWUP_PROPOSAL',
          metadata: { ...payload, utmTemplateId }
        });
      }
    }
  }
}
