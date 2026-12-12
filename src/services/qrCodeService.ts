import QRCode from 'qrcode';
import { doc, getDoc, setDoc, getDocs, collection, deleteDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  getProtectedQrUrlError,
  sanitizePublicQrUrl,
  getPublicQrOrigin,
  rewriteEphemeralQrUrl
} from '../utils/qrUrlGuard';

export type SignageTemplateFormat = 'window_decal' | 'table_tent' | 'flyer_poster' | 'mini_card';
export type QrGeoAttributionMode = 'auto_all' | 'active_shift' | 'assigned_location' | 'device_gps' | 'saved_foodie_gps';

export interface TruckQrConfig {
  truckId: string;
  truckName: string;
  ownerId?: string; // Authenticated owner account UID
  presetType: 'menu' | 'review' | 'catering' | 'custom';
  targetUrl: string;
  customTitle?: string;
  customSubtitle?: string;
  fgColor: string;
  bgColor: string;
  centerLogoUrl?: string;
  showCenterLogo?: boolean;
  logoShape?: 'circle' | 'squircle' | 'square';
  displayFrameText?: string;
  geoMode?: QrGeoAttributionMode;
  locationId?: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;
  totalScans?: number;
  lastScannedAt?: string;
  updatedAt?: string;
}

export interface SavedQrPoster {
  id: string;
  truckId: string;
  truckName: string;
  ownerId?: string;
  posterTitle: string;
  presetType: 'menu' | 'review' | 'catering' | 'custom';
  signTemplate: SignageTemplateFormat;
  customUrl?: string;
  destinationUrl: string;
  scanUrl: string;
  titleText: string;
  subtitleText: string;
  promoBadgeText?: string;
  fgColor: string;
  bgColor: string;
  showCenterLogo: boolean;
  centerLogoUrl?: string;
  logoShape?: 'circle' | 'squircle' | 'square';
  geoMode?: QrGeoAttributionMode;
  locationId?: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;
  previewDataUrl?: string;
  qrDataUrl?: string;
  isTrackingAsset: boolean;
  totalScans: number;
  lastScannedAt?: string;
  createdAt: string;
  updatedAt: string;
}

const COLLECTION_NAME = 'truck_qr_configs';
const POSTERS_COLLECTION_NAME = 'truck_qr_posters';

export const qrCodeService = {
  /**
   * Generate QR Code as Data URL PNG with custom colors & center logo badge
   */
  async generateDataUrl(
    url: string,
    options: {
      fgColor?: string;
      bgColor?: string;
      width?: number;
      margin?: number;
      logoUrl?: string;
      centerLogoUrl?: string;
      showCenterLogo?: boolean;
      logoShape?: 'circle' | 'squircle' | 'square';
    } = {}
  ): Promise<string> {
    const {
      fgColor = '#0f172a',
      bgColor = '#ffffff',
      width = 600,
      margin = 2,
      logoUrl,
      centerLogoUrl = logoUrl,
      showCenterLogo = true,
      logoShape = 'circle'
    } = options;

    // 1. Generate base high-resolution QR code (ErrorCorrectionLevel 'H' handles up to 30% coverage)
    const baseDataUrl = await QRCode.toDataURL(url, {
      width,
      margin,
      color: {
        dark: fgColor,
        light: bgColor
      },
      errorCorrectionLevel: 'H'
    });

    if (!showCenterLogo || !centerLogoUrl) {
      return baseDataUrl;
    }

    // 2. Composite center logo onto HTML Canvas
    return new Promise<string>((resolve) => {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';

      logoImg.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = width;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(baseDataUrl);

        const qrImg = new Image();
        qrImg.onload = () => {
          // Draw base QR code
          ctx.drawImage(qrImg, 0, 0, width, width);

          // Calculate center badge dimensions (22% of QR width is optimal & safe)
          const logoSize = Math.floor(width * 0.22);
          const centerX = (width - logoSize) / 2;
          const centerY = (width - logoSize) / 2;
          const padding = Math.floor(logoSize * 0.08);

          ctx.save();
          ctx.fillStyle = bgColor;

          if (logoShape === 'circle') {
            // Background Cutout Circle
            ctx.beginPath();
            ctx.arc(width / 2, width / 2, (logoSize / 2) + padding, 0, Math.PI * 2);
            ctx.fill();

            // Border Ring
            ctx.strokeStyle = fgColor;
            ctx.lineWidth = Math.max(2, Math.floor(width * 0.006));
            ctx.stroke();

            // Clip & Draw Logo
            ctx.beginPath();
            ctx.arc(width / 2, width / 2, logoSize / 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(logoImg, centerX, centerY, logoSize, logoSize);
          } else {
            // Squircle / Square Cutout
            const radius = logoShape === 'squircle' ? logoSize * 0.25 : logoSize * 0.08;
            ctx.beginPath();
            ctx.roundRect(centerX - padding, centerY - padding, logoSize + padding * 2, logoSize + padding * 2, radius + padding);
            ctx.fill();

            ctx.strokeStyle = fgColor;
            ctx.lineWidth = Math.max(2, Math.floor(width * 0.006));
            ctx.stroke();

            ctx.beginPath();
            ctx.roundRect(centerX, centerY, logoSize, logoSize, radius);
            ctx.clip();
            ctx.drawImage(logoImg, centerX, centerY, logoSize, logoSize);
          }

          ctx.restore();
          resolve(canvas.toDataURL('image/png'));
        };

        qrImg.onerror = () => resolve(baseDataUrl);
        qrImg.src = baseDataUrl;
      };

      logoImg.onerror = () => {
        // If logo image fails to load, fallback safely to clean QR code
        resolve(baseDataUrl);
      };

      logoImg.src = centerLogoUrl;
    });
  },

  /**
   * Build destination URL and trackable scan URL for a poster or QR config.
   * Strictly prevents QR codes from ever linking to protected/login-required routes.
   */
  normalizeCustomUrl(rawUrl?: string, fallbackUrl?: string): string {
    const safeFallback = fallbackUrl || '/trucks';
    const { url } = sanitizePublicQrUrl(rawUrl, safeFallback);
    return url;
  },

  buildPosterUrls(params: {
    baseUrl?: string;
    truckId: string;
    posterId?: string;
    posterTitle?: string;
    presetType: 'menu' | 'review' | 'catering' | 'custom';
    customUrl?: string;
    geoMode?: QrGeoAttributionMode;
    locationId?: string;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    isTrackingAsset: boolean;
  }): { destinationUrl: string; scanUrl: string } {
    const base = getPublicQrOrigin(params.baseUrl);
    let destinationUrl = `${base}/trucks/${params.truckId}?qr_action=menu#menu`;

    const posterQuerySuffix = [
      params.posterId ? `posterId=${encodeURIComponent(params.posterId)}` : '',
      params.posterTitle ? `posterTitle=${encodeURIComponent(params.posterTitle)}` : ''
    ]
      .filter(Boolean)
      .join('&');

    switch (params.presetType) {
      case 'menu':
        destinationUrl = `${base}/trucks/${params.truckId}?qr_action=menu#menu`;
        break;
      case 'review':
        destinationUrl = `${base}/trucks/${params.truckId}/review?source=qr${posterQuerySuffix ? `&${posterQuerySuffix}` : ''}`;
        break;
      case 'catering':
        destinationUrl = `${base}/catering?truck=${encodeURIComponent(params.truckId)}&source=qr${posterQuerySuffix ? `&${posterQuerySuffix}` : ''}`;
        break;
      case 'custom':
        destinationUrl = this.normalizeCustomUrl(params.customUrl, `${base}/trucks/${params.truckId}`);
        break;
    }

    // Final defense-in-depth guarantee that no generated QR ever targets a protected route
    // or bakes an expiring preview/localhost domain into printed signage.
    destinationUrl = rewriteEphemeralQrUrl(
      sanitizePublicQrUrl(destinationUrl, `${base}/trucks/${params.truckId}`).url,
      base
    );

    if (!params.isTrackingAsset) {
      return { destinationUrl, scanUrl: destinationUrl };
    }

    const queryParts = [
      `truckId=${encodeURIComponent(params.truckId)}`,
      `preset=${encodeURIComponent(params.presetType)}`,
      `dest=${encodeURIComponent(destinationUrl)}`
    ];

    if (params.posterId) {
      queryParts.push(`posterId=${encodeURIComponent(params.posterId)}`);
    }
    if (params.posterTitle) {
      queryParts.push(`posterTitle=${encodeURIComponent(params.posterTitle)}`);
    }
    if (params.geoMode) {
      queryParts.push(`geoMode=${encodeURIComponent(params.geoMode)}`);
    }
    if (params.locationId && params.locationId !== 'unassigned') {
      queryParts.push(`loc=${encodeURIComponent(params.locationId)}`);
    }
    if (params.locationName) {
      queryParts.push(`locName=${encodeURIComponent(params.locationName)}`);
    }
    if (typeof params.latitude === 'number' && !Number.isNaN(params.latitude)) {
      queryParts.push(`lat=${encodeURIComponent(String(params.latitude))}`);
    }
    if (typeof params.longitude === 'number' && !Number.isNaN(params.longitude)) {
      queryParts.push(`lng=${encodeURIComponent(String(params.longitude))}`);
    }

    return {
      destinationUrl,
      scanUrl: `${base}/qr/scan?${queryParts.join('&')}`
    };
  },

  /**
   * Load saved QR config for a truck
   */
  async getTruckQrConfig(truckId: string): Promise<TruckQrConfig | null> {
    try {
      const docRef = doc(db, COLLECTION_NAME, truckId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return { truckId: snap.id, ...snap.data() } as TruckQrConfig;
      }
      return null;
    } catch (e) {
      console.warn('Could not fetch truck QR config:', e);
      return null;
    }
  },

  /**
   * Fetch all saved QR configs across platform
   */
  async getAllQrConfigs(): Promise<TruckQrConfig[]> {
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      return snap.docs.map((d) => ({ truckId: d.id, ...d.data() } as TruckQrConfig));
    } catch (e) {
      console.warn('Could not fetch all QR configs:', e);
      return [];
    }
  },

  /**
   * Subscribe to real-time updates for saved QR configs across platform
   */
  subscribeToQrConfigs(onUpdate: (configs: TruckQrConfig[]) => void): () => void {
    try {
      return onSnapshot(collection(db, COLLECTION_NAME), (snap) => {
        const configs = snap.docs.map((d) => ({ truckId: d.id, ...d.data() } as TruckQrConfig));
        onUpdate(configs);
      }, (err) => {
        console.warn('Error listening to QR configs:', err);
      });
    } catch (e) {
      console.warn('Could not subscribe to QR configs:', e);
      return () => {};
    }
  },

  /**
   * Save custom QR config for a truck
   */
  async saveTruckQrConfig(config: TruckQrConfig): Promise<TruckQrConfig> {
    if (!config || !config.truckId) {
      throw new Error('Truck ID is required to save QR code configuration.');
    }

    if (config.targetUrl) {
      const protectedErr = getProtectedQrUrlError(config.targetUrl);
      if (protectedErr) {
        throw new Error(protectedErr);
      }
    }

    try {
      const cleanPayload: Record<string, any> = {};
      Object.keys(config).forEach((key) => {
        const val = (config as any)[key];
        if (val !== undefined) {
          cleanPayload[key] = val;
        }
      });

      const now = new Date().toISOString();
      const docRef = doc(db, COLLECTION_NAME, config.truckId);
      
      const docSnap = await getDoc(docRef);
      const isNew = !docSnap.exists();

      const finalRecord = {
        ...cleanPayload,
        updatedAt: now,
        ...(isNew ? { createdAt: now } : {})
      };

      await setDoc(docRef, finalRecord, { merge: true });
      return { ...config, updatedAt: now } as TruckQrConfig;
    } catch (e) {
      console.error('Error saving truck QR config to Firestore:', e);
      throw e;
    }
  },

  /**
   * Delete QR config
   */
  async deleteQrConfig(truckId: string): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, truckId);
      await deleteDoc(docRef);
    } catch (e) {
      console.warn('Could not delete truck QR config:', e);
    }
  },

  /**
   * Save or update a Marketing Poster in the dedicated QR Studio Poster Gallery
   */
  async savePosterToGallery(
    posterInput: Partial<SavedQrPoster> & {
      truckId: string;
      truckName: string;
      posterTitle: string;
    }
  ): Promise<SavedQrPoster> {
    if (!posterInput.truckId) {
      throw new Error('Truck ID is required to save a poster to the gallery.');
    }

    if (posterInput.presetType === 'custom' && posterInput.customUrl) {
      const protectedErr = getProtectedQrUrlError(posterInput.customUrl);
      if (protectedErr) {
        throw new Error(protectedErr);
      }
    }

    const now = new Date().toISOString();
    const posterId = posterInput.id || `poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const presetType = posterInput.presetType || 'menu';
    const signTemplate = posterInput.signTemplate || 'window_decal';
    const isTrackingAsset = posterInput.isTrackingAsset !== undefined ? posterInput.isTrackingAsset : true;

    const geoMode: QrGeoAttributionMode = posterInput.geoMode || 'auto_all';

    const { destinationUrl, scanUrl } = this.buildPosterUrls({
      truckId: posterInput.truckId,
      posterId,
      posterTitle: posterInput.posterTitle,
      presetType,
      customUrl: posterInput.customUrl,
      geoMode,
      locationId: posterInput.locationId,
      locationName: posterInput.locationName,
      latitude: posterInput.latitude,
      longitude: posterInput.longitude,
      isTrackingAsset
    });

    const fgColor = posterInput.fgColor || '#0f172a';
    const bgColor = posterInput.bgColor || '#ffffff';
    const showCenterLogo = posterInput.showCenterLogo !== false;
    const centerLogoUrl = posterInput.centerLogoUrl || '';
    const logoShape = posterInput.logoShape || 'circle';

    const qrDataUrl = await this.generateDataUrl(scanUrl, {
      fgColor,
      bgColor,
      width: 600,
      margin: 2,
      centerLogoUrl,
      showCenterLogo,
      logoShape
    });

    const docRef = doc(db, POSTERS_COLLECTION_NAME, posterId);
    const existingSnap = await getDoc(docRef);
    const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<SavedQrPoster>) : null;

    const record: SavedQrPoster = {
      id: posterId,
      truckId: posterInput.truckId,
      truckName: posterInput.truckName,
      ownerId: posterInput.ownerId || existingData?.ownerId || '',
      posterTitle: posterInput.posterTitle.trim() || `${posterInput.truckName} Marketing Poster`,
      presetType,
      signTemplate,
      customUrl: posterInput.customUrl || '',
      destinationUrl,
      scanUrl,
      titleText: posterInput.titleText || 'SCAN FOR LIVE MENU & DEALS!',
      subtitleText: posterInput.subtitleText || `Scan with your phone camera to order or review ${posterInput.truckName}`,
      promoBadgeText: posterInput.promoBadgeText !== undefined ? posterInput.promoBadgeText : '⚡ ORDER AHEAD & SKIP THE LINE',
      fgColor,
      bgColor,
      showCenterLogo,
      centerLogoUrl,
      logoShape,
      geoMode: posterInput.geoMode || existingData?.geoMode || 'auto_all',
      locationId: posterInput.locationId !== undefined ? posterInput.locationId : (existingData?.locationId || 'unassigned'),
      locationName: posterInput.locationName !== undefined ? posterInput.locationName : (existingData?.locationName || 'Auto Active Truck Shift'),
      latitude: posterInput.latitude !== undefined ? posterInput.latitude : existingData?.latitude,
      longitude: posterInput.longitude !== undefined ? posterInput.longitude : existingData?.longitude,
      previewDataUrl: posterInput.previewDataUrl || existingData?.previewDataUrl || qrDataUrl,
      qrDataUrl,
      isTrackingAsset,
      totalScans: existingData?.totalScans ?? posterInput.totalScans ?? 0,
      lastScannedAt: existingData?.lastScannedAt || posterInput.lastScannedAt || '',
      createdAt: existingData?.createdAt || posterInput.createdAt || now,
      updatedAt: now
    };

    const cleanRecord: Record<string, any> = {};
    Object.keys(record).forEach((k) => {
      const val = (record as any)[k];
      if (val !== undefined) {
        cleanRecord[k] = val;
      }
    });

    await setDoc(docRef, cleanRecord, { merge: true });
    return record;
  },

  /**
   * Toggle whether a saved gallery poster is an active Tracked QR Asset
   */
  async togglePosterTrackingAsset(poster: SavedQrPoster, isTrackingAsset: boolean): Promise<SavedQrPoster> {
    const now = new Date().toISOString();
    const { destinationUrl, scanUrl } = this.buildPosterUrls({
      truckId: poster.truckId,
      posterId: poster.id,
      posterTitle: poster.posterTitle,
      presetType: poster.presetType,
      customUrl: poster.customUrl,
      geoMode: poster.geoMode || 'auto_all',
      locationId: poster.locationId,
      locationName: poster.locationName,
      latitude: poster.latitude,
      longitude: poster.longitude,
      isTrackingAsset
    });

    const qrDataUrl = await this.generateDataUrl(scanUrl, {
      fgColor: poster.fgColor,
      bgColor: poster.bgColor,
      width: 600,
      margin: 2,
      centerLogoUrl: poster.centerLogoUrl,
      showCenterLogo: poster.showCenterLogo,
      logoShape: poster.logoShape
    });

    const docRef = doc(db, POSTERS_COLLECTION_NAME, poster.id);
    await updateDoc(docRef, {
      isTrackingAsset,
      destinationUrl,
      scanUrl,
      qrDataUrl,
      updatedAt: now
    });

    return {
      ...poster,
      isTrackingAsset,
      destinationUrl,
      scanUrl,
      qrDataUrl,
      updatedAt: now
    };
  },

  /**
   * Update a saved poster's GPS Attribution Mode & Assigned Location
   */
  async updatePosterGeoConfig(
    poster: SavedQrPoster,
    geoConfig: {
      geoMode: QrGeoAttributionMode;
      locationId?: string;
      locationName?: string;
      latitude?: number;
      longitude?: number;
    }
  ): Promise<SavedQrPoster> {
    return this.savePosterToGallery({
      ...poster,
      geoMode: geoConfig.geoMode,
      locationId: geoConfig.locationId,
      locationName: geoConfig.locationName,
      latitude: geoConfig.latitude,
      longitude: geoConfig.longitude
    });
  },

  /**
   * Duplicate an existing saved poster into a new campaign variant with a fresh tracking ID
   */
  async duplicatePoster(poster: SavedQrPoster): Promise<SavedQrPoster> {
    const newId = `poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return this.savePosterToGallery({
      ...poster,
      id: newId,
      posterTitle: `${poster.posterTitle} (Copy)`,
      totalScans: 0,
      lastScannedAt: '',
      createdAt: new Date().toISOString()
    });
  },

  /**
   * Delete a saved poster from the gallery
   */
  async deletePoster(posterId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, POSTERS_COLLECTION_NAME, posterId));
    } catch (e) {
      console.error('Error deleting saved QR poster:', e);
      throw e;
    }
  },

  /**
   * Fetch all saved posters for a specific truck
   */
  async getPostersByTruck(truckId: string): Promise<SavedQrPoster[]> {
    try {
      const snap = await getDocs(collection(db, POSTERS_COLLECTION_NAME));
      const all = snap.docs.map((d) => {
        const raw = { id: d.id, ...d.data() } as SavedQrPoster;
        return {
          ...raw,
          destinationUrl: raw.destinationUrl ? rewriteEphemeralQrUrl(raw.destinationUrl) : raw.destinationUrl,
          scanUrl: raw.scanUrl ? rewriteEphemeralQrUrl(raw.scanUrl) : raw.scanUrl
        };
      });
      return all
        .filter((p) => p.truckId === truckId)
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    } catch (e) {
      console.warn('Could not fetch posters for truck:', e);
      return [];
    }
  },

  /**
   * Subscribe to real-time updates for saved QR posters
   */
  subscribeToPosters(
    truckIds: string[] | undefined,
    onUpdate: (posters: SavedQrPoster[]) => void
  ): () => void {
    try {
      const allowedSet = truckIds && truckIds.length > 0 ? new Set(truckIds) : null;
      return onSnapshot(
        collection(db, POSTERS_COLLECTION_NAME),
        (snap) => {
          let posters = snap.docs.map((d) => {
            const raw = { id: d.id, ...d.data() } as SavedQrPoster;
            return {
              ...raw,
              destinationUrl: raw.destinationUrl ? rewriteEphemeralQrUrl(raw.destinationUrl) : raw.destinationUrl,
              scanUrl: raw.scanUrl ? rewriteEphemeralQrUrl(raw.scanUrl) : raw.scanUrl
            };
          });
          if (allowedSet) {
            posters = posters.filter((p) => allowedSet.has(p.truckId));
          }
          posters.sort(
            (a, b) =>
              new Date(b.updatedAt || b.createdAt || 0).getTime() -
              new Date(a.updatedAt || a.createdAt || 0).getTime()
          );
          onUpdate(posters);
        },
        (err) => {
          console.warn('Error listening to QR posters:', err);
        }
      );
    } catch (e) {
      console.warn('Could not subscribe to QR posters:', e);
      return () => {};
    }
  },

  /**
   * Alias for generateDataUrl with logo options
   */
  generateQrWithLogo(
    url: string,
    options?: {
      fgColor?: string;
      bgColor?: string;
      width?: number;
      margin?: number;
      logoUrl?: string;
      centerLogoUrl?: string;
      showCenterLogo?: boolean;
      logoShape?: 'circle' | 'squircle' | 'square';
    }
  ): Promise<string> {
    return this.generateDataUrl(url, options);
  }
};
