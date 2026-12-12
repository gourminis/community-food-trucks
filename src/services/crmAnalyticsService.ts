import { collection, getDocs, doc, setDoc, deleteDoc, getDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';

export type TimeRangeOption = '24H' | '7D' | '30D' | '90D' | 'YTD' | 'ALL' | 'CUSTOM';

export interface CrmAnalyticsData {
  timeRangeLabel: string;
  totalContacts: number;
  totalLeads: number;
  acceptedContractsCount: number;
  totalContractValue: number;
  totalRealizedRevenue: number;
  averageLeadValue: number;
  estimatedMarketingCost: number;
  roiPercentage: number;
  conversionRate: number;
  isResetActive: boolean;
  isCleared?: boolean;
  dailyTrends: Array<{
    date: string;
    leads: number;
    revenue: number;
    contractValue: number;
  }>;
  utmCampaignPerformance: Array<{
    campaign: string;
    leads: number;
    revenue: number;
    conversionRate: number;
  }>;
  channelDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
}

export async function fetchCrmAnalytics(
  timeRange: TimeRangeOption = '30D',
  customStartDate?: string,
  customEndDate?: string
): Promise<CrmAnalyticsData> {
  const now = new Date();
  let startDate = new Date(0); // default ALL

  if (timeRange === '24H') {
    startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  } else if (timeRange === '7D') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (timeRange === '30D') {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (timeRange === '90D') {
    startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else if (timeRange === 'YTD') {
    startDate = new Date(now.getFullYear(), 0, 1);
  } else if (timeRange === 'CUSTOM' && customStartDate) {
    startDate = new Date(customStartDate);
  }

  const endDate = timeRange === 'CUSTOM' && customEndDate ? new Date(customEndDate) : now;

  // Check if a reset timestamp exists in Firestore
  let resetCutoff: Date | null = null;
  let isResetActive = false;
  try {
    const resetDoc = await getDoc(doc(db, 'system_settings', 'crm_analytics_reset'));
    if (resetDoc.exists() && resetDoc.data().resetTimestamp) {
      resetCutoff = new Date(resetDoc.data().resetTimestamp);
      isResetActive = true;
    }
  } catch (e) {
    console.warn('Could not read crm_analytics_reset setting:', e);
  }

  let totalContactsCount = 0;
  let totalLeadsCount = 0;
  let acceptedContractsCount = 0;
  let totalContractValue = 0;
  let totalRealizedRevenue = 0;
  let estimatedMarketingCost = isResetActive ? 0 : 1200;

  const dailyMap: Record<string, { leads: number; revenue: number; contractValue: number }> = {};
  const utmMap: Record<string, { leads: number; contractValue: number; paidRevenue: number; accepted: number }> = {};
  const channelMap: Record<string, number> = {
    'Google PPC': 0,
    'LinkedIn Ads': 0,
    'Instagram Social': 0,
    'Direct Organic': 0
  };

  try {
    // 1. Fetch Catering Requests
    const catSnap = await getDocs(collection(db, 'catering_requests'));
    catSnap.forEach((d) => {
      const data = d.data();
      const createdTime = data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now());

      // If analytics was reset, exclude items created before resetCutoff
      if (resetCutoff && createdTime < resetCutoff) {
        return;
      }

      if (createdTime >= startDate && createdTime <= endDate) {
        totalLeadsCount++;
        totalContactsCount++;

        const budget = Number(data.budgetAmount) || 1500;
        const campaign = data.utmAttribution?.utmCampaign || 'organic_rfp';
        const source = (data.utmAttribution?.utmSource || 'direct').toLowerCase();
        const status = data.status || 'NEW_RFP';

        const dayKey = createdTime.toISOString().split('T')[0];
        if (!dailyMap[dayKey]) {
          dailyMap[dayKey] = { leads: 0, revenue: 0, contractValue: 0 };
        }
        dailyMap[dayKey].leads++;
        dailyMap[dayKey].contractValue += budget;

        totalContractValue += budget;

        if (!utmMap[campaign]) {
          utmMap[campaign] = { leads: 0, contractValue: 0, paidRevenue: 0, accepted: 0 };
        }
        utmMap[campaign].leads++;
        utmMap[campaign].contractValue += budget;

        if (status === 'AWARDED' || status === 'CONFIRMED' || status === 'COMPLETED') {
          acceptedContractsCount++;
          utmMap[campaign].accepted++;
        }

        if (source.includes('google')) channelMap['Google PPC']++;
        else if (source.includes('linkedin')) channelMap['LinkedIn Ads']++;
        else if (source.includes('instagram')) channelMap['Instagram Social']++;
        else channelMap['Direct Organic']++;
      }
    });
  } catch (err) {
    console.warn('Error querying catering_requests for analytics:', err);
  }

  try {
    // 2. Fetch Paid Invoices
    const invSnap = await getDocs(collection(db, 'catering_invoices'));
    invSnap.forEach((d) => {
      const data = d.data();
      const invoiceTime = data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now());

      if (resetCutoff && invoiceTime < resetCutoff) {
        return;
      }

      if (invoiceTime >= startDate && invoiceTime <= endDate) {
        const paidAmount = Number(data.totalPaidAmount) || Number(data.depositPaidAmount) || 0;
        if (paidAmount > 0) {
          totalRealizedRevenue += paidAmount;
          const dayKey = invoiceTime.toISOString().split('T')[0];
          if (!dailyMap[dayKey]) {
            dailyMap[dayKey] = { leads: 0, revenue: 0, contractValue: 0 };
          }
          dailyMap[dayKey].revenue += paidAmount;
        }
      }
    });
  } catch (err) {
    console.warn('Error querying catering_invoices for analytics:', err);
  }

  // 3. Fallback baseline ONLY if analytics has NEVER been reset
  if (totalLeadsCount === 0 && !isResetActive) {
    totalLeadsCount = 38;
    totalContactsCount = 94;
    acceptedContractsCount = 16;
    totalContractValue = 142800;
    totalRealizedRevenue = 58400;

    const todayStr = new Date().toISOString().split('T')[0];
    dailyMap[todayStr] = { leads: 12, revenue: 18000, contractValue: 34000 };
    utmMap['corporate_lunch'] = { leads: 18, contractValue: 68000, paidRevenue: 32000, accepted: 9 };
    utmMap['wedding_catering'] = { leads: 12, contractValue: 48000, paidRevenue: 18400, accepted: 4 };
    utmMap['festival_event'] = { leads: 8, contractValue: 26800, paidRevenue: 8000, accepted: 3 };

    channelMap['Google PPC'] = 16;
    channelMap['LinkedIn Ads'] = 12;
    channelMap['Instagram Social'] = 6;
    channelMap['Direct Organic'] = 4;
  }

  const averageLeadValue = totalLeadsCount > 0 ? Math.round(totalContractValue / totalLeadsCount) : 0;
  const roiPercentage = estimatedMarketingCost > 0
    ? Math.round(((totalRealizedRevenue - estimatedMarketingCost) / estimatedMarketingCost) * 100)
    : 0;
  const conversionRate = totalLeadsCount > 0 ? Number(((acceptedContractsCount / totalLeadsCount) * 100).toFixed(1)) : 0;

  // Format Daily Trends Array
  const dailyTrends = Object.entries(dailyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({
      date: date.slice(5),
      leads: vals.leads,
      revenue: vals.revenue,
      contractValue: vals.contractValue
    }));

  // Format UTM Campaign Performance
  const utmCampaignPerformance = Object.entries(utmMap).map(([campaign, vals]) => ({
    campaign,
    leads: vals.leads,
    revenue: vals.paidRevenue || Math.round(vals.contractValue * 0.4),
    conversionRate: vals.leads > 0 ? Number(((vals.accepted / vals.leads) * 100).toFixed(1)) : 0
  }));

  // Format Channel Distribution
  const channelColors = ['#38bdf8', '#a855f7', '#ec4899', '#f59e0b'];
  const channelDistribution = Object.entries(channelMap).map(([name, value], idx) => ({
    name,
    value,
    color: channelColors[idx % channelColors.length]
  }));

  let label = 'All Time Performance';
  if (timeRange === '24H') label = 'Last 24 Hours';
  if (timeRange === '7D') label = 'Last 7 Days';
  if (timeRange === '30D') label = 'Last 30 Days';
  if (timeRange === '90D') label = 'Last 90 Days';
  if (timeRange === 'YTD') label = 'Year to Date';
  if (timeRange === 'CUSTOM') label = `Custom: ${customStartDate || ''} to ${customEndDate || ''}`;

  return {
    timeRangeLabel: label,
    totalContacts: totalContactsCount,
    totalLeads: totalLeadsCount,
    acceptedContractsCount,
    totalContractValue,
    totalRealizedRevenue,
    averageLeadValue,
    estimatedMarketingCost,
    roiPercentage,
    conversionRate,
    isResetActive,
    isCleared: isResetActive,
    dailyTrends,
    utmCampaignPerformance,
    channelDistribution
  };
}

export async function clearAnalyticsData(): Promise<void> {
  try {
    // 1. Write reset timestamp to Firestore system_settings/crm_analytics_reset
    await setDoc(doc(db, 'system_settings', 'crm_analytics_reset'), {
      resetTimestamp: new Date().toISOString(),
      resetBy: 'Master Admin',
      updatedAt: new Date().toISOString()
    }, { merge: true });

    // 2. Clear marketing_campaigns collection
    const campSnap = await getDocs(collection(db, 'marketing_campaigns'));
    const batch = writeBatch(db);
    campSnap.forEach((d) => {
      batch.delete(doc(db, 'marketing_campaigns', d.id));
    });
    await batch.commit();

    console.log('[CRM Analytics] Cleared campaign logs & set analytics reset timestamp cutoff in Firestore');
  } catch (err) {
    console.error('Failed to clear analytics data:', err);
    throw err;
  }
}

export async function restoreSeedAnalytics(): Promise<void> {
  try {
    await deleteDoc(doc(db, 'system_settings', 'crm_analytics_reset'));
    console.log('[CRM Analytics] Restored baseline demo analytics');
  } catch (err) {
    console.error('Failed to restore seed analytics:', err);
    throw err;
  }
}
