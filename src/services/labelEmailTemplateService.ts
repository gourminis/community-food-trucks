import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export interface LabelEmailTemplateConfig {
  brevoApiKey?: string;
  fromName: string;
  fromEmail: string;
  subjectTemplate: string;
  htmlBodyTemplate: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_LABEL_EMAIL_TEMPLATE: LabelEmailTemplateConfig = {
  brevoApiKey: '',
  fromName: 'CommunityFoodTrucks.com · Kitchen Label Studio',
  fromEmail: 'catering@communityfoodtrucks.com',
  subjectTemplate: '{{truckName}} — Printable Kitchen Label Sheet: {{labelName}}',
  htmlBodyTemplate: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border: 1px solid #e4e4e7; border-radius: 16px; background: #ffffff; overflow: hidden;">
  <div style="background: #0f172a; color: #ffffff; padding: 24px 28px; text-align: center; border-bottom: 3px solid #f97316;">
    <p style="margin: 0 0 6px 0; font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #f97316;">PRINT READY</p>
    <h2 style="margin: 0; font-size: 20px; font-weight: 800;">CommunityFoodTrucks.com</h2>
    <p style="margin: 6px 0 0 0; color: #94a3b8; font-size: 13px;">Kitchen Label Studio · Printable Vector Sheets</p>
  </div>
  <div style="padding: 24px 28px; color: #334155; font-size: 14px; line-height: 1.6;">
    <p style="margin-top: 0;">Attached is your high-resolution printable label sheet for <strong>{{truckName}}</strong>: <strong>{{labelName}}</strong>.</p>
    <div style="margin: 18px 0; padding: 16px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
      <p style="margin: 0 0 8px 0;"><strong>Sheet Format:</strong> {{sheetType}}</p>
      <p style="margin: 0 0 8px 0;"><strong>Paper Size:</strong> Standard US Letter (8.5&quot; x 11&quot;)</p>
      <p style="margin: 0;"><strong>Print Scale:</strong> 100% Actual Size (Do not shrink or fit-to-page)</p>
    </div>
    <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">Load standard Avery label stock into your printer and print at 100% scale.</p>
  </div>
  <div style="border-top: 1px solid #e4e4e7; background: #fafafa; padding: 16px 28px; font-size: 11px; color: #64748b; text-align: center;">
    CommunityFoodTrucks.com · Local Food Trucks &amp; Caterers Across the USA
  </div>
</div>
`.trim()
};

export const labelEmailTemplateService = {
  /**
   * Fetch current Brevo label template config from Firestore or server
   */
  async getTemplateConfig(): Promise<LabelEmailTemplateConfig> {
    try {
      const docRef = doc(db, 'system_settings', 'label_email_template');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as LabelEmailTemplateConfig;
        return {
          ...DEFAULT_LABEL_EMAIL_TEMPLATE,
          ...data
        };
      }
    } catch (err) {
      console.warn('Could not read label_email_template from Firestore:', err);
    }

    // Try server GET endpoint
    try {
      const res = await fetch('/api/labels/email-template');
      if (res.ok) {
        const data = await res.json();
        if (data && data.subjectTemplate) {
          return {
            ...DEFAULT_LABEL_EMAIL_TEMPLATE,
            ...data
          };
        }
      }
    } catch (e) {
      console.warn('Could not read label email template from server route:', e);
    }

    return DEFAULT_LABEL_EMAIL_TEMPLATE;
  },

  /**
   * Save Brevo label template config to Firestore and server
   */
  async saveTemplateConfig(config: LabelEmailTemplateConfig, userEmail?: string): Promise<void> {
    const payload = {
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: userEmail || 'super_admin'
    };

    // 1. Save to Firestore doc system_settings/label_email_template
    try {
      const docRef = doc(db, 'system_settings', 'label_email_template');
      await setDoc(docRef, payload, { merge: true });
    } catch (err) {
      console.warn('Failed saving template to Firestore:', err);
    }

    // 2. Also save brevoApiKey to system_settings/messaging_gateway if provided
    if (config.brevoApiKey) {
      try {
        const gatewayRef = doc(db, 'system_settings', 'messaging_gateway');
        await setDoc(gatewayRef, {
          brevoApiKey: config.brevoApiKey,
          emailProvider: 'BREVO',
          fromName: config.fromName,
          fromEmail: config.fromEmail,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.warn('Failed updating messaging_gateway with Brevo key:', err);
      }
    }

    // 3. Post to server endpoint to keep backend in sync
    try {
      await fetch('/api/labels/email-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      console.warn('Failed syncing template to backend route:', e);
    }
  }
};
