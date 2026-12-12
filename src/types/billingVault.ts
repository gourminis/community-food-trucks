export interface VaultPaymentMethod {
  id: string;
  cardBrand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
  stripePaymentMethodId: string;
  createdAt: number;
}

export interface MembershipSubscription {
  planId: 'basic' | 'pro_membership' | 'enterprise' | string;
  planName: string;
  monthlyAmount: number;
  billingInterval?: 'monthly' | 'annual';
  status: 'active' | 'canceled' | 'past_due';
  autoRenew: boolean;
  currentPeriodStart: number;
  currentPeriodEnd: number;
  updatedAt: number;
}

export interface TruckBillingProfile {
  id: string; // truckId or truckOwnerId
  truckOwnerId: string;
  truckName: string;
  stripeCustomerId: string;
  defaultPaymentMethodId?: string;
  cardBrand?: string;
  last4?: string;
  expMonth?: number;
  expYear?: number;
  vaultedPaymentMethods: VaultPaymentMethod[];
  membershipSubscription?: MembershipSubscription;
  autoPaySpotFees: boolean;
  waiveSpotBookingFees?: boolean;
  unlockedPortalFeatures?: Record<string, boolean>;
  updatedAt: number;
}

export interface VaultTransactionResult {
  success: boolean;
  paymentProcessed: boolean;
  transactionId: string;
  amountCharged: number;
  status: 'paid' | 'unpaid' | 'failed';
  stripePaymentIntentId?: string;
  message: string;
}
