import { auth } from '../firebase';

export interface SendEmailPayload {
  recipientEmail: string;
  truckName: string;
  title: string;
  targetUrl: string;
  dataUrl?: string;
}

export const deliveryService = {
  /**
   * Dispatch signage or label image via Email
   */
  async sendEmail(payload: SendEmailPayload): Promise<{ success: boolean; message: string }> {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const response = await fetch('/api/signage/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      return { success: true, message: data.message || `Signage sent to ${payload.recipientEmail}` };
    }

    throw new Error(data.error || data.details || 'Failed to send email via server.');
  },

  /**
   * Generate native SMS link for phone text messaging
   */
  generateSmsUrl(truckName: string, targetUrl: string, title?: string): string {
    const text = `Printable QR signage for ${truckName}: "${title || 'Scan to Order'}". Access or test scan here: ${targetUrl}`;
    return `sms:?&body=${encodeURIComponent(text)}`;
  },

  /**
   * Trigger native Web Share API (if supported) or copy link
   */
  async shareOrCopy(title: string, url: string): Promise<'shared' | 'copied'> {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `Scan to order from ${title}`,
          url
        });
        return 'shared';
      } catch (err) {
        // User cancelled or share failed, fallback to copy
      }
    }

    await navigator.clipboard.writeText(url);
    return 'copied';
  }
};
