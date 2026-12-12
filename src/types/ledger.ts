/**
 * ENTERPRISE EVENT-DRIVEN SPOT FEE & LEDGER TYPES MODULE
 * Defines explicit strict TypeScript schemas for spot fee configurations,
 * billing triggers, transaction statuses, and atomic approval payloads.
 */

export type BillingCycleType = 'daily' | 'weekly' | 'monthly' | 'per_event' | 'flat_rate';

export type ChargeTriggerType = 'immediate_upon_approval' | 'event_start' | 'event_end' | 'scheduled_cron';

export type TransactionStatusType = 'unpaid' | 'paid' | 'processing' | 'voided' | 'refunded' | 'failed';

export type PaymentMethodType = 'credit_card' | 'square_pos' | 'manual_cash' | 'ach' | 'stripe' | 'none';

export type SurgeIncreaseType = 'percentage' | 'flat_amount';

export interface TimeWindowSurgeRule {
  id: string;
  name: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  surgeType: SurgeIncreaseType;
  surgeValue: number;
  surgePercent?: number; // Legacy compatibility
  active: boolean;
}

export interface SpecialEventOverride {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  overrideType: 'fixed_rate' | 'surge_percent';
  value: number;
  active: boolean;
}

export interface MultiDayDiscountTier {
  minDays: number;
  discountPercent: number;
}

export interface BillingCycleConfig {
  weeklyDiscountPercent?: number; // e.g. 15% discount for 7-day or weekly commitment
  weeklyAnchorDay?: number; // 0=Sunday, 1=Monday... day of week invoice recurs
  monthlyLeaseRate?: number; // Fixed monthly residency rate
  monthlyBillingDay?: number; // Day of month (1-31)
  eventFlatMaxHours?: number; // Max included hours for per_event / flat_rate
  overtimeHourlyRate?: number; // Hourly overtime rate if event exceeds max hours
  depositRequirementType?: 'fixed' | 'percentage_of_cycle';
  depositValue?: number;
}

/**
 * Location Spot Fee Rate Configuration Model
 */
export interface SpotFeeConfig {
  id: string;
  locationId: string;
  baseRate: number;
  billingCycle: BillingCycleType;
  billingCycleRules?: BillingCycleConfig;
  chargeTrigger: ChargeTriggerType;
  peakHourSurgePercent: number;
  peakHourSurgeType?: SurgeIncreaseType;
  peakHourSurgeValue?: number;
  weekendMultiplier: number;
  cancellationPenaltyPercent: number;
  depositRequired: number;
  parkingStallRates?: Record<string, number>;
  // Expanded Flexible Surge Multipliers & Price Strategy Policies
  dayOfWeekMultipliers?: Record<number, number>; // 0=Sun, 1=Mon, ..., 6=Sat
  timeWindowSurges?: TimeWindowSurgeRule[];
  specialEvents?: SpecialEventOverride[];
  multiDayDiscounts?: MultiDayDiscountTier[];
  earlyBirdDiscountPercent?: number;
  earlyBirdDiscountType?: SurgeIncreaseType;
  earlyBirdDiscountValue?: number;
  lastMinuteSurgePercent?: number;
  lastMinuteSurgeType?: SurgeIncreaseType;
  lastMinuteSurgeValue?: number;
  currency?: string;
  active?: boolean;
  updatedAt?: number;
  updatedBy?: string;
}

export type LocationRateConfig = SpotFeeConfig;

/**
 * Financial Ledger Transaction Invoice Model
 */
export interface LedgerTransaction {
  id: string;
  bookingRequestId: string;
  truckId: string;
  truckName: string;
  locationId: string;
  amountCharged: number;
  status: TransactionStatusType;
  paymentMethod: PaymentMethodType;
  billingCycle?: BillingCycleType;
  chargeTrigger?: ChargeTriggerType;
  assignedStallNumber?: string | number;
  processedAt: number;
  createdAt?: number;
  updatedAt?: number;
  notes?: string;
}

/**
 * Location Running Balance Aggregation
 */
export interface LocationBalance {
  locationId: string;
  managerId: string;
  totalRevenueEarned: number;
  availableBalance: number;
  lastPayoutDate: number | null;
  updatedAt?: number;
}

/**
 * Result Payload returned by executeAtomicBookingApproval
 */
export interface AtomicApprovalResult {
  success: boolean;
  bookingRequestId: string;
  transactionId?: string;
  amountCharged?: number;
  assignedStallNumber?: string | number;
  status?: string;
  alreadyApproved?: boolean;
  error?: string;
}

/**
 * Stripe Connect Payout Transfer Models
 */
export interface StripeConnectPayoutRequest {
  locationId: string;
  amount: number;
  stripeConnectAccountId?: string;
  payoutSpeed?: 'instant' | 'standard';
  managerId?: string;
  notes?: string;
}

export interface StripePayoutRecord {
  id: string;
  locationId: string;
  amount: number;
  stripeTransferId: string;
  stripeConnectAccountId: string;
  payoutSpeed: 'instant' | 'standard';
  status: 'succeeded' | 'processing' | 'failed';
  requestedBy: string;
  createdAt: number;
  completedAt?: number;
}

/**
 * Spot Fee Management Audit Log Event
 */
export interface SpotFeeAuditLog {
  id: string;
  locationId: string;
  action: string;
  performedBy: string;
  timestamp: number;
  details: string;
}
