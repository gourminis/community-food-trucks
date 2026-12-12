# Firestore Compound Index Specification & Query Optimization Guide

## 1. Executive Summary & Problem Analysis

In high-traffic food truck operations and community portals, querying unstructured or unindexed collections like `bookings` and `schedules` across an entire truck's history causes severe **Firestore free-tier quota exhaustion**.

### Why Compound Indexing is Critical
- **Before Optimization (Unindexed Collection Scan)**:
  Querying `where('truckId', '==', truckId)` without date filtering returns **every single past, present, and cancelled booking document** from the collection. For an active truck with 150+ operational stops per season, opening or polling the dashboard costs 150+ document read units per visit. Just 300 page loads exhaust the entire 50,000 daily read units of the Firestore free tier.
- **After Optimization (Compound Indexed Range Query)**:
  Querying `where('truckId', '==', truckId)` with `where('date', '>=', activeMinDate)` and `orderBy('date', 'asc')` filters documents **at the database storage engine layer**.
  Firestore only reads matching records in the target operational window (e.g., active 30-day window or upcoming stops: ~5 to 15 documents), providing a **90% to 98% reduction in daily read units**.

Because this query uses an equality operator (`==`) on `truckId` alongside an inequality/range operator (`>=`) and sort order on `date`, **Firestore strictly requires a composite/compound index**. Without this index, Firestore rejects the query with error code `failed-precondition`.

---

## 2. Compound Index Definitions

The compound indexes are formally registered in `/firestore.indexes.json` and declared in `/firebase.json`.

### A. Primary Collection: `bookings`
Used by `TruckDashboard.tsx` for real-time schedule reconciliation and stop management.

| Collection Group | Field Path | Index Mode / Direction | Query Type |
| :--- | :--- | :--- | :--- |
| `bookings` | `truckId` | `ASCENDING` | Equality (`==`) |
| `bookings` | `date` | `ASCENDING` | Range (`>=`, `<=`) & Order By (`asc`) |

```json
{
  "collectionGroup": "bookings",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "truckId", "order": "ASCENDING" },
    { "fieldPath": "date", "order": "ASCENDING" }
  ]
}
```

*Optional Companion for Reverse Chronological Sorting:*
```json
{
  "collectionGroup": "bookings",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "truckId", "order": "ASCENDING" },
    { "fieldPath": "date", "order": "DESCENDING" }
  ]
}
```

---

### B. Primary Collection: `schedules`
Used by `scheduleService.ts` for schedule fetching, public street food route calendars, and social broadcast distribution.

| Collection Group | Field Path | Index Mode / Direction | Query Type |
| :--- | :--- | :--- | :--- |
| `schedules` | `truckId` | `ASCENDING` | Equality (`==`) |
| `schedules` | `date` | `ASCENDING` | Range (`>=`, `<=`) & Order By (`asc`) |

```json
{
  "collectionGroup": "schedules",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "truckId", "order": "ASCENDING" },
    { "fieldPath": "date", "order": "ASCENDING" }
  ]
}
```

---

## 3. How the Dashboard 'bookings' Query Uses This Index

In `src/pages/TruckDashboard.tsx`, the real-time hook `useFirestoreCollection` is invoked with compound query constraints:

```typescript
// 1. Calculate the active date threshold (e.g., past 30 days rolling window or upcoming)
const activeMinDate = useMemo(() => {
  if (scheduleDateScope === 'all') return null;
  if (scheduleDateScope === 'custom' && customFilterDate) return customFilterDate;
  if (scheduleDateScope === 'upcoming') return new Date().toISOString().split('T')[0];
  if (scheduleDateScope === 'this_month') {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  }
  // Default 'recent_30': rolling 30 days prior to today
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().split('T')[0];
}, [scheduleDateScope, customFilterDate]);

// 2. Build efficient compound constraints
const bookingsConstraints = useMemo(() => {
  if (!truckId) return [];
  const constraints: QueryConstraint[] = [where('truckId', '==', truckId)];
  if (activeMinDate) {
    constraints.push(where('date', '>=', activeMinDate));
    constraints.push(orderBy('date', 'asc'));
  }
  return constraints;
}, [truckId, activeMinDate]);

// 3. Bind real-time listener
const { 
  data: remoteBookings, 
  loading: bookingsLoading, 
  error: bookingsError,
  lastUpdated: bookingsLastUpdated,
  isFallback: bookingsIsFallback 
} = useFirestoreCollection<Schedule>('bookings', bookingsConstraints, [truckId, activeMinDate]);
```

### Supported Filtering Modes in Dashboard UI:
1. **Recent 30 Days + Future (Default)**: Retrieves recent context and all upcoming stops while discarding older historical records.
2. **Upcoming Only (Today+)**: Ultra-lean query; only future stops are retrieved.
3. **Current Month**: Constrained to the 1st of the current month onward.
4. **Custom Date**: User-selected start date.
5. **All Time**: Unconstrained query when historical audit is explicitly requested.

---

## 4. Deployment & Provisioning Methods

### Method 1: Firebase CLI (Recommended for CI/CD and Production)
Deploy the index configuration directly from the project directory:

```bash
firebase deploy --only firestore:indexes
```

The CLI reads `/firestore.indexes.json` and provisions the composite indexes in the target Firebase project.

### Method 2: Firebase Web Console
1. Open the [Firebase Console](https://console.firebase.google.com/).
2. Select project `ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551`.
3. Navigate to **Firestore Database** > **Indexes** > **Composite**.
4. Click **Add Index**:
   - **Collection ID**: `bookings`
   - **Fields to index**:
     - Field: `truckId` | Order: `Ascending`
     - Field: `date` | Order: `Ascending`
   - **Query scope**: `Collection`
5. Click **Create Index** (takes ~1-3 minutes to build).
6. Repeat for collection `schedules`.

### Method 3: Direct Link from Application Console Logs
When the app executes this compound query in a fresh Firebase project, Firestore automatically outputs an actionable direct index provisioning link in the browser developer console:
```
The query requires an index. You can create it here:
https://console.firebase.google.com/v1/r/project/ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551/firestore/indexes?create_composite=...
```
Clicking the URL automatically pre-fills all index fields in the Firebase console.

---

## 5. Resilience & Graceful Fallback Guarantee

The application implements a multi-tier resilience architecture in `src/hooks/useFirestore.ts`:
1. **Index Error Catching**: Detects `failed-precondition` or `"requires an index"` errors without crashing the React component tree.
2. **Seamless In-Memory Filtering**: If the remote index is still provisioning, fallback and cached catalogs are filtered in memory by `truckId` and `date`.
3. **Quota Protection**: Quota errors switch immediately to cached/local storage records to ensure zero downtime for food truck owners and public diners.
