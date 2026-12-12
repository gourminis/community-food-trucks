import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
  orderBy,
  limit
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Truck, Review } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

export interface WorkerConfig {
  pollIntervalMinutes: number;
  autoSyncEnabled: boolean;
  maxReviewsPerFetch: number;
  batchSize: number;
}

export interface SyncJobRecord {
  id: string;
  truckId: string;
  truckName: string;
  timestamp: string;
  status: 'success' | 'partial' | 'failed';
  googleImported: number;
  yelpImported: number;
  totalCount: number;
  message: string;
  error?: string;
}

export interface WorkerState {
  isRunning: boolean;
  isSyncing: boolean;
  lastRunTime: string | null;
  nextRunTime: string | null;
  lastError: string | null;
  totalSyncedTrucks: number;
  totalSyncedReviews: number;
  syncHistory: SyncJobRecord[];
  config: WorkerConfig;
}

export interface GooglePlaceReviewItem {
  id: string;
  authorName: string;
  authorPhotoUrl?: string;
  authorUrl?: string;
  rating: number;
  text: string;
  relativePublishTimeDescription?: string;
  time?: number;
  originalReviewId?: string;
}

export interface YelpFusionReviewItem {
  id: string;
  userName: string;
  userPhotoUrl?: string;
  userProfileUrl?: string;
  rating: number;
  text: string;
  timeCreated?: string;
  url?: string;
  isElite?: boolean;
}

export interface TruckReviewSyncResult {
  success: boolean;
  truckId: string;
  truckName: string;
  googleResult?: {
    importedCount: number;
    rating: number;
    reviewCount: number;
    placeId: string;
  };
  yelpResult?: {
    importedCount: number;
    rating: number;
    reviewCount: number;
    businessId: string;
  };
  aggregateRating: number;
  totalReviewCount: number;
  newOrUpdatedReviewsCount: number;
  syncedAt: string;
  message: string;
}

const REVIEWS_COLLECTION = 'reviews';
const TRUCKS_COLLECTION = 'trucks';

import { reviewSyncService } from './reviewSyncService';

/**
 * Synchronize Google Places and Yelp Fusion reviews for a single food truck and update Firestore
 */
export async function syncTruckReviews(truck: Truck): Promise<TruckReviewSyncResult> {
  if (!truck.id) {
    throw new Error('Truck ID is required for review synchronization');
  }

  try {
    const res = await reviewSyncService.syncAllPlatforms(truck);
    
    return {
      success: res.success,
      truckId: truck.id,
      truckName: truck.name,
      aggregateRating: res.updatedRating,
      totalReviewCount: res.totalReviewCount,
      newOrUpdatedReviewsCount: res.importedCount,
      syncedAt: new Date().toISOString(),
      message: res.message
    };
  } catch (err: any) {
    console.error(`[ReviewSyncWorker] Sync failed for ${truck.name}:`, err);
    throw err;
  }
}

// =========================================================================
// BACKGROUND WORKER SERVICE (SINGLETON)
// =========================================================================

type StateListener = (state: WorkerState) => void;

class ReviewSyncBackgroundWorker {
  private timerId: any = null;
  private listeners: Set<StateListener> = new Set();
  private state: WorkerState = {
    isRunning: false,
    isSyncing: false,
    lastRunTime: null,
    nextRunTime: null,
    lastError: null,
    totalSyncedTrucks: 0,
    totalSyncedReviews: 0,
    syncHistory: [],
    config: {
      pollIntervalMinutes: 30, // Periodic execution every 30 minutes by default
      autoSyncEnabled: true,
      maxReviewsPerFetch: 10,
      batchSize: 5
    }
  };

  /**
   * Start the background worker with a configurable polling interval
   */
  public start(intervalMinutes?: number): void {
    if (isQuotaExhausted()) {
      console.log('[ReviewSyncWorker] Skipping background review sync: free tier quota reached.');
      return;
    }

    if (intervalMinutes && intervalMinutes > 0) {
      this.state.config.pollIntervalMinutes = intervalMinutes;
    }

    if (this.timerId) {
      clearInterval(this.timerId);
    }

    this.state.isRunning = true;
    this.scheduleNextRun();
    this.notify();

    console.log(`[ReviewSyncWorker] Started background worker (poll interval: ${this.state.config.pollIntervalMinutes} mins)`);

    // Run immediate cycle in background if not recently executed
    if (!this.state.lastRunTime) {
      this.runSyncCycle().catch((err) => {
        if (!isQuotaError(err)) {
          console.warn('[ReviewSyncWorker] Initial sync cycle failed:', err);
        }
      });
    }

    // Automated periodic setInterval polling loop disabled to prevent background Firestore read spikes.
    // Review synchronization runs on-demand when requested by owners.
  }

  /**
   * Stop the background worker
   */
  public stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.state.isRunning = false;
    this.state.nextRunTime = null;
    this.notify();
    console.log('[ReviewSyncWorker] Stopped background worker');
  }

  /**
   * Update configuration dynamically
   */
  public configure(newConfig: Partial<WorkerConfig>): void {
    this.state.config = { ...this.state.config, ...newConfig };
    if (this.state.isRunning) {
      this.start(this.state.config.pollIntervalMinutes);
    } else {
      this.notify();
    }
  }

  /**
   * Force trigger an immediate sync cycle for all trucks or a specific truck
   */
  public async triggerSyncNow(targetTruckId?: string): Promise<SyncJobRecord[]> {
    return this.runSyncCycle(targetTruckId);
  }

  /**
   * Internal execution cycle
   */
  private async runSyncCycle(targetTruckId?: string): Promise<SyncJobRecord[]> {
    if (this.state.isSyncing) {
      console.log('[ReviewSyncWorker] Cycle already in progress, skipping duplicate run.');
      return [];
    }

    if (isQuotaExhausted()) {
      this.stop();
      return [];
    }

    this.state.isSyncing = true;
    this.state.lastError = null;
    this.notify();

    const jobs: SyncJobRecord[] = [];

    try {
      let targetTrucks: Truck[] = [];

      if (targetTruckId) {
        const truckSnap = await getDoc(doc(db, TRUCKS_COLLECTION, targetTruckId));
        if (truckSnap.exists()) {
          targetTrucks = [{ id: truckSnap.id, ...truckSnap.data() } as Truck];
        }
      } else {
        // Fetch all active food trucks in Firestore
        const q = query(collection(db, TRUCKS_COLLECTION));
        const snap = await getDocs(q);
        targetTrucks = snap.docs.map(d => ({ id: d.id, ...d.data() } as Truck));
      }

      console.log(`[ReviewSyncWorker] Executing sync cycle across ${targetTrucks.length} food truck(s)...`);

      for (const truck of targetTrucks) {
        // Respect auto import setting if configured
        if (truck.syncAutoImportEnabled === false && !targetTruckId) {
          continue;
        }

        try {
          const syncRes = await syncTruckReviews(truck);
          const jobRecord: SyncJobRecord = {
            id: `job_${Date.now()}_${truck.id}`,
            truckId: truck.id,
            truckName: truck.name,
            timestamp: new Date().toISOString(),
            status: syncRes.success ? 'success' : 'partial',
            googleImported: syncRes.googleResult?.importedCount || 0,
            yelpImported: syncRes.yelpResult?.importedCount || 0,
            totalCount: syncRes.totalReviewCount,
            message: syncRes.message
          };

          jobs.push(jobRecord);
          this.state.totalSyncedReviews += (jobRecord.googleImported + jobRecord.yelpImported);
        } catch (truckErr: any) {
          const failedJob: SyncJobRecord = {
            id: `job_${Date.now()}_${truck.id}`,
            truckId: truck.id,
            truckName: truck.name,
            timestamp: new Date().toISOString(),
            status: 'failed',
            googleImported: 0,
            yelpImported: 0,
            totalCount: 0,
            message: `Failed to sync reviews for ${truck.name}`,
            error: truckErr?.message || String(truckErr)
          };
          jobs.push(failedJob);
        }
      }

      this.state.totalSyncedTrucks += jobs.filter(j => j.status !== 'failed').length;
      this.state.lastRunTime = new Date().toISOString();
      this.state.syncHistory = [...jobs, ...this.state.syncHistory].slice(0, 30);
      this.scheduleNextRun();
    } catch (cycleErr: any) {
      if (isQuotaError(cycleErr)) {
        markQuotaExhausted();
        this.stop();
        console.warn('[ReviewSyncWorker] Free tier quota reached. Worker paused.');
        this.state.lastError = 'Daily Firestore free tier quota reached.';
      } else {
        console.error('[ReviewSyncWorker] Sync cycle encountered error:', cycleErr);
        this.state.lastError = cycleErr?.message || 'Unknown review sync error';
      }
    } finally {
      this.state.isSyncing = false;
      this.notify();
    }

    return jobs;
  }

  private scheduleNextRun(): void {
    if (this.state.isRunning) {
      const nextMs = Date.now() + (this.state.config.pollIntervalMinutes * 60 * 1000);
      this.state.nextRunTime = new Date(nextMs).toISOString();
    } else {
      this.state.nextRunTime = null;
    }
  }

  public getState(): WorkerState {
    return { ...this.state };
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const currentState = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(currentState);
      } catch (err) {
        console.error('[ReviewSyncWorker] Listener dispatch error:', err);
      }
    });
  }
}

// Global Singleton instance of the background worker
export const reviewSyncWorker = new ReviewSyncBackgroundWorker();

// NOTE: Background auto-sync is disabled on startup to conserve daily Firestore free-tier writes.
// Users can manually trigger review synchronization via the OwnerReviewSyncTab dashboard.
