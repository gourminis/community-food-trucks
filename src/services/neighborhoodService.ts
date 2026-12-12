import { collection, doc, getDocs, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Location, Schedule, Truck } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

export interface NeighborhoodItem {
  id: string;
  name: string;
  city: string;
  state?: string;
  zone?: string;
  isCustom?: boolean;
  createdBy?: string;
  createdAt?: string;
  locationCount?: number;
  activeTruckCount?: number;
  description?: string;
}

export const DEFAULT_DATABASE_NEIGHBORHOODS: NeighborhoodItem[] = [
  {
    id: 'downtown-bellevue',
    name: 'Downtown Bellevue',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Downtown Bellevue',
    description: 'High-density tech towers, Downtown Park, Bellevue Collection, and transit center lunch rushes.'
  },
  {
    id: 'bellevue-square-old-town',
    name: 'Bellevue Square & Old Town',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Old Bellevue / Marina',
    description: 'Charming Main Street boutiques, Meydenbauer Bay waterfront park, and artisan dining strolls.'
  },
  {
    id: 'spring-district',
    name: 'Spring District',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Spring District',
    description: 'Innovation transit corridor, Meta campus, Global Innovation Exchange, and modern urban plazas.'
  },
  {
    id: 'belred-arts-district',
    name: 'BelRed Arts District',
    city: 'Bellevue',
    state: 'WA',
    zone: 'BelRed Arts District',
    description: 'Creative arts hubs, local craft breweries, design studios, and industrial tech corridors.'
  },
  {
    id: 'crossroads',
    name: 'Crossroads',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Crossroads',
    description: 'Multicultural community hub, Crossroads Park & Community Center, international culinary crossroads.'
  },
  {
    id: 'factoria',
    name: 'Factoria',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Factoria',
    description: 'T-Mobile headquarters campus, Factoria Mall perimeter, and busy I-90 commercial corridor.'
  },
  {
    id: 'overlake-tech-campus',
    name: 'Overlake & Tech Campus',
    city: 'Bellevue / Redmond',
    state: 'WA',
    zone: 'Overlake & Tech Campus',
    description: 'Microsoft world headquarters perimeter, medical centers, and commuter transit hubs.'
  },
  {
    id: 'west-bellevue',
    name: 'West Bellevue',
    city: 'Bellevue',
    state: 'WA',
    zone: 'West Bellevue',
    description: 'Lake Washington scenic shoreline, Medina perimeter, and residential enclaves.'
  },
  {
    id: 'somerset-eastgate',
    name: 'Somerset & Eastgate',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Somerset & Eastgate',
    description: 'Bellevue College campus, I-90 corporate office parks, and Eastgate Park & Ride.'
  },
  {
    id: 'wilburton',
    name: 'Wilburton',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Wilburton',
    description: 'Bellevue Botanical Garden, Kelsey Creek Farm, and light rail connection district.'
  },
  {
    id: 'newport-lake-hills',
    name: 'Newport & Lake Hills',
    city: 'Bellevue',
    state: 'WA',
    zone: 'Newport & Lake Hills',
    description: 'Lake Hills greenbelt, neighborhood libraries, community sports parks, and South Bellevue.'
  },
  {
    id: 'greater-puget-sound',
    name: 'Greater Puget Sound',
    city: 'King County',
    state: 'WA',
    zone: 'Greater Puget Sound',
    description: 'Extended Eastside and Seattle metro service zones, pop-up events, and private catering.'
  }
];

const LOCAL_STORAGE_CUSTOM_NEIGHBORHOODS_KEY = 'bft_custom_neighborhoods_v1';

export const neighborhoodService = {
  /**
   * Fetches all database areas, extracting zones from live locations and merging with custom community neighborhoods.
   */
  async getAllNeighborhoods(locations: Location[] = []): Promise<NeighborhoodItem[]> {
    const neighborhoodMap = new Map<string, NeighborhoodItem>();

    // 1. Seed with default database catalog
    DEFAULT_DATABASE_NEIGHBORHOODS.forEach((nh) => {
      neighborhoodMap.set(nh.name.toLowerCase().trim(), { ...nh });
    });

    // 2. Extract dynamic zones and cities from live locations collection
    locations.forEach((loc) => {
      if (loc.zone && loc.zone.trim()) {
        const zoneName = loc.zone.trim();
        const key = zoneName.toLowerCase();
        if (neighborhoodMap.has(key)) {
          const existing = neighborhoodMap.get(key)!;
          existing.locationCount = (existing.locationCount || 0) + 1;
        } else {
          neighborhoodMap.set(key, {
            id: `zone-${zoneName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: zoneName,
            city: loc.city || 'Bellevue',
            state: loc.state || 'WA',
            zone: zoneName,
            locationCount: 1,
            description: `Active food truck zone with host properties in ${loc.city || 'Bellevue'}.`
          });
        }
      }
    });

    // 3. Load custom neighborhoods from local cache first
    let cachedCustoms: NeighborhoodItem[] = [];
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_CUSTOM_NEIGHBORHOODS_KEY);
        if (raw) {
          cachedCustoms = JSON.parse(raw);
          if (Array.isArray(cachedCustoms)) {
            cachedCustoms.forEach((c) => {
              if (c && c.name) {
                const key = c.name.toLowerCase().trim();
                neighborhoodMap.set(key, { ...c, isCustom: true });
              }
            });
          }
        }
      } catch (e) {
        console.warn('Error reading cached custom neighborhoods:', e);
      }
    }

    // 4. Fetch custom neighborhoods from Firestore if online
    if (!isQuotaExhausted()) {
      try {
        const nhCol = collection(db, 'neighborhoods');
        const snap = await getDocs(nhCol);
        if (!snap.empty) {
          const cloudCustoms: NeighborhoodItem[] = [];
          snap.docs.forEach((d) => {
            const data = d.data();
            if (data && data.name) {
              const item: NeighborhoodItem = {
                id: d.id,
                name: data.name,
                city: data.city || 'Bellevue',
                state: data.state || 'WA',
                zone: data.zone || data.name,
                isCustom: true,
                createdBy: data.createdBy,
                createdAt: data.createdAt ? (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()) : undefined,
                description: data.description || 'Custom dining neighborhood added by foodie community.'
              };
              cloudCustoms.push(item);
              neighborhoodMap.set(item.name.toLowerCase().trim(), item);
            }
          });

          // Sync back to local storage
          if (typeof localStorage !== 'undefined' && cloudCustoms.length > 0) {
            try {
              localStorage.setItem(LOCAL_STORAGE_CUSTOM_NEIGHBORHOODS_KEY, JSON.stringify(cloudCustoms));
            } catch (e) {}
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Could not load cloud neighborhoods, using local/default catalog:', err);
        }
      }
    }

    // Convert map to sorted array
    return Array.from(neighborhoodMap.values()).sort((a, b) => {
      // Prioritize Bellevue defaults, then custom items alphabetically
      if (a.name === 'Downtown Bellevue') return -1;
      if (b.name === 'Downtown Bellevue') return 1;
      return a.name.localeCompare(b.name);
    });
  },

  /**
   * Adds a new custom neighborhood to Firestore and local storage.
   */
  async addCustomNeighborhood(
    name: string,
    city: string = 'Bellevue',
    createdByUid?: string
  ): Promise<NeighborhoodItem> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Neighborhood name cannot be empty.');
    }

    const cleanId = `custom-nh-${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const newItem: NeighborhoodItem = {
      id: cleanId,
      name: trimmedName,
      city: city.trim() || 'Bellevue',
      state: 'WA',
      zone: trimmedName,
      isCustom: true,
      createdBy: createdByUid,
      createdAt: new Date().toISOString(),
      description: `Custom dining neighborhood added by community foodie.`
    };

    // 1. Save to local storage immediately
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_CUSTOM_NEIGHBORHOODS_KEY);
        const existingList: NeighborhoodItem[] = raw ? JSON.parse(raw) : [];
        // Avoid duplicate by name
        const filtered = existingList.filter(
          (item) => item.name.toLowerCase().trim() !== trimmedName.toLowerCase()
        );
        filtered.push(newItem);
        localStorage.setItem(LOCAL_STORAGE_CUSTOM_NEIGHBORHOODS_KEY, JSON.stringify(filtered));
      } catch (e) {
        console.warn('Error saving custom neighborhood to localStorage:', e);
      }
    }

    // 2. Persist to Firestore if available
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, 'neighborhoods', cleanId);
        await setDoc(docRef, {
          name: newItem.name,
          city: newItem.city,
          state: newItem.state,
          zone: newItem.zone,
          isCustom: true,
          createdBy: createdByUid || null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Failed to persist custom neighborhood to Firestore (stored locally):', err);
        }
      }
    }

    return newItem;
  },

  /**
   * Calculates neighborhood live activity, matching locations, scheduled food trucks, and cuisine affinity.
   */
  calculateNeighborhoodInsights(
    neighborhoodName: string,
    locations: Location[],
    schedules: Schedule[],
    trucks: Truck[],
    userCuisines: string[] = []
  ) {
    const normalizedTarget = neighborhoodName.toLowerCase().trim();

    // 1. Find matching locations
    const matchingLocations = locations.filter((loc) => {
      if (!loc || loc.isArchived) return false;
      const zone = (loc.zone || '').toLowerCase().trim();
      const name = (loc.name || '').toLowerCase().trim();
      const address = (loc.address || '').toLowerCase().trim();
      const city = (loc.city || '').toLowerCase().trim();

      return (
        zone === normalizedTarget ||
        zone.includes(normalizedTarget) ||
        normalizedTarget.includes(zone) ||
        name.includes(normalizedTarget) ||
        address.includes(normalizedTarget) ||
        (normalizedTarget === 'greater puget sound' && (city === 'seattle' || city === 'redmond' || city === 'kirkland' || city === 'renton'))
      );
    });

    const matchingLocationIds = new Set(matchingLocations.map((l) => l.id));

    // 2. Find today's date in YYYY-MM-DD
    const todayStr = new Date().toISOString().split('T')[0];

    // 3. Find schedules at matching locations
    const todaySchedules = schedules.filter(
      (s) => matchingLocationIds.has(s.locationId) && s.date === todayStr
    );

    const upcomingSchedules = schedules.filter((s) => {
      if (!matchingLocationIds.has(s.locationId)) return false;
      return s.date >= todayStr;
    });

    // 4. Map scheduled trucks
    const todayTruckIds = new Set(todaySchedules.map((s) => s.truckId));
    const activeTodayTrucks = trucks.filter((t) => todayTruckIds.has(t.id));

    const upcomingTruckIds = new Set(upcomingSchedules.map((s) => s.truckId));
    const regularNeighborhoodTrucks = trucks.filter((t) => upcomingTruckIds.has(t.id));

    // 5. Compute cuisine compatibility
    const availableCuisines = new Set<string>();
    activeTodayTrucks.forEach((t) => {
      if (t.cuisine) availableCuisines.add(t.cuisine);
      if (Array.isArray(t.tags)) t.tags.forEach((tag) => availableCuisines.add(tag));
    });

    let cuisineMatchCount = 0;
    if (userCuisines.length > 0 && availableCuisines.size > 0) {
      userCuisines.forEach((c) => {
        const cLower = c.toLowerCase();
        for (const avail of availableCuisines) {
          if (avail.toLowerCase().includes(cLower) || cLower.includes(avail.toLowerCase())) {
            cuisineMatchCount++;
            break;
          }
        }
      });
    }

    const matchPercent = userCuisines.length > 0 
      ? Math.min(100, Math.round((cuisineMatchCount / userCuisines.length) * 100))
      : 85;

    return {
      neighborhoodName,
      matchingLocations,
      totalHubs: matchingLocations.length,
      todaySchedules,
      todayTrucksCount: activeTodayTrucks.length,
      activeTodayTrucks,
      upcomingSchedulesCount: upcomingSchedules.length,
      regularNeighborhoodTrucks,
      availableCuisines: Array.from(availableCuisines),
      matchPercent,
      hasActiveFoodTrucksToday: activeTodayTrucks.length > 0
    };
  }
};
