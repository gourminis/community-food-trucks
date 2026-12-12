import { UnsplashPhotoResult } from '../server/routes/unsplash';

export interface UnsplashSearchResponse {
  configured: boolean;
  source: 'env' | 'database' | 'none';
  total: number;
  total_pages: number;
  page: number;
  results: UnsplashPhotoResult[];
  isCatalogFallback?: boolean;
  message?: string;
}

export interface UnsplashSettingsResponse {
  configured: boolean;
  source: 'env' | 'database' | 'none';
  maskedKey: string | null;
}

class UnsplashService {
  private cache = new Map<string, UnsplashSearchResponse>();

  /**
   * Search photos via server proxy
   */
  async searchPhotos(params: {
    query: string;
    page?: number;
    perPage?: number;
    orientation?: 'landscape' | 'portrait' | 'squarish';
  }): Promise<UnsplashSearchResponse> {
    const q = (params.query || 'food truck').trim();
    const page = params.page || 1;
    const perPage = params.perPage || 16;
    const orientation = params.orientation || 'landscape';

    const cacheKey = `${q.toLowerCase()}_${page}_${perPage}_${orientation}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    const searchUrl = new URL('/api/unsplash/search', window.location.origin);
    searchUrl.searchParams.set('query', q);
    searchUrl.searchParams.set('page', String(page));
    searchUrl.searchParams.set('per_page', String(perPage));
    searchUrl.searchParams.set('orientation', orientation);

    const res = await fetch(searchUrl.toString());
    if (!res.ok) {
      throw new Error(`Failed to search Unsplash photos (HTTP ${res.status})`);
    }

    const data: UnsplashSearchResponse = await res.json();
    this.cache.set(cacheKey, data);
    return data;
  }

  /**
   * Track photo download for Unsplash API attribution and download telemetry compliance
   */
  async trackDownload(downloadLocation: string): Promise<void> {
    if (!downloadLocation) return;
    try {
      await fetch('/api/unsplash/track-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ downloadLocation })
      });
    } catch (err) {
      console.warn('[UnsplashService] Track download failed:', err);
    }
  }

  /**
   * Check if an Unsplash Access Key is configured
   */
  async getSettings(): Promise<UnsplashSettingsResponse> {
    const res = await fetch('/api/unsplash/settings');
    if (!res.ok) {
      return { configured: false, source: 'none', maskedKey: null };
    }
    return res.json();
  }

  /**
   * Save or clear Unsplash Access Key in Firestore
   */
  async saveSettings(accessKey: string): Promise<{ success: boolean; configured: boolean; message: string }> {
    const res = await fetch('/api/unsplash/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessKey: accessKey.trim() })
    });
    if (!res.ok) {
      throw new Error('Failed to save Unsplash configuration');
    }
    // Clear cache so fresh API results are retrieved
    this.cache.clear();
    return res.json();
  }
}

export const unsplashService = new UnsplashService();
export type { UnsplashPhotoResult };
