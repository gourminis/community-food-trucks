import { cateringService } from './cateringService';
import { scheduleService } from './scheduleService';
import { subscriptionService } from './subscriptionService';
import { reviewService, isSeededReview } from './reviewService';
import { locationService } from './locationService';
import { truckService } from './truckService';
import { CateringInvoice, Schedule, TruckSubscription, Review, Truck } from '../types';
import { collection, doc, deleteDoc, getDocs } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { handleFirestoreError, OperationType } from '../hooks/useFirestore';

export type AnalyticsTimeframe = '7d' | '30d' | '90d' | 'all';

export interface LiveSaleRecord {
  id: string;
  truckId?: string;
  truckName?: string;
  amount: number;
  subtotal?: number;
  stateTax?: number;
  localTax?: number;
  status: string;
  paymentMethod?: string;
  itemsCount?: number;
  date?: string;
  createdAt?: any;
  clientName?: string;
}

export interface LiveShiftRecord {
  id: string;
  truckId?: string;
  truckName?: string;
  locationId?: string;
  locationName?: string;
  date: string;
  timeSlot?: string;
  startTime?: string;
  endTime?: string;
  status: string;
  fee?: number;
  createdAt?: any;
}

export interface LiveUserRecord {
  id: string;
  uid?: string;
  email: string;
  name?: string;
  role: string;
  emailVerified?: boolean;
  isPro?: boolean;
  createdAt?: any;
}

export interface LiveReviewRecord {
  id: string;
  truckId?: string;
  truckName?: string;
  authorName?: string;
  rating: number;
  comment?: string;
  isVerified?: boolean;
  source?: 'google' | 'local';
  createdAt?: any;
}

export interface PlatformFirestoreMetrics {
  timeframe: AnalyticsTimeframe;
  lastRefreshedAt: string;
  hasActivity: boolean;
  sales: {
    totalRevenueCollected: number;
    totalInvoiced: number;
    outstandingReceivables: number;
    averageTicketSize: number;
    paidSalesCount: number;
    pendingSalesCount: number;
    stateSalesTaxCollected: number;
    localSalesTaxCollected: number;
    revenueTimeSeries: { label: string; date: string; revenue: number; orders: number; catering: number }[];
    recentSales: LiveSaleRecord[];
  };
  shifts: {
    totalShifts: number;
    confirmedShifts: number;
    pendingShifts: number;
    completedShifts: number;
    upcomingShiftsCount: number;
    topLocations: { locationId: string; locationName: string; count: number; percentage: number }[];
    timeSlotDistribution: { slot: string; count: number }[];
    shiftDayDistribution: { day: string; count: number }[];
    recentShifts: LiveShiftRecord[];
  };
  users: {
    totalUsers: number;
    verifiedUsersCount: number;
    roleBreakdown: { role: string; label: string; count: number; percentage: number }[];
    growthHistory: { label: string; date: string; total: number; newUsers: number }[];
    recentUsers: LiveUserRecord[];
  };
  reviews: {
    totalReviews: number;
    averageRating: number;
    ratingBreakdown: { stars: number; count: number; percentage: number }[];
    googleMapsReviewsCount: number;
    localReviewsCount: number;
    verifiedCustomerPct: number;
    recentReviews: LiveReviewRecord[];
  };
}

export interface SalesAnalytics {
  totalRevenueCollected: number;
  totalInvoiced: number;
  outstandingReceivables: number;
  averageTicketSize: number;
  paidInvoicesCount: number;
  pendingInvoicesCount: number;
  stateSalesTaxCollected: number;
  localSalesTaxCollected: number;
  revenueTimeSeries: { label: string; date: string; revenue: number; orders: number; catering: number }[];
  pipelineValue: number;
  bidsSubmittedCount: number;
  bidsAwardedCount: number;
  bidWinRatePct: number;
  recentInvoices: CateringInvoice[];
}

export interface ShiftsAnalytics {
  totalBookings: number;
  confirmedShifts: number;
  pendingApprovalShifts: number;
  completedPastShifts: number;
  upcomingShiftsCount: number;
  topLocations: { locationId: string; locationName: string; count: number; percentage: number }[];
  timeSlotDistribution: { slot: string; count: number }[];
  shiftDayDistribution: { day: string; count: number }[];
  recentShifts: (Schedule & { locationName?: string })[];
}

export interface SubscribersAnalytics {
  activeSubscribersCount: number;
  totalSubscribersCount: number;
  growthRate30DaysPct: number;
  notifyOnLocationUpdateCount: number;
  growthHistory: { label: string; date: string; total: number; newSubscribers: number }[];
  subscribersList: TruckSubscription[];
}

export interface ReviewsAnalytics {
  totalReviews: number;
  averageRating: number;
  ratingBreakdown: { stars: number; count: number; percentage: number }[];
  googleMapsReviewsCount: number;
  localReviewsCount: number;
  verifiedCustomerPct: number;
  recentReviews: Review[];
}

export interface RealTruckAnalytics {
  truckId: string;
  truckName: string;
  isConsolidated?: boolean;
  timeframe: AnalyticsTimeframe;
  lastRefreshedAt: string;
  hasActivity: boolean;
  sales: SalesAnalytics;
  shifts: ShiftsAnalytics;
  subscribers: SubscribersAnalytics;
  reviews: ReviewsAnalytics;
}

// Safe date parser for Firestore Timestamps, strings, numbers, or Dates
function parseDate(val: any): Date | null {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

// Helper to check if a date falls within timeframe
function isDateInTimeframe(dateVal: any, timeframe: AnalyticsTimeframe, allowFuture = false): boolean {
  if (!dateVal) return false;
  if (timeframe === 'all') return true;

  const date = parseDate(dateVal);
  if (!date) return false;

  const now = new Date();
  const daysDiff = (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24);

  if (timeframe === '7d') {
    return allowFuture ? (daysDiff >= -7 && daysDiff <= 7) : (daysDiff >= -1 && daysDiff <= 7);
  }
  if (timeframe === '30d') {
    return allowFuture ? (daysDiff >= -30 && daysDiff <= 30) : (daysDiff >= -1 && daysDiff <= 30);
  }
  if (timeframe === '90d') {
    return allowFuture ? (daysDiff >= -90 && daysDiff <= 90) : (daysDiff >= -1 && daysDiff <= 90);
  }
  return true;
}

// Generate empty time buckets for the given timeframe
function generateEmptyTimeBuckets(timeframe: AnalyticsTimeframe): { label: string; date: string }[] {
  const buckets: { label: string; date: string }[] = [];
  const now = new Date();

  if (timeframe === '7d') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
      buckets.push({ label, date: dateStr });
    }
  } else if (timeframe === '30d') {
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.push({ label, date: dateStr });
    }
  } else if (timeframe === '90d') {
    for (let i = 89; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.push({ label, date: dateStr });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      buckets.push({ label, date: dateStr });
    }
  }

  return buckets;
}

export const analyticsAggregationService = {
  /**
   * Calculate full real telemetry metrics for a single food truck
   */
  async calculateTruckAnalytics(
    truck: Truck | { id: string; name: string },
    timeframe: AnalyticsTimeframe = '30d'
  ): Promise<RealTruckAnalytics> {
    const truckId = truck.id;

    // Parallel fetch from genuine platform data streams
    const [invoicesResult, dispatchedResult, schedulesResult, subscriptionsResult, reviewsResult, locationsResult] = 
      await Promise.allSettled([
        cateringService.getInvoicesForTruck(truckId),
        cateringService.getDispatchedRequestsForTruck(truckId),
        scheduleService.getSchedulesByTruck(truckId),
        subscriptionService.getSubscriptionsByTruck(truckId),
        reviewService.getReviewsForTruck(truckId),
        locationService.getAllLocations({ includeClosed: true, includeArchived: true })
      ]);

    const invoices: CateringInvoice[] = invoicesResult.status === 'fulfilled' ? invoicesResult.value : [];
    const dispatched = dispatchedResult.status === 'fulfilled' ? dispatchedResult.value : [];
    const schedules: Schedule[] = schedulesResult.status === 'fulfilled' ? schedulesResult.value : [];
    const subscriptions: TruckSubscription[] = subscriptionsResult.status === 'fulfilled' ? subscriptionsResult.value : [];
    const reviews: Review[] = reviewsResult.status === 'fulfilled' ? reviewsResult.value : [];
    const locations = locationsResult.status === 'fulfilled' ? locationsResult.value : [];

    // Map location names for easy lookup
    const locationNameMap = new Map<string, string>();
    locations.forEach(loc => locationNameMap.set(loc.id, loc.name));

    // -------------------------------------------------------------
    // 1. SALES & REVENUE TELEMETRY
    // -------------------------------------------------------------
    const filteredInvoices = invoices.filter(inv => {
      const dateToTest = inv.eventDate || (typeof inv.createdAt === 'string' ? inv.createdAt : null);
      return isDateInTimeframe(dateToTest, timeframe);
    });

    let totalRevenueCollected = 0;
    let totalInvoiced = 0;
    let paidInvoicesCount = 0;
    let pendingInvoicesCount = 0;
    let stateSalesTaxCollected = 0;
    let localSalesTaxCollected = 0;

    filteredInvoices.forEach(inv => {
      if (inv.status === 'VOID') return;

      const total = Number(inv.totalAmount) || 0;
      totalInvoiced += total;

      const taxAmount = Number(inv.taxAmount) || 0;
      const stateRate = Number(inv.stateTaxRatePct ?? 6.5);
      const totalTaxRate = Number(inv.taxRatePct || 10.3);
      const stateRatio = totalTaxRate > 0 ? (stateRate / totalTaxRate) : 0.63;

      if (inv.status === 'PAID_IN_FULL' || inv.status === 'paid') {
        totalRevenueCollected += total;
        paidInvoicesCount++;
        stateSalesTaxCollected += taxAmount * stateRatio;
        localSalesTaxCollected += taxAmount * (1 - stateRatio);
      } else if (inv.status === 'DEPOSIT_PAID') {
        const deposit = Number(inv.depositDueAmount) || 0;
        totalRevenueCollected += deposit;
        const depositRatio = total > 0 ? deposit / total : 0.5;
        stateSalesTaxCollected += (taxAmount * depositRatio) * stateRatio;
        localSalesTaxCollected += (taxAmount * depositRatio) * (1 - stateRatio);
        pendingInvoicesCount++;
      } else {
        pendingInvoicesCount++;
      }
    });

    const outstandingReceivables = Math.max(0, totalInvoiced - totalRevenueCollected);
    const averageTicketSize = paidInvoicesCount > 0 ? Number((totalRevenueCollected / paidInvoicesCount).toFixed(2)) : 0;

    // Pipeline: Bids & RFPs
    let pipelineValue = 0;
    let bidsSubmittedCount = 0;
    let bidsAwardedCount = 0;

    dispatched.forEach(item => {
      if (item.existingBid) {
        bidsSubmittedCount++;
        const bidPrice = Number(item.existingBid.totalBidAmount) || 0;
        if (item.computedState === 'AWARDED' || item.existingBid.status === 'SELECTED') {
          bidsAwardedCount++;
        } else if (item.computedState === 'SUBMITTED' || item.existingBid.status === 'SUBMITTED') {
          pipelineValue += bidPrice;
        }
      }
    });

    const bidWinRatePct = bidsSubmittedCount > 0 
      ? Number(((bidsAwardedCount / bidsSubmittedCount) * 100).toFixed(1)) 
      : 0;

    // Build Time Series for Revenue
    const timeBuckets = generateEmptyTimeBuckets(timeframe);
    const timeSeriesMap = new Map<string, { label: string; date: string; revenue: number; orders: number; catering: number }>();
    timeBuckets.forEach(b => {
      timeSeriesMap.set(b.date, { label: b.label, date: b.date, revenue: 0, orders: 0, catering: 0 });
    });

    filteredInvoices.forEach(inv => {
      if (inv.status === 'VOID') return;
      const rawDate = inv.eventDate || (typeof inv.createdAt === 'string' ? inv.createdAt : null);
      if (!rawDate) return;

      const dateKey = timeframe === 'all' 
        ? rawDate.substring(0, 7) // YYYY-MM
        : rawDate.substring(0, 10); // YYYY-MM-DD

      const bucket = timeSeriesMap.get(dateKey);
      if (bucket) {
        const rev = (inv.status === 'PAID_IN_FULL' || inv.status === 'paid')
          ? Number(inv.totalAmount) || 0
          : (inv.status === 'DEPOSIT_PAID' ? Number(inv.depositDueAmount) || 0 : 0);

        bucket.revenue += rev;
        bucket.catering += rev;
        if (rev > 0) bucket.orders += 1;
      }
    });

    const revenueTimeSeries = Array.from(timeSeriesMap.values());

    // -------------------------------------------------------------
    // 2. SHIFTS & SPOT UTILIZATION TELEMETRY
    // -------------------------------------------------------------
    const filteredSchedules = schedules.filter(s => isDateInTimeframe(s.date, timeframe));
    const nowIso = new Date().toISOString().split('T')[0];

    let confirmedShifts = 0;
    let pendingApprovalShifts = 0;
    let completedPastShifts = 0;
    let upcomingShiftsCount = 0;

    const locationCountMap = new Map<string, number>();
    const slotCountMap = new Map<string, number>([
      ['Lunch', 0],
      ['Dinner', 0],
      ['Full Day', 0],
      ['Other', 0]
    ]);
    const dayOfWeekCountMap = new Map<string, number>([
      ['Mon', 0], ['Tue', 0], ['Wed', 0], ['Thu', 0], ['Fri', 0], ['Sat', 0], ['Sun', 0]
    ]);

    filteredSchedules.forEach(sched => {
      const isPast = sched.date < nowIso;
      if (sched.status === 'confirmed') {
        confirmedShifts++;
        if (isPast) completedPastShifts++;
        else upcomingShiftsCount++;
      } else if (sched.status === 'pending' || sched.status === 'pending_approval' || !sched.status) {
        pendingApprovalShifts++;
        if (!isPast) upcomingShiftsCount++;
      } else if (sched.status === 'completed') {
        completedPastShifts++;
      }

      // Location counts
      const locId = sched.locationId || 'unknown';
      locationCountMap.set(locId, (locationCountMap.get(locId) || 0) + 1);

      // Time Slot
      const slot = sched.targetTimeSlot?.toLowerCase() || '';
      if (slot.includes('lunch') || (sched.startTime && parseInt(sched.startTime) < 15)) {
        slotCountMap.set('Lunch', (slotCountMap.get('Lunch') || 0) + 1);
      } else if (slot.includes('dinner') || (sched.startTime && parseInt(sched.startTime) >= 15)) {
        slotCountMap.set('Dinner', (slotCountMap.get('Dinner') || 0) + 1);
      } else if (slot.includes('full')) {
        slotCountMap.set('Full Day', (slotCountMap.get('Full Day') || 0) + 1);
      } else {
        slotCountMap.set('Other', (slotCountMap.get('Other') || 0) + 1);
      }

      // Day of week
      if (sched.date) {
        const d = new Date(sched.date + 'T12:00:00');
        if (!isNaN(d.getTime())) {
          const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
          if (dayOfWeekCountMap.has(dayName)) {
            dayOfWeekCountMap.set(dayName, (dayOfWeekCountMap.get(dayName) || 0) + 1);
          }
        }
      }
    });

    const topLocations = Array.from(locationCountMap.entries())
      .map(([locId, count]) => ({
        locationId: locId,
        locationName: locationNameMap.get(locId) || (locId === 'unknown' ? 'Unassigned Location' : `Location #${locId.slice(-4)}`),
        count,
        percentage: filteredSchedules.length > 0 ? Number(((count / filteredSchedules.length) * 100).toFixed(0)) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const timeSlotDistribution = Array.from(slotCountMap.entries()).map(([slot, count]) => ({ slot, count }));
    const shiftDayDistribution = Array.from(dayOfWeekCountMap.entries()).map(([day, count]) => ({ day, count }));

    const recentShifts = [...filteredSchedules]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 10)
      .map(s => ({
        ...s,
        locationName: locationNameMap.get(s.locationId) || 'Host Location'
      }));

    // -------------------------------------------------------------
    // 3. SUBSCRIBERS & AUDIENCE TELEMETRY
    // -------------------------------------------------------------
    const activeSubscribers = subscriptions.filter(s => s.active !== false);
    const activeSubscribersCount = activeSubscribers.length;
    const totalSubscribersCount = subscriptions.length;
    const notifyOnLocationUpdateCount = subscriptions.filter(s => s.notifyOnLocationUpdate).length;

    // 30-day subscriber growth
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const newInLast30 = subscriptions.filter(s => {
      const createdAt = parseDate(s.createdAt);
      return createdAt && createdAt >= thirtyDaysAgo;
    }).length;

    const baseCount = Math.max(1, activeSubscribersCount - newInLast30);
    const growthRate30DaysPct = activeSubscribersCount > 0 
      ? Number(((newInLast30 / baseCount) * 100).toFixed(1)) 
      : 0;

    // Cumulative growth history
    const growthBuckets = generateEmptyTimeBuckets(timeframe);
    let runningTotal = 0;
    const growthHistory = growthBuckets.map(b => {
      const newSubsForDay = subscriptions.filter(s => {
        const createdAt = parseDate(s.createdAt);
        if (!createdAt) return false;
        const dStr = createdAt.toISOString().split('T')[0];
        return dStr === b.date;
      }).length;

      runningTotal += newSubsForDay;
      return {
        label: b.label,
        date: b.date,
        total: runningTotal,
        newSubscribers: newSubsForDay
      };
    });

    if (activeSubscribersCount > 0 && growthHistory.length > 0) {
      const last = growthHistory[growthHistory.length - 1];
      if (last.total === 0) {
        last.total = activeSubscribersCount;
      }
    }

    // -------------------------------------------------------------
    // 4. REVIEWS & REPUTATION TELEMETRY
    // -------------------------------------------------------------
    const totalReviews = reviews.length;
    const averageRating = totalReviews > 0
      ? Number((reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews).toFixed(1))
      : 0;

    const starCounts = [0, 0, 0, 0, 0];
    let googleMapsReviewsCount = 0;
    let localReviewsCount = 0;
    let verifiedCount = 0;

    reviews.forEach(r => {
      const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
      starCounts[star - 1]++;

      if (r.source === 'google') googleMapsReviewsCount++;
      else localReviewsCount++;

      if (r.isVerified) verifiedCount++;
    });

    const ratingBreakdown = [5, 4, 3, 2, 1].map(stars => ({
      stars,
      count: starCounts[stars - 1],
      percentage: totalReviews > 0 ? Number(((starCounts[stars - 1] / totalReviews) * 100).toFixed(0)) : 0
    }));

    const verifiedCustomerPct = totalReviews > 0
      ? Number(((verifiedCount / totalReviews) * 100).toFixed(0))
      : 0;

    const recentReviews = [...reviews]
      .sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      })
      .slice(0, 10);

    // -------------------------------------------------------------
    // COMBINED RESULT CONTRACT
    // -------------------------------------------------------------
    const hasActivity = totalInvoiced > 0 || filteredSchedules.length > 0 || activeSubscribersCount > 0 || totalReviews > 0;

    return {
      truckId,
      truckName: truck.name || 'Food Truck',
      isConsolidated: false,
      timeframe,
      lastRefreshedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }),
      hasActivity,
      sales: {
        totalRevenueCollected: Number(totalRevenueCollected.toFixed(2)),
        totalInvoiced: Number(totalInvoiced.toFixed(2)),
        outstandingReceivables: Number(outstandingReceivables.toFixed(2)),
        averageTicketSize,
        paidInvoicesCount,
        pendingInvoicesCount,
        stateSalesTaxCollected: Number(stateSalesTaxCollected.toFixed(2)),
        localSalesTaxCollected: Number(localSalesTaxCollected.toFixed(2)),
        revenueTimeSeries,
        pipelineValue: Number(pipelineValue.toFixed(2)),
        bidsSubmittedCount,
        bidsAwardedCount,
        bidWinRatePct,
        recentInvoices: filteredInvoices.slice(0, 10)
      },
      shifts: {
        totalBookings: filteredSchedules.length,
        confirmedShifts,
        pendingApprovalShifts,
        completedPastShifts,
        upcomingShiftsCount,
        topLocations,
        timeSlotDistribution,
        shiftDayDistribution,
        recentShifts
      },
      subscribers: {
        activeSubscribersCount,
        totalSubscribersCount,
        growthRate30DaysPct,
        notifyOnLocationUpdateCount,
        growthHistory,
        subscribersList: subscriptions.slice(0, 20)
      },
      reviews: {
        totalReviews,
        averageRating,
        ratingBreakdown,
        googleMapsReviewsCount,
        localReviewsCount,
        verifiedCustomerPct,
        recentReviews
      }
    };
  },

  /**
   * Consolidate metrics across multiple trucks owned by the operator
   */
  async calculateConsolidatedAnalytics(
    trucks: Truck[],
    timeframe: AnalyticsTimeframe = '30d'
  ): Promise<RealTruckAnalytics> {
    if (trucks.length === 0) {
      return this.calculateTruckAnalytics({ id: 'none', name: 'No Trucks' }, timeframe);
    }

    if (trucks.length === 1) {
      return this.calculateTruckAnalytics(trucks[0], timeframe);
    }

    const individualAnalytics = await Promise.all(
      trucks.map(truck => this.calculateTruckAnalytics(truck, timeframe))
    );

    let totalRevenueCollected = 0;
    let totalInvoiced = 0;
    let outstandingReceivables = 0;
    let paidInvoicesCount = 0;
    let pendingInvoicesCount = 0;
    let stateSalesTaxCollected = 0;
    let localSalesTaxCollected = 0;
    let pipelineValue = 0;
    let bidsSubmittedCount = 0;
    let bidsAwardedCount = 0;

    let totalBookings = 0;
    let confirmedShifts = 0;
    let pendingApprovalShifts = 0;
    let completedPastShifts = 0;
    let upcomingShiftsCount = 0;

    let activeSubscribersCount = 0;
    let totalSubscribersCount = 0;
    let notifyOnLocationUpdateCount = 0;

    let totalReviews = 0;
    let weightedRatingSum = 0;
    let googleMapsReviewsCount = 0;
    let localReviewsCount = 0;

    const locationMap = new Map<string, { locationId: string; locationName: string; count: number }>();
    const timeSlotMap = new Map<string, number>([
      ['Lunch', 0], ['Dinner', 0], ['Full Day', 0], ['Other', 0]
    ]);
    const dayMap = new Map<string, number>([
      ['Mon', 0], ['Tue', 0], ['Wed', 0], ['Thu', 0], ['Fri', 0], ['Sat', 0], ['Sun', 0]
    ]);
    const starCounts = [0, 0, 0, 0, 0];

    const allInvoices: CateringInvoice[] = [];
    const allShifts: (Schedule & { locationName?: string })[] = [];
    const allReviews: Review[] = [];
    const allSubscribers: TruckSubscription[] = [];

    const revenueTimeSeriesMap = new Map<string, { label: string; date: string; revenue: number; orders: number; catering: number }>();
    const growthHistoryMap = new Map<string, { label: string; date: string; total: number; newSubscribers: number }>();

    individualAnalytics.forEach(t => {
      totalRevenueCollected += t.sales.totalRevenueCollected;
      totalInvoiced += t.sales.totalInvoiced;
      outstandingReceivables += t.sales.outstandingReceivables;
      paidInvoicesCount += t.sales.paidInvoicesCount;
      pendingInvoicesCount += t.sales.pendingInvoicesCount;
      stateSalesTaxCollected += t.sales.stateSalesTaxCollected;
      localSalesTaxCollected += t.sales.localSalesTaxCollected;
      pipelineValue += t.sales.pipelineValue;
      bidsSubmittedCount += t.sales.bidsSubmittedCount;
      bidsAwardedCount += t.sales.bidsAwardedCount;
      allInvoices.push(...t.sales.recentInvoices);

      t.sales.revenueTimeSeries.forEach(point => {
        const existing = revenueTimeSeriesMap.get(point.date) || { label: point.label, date: point.date, revenue: 0, orders: 0, catering: 0 };
        existing.revenue += point.revenue;
        existing.orders += point.orders;
        existing.catering += point.catering;
        revenueTimeSeriesMap.set(point.date, existing);
      });

      totalBookings += t.shifts.totalBookings;
      confirmedShifts += t.shifts.confirmedShifts;
      pendingApprovalShifts += t.shifts.pendingApprovalShifts;
      completedPastShifts += t.shifts.completedPastShifts;
      upcomingShiftsCount += t.shifts.upcomingShiftsCount;
      allShifts.push(...t.shifts.recentShifts);

      t.shifts.topLocations.forEach(loc => {
        const prev = locationMap.get(loc.locationId) || { locationId: loc.locationId, locationName: loc.locationName, count: 0 };
        prev.count += loc.count;
        locationMap.set(loc.locationId, prev);
      });

      t.shifts.timeSlotDistribution.forEach(ts => {
        timeSlotMap.set(ts.slot, (timeSlotMap.get(ts.slot) || 0) + ts.count);
      });

      t.shifts.shiftDayDistribution.forEach(sd => {
        dayMap.set(sd.day, (dayMap.get(sd.day) || 0) + sd.count);
      });

      activeSubscribersCount += t.subscribers.activeSubscribersCount;
      totalSubscribersCount += t.subscribers.totalSubscribersCount;
      notifyOnLocationUpdateCount += t.subscribers.notifyOnLocationUpdateCount;
      allSubscribers.push(...t.subscribers.subscribersList);

      t.subscribers.growthHistory.forEach(g => {
        const existing = growthHistoryMap.get(g.date) || { label: g.label, date: g.date, total: 0, newSubscribers: 0 };
        existing.total += g.total;
        existing.newSubscribers += g.newSubscribers;
        growthHistoryMap.set(g.date, existing);
      });

      totalReviews += t.reviews.totalReviews;
      weightedRatingSum += t.reviews.averageRating * t.reviews.totalReviews;
      googleMapsReviewsCount += t.reviews.googleMapsReviewsCount;
      localReviewsCount += t.reviews.localReviewsCount;
      allReviews.push(...t.reviews.recentReviews);

      t.reviews.ratingBreakdown.forEach(rb => {
        starCounts[rb.stars - 1] += rb.count;
      });
    });

    const averageRating = totalReviews > 0 ? Number((weightedRatingSum / totalReviews).toFixed(1)) : 0;
    const averageTicketSize = paidInvoicesCount > 0 ? Number((totalRevenueCollected / paidInvoicesCount).toFixed(2)) : 0;
    const bidWinRatePct = bidsSubmittedCount > 0 ? Number(((bidsAwardedCount / bidsSubmittedCount) * 100).toFixed(1)) : 0;

    const topLocations = Array.from(locationMap.values())
      .map(loc => ({
        locationId: loc.locationId,
        locationName: loc.locationName,
        count: loc.count,
        percentage: totalBookings > 0 ? Number(((loc.count / totalBookings) * 100).toFixed(0)) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const ratingBreakdown = [5, 4, 3, 2, 1].map(stars => ({
      stars,
      count: starCounts[stars - 1],
      percentage: totalReviews > 0 ? Number(((starCounts[stars - 1] / totalReviews) * 100).toFixed(0)) : 0
    }));

    const verifiedCount = allReviews.filter(r => r.isVerified).length;
    const verifiedCustomerPct = totalReviews > 0 ? Number(((verifiedCount / totalReviews) * 100).toFixed(0)) : 0;

    return {
      truckId: 'all-consolidated',
      truckName: `All Trucks (${trucks.length} Units Consolidated)`,
      isConsolidated: true,
      timeframe,
      lastRefreshedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }),
      hasActivity: totalInvoiced > 0 || totalBookings > 0 || activeSubscribersCount > 0 || totalReviews > 0,
      sales: {
        totalRevenueCollected: Number(totalRevenueCollected.toFixed(2)),
        totalInvoiced: Number(totalInvoiced.toFixed(2)),
        outstandingReceivables: Number(outstandingReceivables.toFixed(2)),
        averageTicketSize,
        paidInvoicesCount,
        pendingInvoicesCount,
        stateSalesTaxCollected: Number(stateSalesTaxCollected.toFixed(2)),
        localSalesTaxCollected: Number(localSalesTaxCollected.toFixed(2)),
        revenueTimeSeries: Array.from(revenueTimeSeriesMap.values()),
        pipelineValue: Number(pipelineValue.toFixed(2)),
        bidsSubmittedCount,
        bidsAwardedCount,
        bidWinRatePct,
        recentInvoices: allInvoices.slice(0, 10)
      },
      shifts: {
        totalBookings,
        confirmedShifts,
        pendingApprovalShifts,
        completedPastShifts,
        upcomingShiftsCount,
        topLocations,
        timeSlotDistribution: Array.from(timeSlotMap.entries()).map(([slot, count]) => ({ slot, count })),
        shiftDayDistribution: Array.from(dayMap.entries()).map(([day, count]) => ({ day, count })),
        recentShifts: allShifts.slice(0, 10)
      },
      subscribers: {
        activeSubscribersCount,
        totalSubscribersCount,
        growthRate30DaysPct: 0,
        notifyOnLocationUpdateCount,
        growthHistory: Array.from(growthHistoryMap.values()),
        subscribersList: allSubscribers.slice(0, 20)
      },
      reviews: {
        totalReviews,
        averageRating,
        ratingBreakdown,
        googleMapsReviewsCount,
        localReviewsCount,
        verifiedCustomerPct,
        recentReviews: allReviews.slice(0, 10)
      }
    };
  },

  /**
   * Aggregate platform-wide live telemetry from Firestore collections:
   * - Sales: 'sales', 'cateringInvoices', 'catering_invoices', 'transactions'
   * - Shifts: 'booking_requests', 'shift_schedules', 'shifts', 'schedules', 'bookings'
   * - Users: 'owners', 'users', 'truckSubscriptions', 'foodie_subscribers'
   * - Reviews: 'reviews' + 'trucks/{truckId}/reviews'
   */
  async calculatePlatformFirestoreMetrics(
    timeframe: AnalyticsTimeframe = '30d'
  ): Promise<PlatformFirestoreMetrics> {
    const rawSales: LiveSaleRecord[] = [];
    const rawShifts: LiveShiftRecord[] = [];
    const rawUsers: LiveUserRecord[] = [];
    const rawReviews: LiveReviewRecord[] = [];

    // 0. Build Lookup Maps for Trucks and Locations so every record resolves real names
    const truckNameMap = new Map<string, string>();
    const locationNameMap = new Map<string, string>();

    try {
      const [trucksSnap, locationsSnap] = await Promise.allSettled([
        getDocs(collection(db, 'trucks')),
        getDocs(collection(db, 'locations'))
      ]);
      if (trucksSnap.status === 'fulfilled') {
        trucksSnap.value.forEach(docSnap => {
          const d = docSnap.data();
          if (d.name) truckNameMap.set(docSnap.id, d.name);
        });
      }
      if (locationsSnap.status === 'fulfilled') {
        locationsSnap.value.forEach(docSnap => {
          const d = docSnap.data();
          if (d.name) locationNameMap.set(docSnap.id, d.name);
        });
      }
    } catch {
      // Non-blocking lookup map preload
    }

    const resolveDateIso = (val: any): string | undefined => {
      const parsed = parseDate(val);
      return parsed ? parsed.toISOString().split('T')[0] : (typeof val === 'string' && val.length >= 10 ? val.substring(0, 10) : undefined);
    };

    // 1. Fetch Sales & Ledger Transactions ('sales', 'cateringInvoices', 'catering_invoices', 'transactions')
    const seenSaleIds = new Set<string>();

    try {
      const salesSnap = await getDocs(collection(db, 'sales'));
      salesSnap.forEach(docSnap => {
        if (seenSaleIds.has(docSnap.id)) return;
        seenSaleIds.add(docSnap.id);
        const d = docSnap.data();
        const truckId = d.truckId || '';
        rawSales.push({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Food Truck POS',
          amount: Number(d.amount ?? d.total ?? d.totalAmount ?? 0),
          subtotal: Number(d.subtotal ?? d.amount ?? 0),
          stateTax: Number(d.stateTax ?? 0),
          localTax: Number(d.localTax ?? 0),
          status: String(d.status || 'completed').toLowerCase(),
          paymentMethod: d.paymentMethod || 'Square POS / Card',
          itemsCount: Number(d.itemsCount || 1),
          date: resolveDateIso(d.date || d.createdAt),
          createdAt: d.createdAt || d.date,
          clientName: d.clientName || d.customerName || 'Direct Customer'
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'sales');
    }

    const ingestInvoiceDoc = (docId: string, d: any) => {
      if (seenSaleIds.has(docId)) return;
      seenSaleIds.add(docId);
      const total = Number(d.totalAmount ?? d.amount ?? 0);
      const st = String(d.status || 'draft').toLowerCase();
      const stateRate = Number(d.stateTaxRatePct ?? 6.5);
      const totalTaxRate = Number(d.taxRatePct || 10.3);
      const stateRatio = totalTaxRate > 0 ? stateRate / totalTaxRate : 0.63;
      const tax = Number(d.taxAmount || 0);
      const truckId = d.truckId || '';

      rawSales.push({
        id: docId,
        truckId,
        truckName: d.truckName || truckNameMap.get(truckId) || 'Catering Vendor',
        amount: total,
        subtotal: Number(d.subtotal || (total - tax)),
        stateTax: tax > 0 ? tax * stateRatio : total * 0.065,
        localTax: tax > 0 ? tax * (1 - stateRatio) : total * 0.038,
        status: (st === 'paid_in_full' || st === 'paid' || st === 'deposit_paid' || st === 'settled') ? 'paid' : (st === 'void' || st === 'cancelled' ? 'void' : 'pending'),
        paymentMethod: d.paymentMethod || 'Catering Invoice / ACH',
        itemsCount: Array.isArray(d.lineItems) ? d.lineItems.length : 1,
        date: resolveDateIso(d.eventDate || d.createdAt),
        createdAt: d.createdAt || d.eventDate,
        clientName: d.clientName || d.contactName || 'Catering Client'
      });
    };

    try {
      const invoicesSnap = await getDocs(collection(db, 'cateringInvoices'));
      invoicesSnap.forEach(docSnap => ingestInvoiceDoc(docSnap.id, docSnap.data()));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'cateringInvoices');
    }

    try {
      const invoicesSnakeSnap = await getDocs(collection(db, 'catering_invoices'));
      invoicesSnakeSnap.forEach(docSnap => ingestInvoiceDoc(docSnap.id, docSnap.data()));
    } catch {
      // Non-fatal if snake_case collection is empty
    }

    try {
      const txSnap = await getDocs(collection(db, 'transactions'));
      txSnap.forEach(docSnap => {
        if (seenSaleIds.has(docSnap.id)) return;
        seenSaleIds.add(docSnap.id);
        const d = docSnap.data();
        const amt = Math.abs(Number(d.amount ?? d.totalAmount ?? 0));
        if (amt <= 0) return;
        const st = String(d.status || 'settled').toLowerCase();
        const truckId = d.truckId || '';
        const locId = d.locationId || '';
        const stateTax = Number(d.stateTax ?? (amt * 0.065));
        const localTax = Number(d.localTax ?? (amt * 0.038));

        rawSales.push({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || locationNameMap.get(locId) || 'Platform Ledger',
          amount: amt,
          subtotal: Number((amt - stateTax - localTax).toFixed(2)),
          stateTax: Number(stateTax.toFixed(2)),
          localTax: Number(localTax.toFixed(2)),
          status: (st === 'settled' || st === 'paid' || st === 'completed') ? 'paid' : (st === 'void' || st === 'refunded' ? 'void' : 'pending'),
          paymentMethod: d.type === 'spot_fee_settlement' ? 'Spot Fee Settlement' : (d.paymentMethod || d.type || 'Ledger Settlement'),
          itemsCount: 1,
          date: resolveDateIso(d.date || d.timestamp || d.createdAt),
          createdAt: d.timestamp || d.createdAt || d.date,
          clientName: d.description || locationNameMap.get(locId) || 'Spot Fee / Ledger'
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'transactions');
    }

    // 2. Fetch Shifts & Spot Bookings ('booking_requests', 'shift_schedules', 'shifts', 'schedules', 'bookings')
    const seenShiftIds = new Set<string>();
    const seenShiftKeys = new Set<string>();

    const pushUniqueShift = (shift: LiveShiftRecord) => {
      if (!shift.date || shift.status === 'cancelled' || shift.status === 'rejected') return;
      if (seenShiftIds.has(shift.id)) return;
      const compositeKey = `${shift.truckId || shift.truckName}|${shift.locationId || shift.locationName}|${shift.date}|${(shift.timeSlot || '').toLowerCase()}`;
      if (shift.truckId && shift.locationId && seenShiftKeys.has(compositeKey)) return;
      seenShiftIds.add(shift.id);
      if (shift.truckId && shift.locationId) seenShiftKeys.add(compositeKey);
      rawShifts.push(shift);
    };

    try {
      const bookingReqsSnap = await getDocs(collection(db, 'booking_requests'));
      bookingReqsSnap.forEach(docSnap => {
        const d = docSnap.data();
        if (d.requestType === 'rfp_catering_inquiry' || d.isCatering) return;
        const truckId = d.truckId || '';
        const locationId = d.locationId || '';
        const shiftDate = resolveDateIso(d.targetDate || d.date || d.createdAt);
        if (!shiftDate) return;

        pushUniqueShift({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Assigned Truck',
          locationId,
          locationName: d.locationName || locationNameMap.get(locationId) || 'Host Location',
          date: shiftDate,
          timeSlot: d.targetTimeSlot || d.timeSlot || d.shiftName || 'Lunch',
          startTime: d.startTime || '11:00 AM',
          endTime: d.endTime || '2:00 PM',
          status: String(d.status || 'confirmed').toLowerCase(),
          fee: Number(d.spotFee ?? d.fee ?? d.dailyFee ?? 0),
          createdAt: d.createdAt || shiftDate
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'booking_requests');
    }

    try {
      const shiftSchedulesSnap = await getDocs(collection(db, 'shift_schedules'));
      shiftSchedulesSnap.forEach(docSnap => {
        const d = docSnap.data();
        if (d.notes === 'Auto-opened spot shift' && !d.truckId) return;
        const truckId = d.truckId || '';
        const locationId = d.locationId || '';
        const shiftDate = resolveDateIso(d.date || d.targetDate || d.createdAt);
        if (!shiftDate) return;

        pushUniqueShift({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || (truckId ? `Truck #${truckId.slice(-4)}` : 'Open Spot'),
          locationId,
          locationName: d.locationName || locationNameMap.get(locationId) || (d.stallNumber ? `Stall #${d.stallNumber}` : 'Venue Hub'),
          date: shiftDate,
          timeSlot: d.shiftName || d.timeSlotKey || d.timeSlot || 'Lunch',
          startTime: d.startTime || '11:00 AM',
          endTime: d.endTime || '2:30 PM',
          status: String(d.status || 'confirmed').toLowerCase(),
          fee: Number(d.dailyFee ?? d.fee ?? 0),
          createdAt: d.createdAt || shiftDate
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'shift_schedules');
    }

    try {
      const shiftsSnap = await getDocs(collection(db, 'shifts'));
      shiftsSnap.forEach(docSnap => {
        const d = docSnap.data();
        const truckId = d.truckId || '';
        const locationId = d.locationId || '';
        const shiftDate = resolveDateIso(d.date || d.targetDate || d.createdAt);
        if (!shiftDate) return;

        pushUniqueShift({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Assigned Truck',
          locationId,
          locationName: d.locationName || locationNameMap.get(locationId) || 'Venue Location',
          date: shiftDate,
          timeSlot: d.timeSlot || d.shiftName || 'Lunch',
          startTime: d.startTime || '11:00 AM',
          endTime: d.endTime || '2:30 PM',
          status: String(d.status || 'confirmed').toLowerCase(),
          fee: Number(d.fee ?? d.dailyFee ?? 0),
          createdAt: d.createdAt || shiftDate
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'shifts');
    }

    try {
      const schedulesSnap = await getDocs(collection(db, 'schedules'));
      schedulesSnap.forEach(docSnap => {
        const d = docSnap.data();
        const truckId = d.truckId || '';
        const locationId = d.locationId || '';
        const shiftDate = resolveDateIso(d.date || d.targetDate || d.createdAt);
        if (!shiftDate) return;

        pushUniqueShift({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Scheduled Truck',
          locationId,
          locationName: d.locationName || locationNameMap.get(locationId) || 'Scheduled Location',
          date: shiftDate,
          timeSlot: d.targetTimeSlot || d.timeSlot || 'Lunch',
          startTime: d.startTime || '11:00 AM',
          endTime: d.endTime || '2:00 PM',
          status: String(d.status || 'confirmed').toLowerCase(),
          fee: Number(d.spotFee ?? d.fee ?? 0),
          createdAt: d.createdAt || shiftDate
        });
      });
    } catch {
      // Non-fatal
    }

    try {
      const bookingsSnap = await getDocs(collection(db, 'bookings'));
      bookingsSnap.forEach(docSnap => {
        const d = docSnap.data();
        const truckId = d.truckId || '';
        const locationId = d.locationId || '';
        const shiftDate = resolveDateIso(d.date || d.targetDate || d.createdAt);
        if (!shiftDate) return;

        pushUniqueShift({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Booked Truck',
          locationId,
          locationName: d.locationName || locationNameMap.get(locationId) || 'Booked Lot',
          date: shiftDate,
          timeSlot: d.timeSlot || 'Lunch',
          startTime: d.startTime || '11:00 AM',
          endTime: d.endTime || '2:30 PM',
          status: String(d.status || 'confirmed').toLowerCase(),
          fee: Number(d.fee ?? 0),
          createdAt: d.createdAt || shiftDate
        });
      });
    } catch {
      // Non-fatal
    }

    // 3. Fetch Users & Subscribers ('owners', 'users', 'truckSubscriptions', 'foodie_subscribers')
    const seenUserUids = new Set<string>();
    const seenUserEmails = new Set<string>();

    const pushUniqueUser = (u: LiveUserRecord) => {
      const emailLower = (u.email || '').toLowerCase().trim();
      const uid = u.uid || u.id;
      if ((uid && seenUserUids.has(uid)) || (emailLower && seenUserEmails.has(emailLower))) return;
      if (uid) seenUserUids.add(uid);
      if (emailLower) seenUserEmails.add(emailLower);
      rawUsers.push(u);
    };

    try {
      const ownersSnap = await getDocs(collection(db, 'owners'));
      ownersSnap.forEach(docSnap => {
        const d = docSnap.data();
        pushUniqueUser({
          id: docSnap.id,
          uid: d.uid || docSnap.id,
          email: d.email || '',
          name: d.name || d.displayName || (d.email ? d.email.split('@')[0] : 'Account Holder'),
          role: d.role || (d.isAdmin ? 'super_admin' : 'truck_owner'),
          emailVerified: Boolean(d.emailVerified ?? true),
          isPro: Boolean(d.isPro || d.isProMember),
          createdAt: d.createdAt || d.updatedAt
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'owners');
    }

    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      usersSnap.forEach(docSnap => {
        const d = docSnap.data();
        pushUniqueUser({
          id: docSnap.id,
          uid: d.uid || docSnap.id,
          email: d.email || '',
          name: d.name || d.displayName || (d.email ? d.email.split('@')[0] : 'User'),
          role: d.role || 'foodie',
          emailVerified: Boolean(d.emailVerified ?? true),
          isPro: Boolean(d.isPro || d.isProMember),
          createdAt: d.createdAt || d.updatedAt
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }

    try {
      const [truckSubsSnap, foodieSubsSnap] = await Promise.allSettled([
        getDocs(collection(db, 'truckSubscriptions')),
        getDocs(collection(db, 'foodie_subscribers'))
      ]);
      if (truckSubsSnap.status === 'fulfilled') {
        truckSubsSnap.value.forEach(docSnap => {
          const d = docSnap.data();
          if (d.active === false) return;
          pushUniqueUser({
            id: docSnap.id,
            uid: d.userId || docSnap.id,
            email: d.userEmail || d.email || '',
            name: d.userName || d.name || (d.userEmail ? d.userEmail.split('@')[0] : 'Alert Subscriber'),
            role: 'subscriber',
            emailVerified: true,
            isPro: false,
            createdAt: d.createdAt
          });
        });
      }
      if (foodieSubsSnap.status === 'fulfilled') {
        foodieSubsSnap.value.forEach(docSnap => {
          const d = docSnap.data();
          if (d.unsubscribed) return;
          pushUniqueUser({
            id: docSnap.id,
            uid: d.userId || docSnap.id,
            email: d.email || '',
            name: d.name || d.firstName || (d.email ? d.email.split('@')[0] : 'Foodie Subscriber'),
            role: 'subscriber',
            emailVerified: true,
            isPro: false,
            createdAt: d.createdAt || d.subscribedAt
          });
        });
      }
    } catch {
      // Non-fatal subscriber enrichment
    }

    // 4. Fetch Reviews ('reviews' + 'trucks/{truckId}/reviews')
    const seenReviewIds = new Set<string>();
    const pushUniqueReview = (rev: LiveReviewRecord) => {
      if (seenReviewIds.has(rev.id)) return;
      seenReviewIds.add(rev.id);
      rawReviews.push(rev);
    };

    try {
      const reviewsSnap = await getDocs(collection(db, 'reviews'));
      reviewsSnap.forEach(docSnap => {
        const d = docSnap.data();
        if (isSeededReview(docSnap.id, d)) {
          if (auth.currentUser) {
            deleteDoc(doc(db, 'reviews', docSnap.id)).catch(() => {});
          }
          return;
        }
        const truckId = d.truckId || '';
        pushUniqueReview({
          id: docSnap.id,
          truckId,
          truckName: d.truckName || truckNameMap.get(truckId) || 'Food Truck',
          authorName: d.authorName || d.userName || 'Verified Diner',
          rating: Number(d.rating || 5),
          comment: d.comment || d.reviewText || d.text || '',
          isVerified: Boolean(d.isVerified ?? true),
          source: (d.source === 'google' || d.googlePlaceId) ? 'google' : 'local',
          createdAt: d.createdAt
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'reviews');
    }

    // Also query subcollection reviews for known trucks
    try {
      const truckIds = Array.from(truckNameMap.keys());
      const subReviewSnaps = await Promise.allSettled(
        truckIds.map(tId => getDocs(collection(db, 'trucks', tId, 'reviews')))
      );
      subReviewSnaps.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          const tId = truckIds[idx];
          res.value.forEach(docSnap => {
            const d = docSnap.data();
            if (isSeededReview(docSnap.id, d)) {
              if (auth.currentUser) {
                deleteDoc(doc(db, 'trucks', tId, 'reviews', docSnap.id)).catch(() => {});
              }
              return;
            }
            pushUniqueReview({
              id: docSnap.id,
              truckId: tId,
              truckName: d.truckName || truckNameMap.get(tId) || 'Food Truck',
              authorName: d.authorName || d.userName || 'Verified Diner',
              rating: Number(d.rating || 5),
              comment: d.comment || d.reviewText || d.text || '',
              isVerified: Boolean(d.isVerified ?? true),
              source: (d.source === 'google' || d.googlePlaceId) ? 'google' : 'local',
              createdAt: d.createdAt
            });
          });
        }
      });
    } catch {
      // Non-fatal subcollection review fetch
    }

    // -------------------------------------------------------------
    // AGGREGATION LOGIC
    // -------------------------------------------------------------
    // Sales aggregation
    const filteredSales = rawSales
      .filter(s => {
        if (timeframe === 'all') return true;
        const d = s.date || s.createdAt;
        return isDateInTimeframe(d, timeframe, false);
      })
      .sort((a, b) => {
        const dA = parseDate(a.date || a.createdAt)?.getTime() || 0;
        const dB = parseDate(b.date || b.createdAt)?.getTime() || 0;
        return dB - dA;
      });

    let totalRevenueCollected = 0;
    let totalInvoiced = 0;
    let paidSalesCount = 0;
    let pendingSalesCount = 0;
    let stateSalesTaxCollected = 0;
    let localSalesTaxCollected = 0;

    const timeBuckets = generateEmptyTimeBuckets(timeframe);
    const revenueTimeSeriesMap = new Map<string, { label: string; date: string; revenue: number; orders: number; catering: number }>();
    timeBuckets.forEach(b => {
      revenueTimeSeriesMap.set(b.date, { label: b.label, date: b.date, revenue: 0, orders: 0, catering: 0 });
    });

    filteredSales.forEach(sale => {
      if (sale.status === 'void' || sale.status === 'cancelled') return;

      const amt = Number(sale.amount) || 0;
      totalInvoiced += amt;

      const isPaid = sale.status === 'completed' || sale.status === 'paid' || sale.status === 'deposit_paid' || sale.status === 'settled';
      if (isPaid) {
        totalRevenueCollected += amt;
        paidSalesCount++;
        stateSalesTaxCollected += Number(sale.stateTax) || (amt * 0.065);
        localSalesTaxCollected += Number(sale.localTax) || (amt * 0.038);
      } else {
        pendingSalesCount++;
      }

      // Time series bucket mapping
      const parsedDate = parseDate(sale.date || sale.createdAt);
      if (parsedDate) {
        const isoStr = parsedDate.toISOString();
        const dateKey = timeframe === 'all' ? isoStr.substring(0, 7) : isoStr.substring(0, 10);
        const bucket = revenueTimeSeriesMap.get(dateKey);
        if (bucket && isPaid) {
          bucket.revenue = Number((bucket.revenue + amt).toFixed(2));
          bucket.orders += 1;
          if (sale.paymentMethod?.toLowerCase().includes('catering')) {
            bucket.catering = Number((bucket.catering + amt).toFixed(2));
          }
        }
      }
    });

    const outstandingReceivables = Math.max(0, totalInvoiced - totalRevenueCollected);
    const averageTicketSize = paidSalesCount > 0 ? Number((totalRevenueCollected / paidSalesCount).toFixed(2)) : 0;

    // Shifts aggregation (include upcoming scheduled shifts in timeframe)
    const filteredShifts = rawShifts
      .filter(s => {
        if (timeframe === 'all') return true;
        return isDateInTimeframe(s.date, timeframe, true);
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const nowIso = new Date().toISOString().split('T')[0];
    let confirmedShifts = 0;
    let pendingShifts = 0;
    let completedShifts = 0;
    let upcomingShiftsCount = 0;

    const locationMap = new Map<string, { count: number; name: string }>();
    const timeSlotMap = new Map<string, number>([
      ['Morning (7am-10am)', 0],
      ['Lunch (11am-2pm)', 0],
      ['Dinner (5pm-9pm)', 0],
      ['Late Night', 0],
      ['Full Day', 0]
    ]);
    const dayMap = new Map<string, number>([
      ['Mon', 0], ['Tue', 0], ['Wed', 0], ['Thu', 0], ['Fri', 0], ['Sat', 0], ['Sun', 0]
    ]);

    filteredShifts.forEach(shift => {
      const isPast = shift.date < nowIso;
      const st = (shift.status || '').toLowerCase();

      if (st === 'confirmed' || st === 'booked' || st === 'approved') {
        confirmedShifts++;
        if (isPast) completedShifts++;
        else upcomingShiftsCount++;
      } else if (st === 'pending' || st === 'pending_approval' || st === 'available' || !st) {
        pendingShifts++;
        if (!isPast) upcomingShiftsCount++;
      } else if (st === 'completed') {
        completedShifts++;
      }

      // Location
      const locName = shift.locationName || 'Venue Lot';
      const locEntry = locationMap.get(locName) || { count: 0, name: locName };
      locEntry.count++;
      locationMap.set(locName, locEntry);

      // Slot
      const slot = shift.timeSlot?.toLowerCase() || '';
      if (slot.includes('morn') || slot.includes('breakfast')) {
        timeSlotMap.set('Morning (7am-10am)', (timeSlotMap.get('Morning (7am-10am)') || 0) + 1);
      } else if (slot.includes('lunch') || slot.includes('noon')) {
        timeSlotMap.set('Lunch (11am-2pm)', (timeSlotMap.get('Lunch (11am-2pm)') || 0) + 1);
      } else if (slot.includes('dinner') || slot.includes('eve')) {
        timeSlotMap.set('Dinner (5pm-9pm)', (timeSlotMap.get('Dinner (5pm-9pm)') || 0) + 1);
      } else if (slot.includes('night') || slot.includes('late')) {
        timeSlotMap.set('Late Night', (timeSlotMap.get('Late Night') || 0) + 1);
      } else {
        timeSlotMap.set('Full Day', (timeSlotMap.get('Full Day') || 0) + 1);
      }

      // Day of week
      const dateObj = parseDate(shift.date + 'T12:00:00') || parseDate(shift.date);
      if (dateObj) {
        const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
        if (dayMap.has(dayName)) {
          dayMap.set(dayName, (dayMap.get(dayName) || 0) + 1);
        }
      }
    });

    const totalShifts = filteredShifts.length;
    const topLocations = Array.from(locationMap.entries())
      .map(([name, val]) => ({
        locationId: name,
        locationName: name,
        count: val.count,
        percentage: totalShifts > 0 ? Number(((val.count / totalShifts) * 100).toFixed(0)) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Users aggregation
    const sortedUsers = [...rawUsers].sort((a, b) => {
      const dA = parseDate(a.createdAt)?.getTime() || 0;
      const dB = parseDate(b.createdAt)?.getTime() || 0;
      return dB - dA;
    });

    const totalUsers = sortedUsers.length;
    const verifiedUsersCount = sortedUsers.filter(u => u.emailVerified).length;
    const roleMap = new Map<string, number>([
      ['super_admin', 0],
      ['location_admin', 0],
      ['truck_owner', 0],
      ['foodie', 0],
      ['subscriber', 0]
    ]);

    sortedUsers.forEach(u => {
      const r = u.role?.toLowerCase() || 'foodie';
      if (roleMap.has(r)) {
        roleMap.set(r, (roleMap.get(r) || 0) + 1);
      } else {
        roleMap.set('foodie', (roleMap.get('foodie') || 0) + 1);
      }
    });

    const roleLabels: Record<string, string> = {
      super_admin: 'Master Admins',
      location_admin: 'Venue Managers',
      truck_owner: 'Truck Operators',
      foodie: 'Community Foodies',
      subscriber: 'Alert Subscribers'
    };

    const roleBreakdown = Array.from(roleMap.entries()).map(([role, count]) => ({
      role,
      label: roleLabels[role] || role,
      count,
      percentage: totalUsers > 0 ? Number(((count / totalUsers) * 100).toFixed(0)) : 0
    }));

    const userBuckets = generateEmptyTimeBuckets(timeframe);
    const userGrowthMap = new Map<string, { label: string; date: string; total: number; newUsers: number }>();
    userBuckets.forEach(b => {
      userGrowthMap.set(b.date, { label: b.label, date: b.date, total: 0, newUsers: 0 });
    });

    const firstBucketDate = userBuckets.length > 0 ? userBuckets[0].date : '';
    let cumulativeUsers = 0;

    sortedUsers.forEach(u => {
      const dateObj = parseDate(u.createdAt);
      if (dateObj) {
        const isoStr = dateObj.toISOString();
        const dateKey = timeframe === 'all' ? isoStr.substring(0, 7) : isoStr.substring(0, 10);
        const bucket = userGrowthMap.get(dateKey);
        if (bucket) {
          bucket.newUsers += 1;
        } else if (firstBucketDate && dateKey < firstBucketDate) {
          cumulativeUsers += 1;
        }
      } else {
        // Users without a createdAt timestamp existed prior to the current window
        cumulativeUsers += 1;
      }
    });

    userGrowthMap.forEach(b => {
      cumulativeUsers += b.newUsers;
      b.total = cumulativeUsers;
    });

    // Reviews aggregation
    const sortedReviews = [...rawReviews].sort((a, b) => {
      const dA = parseDate(a.createdAt)?.getTime() || 0;
      const dB = parseDate(b.createdAt)?.getTime() || 0;
      return dB - dA;
    });

    const totalReviews = sortedReviews.length;
    let ratingSum = 0;
    const starCounts = [0, 0, 0, 0, 0];
    let googleMapsReviewsCount = 0;
    let localReviewsCount = 0;
    let verifiedReviewsCount = 0;

    sortedReviews.forEach(r => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      starCounts[star - 1]++;
      ratingSum += Number(r.rating || 5);

      if (r.source === 'google') googleMapsReviewsCount++;
      else localReviewsCount++;

      if (r.isVerified) verifiedReviewsCount++;
    });

    const averageRating = totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(1)) : 0;
    const ratingBreakdown = [5, 4, 3, 2, 1].map(stars => ({
      stars,
      count: starCounts[stars - 1],
      percentage: totalReviews > 0 ? Number(((starCounts[stars - 1] / totalReviews) * 100).toFixed(0)) : 0
    }));

    const verifiedCustomerPct = totalReviews > 0 ? Number(((verifiedReviewsCount / totalReviews) * 100).toFixed(0)) : 0;

    const hasActivity = totalRevenueCollected > 0 || totalShifts > 0 || totalUsers > 0 || totalReviews > 0;

    return {
      timeframe,
      lastRefreshedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }),
      hasActivity,
      sales: {
        totalRevenueCollected: Number(totalRevenueCollected.toFixed(2)),
        totalInvoiced: Number(totalInvoiced.toFixed(2)),
        outstandingReceivables: Number(outstandingReceivables.toFixed(2)),
        averageTicketSize,
        paidSalesCount,
        pendingSalesCount,
        stateSalesTaxCollected: Number(stateSalesTaxCollected.toFixed(2)),
        localSalesTaxCollected: Number(localSalesTaxCollected.toFixed(2)),
        revenueTimeSeries: Array.from(revenueTimeSeriesMap.values()),
        recentSales: filteredSales
      },
      shifts: {
        totalShifts,
        confirmedShifts,
        pendingShifts,
        completedShifts,
        upcomingShiftsCount,
        topLocations,
        timeSlotDistribution: Array.from(timeSlotMap.entries()).map(([slot, count]) => ({ slot, count })),
        shiftDayDistribution: Array.from(dayMap.entries()).map(([day, count]) => ({ day, count })),
        recentShifts: filteredShifts
      },
      users: {
        totalUsers,
        verifiedUsersCount,
        roleBreakdown,
        growthHistory: Array.from(userGrowthMap.values()),
        recentUsers: sortedUsers
      },
      reviews: {
        totalReviews,
        averageRating,
        ratingBreakdown,
        googleMapsReviewsCount,
        localReviewsCount,
        verifiedCustomerPct,
        recentReviews: sortedReviews
      }
    };
  }
};

