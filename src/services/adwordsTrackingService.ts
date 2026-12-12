import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

export interface AdWordsConfig {
  id: string; // "default_config"
  googleAdsId: string; // e.g. "AW-1092837482"
  cateringConversionLabel: string; // e.g. "xYz9_AbC123"
  metaPixelId: string; // e.g. "123456789012345"
  ga4MeasurementId: string; // e.g. "G-12345678"
  customHeadScripts: string;
  enableUtmAttribution: boolean;
  updatedAt?: string;
}

export interface UtmAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  gclid?: string;
  landingPageUrl?: string;
  firstSeenTimestamp?: string;
}

const COLLECTION_NAME = 'adwords_tracking_config';
const CONFIG_DOC_ID = 'default_config';
const UTM_STORAGE_KEY = 'bellevue_foodtrucks_utm_attribution';

export const DEFAULT_ADWORDS_CONFIG: AdWordsConfig = {
  id: CONFIG_DOC_ID,
  googleAdsId: 'AW-110928374',
  cateringConversionLabel: 'rM1cCOvP3I0ZEInX',
  metaPixelId: '782391029381',
  ga4MeasurementId: 'G-BFTCATERING1',
  customHeadScripts: '',
  enableUtmAttribution: true
};

export const adwordsTrackingService = {
  // Fetch tracking config
  async getConfig(): Promise<AdWordsConfig> {
    try {
      const snap = await getDoc(doc(db, COLLECTION_NAME, CONFIG_DOC_ID));
      if (snap.exists()) {
        return { id: snap.id, ...snap.data() } as AdWordsConfig;
      }
      await setDoc(doc(db, COLLECTION_NAME, CONFIG_DOC_ID), DEFAULT_ADWORDS_CONFIG);
      return DEFAULT_ADWORDS_CONFIG;
    } catch (err) {
      console.warn('Failed to fetch AdWords config, using defaults:', err);
      return DEFAULT_ADWORDS_CONFIG;
    }
  },

  // Save tracking config
  async saveConfig(config: Partial<AdWordsConfig>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, CONFIG_DOC_ID);
    await setDoc(docRef, {
      ...config,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  },

  // Subscribe to tracking config
  subscribeConfig(callback: (config: AdWordsConfig) => void) {
    return onSnapshot(doc(db, COLLECTION_NAME, CONFIG_DOC_ID), (snap) => {
      if (snap.exists()) {
        callback({ id: snap.id, ...snap.data() } as AdWordsConfig);
      } else {
        callback(DEFAULT_ADWORDS_CONFIG);
      }
    }, (err) => {
      console.warn('AdWords config snapshot error:', err);
      callback(DEFAULT_ADWORDS_CONFIG);
    });
  },

  // 1. Extract and persist UTM query parameters into Session Storage
  captureUtmParameters(): UtmAttribution | null {
    if (typeof window === 'undefined') return null;

    const urlParams = new URLSearchParams(window.location.search);
    const source = urlParams.get('utm_source');
    const gclid = urlParams.get('gclid');

    // If UTM parameters exist in current URL, save them
    if (source || gclid) {
      const attribution: UtmAttribution = {
        utm_source: source || (gclid ? 'google_adwords' : undefined),
        utm_medium: urlParams.get('utm_medium') || (gclid ? 'cpc' : undefined),
        utm_campaign: urlParams.get('utm_campaign') || undefined,
        utm_term: urlParams.get('utm_term') || undefined,
        utm_content: urlParams.get('utm_content') || undefined,
        gclid: gclid || undefined,
        landingPageUrl: window.location.href,
        firstSeenTimestamp: new Date().toISOString()
      };

      try {
        sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(attribution));
      } catch (e) {
        console.warn('Failed to save UTM parameters to sessionStorage');
      }
      return attribution;
    }

    // Retrieve existing saved session UTM parameters if present
    try {
      const stored = sessionStorage.getItem(UTM_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      // Ignore
    }

    return null;
  },

  // 2. Fire Google Ads & Meta Pixel Conversion Event
  fireCateringLeadConversion(estimatedBudget: number, requestId: string, config?: AdWordsConfig) {
    if (typeof window === 'undefined') return;

    const activeConfig = config || DEFAULT_ADWORDS_CONFIG;

    console.log(`[AdWords Lead Conversion Fired] ID: ${requestId}, Value: $${estimatedBudget}`);

    // Fire Google Ads Conversion via gtag window object
    if (activeConfig.googleAdsId && activeConfig.cateringConversionLabel) {
      const w = window as any;
      if (typeof w.gtag === 'function') {
        w.gtag('event', 'conversion', {
          'send_to': `${activeConfig.googleAdsId}/${activeConfig.cateringConversionLabel}`,
          'value': estimatedBudget,
          'currency': 'USD',
          'transaction_id': requestId
        });
      }
    }

    // Fire Meta Pixel Lead Event
    const w = window as any;
    if (typeof w.fbq === 'function') {
      w.fbq('track', 'Lead', {
        value: estimatedBudget,
        currency: 'USD',
        content_name: 'Catering Inquiry RFP Submit',
        content_category: 'Food Truck Catering'
      });
    }
  }
};
