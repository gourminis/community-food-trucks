import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  Truck, 
  Location, 
  FoodieFollowerDetail, 
  FoodieNote, 
  MarketingCampaign, 
  TruckSubscription, 
  Review, 
  CateringInvoice 
} from '../types';
import { subscriptionService } from './subscriptionService';
import { emailNotificationService } from './emailNotificationService';
import { handleFirestoreError, OperationType } from '../hooks/useFirestore';

const FOODIE_NOTES_COLLECTION = 'foodie_notes';
const MARKETING_CAMPAIGNS_COLLECTION = 'marketing_campaigns';

export const followerCrmService = {
  /**
   * Helper to derive clean document ID for foodie note
   */
  getFoodieNoteDocId(truckId: string, email: string): string {
    const cleanEmail = email.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '_');
    return `${truckId}_${cleanEmail}`;
  },

  /**
   * Fetch all followers with rich CRM telemetry for a specific food truck
   */
  async getFollowersForTruck(truckId: string): Promise<FoodieFollowerDetail[]> {
    try {
      // 1. Get all active subscriptions for this food truck
      const subscriptions = await subscriptionService.getSubscriptionsByTruck(truckId);
      if (subscriptions.length === 0) return [];

      // 2. Parallel fetch complementary collections (users, foodie notes, reviews, catering invoices)
      const [usersSnap, notesSnap, reviewsSnap, invoicesSnap] = await Promise.allSettled([
        getDocs(collection(db, 'users')),
        getDocs(query(collection(db, FOODIE_NOTES_COLLECTION), where('truckId', '==', truckId))),
        getDocs(query(collection(db, 'reviews'), where('truckId', '==', truckId))),
        getDocs(query(collection(db, 'cateringInvoices'), where('truckId', '==', truckId)))
      ]);

      // Build lookup maps
      const userMap = new Map<string, any>();
      if (usersSnap.status === 'fulfilled') {
        usersSnap.value.forEach(d => {
          const data = d.data();
          if (data.email) userMap.set(data.email.toLowerCase().trim(), data);
          if (data.uid) userMap.set(data.uid, data);
        });
      }

      const notesMap = new Map<string, FoodieNote>();
      if (notesSnap.status === 'fulfilled') {
        notesSnap.value.forEach(d => {
          const data = d.data() as FoodieNote;
          if (data.email) notesMap.set(data.email.toLowerCase().trim(), { ...data, id: d.id });
        });
      }

      const reviewsByEmail = new Map<string, Review[]>();
      if (reviewsSnap.status === 'fulfilled') {
        reviewsSnap.value.forEach(d => {
          const rev = d.data() as any;
          const userKey = (rev.userEmail || rev.userId || rev.authorName || rev.customerName || '')
            .toString()
            .toLowerCase()
            .trim();
          if (userKey) {
            const list = reviewsByEmail.get(userKey) || [];
            list.push(rev as Review);
            reviewsByEmail.set(userKey, list);
          }
        });
      }

      const invoicesByEmail = new Map<string, CateringInvoice[]>();
      if (invoicesSnap.status === 'fulfilled') {
        invoicesSnap.value.forEach(d => {
          const inv = d.data() as CateringInvoice;
          const email = inv.clientEmail?.toLowerCase().trim();
          if (email) {
            const list = invoicesByEmail.get(email) || [];
            list.push(inv);
            invoicesByEmail.set(email, list);
          }
        });
      }

      // 3. Assemble rich Follower CRM Profile
      const followerDetails: FoodieFollowerDetail[] = subscriptions.map(sub => {
        const emailNorm = sub.email.toLowerCase().trim();
        const userProfile = userMap.get(emailNorm) || (sub.userId ? userMap.get(sub.userId) : null);
        const foodieNote = notesMap.get(emailNorm);
        const foodieReviews = reviewsByEmail.get(emailNorm) || (sub.userId ? reviewsByEmail.get(sub.userId) : []) || [];
        const foodieInvoices = invoicesByEmail.get(emailNorm) || [];

        // Compute Lifetime Value & Catering stats
        let totalSpend = 0;
        foodieInvoices.forEach(inv => {
          if (inv.status === 'PAID_IN_FULL' || inv.status === 'paid' || inv.status === 'DEPOSIT_PAID') {
            totalSpend += Number(inv.totalAmount || inv.depositDueAmount || 0);
          }
        });

        // Compute Average Review Rating
        let avgRating: number | undefined;
        if (foodieReviews.length > 0) {
          const sum = foodieReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0);
          avgRating = Number((sum / foodieReviews.length).toFixed(1));
        }

        // Determine Engagement Tier
        let tier: 'vip_diner' | 'frequent_buyer' | 'loyal_follower' | 'new_subscriber' = 'loyal_follower';
        if (totalSpend > 500 || foodieInvoices.length >= 2 || foodieNote?.vipTag?.toLowerCase().includes('vip')) {
          tier = 'vip_diner';
        } else if (totalSpend > 0 || foodieReviews.length >= 2) {
          tier = 'frequent_buyer';
        } else if (sub.createdAt) {
          const createdDate = sub.createdAt && typeof (sub.createdAt as any).toDate === 'function' 
            ? (sub.createdAt as any).toDate() 
            : new Date(String(sub.createdAt || Date.now()));
          const diffDays = (Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24);
          if (diffDays <= 30) {
            tier = 'new_subscriber';
          }
        }

        // Display Name fallback
        let displayName = userProfile?.name || userProfile?.displayName;
        if (!displayName) {
          const namePart = emailNorm.split('@')[0];
          displayName = namePart.replace(/[._]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }

        return {
          id: sub.id,
          email: sub.email,
          userId: sub.userId || userProfile?.uid,
          displayName,
          phone: userProfile?.phone,
          photoUrl: userProfile?.photoURL,
          subscribedAt: sub.createdAt,
          notifyOnLocationUpdate: sub.notifyOnLocationUpdate ?? true,
          active: sub.active ?? true,
          isFavorite: true,
          reviewsCount: foodieReviews.length,
          averageRatingGiven: avgRating,
          cateringOrdersCount: foodieInvoices.length,
          lifetimeSpendAmount: Number(totalSpend.toFixed(2)),
          engagementTier: tier,
          dietaryPreferences: foodieNote?.dietaryTags || userProfile?.dietaryPreferences || [],
          favoriteDish: foodieNote?.favoriteDish,
          privateOwnerNotes: foodieNote?.notes,
          vipCustomTag: foodieNote?.vipTag,
          lastInteractionDate: foodieInvoices[0]?.eventDate || (sub.updatedAt?.toDate ? sub.updatedAt.toDate().toLocaleDateString() : undefined)
        };
      });

      return followerDetails;
    } catch (err) {
      console.error('Failed to aggregate follower CRM data:', err);
      handleFirestoreError(err, OperationType.LIST, 'truckSubscriptions');
      return [];
    }
  },

  /**
   * Save or update a private CRM note and tags for a follower
   */
  async saveFoodieNote(
    truckId: string, 
    email: string, 
    data: {
      notes: string;
      dietaryTags?: string[];
      vipTag?: string;
      favoriteDish?: string;
      userId?: string;
    }
  ): Promise<FoodieNote> {
    const docId = this.getFoodieNoteDocId(truckId, email);
    const noteRef = doc(db, FOODIE_NOTES_COLLECTION, docId);

    const payload: any = {
      id: docId,
      truckId,
      email: email.trim().toLowerCase(),
      notes: data.notes || '',
      dietaryTags: data.dietaryTags || [],
      vipTag: data.vipTag || '',
      favoriteDish: data.favoriteDish || '',
      updatedAt: serverTimestamp()
    };

    if (data.userId) {
      payload.userId = data.userId;
    }

    await setDoc(noteRef, payload, { merge: true });

    return {
      ...payload,
      updatedAt: Timestamp.now()
    };
  },

  /**
   * Delete a private note for a follower
   */
  async deleteFoodieNote(truckId: string, email: string): Promise<void> {
    const docId = this.getFoodieNoteDocId(truckId, email);
    const noteRef = doc(db, FOODIE_NOTES_COLLECTION, docId);
    await deleteDoc(noteRef);
  },

  /**
   * Fetch all marketing campaigns dispatched by this truck
   */
  async getMarketingCampaigns(truckId: string): Promise<MarketingCampaign[]> {
    try {
      const q = query(
        collection(db, MARKETING_CAMPAIGNS_COLLECTION),
        where('truckId', '==', truckId)
      );
      const snap = await getDocs(q);
      const campaigns = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as MarketingCampaign));

      return campaigns.sort((a, b) => {
        const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
        const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
        return timeB - timeA;
      });
    } catch (err) {
      console.warn('Could not load marketing campaigns:', err);
      return [];
    }
  },

  async getEnhancedFollowersForTruck(truckId: string): Promise<FoodieFollowerDetail[]> {
    return this.getFollowersForTruck(truckId);
  },

  async getCampaignsByTruck(truckId: string): Promise<MarketingCampaign[]> {
    return this.getMarketingCampaigns(truckId);
  },

  /**
   * Dispatch a targeted direct marketing campaign to specific followers or all followers
   */
  async dispatchDirectMarketingCampaign(params: {
    truck: Truck;
    recipients: Array<{ email: string; name?: string; userId?: string }>;
    campaignType: 'exclusive_discount' | 'special_event' | 'loyalty_vip' | 'custom_message';
    subject: string;
    headline: string;
    messageBody: string;
    promoCode?: string;
    discountPercentage?: number;
    discountAmount?: number;
    targetAudience: 'all_followers' | 'selected_foodies' | 'vip_diners' | 'catering_leads';
    expiresAt?: string;
    targetLocation?: Location;
  }): Promise<{ campaign: MarketingCampaign; sentCount: number }> {
    const { 
      truck, 
      recipients, 
      campaignType, 
      subject, 
      headline, 
      messageBody, 
      promoCode, 
      discountPercentage, 
      discountAmount, 
      targetAudience, 
      expiresAt, 
      targetLocation 
    } = params;

    if (recipients.length === 0) {
      throw new Error('Please select at least one follower recipient for this marketing campaign.');
    }

    const campaignRef = doc(collection(db, MARKETING_CAMPAIGNS_COLLECTION));
    const recipientEmails = recipients.map(r => r.email.trim().toLowerCase());

    const campaignData: Omit<MarketingCampaign, 'createdAt' | 'updatedAt'> = {
      id: campaignRef.id,
      truckId: truck.id,
      truckName: truck.name,
      campaignType,
      subject,
      headline,
      messageBody,
      promoCode: promoCode || undefined,
      discountPercentage: discountPercentage || undefined,
      discountAmount: discountAmount || undefined,
      targetAudience,
      recipientCount: recipients.length,
      recipientEmails,
      expiresAt: expiresAt || undefined,
      locationId: targetLocation?.id,
      locationName: targetLocation?.name,
      status: 'dispatched'
    };

    // Save campaign record in Firestore
    await setDoc(campaignRef, {
      ...campaignData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    // Dispatch individual email notifications to each selected foodie
    const dispatchPromises = recipients.map(async recipient => {
      // Personalize message body with merge variables
      const personalizedBody = messageBody
        .replace(/\{foodie_name\}/g, recipient.name || 'Foodie Friend')
        .replace(/\{truck_name\}/g, truck.name)
        .replace(/\{promo_code\}/g, promoCode || 'VIPFOODIE')
        .replace(/\{location_name\}/g, targetLocation?.name || 'our upcoming stops');

      // Synthesize high-contrast marketing email HTML
      const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.6;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    
    <!-- Top Branded Header -->
    <div style="background:linear-gradient(135deg, #4f46e5 0%, #312e81 100%);padding:28px 32px;text-align:center;">
      <span style="display:inline-block;background:rgba(255,255,255,0.2);color:#ffffff;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;padding:4px 12px;border-radius:9999px;margin-bottom:12px;">
        ★ VIP Follower Exclusive Offer
      </span>
      <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.02em;">
        ${truck.name}
      </h1>
      <p style="color:#e0e7ff;font-size:13px;margin:4px 0 0 0;">
        ${truck.cuisine || 'Gourmet Street Food'}
      </p>
    </div>

    <!-- Main Content Area -->
    <div style="padding:32px;">
      <h2 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 12px 0;line-height:1.3;">
        ${headline}
      </h2>
      
      <p style="font-size:14px;color:#334155;margin:0 0 20px 0;white-space:pre-line;">
        ${personalizedBody}
      </p>

      ${promoCode ? `
      <!-- Promo Code Banner -->
      <div style="background:#f5f3ff;border:2px dashed #8b5cf6;border-radius:12px;padding:20px;text-align:center;margin:24px 0;">
        <span style="font-size:11px;font-weight:700;color:#6d28d9;text-transform:uppercase;letter-spacing:0.05em;display:block;margin-bottom:6px;">
          Use Promo Code at Truck or Online:
        </span>
        <div style="font-family:monospace;font-size:24px;font-weight:800;color:#4c1d95;letter-spacing:0.1em;background:#ffffff;display:inline-block;padding:8px 20px;border-radius:8px;border:1px solid #ddd6fe;">
          ${promoCode}
        </div>
        ${discountPercentage ? `<p style="font-size:13px;font-weight:700;color:#059669;margin:8px 0 0 0;">Save ${discountPercentage}% OFF Your Entire Order</p>` : ''}
        ${discountAmount ? `<p style="font-size:13px;font-weight:700;color:#059669;margin:8px 0 0 0;">$${discountAmount} OFF Your Order</p>` : ''}
        ${expiresAt ? `<p style="font-size:11px;color:#6b7280;margin:6px 0 0 0;">Valid through: <strong>${expiresAt}</strong></p>` : ''}
      </div>
      ` : ''}

      ${targetLocation ? `
      <!-- Target Spot Card -->
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:20px 0;">
        <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;">Catch Us Live At:</p>
        <p style="margin:0;font-size:14px;font-weight:700;color:#0f172a;">${targetLocation.name}</p>
        <p style="margin:2px 0 0 0;font-size:12px;color:#64748b;">${targetLocation.address}</p>
      </div>
      ` : ''}

      <!-- Call to Action -->
      <div style="text-align:center;margin:28px 0 12px 0;">
        <a href="${window.location.origin}/trucks/${truck.id}" style="display:inline-block;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:700;padding:12px 28px;border-radius:10px;text-decoration:none;box-shadow:0 2px 4px rgba(79,70,229,0.2);">
          View Menu & Live Schedule →
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div style="background:#f1f5f9;padding:16px 32px;text-align:center;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
      <p style="margin:0 0 4px 0;">
        You are receiving this exclusive promotion because you follow <strong>${truck.name}</strong> on Bellevue Food Trucks.
      </p>
      <p style="margin:0;">
        <a href="${window.location.origin}/trucks/${truck.id}" style="color:#6366f1;text-decoration:underline;">Manage Follower Alerts</a>
      </p>
    </div>
  </div>
</body>
</html>
      `;

      const notifRef = doc(collection(db, 'emailNotifications'));
      const notifData = {
        id: notifRef.id,
        truckId: truck.id,
        truckName: truck.name,
        recipientEmail: recipient.email.trim().toLowerCase(),
        subject,
        htmlBody,
        textBody: personalizedBody,
        locationName: targetLocation?.name || 'Direct Marketing Offer',
        date: new Date().toISOString().split('T')[0],
        triggerType: 'direct_marketing_campaign',
        status: 'sent' as const,
        sentAt: serverTimestamp(),
        createdAt: serverTimestamp()
      };

      await setDoc(notifRef, notifData);
    });

    await Promise.allSettled(dispatchPromises);

    const completeCampaign: MarketingCampaign = {
      ...campaignData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };

    return {
      campaign: completeCampaign,
      sentCount: recipients.length
    };
  },

  /**
   * Helper to seed sample foodie followers and CRM records for a truck
   */
  async seedSampleFollowersForTruck(truck: Truck): Promise<FoodieFollowerDetail[]> {
    const sampleProfiles = [
      {
        name: 'Elena Rostova',
        email: 'elena.rostova@techbellevue.io',
        phone: '(425) 555-0182',
        tier: 'vip_diner' as const,
        dietary: ['Gluten-Free', 'High-Protein'],
        favoriteDish: 'Truffle Bacon Sliders & Truffle Fries',
        vipTag: 'VIP Corporate Organizer',
        notes: 'Lead event coordinator for Amazon Bellevue engineering team. Frequently arranges 50+ person catering orders.',
        rating: 5.0,
        ordersCount: 4,
        spend: 1850.00
      },
      {
        name: 'Marcus Chen',
        email: 'marcus.chen@outlook.com',
        phone: '(206) 555-4921',
        tier: 'frequent_buyer' as const,
        dietary: ['Halal', 'Nut-Allergy'],
        favoriteDish: 'Crispy Garlic Herb Chicken Box',
        vipTag: 'Bellevue Downtown Regular',
        notes: 'Visits City Center Plaza every Tuesday and Thursday lunch rush. Loves spicy dipping sauce on the side.',
        rating: 4.8,
        ordersCount: 2,
        spend: 420.00
      },
      {
        name: 'Samantha & David Miller',
        email: 'samantha.miller@gmail.com',
        phone: '(425) 555-8832',
        tier: 'vip_diner' as const,
        dietary: ['Dairy-Free'],
        favoriteDish: 'Slow Smoked Brisket Quesadilla',
        vipTag: 'Wedding Catering Client',
        notes: 'Booked wedding rehearsal dinner catering for Sept 2026. Very responsive on messaging.',
        rating: 5.0,
        ordersCount: 1,
        spend: 2400.00
      },
      {
        name: 'Priya Patel',
        email: 'priya.patel@redmondhealth.org',
        phone: '(425) 555-7319',
        tier: 'loyal_follower' as const,
        dietary: ['Vegetarian'],
        favoriteDish: 'Fire-Roasted Poblano Veggie Burrito',
        vipTag: 'Medical Center Staff',
        notes: 'Follower since spring. Coordinates weekly group pickup orders for clinic break room staff.',
        rating: 4.9,
        ordersCount: 0,
        spend: 145.00
      },
      {
        name: 'Jordan Vance',
        email: 'jordan.vance@soundtransit.org',
        phone: '(206) 555-1194',
        tier: 'new_subscriber' as const,
        dietary: [],
        favoriteDish: 'Signature Smash Burger & Rosemary Tots',
        vipTag: 'Eastside Commuter',
        notes: 'Subscribed last week via Downtown Bellevue Park QR code scan.',
        rating: 5.0,
        ordersCount: 0,
        spend: 38.50
      },
      {
        name: 'Chloe Tremblay',
        email: 'chloe.tremblay@uw.edu',
        phone: '(425) 555-9014',
        tier: 'loyal_follower' as const,
        dietary: ['Pescatarian'],
        favoriteDish: 'Baja Fish Tacos & Mango Salsa',
        vipTag: 'UW Bellevue Student Union',
        notes: 'Campus foodie influencer with 12k local food followers. Loves sharing photos of daily specials.',
        rating: 5.0,
        ordersCount: 0,
        spend: 92.00
      }
    ];

    try {
      for (const sample of sampleProfiles) {
        // 1. Create subscription
        await subscriptionService.subscribe(truck.id, truck.name, sample.email);

        // 2. Create CRM note
        await this.saveFoodieNote(truck.id, sample.email, {
          notes: sample.notes,
          dietaryTags: sample.dietary,
          vipTag: sample.vipTag,
          favoriteDish: sample.favoriteDish
        });
      }

      // Re-fetch aggregated list
      return await this.getFollowersForTruck(truck.id);
    } catch (err) {
      console.error('Error seeding sample followers:', err);
      return this.getMockFollowersForPreview(truck);
    }
  },

  /**
   * Returns rich mock follower records for initial preview when database is cold
   */
  getMockFollowersForPreview(truck: Truck): FoodieFollowerDetail[] {
    return [
      {
        id: 'sub_mock_1',
        email: 'elena.rostova@techbellevue.io',
        displayName: 'Elena Rostova',
        phone: '(425) 555-0182',
        subscribedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 3,
        averageRatingGiven: 5.0,
        cateringOrdersCount: 4,
        lifetimeSpendAmount: 1850.00,
        engagementTier: 'vip_diner',
        dietaryPreferences: ['Gluten-Free', 'High-Protein'],
        favoriteDish: 'Truffle Bacon Sliders & Truffle Fries',
        vipCustomTag: 'VIP Corporate Organizer',
        privateOwnerNotes: 'Lead event coordinator for Amazon Bellevue engineering team. Frequently arranges 50+ person catering orders.',
        lastInteractionDate: '2026-09-21'
      },
      {
        id: 'sub_mock_2',
        email: 'marcus.chen@outlook.com',
        displayName: 'Marcus Chen',
        phone: '(206) 555-4921',
        subscribedAt: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 2,
        averageRatingGiven: 4.8,
        cateringOrdersCount: 2,
        lifetimeSpendAmount: 420.00,
        engagementTier: 'frequent_buyer',
        dietaryPreferences: ['Halal', 'Nut-Allergy'],
        favoriteDish: 'Crispy Garlic Herb Chicken Box',
        vipCustomTag: 'Bellevue Downtown Regular',
        privateOwnerNotes: 'Visits City Center Plaza every Tuesday and Thursday lunch rush. Loves spicy dipping sauce on the side.',
        lastInteractionDate: '2026-09-24'
      },
      {
        id: 'sub_mock_3',
        email: 'samantha.miller@gmail.com',
        displayName: 'Samantha & David Miller',
        phone: '(425) 555-8832',
        subscribedAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 1,
        averageRatingGiven: 5.0,
        cateringOrdersCount: 1,
        lifetimeSpendAmount: 2400.00,
        engagementTier: 'vip_diner',
        dietaryPreferences: ['Dairy-Free'],
        favoriteDish: 'Slow Smoked Brisket Quesadilla',
        vipCustomTag: 'Wedding Catering Client',
        privateOwnerNotes: 'Booked wedding rehearsal dinner catering for Sept 2026. Very responsive on messaging.',
        lastInteractionDate: '2026-09-18'
      },
      {
        id: 'sub_mock_4',
        email: 'priya.patel@redmondhealth.org',
        displayName: 'Priya Patel',
        phone: '(425) 555-7319',
        subscribedAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 2,
        averageRatingGiven: 4.9,
        cateringOrdersCount: 0,
        lifetimeSpendAmount: 145.00,
        engagementTier: 'loyal_follower',
        dietaryPreferences: ['Vegetarian'],
        favoriteDish: 'Fire-Roasted Poblano Veggie Burrito',
        vipCustomTag: 'Medical Center Staff',
        privateOwnerNotes: 'Follower since spring. Coordinates weekly group pickup orders for clinic break room staff.',
        lastInteractionDate: '2026-09-15'
      },
      {
        id: 'sub_mock_5',
        email: 'jordan.vance@soundtransit.org',
        displayName: 'Jordan Vance',
        phone: '(206) 555-1194',
        subscribedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 1,
        averageRatingGiven: 5.0,
        cateringOrdersCount: 0,
        lifetimeSpendAmount: 38.50,
        engagementTier: 'new_subscriber',
        dietaryPreferences: [],
        favoriteDish: 'Signature Smash Burger & Rosemary Tots',
        vipCustomTag: 'Eastside Commuter',
        privateOwnerNotes: 'Subscribed last week via Downtown Bellevue Park QR code scan.',
        lastInteractionDate: '2026-09-22'
      },
      {
        id: 'sub_mock_6',
        email: 'chloe.tremblay@uw.edu',
        displayName: 'Chloe Tremblay',
        phone: '(425) 555-9014',
        subscribedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
        notifyOnLocationUpdate: true,
        active: true,
        isFavorite: true,
        reviewsCount: 1,
        averageRatingGiven: 5.0,
        cateringOrdersCount: 0,
        lifetimeSpendAmount: 92.00,
        engagementTier: 'loyal_follower',
        dietaryPreferences: ['Pescatarian'],
        favoriteDish: 'Baja Fish Tacos & Mango Salsa',
        vipCustomTag: 'UW Bellevue Student Union',
        privateOwnerNotes: 'Campus foodie influencer with 12k local food followers. Loves sharing photos of daily specials.',
        lastInteractionDate: '2026-09-23'
      }
    ];
  }
};

