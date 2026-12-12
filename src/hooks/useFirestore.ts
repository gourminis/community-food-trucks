import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  collection, 
  doc, 
  query, 
  where, 
  orderBy, 
  limit,
  onSnapshot, 
  QueryConstraint,
  DocumentData,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  isQuotaExhausted, 
  getCachedCollection, 
  setCachedCollection,
  FALLBACK_LOCATIONS,
  FALLBACK_TRUCKS,
  FALLBACK_SCHEDULES
} from '../services/quotaFallbackService';
import { mapBookingDocToSchedule } from '../services/scheduleService';
import { 
  Truck, 
  Location, 
  Schedule, 
  MenuItem, 
  CateringRequest, 
  CateringBid, 
  SocialPost, 
  Review,
  OperatingZone
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Standardized Firestore error handler adhering to ABAC / Firebase skill guidelines
 */
export function handleFirestoreError(
  error: unknown, 
  operationType: OperationType, 
  path: string | null
): Error {
  if (isQuotaError(error)) {
    markQuotaExhausted();
    console.warn(`[Firestore:QuotaNotice] Path "${path}" using resilient cached/fallback data (free daily read/write quota reached on cloud project).`);
    return new Error(`Firestore quota exceeded for path: ${path}`);
  }

  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid || null,
      email: currentUser?.email || null,
      emailVerified: currentUser?.emailVerified || null,
      isAnonymous: currentUser?.isAnonymous || null,
      tenantId: currentUser?.tenantId || null,
      providerInfo: currentUser?.providerData?.map(p => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  return new Error(serialized);
}

/**
 * Detects if a Firestore error was caused by a missing compound index
 */
export function isIndexError(error: unknown): boolean {
  if (!error) return false;
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as any)?.code;
  return (
    code === 'failed-precondition' ||
    msg.includes('requires an index') ||
    msg.includes('The query requires an index') ||
    msg.includes('create an index here')
  );
}

/**
 * Normalizes timestamp representations safely to avoid runtime errors during reconciliation
 */
export function normalizeTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof (value as any)?.toDate === 'function') {
    try {
      return (value as any).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (typeof (value as any)?.seconds === 'number') {
    try {
      return new Date((value as any).seconds * 1000).toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Validates and sanitizes a raw Firestore document into a safe object with normalized timestamps
 */
function sanitizeDocData<T>(id: string, rawData: unknown): T {
  const safeData = (rawData && typeof rawData === 'object') ? (rawData as Record<string, any>) : {};
  return {
    id,
    ...safeData,
    createdAt: normalizeTimestamp(safeData.createdAt) || safeData.createdAt,
    updatedAt: normalizeTimestamp(safeData.updatedAt) || safeData.updatedAt,
  } as T;
}

/**
 * Safely parses any Firestore timestamp representation (ISO string, Date, Timestamp object, epoch ms)
 * into a standard numeric epoch millisecond value. Returns 0 if absent or unparseable.
 */
export function parseTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (value instanceof Date) return value.getTime();
  if (typeof (value as any)?.toDate === 'function') {
    try {
      return (value as any).toDate().getTime();
    } catch {
      return 0;
    }
  }
  if (typeof (value as any)?.toMillis === 'function') {
    try {
      return (value as any).toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof (value as any)?.seconds === 'number') {
    const secs = (value as any).seconds;
    const nanos = (value as any).nanoseconds || 0;
    return secs * 1000 + Math.floor(nanos / 1000000);
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export interface ReconcileOptions {
  /**
   * Explicit local timestamp representing when local state was updated or fetched (ms or ISO string)
   */
  localTimestamp?: number | string | Date | null;
  /**
   * Explicit server snapshot timestamp representing when server data was received (ms or ISO string)
   */
  serverTimestamp?: number | string | Date | null;
  /**
   * Grace tolerance in milliseconds to ignore clock drift and rapid in-flight writes (default: 50ms)
   */
  toleranceMs?: number;
  /**
   * Field names to inspect for document modification timestamps (default: ['updatedAt', 'createdAt', 'lastModified'])
   */
  timestampFields?: string[];
  /**
   * Specific document fields to compare for content drift
   */
  comparedFields?: string[];
}

export interface ReconcileResult<T = any> {
  /**
   * Boolean flag indicating whether local state is stale compared to latest server-side updates.
   * Dashboards can use this flag to trigger an immediate re-fetch.
   */
  isStale: boolean;
  /**
   * Highest normalized timestamp detected on server-side document updates (in epoch ms)
   */
  latestServerTimestamp: number;
  /**
   * Highest normalized timestamp detected on local state documents or localTimestamp (in epoch ms)
   */
  latestLocalTimestamp: number;
  /**
   * Difference between latest server timestamp and latest local timestamp (positive means server is ahead)
   */
  timeDifferenceMs: number;
  /**
   * IDs of documents whose server-side updatedAt is strictly newer than local state
   */
  staleDocIds: string[];
  /**
   * Document IDs present on server but absent in local state
   */
  missingInLocal: string[];
  /**
   * Document IDs present in local state but absent on server
   */
  missingOnServer: string[];
  /**
   * Detailed attribute discrepancies detected across documents
   */
  fieldMismatches: Array<{ id: string; field: string; localVal: any; serverVal: any }>;
  /**
   * Diagnostic summary explaining why local state is stale (or verified in sync)
   */
  reason: string;
}

/**
 * Reconciles local state items and timestamps with the latest server-side document updates.
 * Returns a ReconcileResult containing a boolean 'isStale' flag that dashboards can use
 * to determine if local state has fallen behind and trigger a fresh re-fetch.
 */
export function reconcile<T = any>(
  localData: T[] | Record<string, T> | null | undefined,
  serverData: T[] | Record<string, T> | null | undefined,
  options: ReconcileOptions = {}
): ReconcileResult<T> {
  const toleranceMs = options.toleranceMs ?? 50;
  const timestampFields = options.timestampFields || ['updatedAt', 'createdAt', 'lastModified', '_updatedAt'];
  const comparedFields = options.comparedFields || ['status', 'date', 'startTime', 'endTime', 'locationId', 'truckId', 'price', 'name'];

  // Normalize inputs to arrays
  const localArray: T[] = Array.isArray(localData)
    ? localData
    : localData && typeof localData === 'object'
    ? Object.values(localData)
    : [];

  const serverArray: T[] = Array.isArray(serverData)
    ? serverData
    : serverData && typeof serverData === 'object'
    ? Object.values(serverData)
    : [];

  const extractDocTs = (doc: any): number => {
    if (!doc || typeof doc !== 'object') return 0;
    for (const f of timestampFields) {
      if (doc[f] !== undefined && doc[f] !== null) {
        const ms = parseTimestampMs(doc[f]);
        if (ms > 0) return ms;
      }
    }
    return 0;
  };

  // Find max document timestamp from server
  let maxServerDocTs = 0;
  for (const sDoc of serverArray) {
    const ts = extractDocTs(sDoc);
    if (ts > maxServerDocTs) maxServerDocTs = ts;
  }

  // Find max document timestamp from local
  let maxLocalDocTs = 0;
  for (const lDoc of localArray) {
    const ts = extractDocTs(lDoc);
    if (ts > maxLocalDocTs) maxLocalDocTs = ts;
  }

  const explicitLocalTs = options.localTimestamp ? parseTimestampMs(options.localTimestamp) : 0;
  const explicitServerTs = options.serverTimestamp ? parseTimestampMs(options.serverTimestamp) : 0;

  const effectiveLocalTimestamp = Math.max(maxLocalDocTs, explicitLocalTs);
  const effectiveServerTimestamp = Math.max(maxServerDocTs, explicitServerTs);

  const localMap = new Map<string, any>();
  localArray.forEach((item: any, idx) => {
    const id = (item && typeof item === 'object' && item.id) ? String(item.id) : String(idx);
    localMap.set(id, item);
  });

  const serverMap = new Map<string, any>();
  serverArray.forEach((item: any, idx) => {
    const id = (item && typeof item === 'object' && item.id) ? String(item.id) : String(idx);
    serverMap.set(id, item);
  });

  const staleDocIds: string[] = [];
  const missingInLocal: string[] = [];
  const missingOnServer: string[] = [];
  const fieldMismatches: Array<{ id: string; field: string; localVal: any; serverVal: any }> = [];

  // Check server documents against local state
  serverMap.forEach((sDoc: any, id) => {
    const lDoc: any = localMap.get(id);
    if (!lDoc) {
      missingInLocal.push(id);
    } else {
      const sTs = extractDocTs(sDoc);
      const lTs = extractDocTs(lDoc);
      if (sTs > 0 && lTs > 0 && sTs - lTs > toleranceMs) {
        staleDocIds.push(id);
      }
      for (const field of comparedFields) {
        if (sDoc[field] !== undefined && lDoc[field] !== undefined && sDoc[field] !== lDoc[field]) {
          fieldMismatches.push({
            id,
            field,
            localVal: lDoc[field],
            serverVal: sDoc[field]
          });
        }
      }
    }
  });

  // Check for documents present locally but missing on server (deleted on remote)
  localMap.forEach((_, id) => {
    if (!serverMap.has(id)) {
      missingOnServer.push(id);
    }
  });

  const timeDiff = effectiveServerTimestamp - effectiveLocalTimestamp;
  const isTimeStale = effectiveServerTimestamp > 0 && effectiveLocalTimestamp > 0 && timeDiff > toleranceMs;
  const hasServerUpdates = staleDocIds.length > 0;
  const hasMissingInLocal = missingInLocal.length > 0;
  const hasMissingOnServer = missingOnServer.length > 0;
  const hasFieldDrift = fieldMismatches.length > 0;

  let isStale = false;
  let reason = 'In sync with cloud backend';

  if (hasServerUpdates) {
    isStale = true;
    reason = `Server document update(s) detected newer than local state on ${staleDocIds.length} doc(s): [${staleDocIds.join(', ')}]`;
  } else if (hasMissingInLocal) {
    isStale = true;
    reason = `Server has ${missingInLocal.length} new document(s) not present in local state: [${missingInLocal.join(', ')}]`;
  } else if (hasMissingOnServer && serverArray.length > 0) {
    isStale = true;
    reason = `Local state has ${missingOnServer.length} document(s) that were deleted on the server: [${missingOnServer.join(', ')}]`;
  } else if (hasFieldDrift) {
    isStale = true;
    reason = `Field discrepancies detected across ${fieldMismatches.length} document attribute(s)`;
  } else if (isTimeStale && serverArray.length > 0) {
    isStale = true;
    reason = `Server snapshot timestamp is newer than local state timestamp by ${timeDiff}ms`;
  }

  return {
    isStale,
    latestServerTimestamp: effectiveServerTimestamp,
    latestLocalTimestamp: effectiveLocalTimestamp,
    timeDifferenceMs: timeDiff,
    staleDocIds,
    missingInLocal,
    missingOnServer,
    fieldMismatches,
    reason
  };
}

/**
 * Reconciles a single local document against a server-side document update
 */
export function reconcileDoc<T = any>(
  localDoc: T | null | undefined,
  serverDoc: T | null | undefined,
  options: ReconcileOptions = {}
): ReconcileResult<T> {
  const localList = localDoc ? [localDoc] : [];
  const serverList = serverDoc ? [serverDoc] : [];
  return reconcile<T>(localList, serverList, options);
}

/**
 * Filters and validates Firestore QueryConstraints to prevent runtime crashes from undefined query values
 */
function sanitizeConstraints(constraints: (QueryConstraint | null | undefined)[]): QueryConstraint[] {
  if (!Array.isArray(constraints)) return [];
  return constraints.filter((c): c is QueryConstraint => !!c && typeof c === 'object');
}

// -------------------------------------------------------------
// 1. BASE GENERIC HOOKS
// -------------------------------------------------------------

export interface FirestoreCollectionResult<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
  isEmpty: boolean;
  hasData: boolean;
  lastUpdated: number | null;
  isFallback: boolean;
  /**
   * Compares local state timestamps against the latest server-side document updates,
   * returning a boolean 'isStale' flag that the dashboard can use to trigger a re-fetch.
   */
  reconcile?: (localItems: T[] | Record<string, T> | null | undefined, options?: ReconcileOptions) => ReconcileResult<T>;
}

/**
 * Custom hook for real-time Firestore collection subscription
 * Ensures consistent data shape (always Array) even when empty, pending, or on error.
 * Includes defensive try-catch wrappers, empty collection fallback, and a lastUpdated timestamp
 * to detect stale UI states during reconciliation.
 */
interface SharedCollectionEntry {
  data: any[];
  hasData: boolean;
  lastUpdated: number | null;
  subscribers: Set<(items: any[], ts: number) => void>;
  errorSubscribers: Set<(err: any) => void>;
  unsub: Unsubscribe | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const SHARED_PUBLIC_COLLECTIONS = new Set(['trucks', 'locations', 'schedules', 'bookings', 'operatingZones']);
const SHARED_LISTENER_KEEP_ALIVE_MS = 90_000;
const sharedCollectionPool = new Map<string, SharedCollectionEntry>();

function subscribeSharedPublicCollection<T>(
  collectionName: string,
  onData: (items: T[], ts: number) => void,
  onError: (err: any) => void
): () => void {
  let entry = sharedCollectionPool.get(collectionName);
  if (!entry) {
    entry = {
      data: [],
      hasData: false,
      lastUpdated: null,
      subscribers: new Set(),
      errorSubscribers: new Set(),
      unsub: null,
      cleanupTimer: null,
    };
    sharedCollectionPool.set(collectionName, entry);
  }

  if (entry.cleanupTimer) {
    clearTimeout(entry.cleanupTimer);
    entry.cleanupTimer = null;
  }

  entry.subscribers.add(onData as any);
  entry.errorSubscribers.add(onError);

  if (entry.hasData && entry.lastUpdated) {
    onData(entry.data as T[], entry.lastUpdated);
  }

  if (!entry.unsub && !isQuotaExhausted()) {
    const colRef = collection(db, collectionName);
    const currentEntry = entry;
    currentEntry.unsub = onSnapshot(
      colRef,
      (snapshot) => {
        const parsed: any[] = [];
        for (const d of snapshot.docs) {
          try {
            if (d && d.exists()) {
              parsed.push(sanitizeDocData(d.id, d.data()));
            }
          } catch {
            // skip malformed doc
          }
        }
        const now = Date.now();
        currentEntry.data = parsed;
        currentEntry.hasData = true;
        currentEntry.lastUpdated = now;
        if (parsed.length > 0) {
          try {
            setCachedCollection(collectionName, parsed);
          } catch {
            // ignore cache write issues
          }
        }
        currentEntry.subscribers.forEach((cb) => {
          try {
            cb(parsed, now);
          } catch {
            // ignore
          }
        });
      },
      (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        }
        currentEntry.errorSubscribers.forEach((cb) => {
          try {
            cb(err);
          } catch {
            // ignore
          }
        });
      }
    );
  }

  return () => {
    const currentEntry = sharedCollectionPool.get(collectionName);
    if (!currentEntry) return;
    currentEntry.subscribers.delete(onData as any);
    currentEntry.errorSubscribers.delete(onError);
    if (currentEntry.subscribers.size === 0 && !currentEntry.cleanupTimer) {
      currentEntry.cleanupTimer = setTimeout(() => {
        const latest = sharedCollectionPool.get(collectionName);
        if (latest && latest.subscribers.size === 0) {
          try {
            latest.unsub?.();
          } catch {
            // ignore
          }
          latest.unsub = null;
          latest.cleanupTimer = null;
        }
      }, SHARED_LISTENER_KEEP_ALIVE_MS);
    }
  };
}

export function useFirestoreCollection<T = DocumentData>(
  collectionName: string,
  constraints: QueryConstraint[] = [],
  deps: any[] = []
): FirestoreCollectionResult<T> {
  const getInitialFallback = (): T[] => {
    try {
      let fallback: any[] = [];
      if (collectionName === 'locations') fallback = FALLBACK_LOCATIONS;
      else if (collectionName === 'trucks') fallback = FALLBACK_TRUCKS;
      else if (collectionName === 'schedules' || collectionName === 'bookings') fallback = FALLBACK_SCHEDULES;
      const cached = getCachedCollection(collectionName, fallback);
      const list = Array.isArray(cached) ? cached : [];
      if (collectionName === 'menuItems') {
        const targetTruckId = typeof deps[0] === 'string' && deps[0].trim() !== '' ? deps[0].trim() : null;
        if (!targetTruckId) return [];
        return list.filter((item: any) => item && item.truckId === targetTruckId) as T[];
      }
      return list as T[];
    } catch (e) {
      console.warn(`[useFirestore:${collectionName}] Fallback retrieval error:`, e);
      return [];
    }
  };

  const trimmedCol = typeof collectionName === 'string' ? collectionName.trim() : '';
  const canUseSharedPool = SHARED_PUBLIC_COLLECTIONS.has(trimmedCol) && (!constraints || constraints.length === 0);
  const existingShared = canUseSharedPool ? sharedCollectionPool.get(trimmedCol) : undefined;

  const [data, setData] = useState<T[]>(() => {
    if (existingShared?.hasData) return existingShared.data as T[];
    const initial = isQuotaExhausted() ? getInitialFallback() : [];
    return Array.isArray(initial) ? initial : [];
  });
  const [loading, setLoading] = useState<boolean>(() => !existingShared?.hasData && !isQuotaExhausted() && Boolean(collectionName));
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(() =>
    existingShared?.lastUpdated || (isQuotaExhausted() ? Date.now() : null)
  );
  const [isFallback, setIsFallback] = useState<boolean>(() => isQuotaExhausted());

  useEffect(() => {
    let isSubscribed = true;

    if (!collectionName || typeof collectionName !== 'string' || collectionName.trim() === '') {
      setData([]);
      setLoading(false);
      setError(null);
      setLastUpdated(Date.now());
      setIsFallback(false);
      return;
    }

    if (isQuotaExhausted()) {
      const fallbackItems = getInitialFallback();
      if (isSubscribed) {
        setData(fallbackItems);
        setLoading(false);
        setError(null);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
      return;
    }

    if (canUseSharedPool) {
      return subscribeSharedPublicCollection<T>(
        trimmedCol,
        (items, ts) => {
          if (!isSubscribed) return;
          if (items.length === 0) {
            const fallbackItems = getInitialFallback();
            if (fallbackItems.length > 0) {
              setData(fallbackItems);
              setIsFallback(true);
            } else {
              setData([]);
              setIsFallback(false);
            }
          } else {
            setData(items);
            setIsFallback(false);
          }
          setError(null);
          setLoading(false);
          setLastUpdated(ts);
        },
        (err) => {
          if (!isSubscribed) return;
          const fallbackItems = getInitialFallback();
          setData(fallbackItems);
          setIsFallback(true);
          setLoading(false);
          setLastUpdated(Date.now());
          setError(isQuotaError(err) ? null : handleFirestoreError(err, OperationType.LIST, collectionName));
        }
      );
    }

    setLoading(true);
    let q;
    try {
      const colRef = collection(db, collectionName.trim());
      const safeConstraints = sanitizeConstraints(constraints);
      q = safeConstraints.length > 0 ? query(colRef, ...safeConstraints) : colRef;
    } catch (err) {
      if (isSubscribed) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          setData(getInitialFallback());
          setError(null);
          setLoading(false);
          setLastUpdated(Date.now());
          setIsFallback(true);
          return;
        }
        const formattedErr = handleFirestoreError(err, OperationType.LIST, collectionName);
        setError(formattedErr);
        setData(getInitialFallback());
        setLoading(false);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
      return;
    }

    let unsubscribe: Unsubscribe | undefined;

    try {
      unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          try {
            if (!isSubscribed) return;

            try {
              console.log(`[useFirestore:${collectionName}] Data arrival:`, {
                collection: collectionName,
                timestamp: new Date().toISOString(),
                docCount: snapshot.docs.length,
                fromCache: snapshot.metadata.fromCache,
                hasPendingWrites: snapshot.metadata.hasPendingWrites,
                docIds: snapshot.docs.map((d) => d.id),
                changes: snapshot.docChanges().map((c) => ({
                  type: c.type,
                  id: c.doc.id,
                  oldIndex: c.oldIndex,
                  newIndex: c.newIndex
                }))
              });
            } catch {
              // Silently absorb logging serialization quirks
            }

            let items: T[] = [];
            let usedFallback = false;

            // Defensive parsing per document
            for (const d of snapshot.docs) {
              try {
                if (d && d.exists()) {
                  const item = sanitizeDocData<T>(d.id, d.data());
                  items.push(item);
                }
              } catch (itemErr) {
                console.warn(`[useFirestore:${collectionName}] Error parsing item ${d?.id}:`, itemErr);
              }
            }

            // Fallback for empty collections (never cross-contaminate menuItems across trucks)
            if (items.length === 0 && collectionName !== 'menuItems') {
              const fallbackItems = getInitialFallback();
              if (fallbackItems && fallbackItems.length > 0) {
                // If truckId is present in deps and collection is schedule/booking, filter fallback by truckId if applicable
                const truckIdDep = deps.find(d => typeof d === 'string' && d.startsWith('truck-'));
                const minDateDep = deps.find(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
                if (truckIdDep && (collectionName === 'schedules' || collectionName === 'bookings')) {
                  let matched = (fallbackItems as any[]).filter(s => s.truckId === truckIdDep);
                  if (minDateDep) {
                    matched = matched.filter(s => !s.date || s.date >= minDateDep);
                  }
                  items = (matched.length > 0 ? matched : []) as T[];
                } else if (minDateDep && (collectionName === 'schedules' || collectionName === 'bookings')) {
                  items = (fallbackItems as any[]).filter(s => !s.date || s.date >= minDateDep) as T[];
                } else {
                  items = fallbackItems;
                }
                usedFallback = items.length > 0;
                if (usedFallback) {
                  console.info(`[useFirestore:${collectionName}] Live collection empty. Applied resilient fallback catalog (${items.length} items).`);
                }
              }
            }

            if (items.length > 0 && !usedFallback) {
              try {
                if (collectionName === 'menuItems') {
                  const targetTruckId = typeof deps[0] === 'string' && deps[0].trim() !== '' ? deps[0].trim() : null;
                  const existingMenuCache = getCachedCollection< any >('menuItems', []);
                  const otherTruckItems = targetTruckId
                    ? existingMenuCache.filter((m: any) => m && m.truckId && m.truckId !== targetTruckId)
                    : existingMenuCache;
                  setCachedCollection('menuItems', [...otherTruckItems, ...items]);
                } else {
                  setCachedCollection(collectionName, items);
                }
              } catch (cacheErr) {
                console.warn(`[useFirestore:${collectionName}] Cache update error:`, cacheErr);
              }
            }

            setData(items);
            setLoading(false);
            setError(null);
            setLastUpdated(Date.now());
            setIsFallback(usedFallback);
          } catch (processErr) {
            console.error(`[useFirestore:${collectionName}] Snapshot processing error:`, processErr);
            if (isSubscribed) {
              setData(getInitialFallback());
              setIsFallback(true);
              setLoading(false);
              setLastUpdated(Date.now());
            }
          }
        },
        (err) => {
          try {
            if (!isSubscribed) return;

            if (isQuotaError(err)) {
              markQuotaExhausted();
              console.warn(`[useFirestore:${collectionName}] Daily free quota reached. Operating seamlessly with verified cached/fallback catalog.`);
              const fallbackItems = getInitialFallback();
              setData(fallbackItems);
              setLoading(false);
              setError(null);
              setLastUpdated(Date.now());
              setIsFallback(true);
              return;
            }

            if (isIndexError(err)) {
              console.warn(
                `[useFirestore:${collectionName}] Firestore Compound Index required for query. See /docs/FIRESTORE_INDEXES.md or create via index link:`,
                err
              );
            }

            console.error(`[useFirestore:${collectionName}] Subscription error:`, err);
            const formattedErr = handleFirestoreError(err, OperationType.LIST, collectionName);
            setError(formattedErr);
            // Preserve valid array structure even in error state so consumers don't crash
            setData((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : getInitialFallback()));
            setLoading(false);
            setLastUpdated(Date.now());
            setIsFallback(true);
          } catch (handlerErr) {
            console.error(`[useFirestore:${collectionName}] Error callback exception:`, handlerErr);
          }
        }
      );
    } catch (subscribeErr) {
      if (isSubscribed) {
        const formattedErr = handleFirestoreError(subscribeErr, OperationType.LIST, collectionName);
        setError(formattedErr);
        setData(getInitialFallback());
        setLoading(false);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
    }

    return () => {
      isSubscribed = false;
      if (unsubscribe) {
        try {
          unsubscribe();
        } catch (unsubErr) {
          console.warn(`[useFirestore:${collectionName}] Unsubscribe error:`, unsubErr);
        }
      }
    };
  }, [collectionName, ...deps]);

  const safeData = Array.isArray(data) ? data : [];

  const reconcileLocal = useCallback(
    (localItems: T[] | Record<string, T> | null | undefined, options?: ReconcileOptions) => {
      return reconcile<T>(localItems, safeData, {
        serverTimestamp: lastUpdated,
        ...options
      });
    },
    [safeData, lastUpdated]
  );

  return { 
    data: safeData, 
    loading, 
    error,
    isEmpty: !loading && safeData.length === 0,
    hasData: safeData.length > 0,
    lastUpdated,
    isFallback,
    reconcile: reconcileLocal
  };
}

export interface FirestoreDocumentResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  exists: boolean;
  lastUpdated: number | null;
  isFallback: boolean;
}

/**
 * Custom hook for real-time Firestore document subscription
 * Ensures consistent structure (data is T | null, exists boolean, lastUpdated timestamp)
 */
export function useFirestoreDocument<T = DocumentData>(
  collectionName: string,
  docId: string | null | undefined
): FirestoreDocumentResult<T> {
  const getDocumentFallback = (): T | null => {
    try {
      if (!docId) return null;
      let fallback: any[] = [];
      if (collectionName === 'locations') fallback = FALLBACK_LOCATIONS;
      else if (collectionName === 'trucks') fallback = FALLBACK_TRUCKS;
      else if (collectionName === 'schedules' || collectionName === 'bookings') fallback = FALLBACK_SCHEDULES;
      const cachedList = getCachedCollection(collectionName, fallback);
      if (!Array.isArray(cachedList)) return null;
      const found = cachedList.find((item: any) => item?.id === docId);
      return (found || null) as T | null;
    } catch {
      return null;
    }
  };

  const validDocId = typeof docId === 'string' && docId.trim() !== '' ? docId.trim() : null;

  const [data, setData] = useState<T | null>(() => {
    return isQuotaExhausted() && validDocId ? getDocumentFallback() : null;
  });
  const [loading, setLoading] = useState<boolean>(() => !isQuotaExhausted() && !!validDocId);
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(() => (isQuotaExhausted() ? Date.now() : null));
  const [isFallback, setIsFallback] = useState<boolean>(() => isQuotaExhausted());

  useEffect(() => {
    let isSubscribed = true;

    if (!validDocId || !collectionName || typeof collectionName !== 'string' || collectionName.trim() === '') {
      setData(null);
      setLoading(false);
      setError(null);
      setLastUpdated(Date.now());
      setIsFallback(false);
      return;
    }

    if (isQuotaExhausted()) {
      const fallbackDoc = getDocumentFallback();
      if (isSubscribed) {
        setData(fallbackDoc);
        setLoading(false);
        setError(null);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
      return;
    }

    setLoading(true);
    let docRef;
    try {
      docRef = doc(db, collectionName.trim(), validDocId);
    } catch (err) {
      if (isSubscribed) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          setData(getDocumentFallback());
          setError(null);
          setLoading(false);
          setLastUpdated(Date.now());
          setIsFallback(true);
          return;
        }
        const formattedErr = handleFirestoreError(err, OperationType.GET, `${collectionName}/${validDocId}`);
        setError(formattedErr);
        setData(getDocumentFallback());
        setLoading(false);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
      return;
    }

    let unsubscribe: Unsubscribe | undefined;

    try {
      unsubscribe = onSnapshot(
        docRef,
        (docSnap) => {
          try {
            if (!isSubscribed) return;

            if (docSnap.exists()) {
              try {
                const item = sanitizeDocData<T>(docSnap.id, docSnap.data());
                setData(item);
                setIsFallback(false);
              } catch (parseErr) {
                console.warn(`[useFirestore:${collectionName}/${validDocId}] Parsing error:`, parseErr);
                const fallbackDoc = getDocumentFallback();
                setData(fallbackDoc);
                setIsFallback(true);
              }
            } else {
              const fallbackDoc = getDocumentFallback();
              setData(fallbackDoc);
              setIsFallback(fallbackDoc !== null);
            }
            setLoading(false);
            setError(null);
            setLastUpdated(Date.now());
          } catch (snapErr) {
            console.error(`[useFirestore:${collectionName}/${validDocId}] Snapshot handling error:`, snapErr);
          }
        },
        (err) => {
          try {
            if (!isSubscribed) return;

            if (isQuotaError(err)) {
              markQuotaExhausted();
              console.warn(`[useFirestore:${collectionName}/${validDocId}] Cloud quota reached. Using cached document.`);
              setData(getDocumentFallback());
              setLoading(false);
              setError(null);
              setLastUpdated(Date.now());
              setIsFallback(true);
              return;
            }
            console.error(`[useFirestore:${collectionName}/${validDocId}] Subscription error:`, err);
            const formattedErr = handleFirestoreError(err, OperationType.GET, `${collectionName}/${validDocId}`);
            setError(formattedErr);
            setData(getDocumentFallback());
            setLoading(false);
            setLastUpdated(Date.now());
            setIsFallback(true);
          } catch (handlerErr) {
            console.error(`[useFirestore:${collectionName}/${validDocId}] Error callback exception:`, handlerErr);
          }
        }
      );
    } catch (subscribeErr) {
      if (isSubscribed) {
        const formattedErr = handleFirestoreError(subscribeErr, OperationType.GET, `${collectionName}/${validDocId}`);
        setError(formattedErr);
        setData(getDocumentFallback());
        setLoading(false);
        setLastUpdated(Date.now());
        setIsFallback(true);
      }
    }

    return () => {
      isSubscribed = false;
      if (unsubscribe) {
        try {
          unsubscribe();
        } catch (unsubErr) {
          console.warn(`[useFirestore:${collectionName}/${validDocId}] Unsubscribe error:`, unsubErr);
        }
      }
    };
  }, [collectionName, validDocId]);

  return { 
    data, 
    loading, 
    error,
    exists: !loading && data !== null,
    lastUpdated,
    isFallback
  };
}

// -------------------------------------------------------------
// 2. DOMAIN-SPECIFIC CONVENIENCE HOOKS
// -------------------------------------------------------------

/**
 * Real-time hook for fetching all active Food Trucks
 */
export function useTrucks(): FirestoreCollectionResult<Truck> {
  return useFirestoreCollection<Truck>('trucks');
}

/**
 * Real-time hook for a specific Food Truck by ID
 */
export function useTruck(truckId: string | undefined): FirestoreDocumentResult<Truck> {
  return useFirestoreDocument<Truck>('trucks', truckId);
}

/**
 * Real-time hook for Food Trucks owned by a specific user
 * Validates that ownerUid is non-empty before subscribing
 */
export function useOwnerTrucks(ownerUid: string | undefined): FirestoreCollectionResult<Truck> {
  const safeOwnerUid = typeof ownerUid === 'string' && ownerUid.trim() !== '' ? ownerUid.trim() : null;

  const constraints = useMemo(
    () => (safeOwnerUid ? [where('ownerId', '==', safeOwnerUid)] : []),
    [safeOwnerUid]
  );

  const result = useFirestoreCollection<Truck>('trucks', constraints, [safeOwnerUid]);

  if (!safeOwnerUid) {
    return {
      data: [],
      loading: false,
      error: null,
      isEmpty: true,
      hasData: false,
      lastUpdated: null,
      isFallback: false
    };
  }

  return result;
}

/**
 * Real-time hook for Locations with automatic Closed and Archived status filtering support.
 * By default, archived properties (isArchived === true) are strictly excluded from all public views.
 */
export function useLocations(options?: { includeClosed?: boolean; includeArchived?: boolean }): FirestoreCollectionResult<Location> {
  const result = useFirestoreCollection<Location>('locations');
  const includeClosed = options?.includeClosed ?? true;
  const includeArchived = options?.includeArchived ?? false;

  const filteredData = useMemo(() => {
    return result.data.filter(loc => {
      if (!includeArchived && loc.isArchived === true) return false;
      if (!includeClosed && loc.status === 'closed') return false;
      return true;
    });
  }, [result.data, includeClosed, includeArchived]);

  return {
    ...result,
    data: filteredData
  };
}

/**
 * Real-time hook for only Active / Open Locations (filters out 'closed' and 'archived' hubs)
 */
export function useActiveLocations(): FirestoreCollectionResult<Location> {
  return useLocations({ includeClosed: false, includeArchived: false });
}

export interface TruckBookingsOptions {
  /**
   * Filter by booking status: 'confirmed' | 'pending' | 'cancelled' | 'all'.
   * When specified, activates the composite index on (truckId, status, date).
   */
  status?: string | null;
  /**
   * Minimum date string (YYYY-MM-DD), inclusive. e.g. "2026-08-23" or "2026-09-22".
   * Binds the lower edge of the compound index.
   */
  startDate?: string | null;
  /**
   * Maximum date string (YYYY-MM-DD), inclusive. e.g. "2026-12-31".
   * Binds the upper edge of the compound index to strictly scope the read window.
   */
  endDate?: string | null;
  /**
   * Sort order for date. Defaults to 'asc'.
   */
  orderDirection?: 'asc' | 'desc';
  /**
   * Optional maximum document read limit.
   */
  limitCount?: number | null;
}

/**
 * Real-time hook for querying a Food Truck's bookings with Firestore compound index filtering.
 * Specifically executes a compound query on the 'bookings' collection:
 * - Equality filter: `where('truckId', '==', truckId)`
 * - Status filter: `where('status', '==', status)` (when filtered)
 * - Range filter: `where('date', '>=', startDate)` and/or `where('date', '<=', endDate)`
 * - Ordering: `orderBy('date', orderDirection)`
 * 
 * This leverages the composite indexes on `(truckId, date, status)` and `(truckId, status, date)`
 * defined in firestore.indexes.json, significantly reducing the number of read operations per dashboard load
 * by avoiding full-collection scans.
 */
export function useTruckBookings(
  truckId: string | undefined,
  options?: TruckBookingsOptions
): FirestoreCollectionResult<Schedule> {
  const safeTruckId = typeof truckId === 'string' && truckId.trim() !== '' ? truckId.trim() : null;
  const status = options?.status && options.status !== 'all' ? options.status : null;
  const startDate = options?.startDate || null;
  const endDate = options?.endDate || null;
  const orderDirection = options?.orderDirection || 'asc';
  const limitCount = options?.limitCount || null;

  const constraints = useMemo(() => {
    if (!safeTruckId) return [];
    const list: QueryConstraint[] = [where('truckId', '==', safeTruckId)];

    if (status) {
      list.push(where('status', '==', status));
    }
    if (startDate) {
      list.push(where('date', '>=', startDate));
    }
    if (endDate) {
      list.push(where('date', '<=', endDate));
    }
    // Ordering by date matches composite index (truckId, status, date)
    list.push(orderBy('date', orderDirection));

    if (limitCount && limitCount > 0) {
      list.push(limit(limitCount));
    }

    return list;
  }, [safeTruckId, status, startDate, endDate, orderDirection, limitCount]);

  const result = useFirestoreCollection<Schedule>(
    'bookings',
    constraints,
    [safeTruckId, status || 'all', startDate || 'all', endDate || 'all', orderDirection, limitCount || 'none']
  );

  if (!safeTruckId) {
    return {
      data: [],
      loading: false,
      error: null,
      isEmpty: true,
      hasData: false,
      lastUpdated: null,
      isFallback: false,
      reconcile: () => ({
        isStale: false,
        latestServerTimestamp: 0,
        latestLocalTimestamp: 0,
        timeDifferenceMs: 0,
        reason: 'No truckId provided',
        staleDocIds: [],
        missingInLocal: [],
        missingOnServer: [],
        fieldMismatches: []
      })
    };
  }

  return result;
}

/**
 * Real-time hook for Schedules unifying explicit 'schedules' and approved 'booking_requests'
 * with optional compound index filtering
 */
export function useSchedules(
  truckId?: string, 
  locationId?: string,
  startDate?: string,
  endDate?: string
): FirestoreCollectionResult<Schedule> {
  const safeTruckId = typeof truckId === 'string' && truckId.trim() !== '' ? truckId.trim() : null;
  const safeLocationId = typeof locationId === 'string' && locationId.trim() !== '' ? locationId.trim() : null;
  const safeStartDate = startDate || null;
  const safeEndDate = endDate || null;

  const [schedulesData, setSchedulesData] = useState<Schedule[]>(() => {
    return isQuotaExhausted() ? getCachedCollection('schedules', FALLBACK_SCHEDULES) : [];
  });
  const [bookingSchedules, setBookingSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState<boolean>(!isQuotaExhausted());
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(() => (isQuotaExhausted() ? Date.now() : null));
  const [isFallback, setIsFallback] = useState<boolean>(() => isQuotaExhausted());

  // 1. Subscribe to 'schedules' collection
  useEffect(() => {
    if (isQuotaExhausted()) {
      setSchedulesData(getCachedCollection('schedules', FALLBACK_SCHEDULES));
      setIsFallback(true);
      setLoading(false);
      return;
    }

    const colRef = collection(db, 'schedules');
    const constraints: QueryConstraint[] = [];
    if (safeTruckId) constraints.push(where('truckId', '==', safeTruckId));
    if (safeLocationId) constraints.push(where('locationId', '==', safeLocationId));
    if (safeStartDate) constraints.push(where('date', '>=', safeStartDate));
    if (safeEndDate) constraints.push(where('date', '<=', safeEndDate));
    if (safeStartDate || safeEndDate) constraints.push(orderBy('date', 'asc'));

    const q = constraints.length > 0 ? query(colRef, ...constraints) : query(colRef);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: Schedule[] = [];
        snapshot.docs.forEach((d) => {
          if (d.exists()) {
            items.push(sanitizeDocData<Schedule>(d.id, d.data()));
          }
        });
        setSchedulesData(items);
        setLoading(false);
        setLastUpdated(Date.now());
      },
      (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          setIsFallback(true);
          setSchedulesData(getCachedCollection('schedules', FALLBACK_SCHEDULES));
        } else {
          console.warn('[useSchedules:schedules] Snapshot warning:', err);
        }
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [safeTruckId, safeLocationId, safeStartDate, safeEndDate]);

  // 2. Subscribe to 'booking_requests' collection for approved/confirmed spot requests
  useEffect(() => {
    if (isQuotaExhausted()) return;

    const colRef = collection(db, 'booking_requests');
    const constraints: QueryConstraint[] = [];
    if (safeTruckId) constraints.push(where('truckId', '==', safeTruckId));
    if (safeLocationId) constraints.push(where('locationId', '==', safeLocationId));

    const q = constraints.length > 0 ? query(colRef, ...constraints) : query(colRef);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: Schedule[] = [];
        snapshot.docs.forEach((d) => {
          if (d.exists()) {
            const rawData = d.data();
            const rawStatus = (rawData.status || '').toLowerCase();
            // Only include approved / confirmed / completed booking requests in public schedule views
            if (rawStatus === 'approved' || rawStatus === 'confirmed' || rawStatus === 'completed') {
              const mapped = mapBookingDocToSchedule(d.id, rawData);
              if (safeStartDate && mapped.date && mapped.date < safeStartDate) return;
              if (safeEndDate && mapped.date && mapped.date > safeEndDate) return;
              items.push(mapped);
            }
          }
        });
        setBookingSchedules(items);
        setLastUpdated(Date.now());
      },
      (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('[useSchedules:booking_requests] Snapshot warning:', err);
        }
      }
    );

    return () => unsubscribe();
  }, [safeTruckId, safeLocationId, safeStartDate, safeEndDate]);

  // 3. Unify, Deduplicate, and Sort All Schedules
  const unifiedData = useMemo(() => {
    const combinedMap = new Map<string, Schedule>();

    // Add explicit schedules first
    schedulesData.forEach((s) => {
      if (s && s.id) {
        combinedMap.set(s.id, s);
      }
    });

    // Add approved booking requests (deduping by ID or by semantic truckId+locationId+date+time)
    bookingSchedules.forEach((bs) => {
      if (bs && bs.id) {
        if (!combinedMap.has(bs.id)) {
          const isDuplicate = Array.from(combinedMap.values()).some(
            existing => 
              existing.truckId === bs.truckId &&
              existing.locationId === bs.locationId &&
              existing.date === bs.date &&
              existing.startTime === bs.startTime
          );
          if (!isDuplicate) {
            combinedMap.set(bs.id, bs);
          }
        }
      }
    });

    let list = Array.from(combinedMap.values());

    // Apply filters if not caught by query
    if (safeTruckId) list = list.filter((s) => s.truckId === safeTruckId);
    if (safeLocationId) list = list.filter((s) => s.locationId === safeLocationId);
    if (safeStartDate) list = list.filter((s) => !s.date || s.date >= safeStartDate);
    if (safeEndDate) list = list.filter((s) => !s.date || s.date <= safeEndDate);

    // Fallback if empty and in fallback mode
    if (list.length === 0 && isFallback) {
      list = FALLBACK_SCHEDULES;
    }

    return list.sort((a, b) => {
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
  }, [schedulesData, bookingSchedules, safeTruckId, safeLocationId, safeStartDate, safeEndDate, isFallback]);

  return {
    data: unifiedData,
    loading,
    error,
    isEmpty: !loading && unifiedData.length === 0,
    hasData: unifiedData.length > 0,
    lastUpdated,
    isFallback
  };
}

/**
 * Real-time hook for Menu Items for a Truck
 */
export function useMenuItems(truckId: string | undefined): FirestoreCollectionResult<MenuItem> {
  const safeTruckId = typeof truckId === 'string' && truckId.trim() !== '' ? truckId.trim() : null;

  const constraints = useMemo(
    () => (safeTruckId ? [where('truckId', '==', safeTruckId)] : []),
    [safeTruckId]
  );

  const result = useFirestoreCollection<MenuItem>('menuItems', constraints, [safeTruckId]);

  const strictTruckMenuItems = useMemo(() => {
    if (!safeTruckId) return [];
    return (result.data || []).filter((item) => item && item.truckId === safeTruckId);
  }, [result.data, safeTruckId]);

  if (!safeTruckId) {
    return {
      data: [],
      loading: false,
      error: null,
      isEmpty: true,
      hasData: false,
      lastUpdated: null,
      isFallback: false
    };
  }

  return {
    ...result,
    data: strictTruckMenuItems,
    isEmpty: !result.loading && strictTruckMenuItems.length === 0,
    hasData: strictTruckMenuItems.length > 0
  };
}

/**
 * Real-time hook for Social Feed Posts
 */
export function useSocialPosts(): FirestoreCollectionResult<SocialPost> {
  const constraints = useMemo(() => [orderBy('createdAt', 'desc')], []);
  return useFirestoreCollection<SocialPost>('posts', constraints, []);
}

/**
 * Real-time hook for Reviews
 */
export function useReviews(truckId?: string): FirestoreCollectionResult<Review> {
  const safeTruckId = typeof truckId === 'string' && truckId.trim() !== '' ? truckId.trim() : null;

  const constraints = useMemo(() => {
    const list: QueryConstraint[] = [];
    if (safeTruckId) list.push(where('truckId', '==', safeTruckId));
    list.push(orderBy('createdAt', 'desc'));
    return list;
  }, [safeTruckId]);

  return useFirestoreCollection<Review>('reviews', constraints, [safeTruckId]);
}

/**
 * Real-time hook for Catering Requests listening to both catering_requests and cateringRequests
 */
export function useCateringRequests(): FirestoreCollectionResult<CateringRequest> {
  const { data: snakeData, loading: l1, error: e1, lastUpdated: lu1, isFallback: if1 } = useFirestoreCollection<CateringRequest>('catering_requests', [], []);
  const { data: camelData, loading: l2, error: e2, lastUpdated: lu2, isFallback: if2 } = useFirestoreCollection<CateringRequest>('cateringRequests', [], []);

  const combined = useMemo(() => {
    const map = new Map<string, CateringRequest>();
    (Array.isArray(snakeData) ? snakeData : []).forEach(item => {
      if (!item) return;
      const key = item.id || (item as any).clientAccessToken;
      if (key) map.set(key, item);
    });
    (Array.isArray(camelData) ? camelData : []).forEach(item => {
      if (!item) return;
      const key = item.id || (item as any).clientAccessToken;
      if (key && !map.has(key)) map.set(key, item);
    });

    return Array.from(map.values()).sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return tB - tA;
    });
  }, [snakeData, camelData]);

  const loading = l1 && l2;
  const error = e1 || e2 || null;

  return {
    data: combined,
    loading,
    error,
    isEmpty: !loading && combined.length === 0,
    hasData: combined.length > 0,
    lastUpdated: Math.max(lu1 || 0, lu2 || 0) || null,
    isFallback: Boolean(if1 || if2)
  };
}

/**
 * Real-time hook for Catering Bids
 */
export function useCateringBids(requestId?: string): FirestoreCollectionResult<CateringBid> {
  const safeRequestId = typeof requestId === 'string' && requestId.trim() !== '' ? requestId.trim() : null;

  const constraints = useMemo(() => {
    return safeRequestId ? [where('requestId', '==', safeRequestId)] : [];
  }, [safeRequestId]);

  const result = useFirestoreCollection<CateringBid>('cateringBids', constraints, [safeRequestId]);

  if (!safeRequestId) {
    return {
      data: [],
      loading: false,
      error: null,
      isEmpty: true,
      hasData: false,
      lastUpdated: null,
      isFallback: false
    };
  }

  return result;
}

/**
 * Real-time hook for Operating Zones
 */
export function useOperatingZones(): FirestoreCollectionResult<OperatingZone> {
  const constraints = useMemo(() => [orderBy('priorityOrder', 'asc')], []);
  return useFirestoreCollection<OperatingZone>('operatingZones', constraints, []);
}

// Re-export standardized Skeleton UI components for data loading states
export {
  Skeleton,
  SkeletonCard,
  SkeletonGrid,
  SkeletonHeader,
  SkeletonMapBanner,
  SkeletonLocationCard
} from '../components/common/SkeletonLoader';


