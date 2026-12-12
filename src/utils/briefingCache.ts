/**
 * IndexedDB & localStorage Caching Utility for Food Truck Driver Briefings
 * Enables 100% offline access to operational dispatch sheets in remote locations.
 */

const DB_NAME = 'FoodTruckDispatchDB';
const DB_VERSION = 1;
const STORE_NAME = 'briefings';

export interface CachedBriefing {
  id: string;
  bookingData: any;
  locationData: any;
  cachedAt: number;
}

/**
 * Opens or initializes the FoodTruckDispatchDB IndexedDB database.
 */
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Saves a briefing sheet to both IndexedDB and localStorage (for double redundancy).
 */
export async function saveBriefingToCache(
  id: string,
  bookingData: any,
  locationData: any
): Promise<void> {
  if (!id && !bookingData?.id && !locationData?.id) return;
  const cacheKey = id || bookingData?.id || locationData?.id || 'latest';

  const record: CachedBriefing = {
    id: cacheKey,
    bookingData,
    locationData,
    cachedAt: Date.now(),
  };

  // 1. Write to localStorage
  try {
    localStorage.setItem(`ft_briefing_${cacheKey}`, JSON.stringify(record));
    localStorage.setItem('ft_latest_briefing', JSON.stringify(record));
  } catch (err) {
    console.warn('[BriefingCache] localStorage write warning:', err);
  }

  // 2. Write to IndexedDB
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    store.put({ ...record, id: 'latest' });
  } catch (err) {
    console.warn('[BriefingCache] IndexedDB write warning:', err);
  }
}

/**
 * Retrieves a cached briefing sheet from IndexedDB or localStorage fallback.
 */
export async function getBriefingFromCache(id: string): Promise<CachedBriefing | null> {
  const cacheKey = id || 'latest';

  // Try IndexedDB first
  try {
    const db = await openDB();
    const record = await new Promise<CachedBriefing | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(cacheKey);

      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });

    if (record) return record;
  } catch (err) {
    console.warn('[BriefingCache] IndexedDB read fallback to localStorage:', err);
  }

  // Fallback to localStorage
  try {
    const raw = localStorage.getItem(`ft_briefing_${cacheKey}`) || localStorage.getItem('ft_latest_briefing');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[BriefingCache] localStorage read error:', err);
  }

  return null;
}
