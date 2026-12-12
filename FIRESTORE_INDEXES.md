# Firestore Compound Index Specification & Query Optimization Guide

See complete documentation in [docs/FIRESTORE_INDEXES.md](docs/FIRESTORE_INDEXES.md).

## Quick Summary

To avoid exhausting Firestore's free tier daily read quota (50,000 reads/day), the Dashboard refactors the `bookings` real-time listener from an unbounded collection scan into a compound indexed range query filtered by `truckId` and `date`.

### Defined Compound Indexes (`firestore.indexes.json`)

1. **`bookings` Collection**:
   - `truckId`: `ASCENDING`
   - `date`: `ASCENDING`
2. **`schedules` Collection**:
   - `truckId`: `ASCENDING`
   - `date`: `ASCENDING`

### Deployment Command

```bash
firebase deploy --only firestore:indexes
```
