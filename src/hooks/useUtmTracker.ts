import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { doc, setDoc, updateDoc, collection, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

export interface UtmAttributionData {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  gclid?: string;
  landingPageUrl?: string;
  firstSeenTimestamp?: string;
  sessionId?: string;
}

export interface UtmVisitorSession extends UtmAttributionData {
  id: string; // sessionId
  hasConverted: boolean;
  cateringRequestId?: string;
  convertedAt?: string;
  userAgent?: string;
}

const STORAGE_KEY = 'bellevue_foodtrucks_utm_attribution';
const SESSIONS_COLLECTION = 'utm_visitor_sessions';

export function useUtmTracker() {
  const location = useLocation();
  const [utmData, setUtmData] = useState<UtmAttributionData | null>(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const urlParams = new URLSearchParams(location.search);
    const source = urlParams.get('utm_source');
    const medium = urlParams.get('utm_medium');
    const campaign = urlParams.get('utm_campaign');
    const term = urlParams.get('utm_term');
    const content = urlParams.get('utm_content');
    const gclid = urlParams.get('gclid');

    // Only log new session if UTM or gclid parameters are present in URL
    if (source || gclid || campaign || medium) {
      const sessionId = `utm_session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const payload: UtmAttributionData = {
        utm_source: source || (gclid ? 'google_adwords' : 'direct'),
        utm_medium: medium || (gclid ? 'cpc' : 'none'),
        utm_campaign: campaign || (gclid ? 'adwords_campaign' : 'organic'),
        utm_term: term || undefined,
        utm_content: content || undefined,
        gclid: gclid || undefined,
        landingPageUrl: window.location.href,
        firstSeenTimestamp: new Date().toISOString(),
        sessionId
      };

      setUtmData(payload);
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (e) {
        // Storage restricted
      }

      // Write session document to Firestore
      const sessionDocRef = doc(db, SESSIONS_COLLECTION, sessionId);
      setDoc(sessionDocRef, {
        ...payload,
        hasConverted: false,
        userAgent: navigator.userAgent
      }).catch(err => {
        console.warn('Failed to log UTM visitor session to Firestore:', err);
      });
    }
  }, [location.search]);

  // Helper to attach UTM payload to lead submission forms
  const getUtmPayload = useCallback(() => {
    return utmData || {
      utm_source: 'organic',
      utm_medium: 'referral',
      utm_campaign: 'direct_visit',
      firstSeenTimestamp: new Date().toISOString()
    };
  }, [utmData]);

  // Helper to mark visitor session converted on Catering RFP submit
  const markConverted = useCallback(async (cateringRequestId: string) => {
    if (!utmData?.sessionId) return;
    try {
      const sessionDocRef = doc(db, SESSIONS_COLLECTION, utmData.sessionId);
      await updateDoc(sessionDocRef, {
        hasConverted: true,
        cateringRequestId,
        convertedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Failed to update UTM visitor session conversion:', err);
    }
  }, [utmData]);

  return { utmData, getUtmPayload, markConverted };
}

// Service helper to fetch UTM visitor sessions for analytics
export const utmAnalyticsService = {
  subscribeSessions(callback: (sessions: UtmVisitorSession[]) => void) {
    return onSnapshot(collection(db, SESSIONS_COLLECTION), (snap) => {
      const sessions = snap.docs.map(d => ({ id: d.id, ...d.data() } as UtmVisitorSession));
      callback(sessions);
    }, (err) => {
      console.warn('UTM Visitor Sessions snapshot error:', err);
      callback([]);
    });
  }
};
