import { Location, Truck, Schedule } from '../types';

let isQuotaExhaustedState = false;

/**
 * Checks if an error is due to Firestore daily free quota exhaustion
 */
export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as any)?.code;
  const lowerMsg = msg.toLowerCase();
  return (
    code === 'resource-exhausted' ||
    lowerMsg.includes('quota limit exceeded') ||
    lowerMsg.includes('free daily read units') ||
    lowerMsg.includes('free daily write units') ||
    lowerMsg.includes('quota exceeded') ||
    lowerMsg.includes('resource-exhausted')
  );
}

/**
 * Check if quota is currently exhausted
 */
export function isQuotaExhausted(): boolean {
  return isQuotaExhaustedState;
}

/**
 * Manually reset quota exhaustion state to re-enable live Firestore connection
 */
export function clearQuotaExhaustionLock(): void {
  isQuotaExhaustedState = false;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem('ft_quota_exhausted');
    } catch {
      // Ignore
    }
  }
}

/**
 * Mark quota as exhausted for the current session to prevent redundant failing cloud calls
 */
export function markQuotaExhausted(): void {
  if (!isQuotaExhaustedState) {
    console.warn('[Firestore:QuotaNotice] Cloud Firestore free tier daily quota reached. Switched to resilient local cache and verified fallback catalog.');
  }
  isQuotaExhaustedState = true;
}

// -------------------------------------------------------------
// VERIFIED FALLBACK DATA FOR ZERO-DOWNTIME RESILIENCE
// -------------------------------------------------------------

export const FALLBACK_LOCATIONS: Location[] = [
  {
    id: 'loc-bellevue-park',
    name: 'Bellevue Downtown Park',
    address: '10201 NE 4th St, Bellevue, WA 98004',
    zone: 'Downtown Bellevue',
    maxTruckCapacity: 6,
    latitude: 47.6133,
    longitude: -122.2045,
    contactName: 'Marcus Vance (Parks Manager)',
    contactPhone: '(425) 555-0142',
    has50AmpPower: true,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    parkingInstructions: 'Designated parking perimeter on 100th Ave NE entrance. Keycard not required during daytime hours. Level concrete pad with wheel chocks recommended.',
    parkingLocationConfigs: [
      { spotNumber: 1, name: 'Spot #1 (100th Ave Entrance)', latitude: 47.61332, longitude: -122.20455, spotLengthFeet: 35, spotWidthFeet: 12, parkingInstructions: 'Primary spot next to 100th Ave NE entrance pad' },
      { spotNumber: 2, name: 'Spot #2 (North Promenade)', latitude: 47.61325, longitude: -122.20445, spotLengthFeet: 35, spotWidthFeet: 12 }
    ],
    operatingHours: '10:30 AM - 2:30 PM & 5:00 PM - 8:30 PM',
    complianceNotes: 'Power pedestals available at Lot B. Waste bins must be stationed. King County Health permit mandatory.',
    status: 'active',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98004',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'loc-meydenbauer-bay',
    name: 'Meydenbauer Bay Park',
    address: '419 98th Ave NE, Bellevue, WA 98004',
    zone: 'Old Bellevue / Marina',
    maxTruckCapacity: 3,
    latitude: 47.6105,
    longitude: -122.2092,
    contactName: 'Elena Rostova (Bay Operations)',
    contactPhone: '(425) 555-0189',
    has50AmpPower: false,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    parkingInstructions: 'Enter via Lake Washington Blvd NE access lane. Park strictly in assigned slots 1-3 near the lower terrace.',
    parkingLocationConfigs: [
      { spotNumber: 1, name: 'Spot #1 (Lower Terrace Bay View)', latitude: 47.61052, longitude: -122.20925, spotLengthFeet: 32, spotWidthFeet: 12, parkingInstructions: 'Lower terrace pad near marina boardwalk' },
      { spotNumber: 2, name: 'Spot #2 (Terrace Pavilion)', latitude: 47.61048, longitude: -122.20915, spotLengthFeet: 32, spotWidthFeet: 12 }
    ],
    operatingHours: '11:00 AM - 7:00 PM',
    complianceNotes: 'Waterfront setback 50ft minimum. Quiet generator policy (<60 dBA) strictly enforced.',
    status: 'active',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98004',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'loc-spring-district',
    name: 'The Spring District Plaza',
    address: '12167 NE 14th Terr, Bellevue, WA 98005',
    zone: 'Spring District Innovation Hub',
    maxTruckCapacity: 5,
    latitude: 47.6231,
    longitude: -122.1764,
    contactName: 'Derek Zhao (District Logistics)',
    contactPhone: '(425) 555-0277',
    has50AmpPower: true,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: true,
    parkingInstructions: 'Check in with security booth at Gate 2. 50A hookup boxes are located on the north pillars.',
    parkingLocationConfigs: [
      { spotNumber: 1, name: 'Spot #1 (Gate 2 Meta Pillar)', latitude: 47.62315, longitude: -122.17648, spotLengthFeet: 40, spotWidthFeet: 14, parkingInstructions: '50A box mounted directly adjacent on North Pillar #1' },
      { spotNumber: 2, name: 'Spot #2 (Plaza Courtyard)', latitude: 47.62308, longitude: -122.17635, spotLengthFeet: 40, spotWidthFeet: 14 }
    ],
    operatingHours: '11:00 AM - 2:00 PM',
    complianceNotes: 'Adjacent to Meta Campus & Light Rail Station. High lunchtime volume.',
    status: 'active',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98005',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'loc-crossroads-plaza',
    name: 'Crossroads Park Plaza',
    address: '15600 NE 8th St, Bellevue, WA 98008',
    zone: 'Crossroads & Eastgate',
    maxTruckCapacity: 4,
    latitude: 47.6186,
    longitude: -122.1325,
    contactName: 'Carlos Ramirez (Community Liaison)',
    contactPhone: '(425) 555-0455',
    has50AmpPower: false,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    parkingInstructions: 'East plaza loop by community center. Keep clear of the transit shelter turnaround radius.',
    parkingLocationConfigs: [
      { spotNumber: 1, name: 'Spot #1 (East Plaza Loop)', latitude: 47.61864, longitude: -122.13258, spotLengthFeet: 35, spotWidthFeet: 12, parkingInstructions: 'Facing Community Center glass atrium' },
      { spotNumber: 2, name: 'Spot #2 (Transit Apron)', latitude: 47.61858, longitude: -122.13245, spotLengthFeet: 35, spotWidthFeet: 12 }
    ],
    operatingHours: '11:30 AM - 8:00 PM',
    complianceNotes: 'Family friendly zone, all grease disposal strictly offsite.',
    status: 'active',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98008',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'loc-factoria-hub',
    name: 'Factoria Logistics Hub',
    address: '4055 Factoria Blvd SE, Bellevue, WA 98006',
    zone: 'Factoria & I-90 Corridor',
    maxTruckCapacity: 4,
    latitude: 47.5739,
    longitude: -122.1691,
    contactName: 'Amanda Lewis (Retail Management)',
    contactPhone: '(425) 555-0612',
    has50AmpPower: true,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: true,
    parkingInstructions: 'South parking apron adjacent to Factoria Square Mall. Commercial vendor permit required.',
    parkingLocationConfigs: [
      { spotNumber: 1, name: 'Spot #1 (South Apron Prime)', latitude: 47.57394, longitude: -122.16916, spotLengthFeet: 38, spotWidthFeet: 14, parkingInstructions: 'Adjacent to south entrance canopy with 50A hookup' },
      { spotNumber: 2, name: 'Spot #2 (Mall Walkway)', latitude: 47.57388, longitude: -122.16902, spotLengthFeet: 38, spotWidthFeet: 14 }
    ],
    operatingHours: '11:00 AM - 3:00 PM & 4:30 PM - 8:30 PM',
    complianceNotes: 'Food waste compost bins provided on site. Fire clearance mandatory.',
    status: 'active',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98006',
    createdAt: null as any,
    updatedAt: null as any
  }
];

export const FALLBACK_TRUCKS: Truck[] = [
  {
    id: 'truck-el-camion',
    name: 'El Camión Street Tacos',
    cuisine: 'Authentic Mexican & Street Tacos',
    description: 'Fresh, fire-grilled authentic Mexican tacos with handmade corn tortillas, carnitas, carne asada, and artisan salsas.',
    truckPhoto: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
    profileImage: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
    ownerId: 'owner-el-camion',
    phone: '(206) 555-8226',
    email: 'tacos@elcamion.example.com',
    website: 'https://elcamion.example.com',
    instagram: '@elcamionseattle',
    rating: 4.9,
    reviewCount: 142,
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'truck-seattle-smoke',
    name: 'Seattle Smoke BBQ',
    cuisine: 'Pacific Northwest Pit BBQ',
    description: 'Slow-smoked Northwest brisket, tender pulled pork, ribs, and jalapeño cheddar cornbread smoked with local applewood.',
    truckPhoto: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
    profileImage: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
    ownerId: 'owner-seattle-smoke',
    phone: '(206) 555-7665',
    email: 'bbq@seattlesmoke.example.com',
    website: 'https://seattlesmoke.example.com',
    instagram: '@seattlesmokebbq',
    rating: 4.8,
    reviewCount: 98,
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'truck-waffle-love',
    name: 'Waffle Love PNW',
    cuisine: 'Gourmet Belgian Waffles & Sweet Treats',
    description: 'Authentic Liege pearl-sugar waffles topped with fresh Northwest berries, Belgian speculoos cream, and cinnamon butter.',
    truckPhoto: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=800&q=80',
    profileImage: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=800&q=80',
    ownerId: 'owner-waffle-love',
    phone: '(425) 555-9233',
    email: 'info@wafflelovepnw.example.com',
    website: 'https://wafflelovepnw.example.com',
    instagram: '@wafflelovepnw',
    rating: 4.9,
    reviewCount: 115,
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'truck-rolling-stone',
    name: 'Rolling Stone Wood Fired Pizza',
    cuisine: 'Artisan Neapolitan Pizza',
    description: 'Custom mobile wood-burning oven turning out blistering Neapolitan sourdough pies with fresh mozzarella and local organic basil.',
    truckPhoto: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
    profileImage: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
    ownerId: 'owner-rolling-stone',
    phone: '(206) 555-4321',
    email: 'chef@rollingstonepizza.example.com',
    website: 'https://rollingstonepizza.example.com',
    instagram: '@rollingstonepizza',
    rating: 4.7,
    reviewCount: 84,
    createdAt: null as any,
    updatedAt: null as any
  }
];

export const FALLBACK_SCHEDULES: Schedule[] = [
  {
    id: 'sched-1',
    truckId: 'truck-el-camion',
    locationId: 'loc-bellevue-park',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:30',
    ownerId: 'owner-el-camion',
    spotNumber: 1,
    status: 'confirmed',
    notes: 'Lunch service at Downtown Park entrance',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'sched-2',
    truckId: 'truck-seattle-smoke',
    locationId: 'loc-spring-district',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:30',
    endTime: '15:00',
    ownerId: 'owner-seattle-smoke',
    spotNumber: 1,
    status: 'confirmed',
    notes: 'Lunch shift near Meta Campus Gate 2',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'sched-3',
    truckId: 'truck-waffle-love',
    locationId: 'loc-meydenbauer-bay',
    date: new Date().toISOString().split('T')[0],
    startTime: '12:00',
    endTime: '17:00',
    ownerId: 'owner-waffle-love',
    spotNumber: 2,
    status: 'confirmed',
    notes: 'Afternoon treats by the bay lower terrace',
    createdAt: null as any,
    updatedAt: null as any
  },
  {
    id: 'sched-4',
    truckId: 'truck-rolling-stone',
    locationId: 'loc-crossroads-plaza',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    startTime: '11:30',
    endTime: '14:30',
    ownerId: 'owner-rolling-stone',
    spotNumber: 1,
    status: 'confirmed',
    notes: 'Tomorrow lunch service at Crossroads community loop',
    createdAt: null as any,
    updatedAt: null as any
  }
];

// -------------------------------------------------------------
// CACHING UTILITIES
// -------------------------------------------------------------

export function getCachedCollection<T>(key: string, defaultFallback: T[]): T[] {
  try {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`ft_cache_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch (e) {
    // Ignore cache parse error
  }
  return defaultFallback;
}

export function setCachedCollection<T>(key: string, items: T[]): void {
  try {
    if (typeof window !== 'undefined' && Array.isArray(items) && items.length > 0) {
      localStorage.setItem(`ft_cache_${key}`, JSON.stringify(items));
    }
  } catch (e) {
    // Ignore localStorage quota error
  }
}
