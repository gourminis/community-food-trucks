import { CrmContact } from '../services/masterCrmService';

export interface QuickEmailTemplate {
  id: string;
  name: string;
  category: 'Follow-Up' | 'Catering' | 'Foodies' | 'Vendors' | 'Thank You';
  subject: string;
  body: string;
  description: string;
}

export interface CampaignBlueprint {
  id: string;
  name: string;
  badge: string;
  description: string;
  targetRole: 'ALL' | 'GUEST_LEAD' | 'FOODIE' | 'FOOD_TRUCK' | 'LOCATION_MANAGER' | 'ADMIN';
  recommendedTemplateIds: string[];
  defaultSubject: string;
  defaultSms: string;
  fallbackHtml: string;
}

export const QUICK_EMAIL_TEMPLATES: QuickEmailTemplate[] = [
  {
    id: 'quick_quote_followup',
    name: 'Quick Quote Follow-Up',
    category: 'Follow-Up',
    description: 'Friendly nudge to check if they reviewed their catering quotes.',
    subject: 'Following up on your food truck catering quote — {{eventTitle}}',
    body: `Hi {{clientName}},

Just checking in to see if you had a chance to look over the food truck proposals for {{eventTitle}}.

We have great trucks available for your date and would love to lock in your favorite before calendars fill up. Let me know if you have any questions about menus, dietary options, or pricing — happy to jump on a quick 5-minute call!

Best,
CommunityFoodTrucks.com Team`
  },
  {
    id: 'quick_checking_in',
    name: 'Quick Check-In & Availability',
    category: 'Catering',
    description: 'Short, personal check-in for leads or returning clients.',
    subject: 'Quick check-in from CommunityFoodTrucks.com',
    body: `Hi {{clientName}},

Hope your week is going well! I wanted to reach out and see if you have any upcoming office lunches, company socials, or private events on the calendar where a food truck would be a hit.

We've added several new local trucks to the roster this month. Reply anytime and I'll send over a curated lineup for your group!

Best,
CommunityFoodTrucks.com Team`
  },
  {
    id: 'quick_thank_you_review',
    name: 'Post-Event Thank You & Review',
    category: 'Thank You',
    description: 'Thank a catering client after their event and ask for a quick review.',
    subject: 'Thank you for booking with CommunityFoodTrucks.com!',
    body: `Hi {{clientName}},

Thank you so much for hosting {{winningTruck}} for your event! We hope your guests loved the food and service.

If you have 30 seconds, we'd love to hear how everything went — your feedback helps our local food trucks grow and helps future hosts pick the right truck.

Looking forward to working with you again soon!

Warmly,
CommunityFoodTrucks.com Team`
  },
  {
    id: 'quick_schedule_call',
    name: 'Schedule a 5-Min Planning Call',
    category: 'Follow-Up',
    description: 'Offer a fast call to finalize truck selection and logistics.',
    subject: 'Quick 5-min call to finalize your food truck lineup?',
    body: `Hi {{clientName}},

I'd love to help make planning {{eventTitle}} effortless. Do you have 5 minutes today or tomorrow to review headcount, arrival timing, and truck options?

Just reply with a time that works best for you (or your best phone number) and I'll reach right out.

Best,
CommunityFoodTrucks.com Team`
  },
  {
    id: 'quick_vendor_welcome',
    name: 'Food Truck Partner Intro',
    category: 'Vendors',
    description: 'Personal welcome for food truck owners joining the network.',
    subject: 'Welcome to CommunityFoodTrucks.com — ready for more catering bookings?',
    body: `Hi {{clientName}},

Welcome to CommunityFoodTrucks.com! We're excited to have you in our nationwide food truck network.

Make sure your truck profile, menu highlights, and catering availability are up to date so we can dispatch qualified corporate, wedding, and private event leads straight to you.

Reply here anytime if you'd like help optimizing your listing!

Best,
CommunityFoodTrucks.com Team`
  },
  {
    id: 'quick_corporate_lunch',
    name: 'Office Park / Corporate Lunch Program',
    category: 'Catering',
    description: 'Pitch a rotating weekly food truck lunch schedule to hosts & offices.',
    subject: 'Bring rotating local food trucks to your office campus',
    body: `Hi {{clientName}},

Are you looking for an easy, zero-cost perk for your team or building tenants? We organize rotating weekly food truck lunch lineups with vetted, insured local trucks — handling scheduling, menus, and arrival logistics for you.

Let me know if you'd like a sample 4-week rotation schedule for your location!

Best,
CommunityFoodTrucks.com Team`
  }
];

export const STANDARD_CAMPAIGN_BLUEPRINTS: CampaignBlueprint[] = [
  {
    id: 'bp_corporate_catering',
    name: 'Corporate Catering Outreach',
    badge: 'B2B / Events',
    description: 'Target event planners & corporate buyers to book food trucks for office lunches and company socials.',
    targetRole: 'GUEST_LEAD',
    recommendedTemplateIds: ['catering_rfp_submitted', 'catering_bid_received'],
    defaultSubject: 'Make Your Next Company Event Unforgettable with Local Food Trucks',
    defaultSms: 'Planning an upcoming office lunch or team event? Book top local food trucks in minutes at CommunityFoodTrucks.com!',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#4f46e5;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">CommunityFoodTrucks.com · Corporate Catering</p>
      <h1 style="font-size:24px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, ready to upgrade your next team event?</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">Skip the standard boxed lunches. Bring vetted, insured local food trucks directly to your office campus, client appreciation day, or company celebration.</p>
      <ul style="font-size:14px;color:#334155;line-height:1.8;padding-left:20px;">
        <li>Compare competing bids &amp; per-person menus in one place</li>
        <li>Gluten-free, vegan, halal &amp; custom dietary options</li>
        <li>Dedicated event coordination from quote to service</li>
      </ul>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com/catering" style="display:inline-block;background:#4f46e5;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">Request a Free Catering Quote →</a></div>
    </div>`
  },
  {
    id: 'bp_open_rfp_followup',
    name: 'Open Quote & Proposal Nudge',
    badge: 'Conversion',
    description: 'Re-engage catering leads who requested a quote to review proposals and lock in their truck.',
    targetRole: 'GUEST_LEAD',
    recommendedTemplateIds: ['catering_bid_received', 'catering_proposal_accepted'],
    defaultSubject: 'Your food truck proposals are ready to review, {{clientName}}',
    defaultSms: 'Hi {{clientName}}! Your food truck catering quotes are waiting on CommunityFoodTrucks.com. Lock in your date before trucks book up!',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">Action Needed · Catering Proposals</p>
      <h1 style="font-size:22px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, your event date is approaching!</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">Popular food trucks book out 4–6 weeks in advance. Review your competing truck bids now to reserve your top choice with zero stress.</p>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com/catering" style="display:inline-block;background:#059669;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">View My Catering Proposals →</a></div>
    </div>`
  },
  {
    id: 'bp_weekly_foodie_lineup',
    name: 'Weekly Foodie Lineup & Perks',
    badge: 'Retention',
    description: 'Notify foodies and truck followers about this week’s local schedules, specials, and new trucks.',
    targetRole: 'FOODIE',
    recommendedTemplateIds: ['welcome_foodie', 'foodie_truck_alert'],
    defaultSubject: 'This Week’s Local Food Truck Lineup & Specials',
    defaultSms: 'Hungry? See where your favorite local food trucks are parked today on CommunityFoodTrucks.com!',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#ea580c;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">Weekly Foodie Digest</p>
      <h1 style="font-size:24px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, see who’s serving near you this week!</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">Discover live GPS truck locations, rotating lunch spots, and weekend festivals happening across your neighborhood.</p>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com/trucks" style="display:inline-block;background:#ea580c;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">Explore Live Food Truck Map →</a></div>
    </div>`
  },
  {
    id: 'bp_vendor_growth',
    name: 'Food Truck Vendor Growth & Leads',
    badge: 'Fleet Partners',
    description: 'Encourage food truck owners to update menus, claim leads, and grow their catering revenue.',
    targetRole: 'FOOD_TRUCK',
    recommendedTemplateIds: ['vendor_welcome', 'vendor_new_rfp_dispatch'],
    defaultSubject: 'New Catering Leads & Calendar Opportunities Waiting for Your Truck',
    defaultSms: 'Food Truck Owners: New catering requests are live! Log in to CommunityFoodTrucks.com to submit your bid.',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#4f46e5;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">Fleet Partner Update</p>
      <h1 style="font-size:22px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, fill your open catering dates faster</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">Corporate clients and private event hosts are actively requesting quotes. Keep your menu photos and availability current to win more bids.</p>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com/owner" style="display:inline-block;background:#4f46e5;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">Open Truck Owner Portal →</a></div>
    </div>`
  },
  {
    id: 'bp_property_host',
    name: 'Property Host & Office Park Program',
    badge: 'Locations',
    description: 'Engage property managers & apartment/office hosts to schedule recurring food truck rotations.',
    targetRole: 'LOCATION_MANAGER',
    recommendedTemplateIds: ['host_welcome'],
    defaultSubject: 'Schedule Your Next Monthly Food Truck Rotation',
    defaultSms: 'Property Hosts: Ready to set next month’s food truck schedule? Manage your spots at CommunityFoodTrucks.com.',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#0284c7;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">Property Host Program</p>
      <h1 style="font-size:22px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, let’s fill next month’s food truck calendar</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">Give your residents and office tenants something to look forward to every week with curated, rotating food trucks.</p>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com/locations" style="display:inline-block;background:#0284c7;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">Manage Host Locations →</a></div>
    </div>`
  },
  {
    id: 'bp_platform_newsletter',
    name: 'All-Audience Seasonal Newsletter',
    badge: 'Broadcast',
    description: 'Platform-wide seasonal update for diners, event hosts, and food truck partners.',
    targetRole: 'ALL',
    recommendedTemplateIds: ['welcome_foodie'],
    defaultSubject: 'What’s Cooking This Season on CommunityFoodTrucks.com',
    defaultSms: 'See new food trucks, upcoming events, and catering specials on CommunityFoodTrucks.com!',
    fallbackHtml: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
      <p style="font-size:12px;font-weight:700;color:#4f46e5;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px;">CommunityFoodTrucks.com Newsletter</p>
      <h1 style="font-size:24px;color:#0f172a;margin:0 0 12px;">Hi {{clientName}}, here’s what’s new this season!</h1>
      <p style="font-size:15px;color:#475569;line-height:1.6;">From street tacos and wood-fired pizza to gourmet desserts, discover the best local food trucks for lunch today or catering your next big gathering.</p>
      <div style="margin-top:24px;"><a href="https://communityfoodtrucks.com" style="display:inline-block;background:#4f46e5;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">Visit CommunityFoodTrucks.com →</a></div>
    </div>`
  }
];

/**
 * Personalize quick-email / template placeholders for a specific CRM contact.
 */
export function personalizeForContact(text: string, contact: CrmContact): string {
  const firstLead = contact.cateringLeads?.[0];
  const winningTruck = contact.winningTruckNames?.[0] || firstLead?.winningTruckName || 'our food truck team';
  const eventTitle = firstLead?.eventTitle || 'your upcoming event';
  const eventDate = firstLead?.eventDate || 'your upcoming date';
  return (text || '')
    .replace(/\{\{clientName\}\}/g, contact.name || 'there')
    .replace(/\{\{name\}\}/g, contact.name || 'there')
    .replace(/\{\{winningTruck\}\}/g, winningTruck)
    .replace(/\{\{truckName\}\}/g, winningTruck)
    .replace(/\{\{eventTitle\}\}/g, eventTitle)
    .replace(/\{\{eventDate\}\}/g, eventDate);
}

/**
 * Convert HTML email content to readable plain text for native `mailto:` clients.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Build a safe `mailto:` URL that opens the user's native email client on PC or mobile.
 */
export function buildNativeMailtoUrl(params: {
  to?: string;
  bcc?: string[];
  subject?: string;
  body?: string;
}): string {
  const toPart = encodeURIComponent(params.to || '');
  const queryParts: string[] = [];
  if (params.bcc && params.bcc.length > 0) {
    queryParts.push(`bcc=${encodeURIComponent(params.bcc.join(','))}`);
  }
  if (params.subject) {
    queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  }
  if (params.body) {
    // Keep body under safe mailto URI length (~1800 chars) so Outlook/iOS Mail never truncates silently
    const trimmedBody = params.body.length > 1800 ? `${params.body.slice(0, 1790)}...` : params.body;
    queryParts.push(`body=${encodeURIComponent(trimmedBody)}`);
  }
  return `mailto:${toPart}${queryParts.length > 0 ? `?${queryParts.join('&')}` : ''}`;
}
