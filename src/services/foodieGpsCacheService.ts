import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { UserProfile } from '../types';

export interface SavedFoodieGpsLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'gps_search' | 'address_search' | 'foodie_profile' | 'qr_device_gps';
  updatedAt: string;
}

const STORAGE_KEY_FOODIE_GPS = 'bellevue_foodie_gps_cache';
const STORAGE_KEY_SMART_COORDS = 'bellevue_smart_user_coords';
const STORAGE_KEY_SMART_ADDRESS = 'bellevue_smart_base_address';

// Verified GPS coordinates for Bellevue / Puget Sound neighborhoods & cities
export const NEIGHBORHOOD_GPS_COORDS: Record<string, { lat: number; lng: number; label: string }> = {
  'downtown bellevue': { lat: 47.6101, lng: -122.2015, label: 'Downtown Bellevue' },
  'bellevue square & old town': { lat: 47.6155, lng: -122.2039, label: 'Bellevue Square & Old Town' },
  'spring district': { lat: 47.622, lng: -122.167, label: 'Spring District, Bellevue' },
  'belred arts district': { lat: 47.6275, lng: -122.154, label: 'BelRed Arts District, Bellevue' },
  'crossroads': { lat: 47.6214, lng: -122.1319, label: 'Crossroads, Bellevue' },
  'factoria': { lat: 47.5759, lng: -122.1695, label: 'Factoria, Bellevue' },
  'overlake & tech campus': { lat: 47.6426, lng: -122.1369, label: 'Overlake & Tech Campus' },
  'west bellevue': { lat: 47.6038, lng: -122.2145, label: 'West Bellevue' },
  'somerset & eastgate': { lat: 47.5685, lng: -122.1489, label: 'Somerset & Eastgate, Bellevue' },
  'wilburton': { lat: 47.6069, lng: -122.1785, label: 'Wilburton, Bellevue' },
  'newport & lake hills': { lat: 47.5992, lng: -122.138, label: 'Newport & Lake Hills, Bellevue' },
  'greater puget sound': { lat: 47.6062, lng: -122.3321, label: 'Greater Puget Sound (Seattle Metro)' },
  'bellevue': { lat: 47.6101, lng: -122.2015, label: 'Bellevue, WA' },
  'seattle': { lat: 47.6062, lng: -122.3321, label: 'Seattle, WA' },
  'redmond': { lat: 47.674, lng: -122.1215, label: 'Redmond, WA' },
  'kirkland': { lat: 47.6769, lng: -122.206, label: 'Kirkland, WA' },
  'renton': { lat: 47.4829, lng: -122.2171, label: 'Renton, WA' },
  'bothell': { lat: 47.7601, lng: -122.2054, label: 'Bothell, WA' },
  'tacoma': { lat: 47.2529, lng: -122.4443, label: 'Tacoma, WA' },
  'issaquah': { lat: 47.5301, lng: -122.0326, label: 'Issaquah, WA' },
  'woodinville': { lat: 47.7543, lng: -122.1635, label: 'Woodinville, WA' },
  'mercer island': { lat: 47.5707, lng: -122.2221, label: 'Mercer Island, WA' },
  'sammamish': { lat: 47.6163, lng: -122.0356, label: 'Sammamish, WA' },
  'lynnwood': { lat: 47.8209, lng: -122.3151, label: 'Lynnwood, WA' },
  'everett': { lat: 47.979, lng: -122.2021, label: 'Everett, WA' }
};

export const foodieGpsCacheService = {
  /**
   * Resolve a neighborhood or city name into verified GPS coordinates
   */
  resolveNeighborhoodCoords(neighborhoodName?: string): { lat: number; lng: number; label: string } | null {
    if (!neighborhoodName || !neighborhoodName.trim()) return null;
    const key = neighborhoodName.trim().toLowerCase();
    if (NEIGHBORHOOD_GPS_COORDS[key]) {
      return NEIGHBORHOOD_GPS_COORDS[key];
    }
    for (const [k, coords] of Object.entries(NEIGHBORHOOD_GPS_COORDS)) {
      if (key.includes(k) || k.includes(key)) {
        return {
          lat: coords.lat,
          lng: coords.lng,
          label: neighborhoodName.trim()
        };
      }
    }
    return null;
  },

  /**
   * Persist user's GPS search / address lookup / foodie neighborhood coordinates
   * to localStorage and (when signed in) to their Firestore user profile
   */
  async saveUserGpsSearchLocation(params: {
    lat: number;
    lng: number;
    label?: string;
    source?: SavedFoodieGpsLocation['source'];
    uid?: string;
  }): Promise<SavedFoodieGpsLocation | null> {
    if (
      typeof params.lat !== 'number' ||
      typeof params.lng !== 'number' ||
      Number.isNaN(params.lat) ||
      Number.isNaN(params.lng)
    ) {
      return null;
    }

    const record: SavedFoodieGpsLocation = {
      lat: params.lat,
      lng: params.lng,
      label: params.label || `Saved GPS Search (${params.lat.toFixed(4)}, ${params.lng.toFixed(4)})`,
      source: params.source || 'gps_search',
      updatedAt: new Date().toISOString()
    };

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_FOODIE_GPS, JSON.stringify(record));
        localStorage.setItem(
          STORAGE_KEY_SMART_COORDS,
          JSON.stringify({ lat: record.lat, lng: record.lng, label: record.label })
        );
        if (record.label) {
          localStorage.setItem(STORAGE_KEY_SMART_ADDRESS, record.label);
        }
      }
    } catch {
      // ignore storage quota errors
    }

    const activeUid = params.uid || auth.currentUser?.uid;
    if (activeUid) {
      try {
        await setDoc(
          doc(db, 'users', activeUid),
          {
            foodiePreferences: {
              lastGpsLocation: record
            }
          },
          { merge: true }
        );
      } catch {
        // non-blocking profile sync
      }
    }

    return record;
  },

  /**
   * Retrieve the best saved GPS location from:
   * 1. Recent Locations Page / Smart City GPS Search cache in localStorage
   * 2. Logged-in Foodie user's saved lastGpsLocation in Firestore userProfile
   * 3. Logged-in Foodie user's saved neighborhood preference in Firestore userProfile
   */
  getSavedFoodieOrSearchGps(userProfile?: UserProfile | null): SavedFoodieGpsLocation | null {
    // 1. Check dedicated Foodie / Locations GPS Search cache in localStorage
    try {
      if (typeof localStorage !== 'undefined') {
        const rawFoodieCache = localStorage.getItem(STORAGE_KEY_FOODIE_GPS);
        if (rawFoodieCache) {
          const parsed = JSON.parse(rawFoodieCache);
          if (
            parsed &&
            typeof parsed.lat === 'number' &&
            typeof parsed.lng === 'number' &&
            !Number.isNaN(parsed.lat) &&
            !Number.isNaN(parsed.lng)
          ) {
            return {
              lat: parsed.lat,
              lng: parsed.lng,
              label: parsed.label || 'Saved GPS Truck Search',
              source: parsed.source || 'gps_search',
              updatedAt: parsed.updatedAt || new Date().toISOString()
            };
          }
        }

        // Also check SmartCityFilterBar's bellevue_smart_user_coords
        const rawSmartCoords = localStorage.getItem(STORAGE_KEY_SMART_COORDS);
        if (rawSmartCoords) {
          const parsed = JSON.parse(rawSmartCoords);
          if (
            parsed &&
            typeof parsed.lat === 'number' &&
            typeof parsed.lng === 'number' &&
            !Number.isNaN(parsed.lat) &&
            !Number.isNaN(parsed.lng)
          ) {
            const addrLabel = localStorage.getItem(STORAGE_KEY_SMART_ADDRESS) || parsed.label || 'Saved Locations GPS Search';
            return {
              lat: parsed.lat,
              lng: parsed.lng,
              label: addrLabel,
              source: 'gps_search',
              updatedAt: new Date().toISOString()
            };
          }
        }
      }
    } catch {
      // ignore parse errors
    }

    // 2. Check logged-in Foodie user's Firestore profile lastGpsLocation
    const profileLastGps = userProfile?.foodiePreferences?.lastGpsLocation;
    if (
      profileLastGps &&
      typeof profileLastGps.lat === 'number' &&
      typeof profileLastGps.lng === 'number' &&
      !Number.isNaN(profileLastGps.lat) &&
      !Number.isNaN(profileLastGps.lng)
    ) {
      return {
        lat: profileLastGps.lat,
        lng: profileLastGps.lng,
        label: profileLastGps.label || `Foodie Saved GPS (${userProfile?.name || 'Foodie'})`,
        source: profileLastGps.source || 'foodie_profile',
        updatedAt: profileLastGps.updatedAt || new Date().toISOString()
      };
    }

    // 3. Check logged-in Foodie user's saved neighborhood preference
    const neighborhood = userProfile?.foodiePreferences?.neighborhood;
    if (neighborhood) {
      const resolved = this.resolveNeighborhoodCoords(neighborhood);
      if (resolved) {
        return {
          lat: resolved.lat,
          lng: resolved.lng,
          label: `Foodie Profile Hub: ${resolved.label}`,
          source: 'foodie_profile',
          updatedAt: new Date().toISOString()
        };
      }
    }

    return null;
  }
};
