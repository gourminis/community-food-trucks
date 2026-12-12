import {
  compileEmailBlocksToHtml,
  getDefaultBlocksForTemplate,
  type EmailBlock,
  type EmailThemeConfig,
} from '../utils/emailBlockCompiler';

export interface EmailTemplateDefinition {
  id: string;
  name: string;
  category: 'onboarding' | 'catering' | 'vendor' | 'billing' | 'compliance' | 'utm_proposals';
  description: string;
  defaultSubject: string;
  smsBody: string;
  htmlBody: string;
  placeholders: string[];
  blocks?: EmailBlock[];
  theme?: EmailThemeConfig;
  updatedAt?: string;
  isCustom?: boolean;
}

const RAW_TEMPLATES: Omit<EmailTemplateDefinition, 'htmlBody'>[] = [
  {
    id: 'welcome_foodie',
    name: 'Welcome Diner / Foodie Signup',
    category: 'onboarding',
    description: 'Sent automatically when a diner creates an account or joins CommunityFoodTrucks.com for local truck alerts and catering quotes.',
    defaultSubject: 'Welcome to CommunityFoodTrucks.com — Local Food Trucks Near You',
    smsBody: 'Welcome to CommunityFoodTrucks.com, {{clientName}}! Discover live local food trucks & request free catering quotes: {{magicLink}}',
    placeholders: ['clientName', 'userEmail', 'favoriteCuisine', 'magicLink'],
  },
  {
    id: 'vendor_registration',
    name: 'Food Truck Partner Onboarding',
    category: 'vendor',
    description: 'Sent when an independent food truck owner or local caterer registers their truck on CommunityFoodTrucks.com.',
    defaultSubject: 'Welcome to CommunityFoodTrucks.com, {{truckName}}! Your Owner Portal Is Ready',
    smsBody: 'Welcome {{truckName}}! Your profile is live on CommunityFoodTrucks.com. Complete your permits & menu in your Owner Portal: {{magicLink}}',
    placeholders: ['truckName', 'ownerName', 'ownerEmail', 'magicLink'],
  },
  {
    id: 'catering_rfp_received',
    name: 'Catering Request Confirmed (Host Receipt)',
    category: 'catering',
    description: 'Sent immediately to event hosts upon submitting a Quick Quote or 5-Step Catering Planner request, linking to their Private Catering Vault.',
    defaultSubject: 'Catering Request Confirmed: {{eventTitle}} (Ref #{{requestId}})',
    smsBody: 'Hi {{clientName}}, your catering request for {{eventDate}} is live! Compare quotes from local food trucks in your vault: {{magicLink}}',
    placeholders: ['clientName', 'eventTitle', 'eventDate', 'headcount', 'requestId', 'magicLink'],
  },
  {
    id: 'vendor_bid_submitted',
    name: 'New Catering Proposal Ready (Host Alert)',
    category: 'catering',
    description: 'Sent to event hosts whenever a local food truck submits a custom menu & pricing proposal to their Private Catering Vault.',
    defaultSubject: 'New Catering Proposal from {{truckName}} for {{eventTitle}}',
    smsBody: 'New quote! {{truckName}} sent a custom catering proposal (${{bidAmount}}) for {{eventTitle}}. Review & compare: {{magicLink}}',
    placeholders: ['clientName', 'truckName', 'eventTitle', 'bidAmount', 'magicLink'],
  },
  {
    id: 'catering_contract_awarded',
    name: 'Catering Booking Awarded (Truck Owner Alert)',
    category: 'vendor',
    description: 'Sent to a food truck owner when an event host accepts their catering proposal and awards the booking.',
    defaultSubject: 'Booking Awarded: {{truckName}} Selected for {{eventTitle}} ({{eventDate}})',
    smsBody: 'Congrats {{truckName}}! {{clientName}} accepted your ${{bidAmount}} proposal for {{eventDate}}. Send your invoice in the Owner Portal: {{magicLink}}',
    placeholders: ['truckName', 'clientName', 'eventTitle', 'eventDate', 'headcount', 'bidAmount', 'magicLink'],
  },
  {
    id: 'catering_invoice_issued',
    name: 'Catering Invoice & Online Payment Link',
    category: 'billing',
    description: 'Sent to event hosts when their selected food truck issues an itemized catering invoice with secure online payment.',
    defaultSubject: 'Invoice #{{invoiceId}} Ready from {{truckName}} — {{eventTitle}}',
    smsBody: 'Hi {{clientName}}, your invoice (#{{invoiceId}}) from {{truckName}} for ${{amountDue}} is ready. Review & pay securely: {{magicLink}}',
    placeholders: ['clientName', 'truckName', 'eventTitle', 'amountDue', 'dueDate', 'invoiceId', 'magicLink'],
  },
  {
    id: 'schedule_booking_confirmed',
    name: 'Community Spot Shift Confirmed',
    category: 'vendor',
    description: 'Sent to truck owners when a daily street or community hub shift is confirmed and published to the live map.',
    defaultSubject: 'Shift Confirmed: {{truckName}} at {{locationName}} ({{date}})',
    smsBody: 'Confirmed! {{truckName}} is scheduled at {{locationName}} on {{date}} ({{timeSlot}}). View calendar: {{magicLink}}',
    placeholders: ['truckName', 'locationName', 'date', 'timeSlot', 'magicLink'],
  },
  {
    id: 'compliance_permit_expiring',
    name: 'Permit & Insurance Renewal Reminder',
    category: 'compliance',
    description: 'Automated alert reminding food truck owners to renew expiring local health permits, fire inspections, or COI certificates.',
    defaultSubject: 'Action Required: {{documentType}} for {{truckName}} Expires {{expiryDate}}',
    smsBody: 'Compliance reminder for {{truckName}}: your {{documentType}} expires on {{expiryDate}}. Upload renewal in your Owner Portal: {{magicLink}}',
    placeholders: ['ownerName', 'truckName', 'documentType', 'expiryDate', 'magicLink'],
  },
  {
    id: 'utm_proposal_corporate',
    name: 'Corporate & Office Campus Catering Proposal',
    category: 'utm_proposals',
    description: 'Targeted outreach template for HR teams, office managers, and corporate event planners booking local food trucks.',
    defaultSubject: 'Local Food Truck Catering Lineup for {{companyName}} ({{eventDate}})',
    smsBody: 'Hi {{clientName}}, curated local food trucks for {{companyName}} on {{eventDate}} ({{headcount}} guests). Compare free quotes: {{magicLink}}',
    placeholders: ['clientName', 'companyName', 'headcount', 'eventDate', 'magicLink'],
  },
  {
    id: 'utm_proposal_wedding',
    name: 'Wedding & Private Celebration Proposal',
    category: 'utm_proposals',
    description: 'Targeted outreach template for weddings, rehearsal dinners, graduation parties, and private milestone celebrations.',
    defaultSubject: 'Custom Food Truck Catering for Your Celebration, {{clientName}}',
    smsBody: 'Hi {{clientName}}, explore local chef-driven food trucks for your {{eventDate}} celebration ({{headcount}} guests): {{magicLink}}',
    placeholders: ['clientName', 'headcount', 'eventDate', 'magicLink'],
  },
  {
    id: 'utm_proposal_festival',
    name: 'Community Festival & Public Rally Proposal',
    category: 'utm_proposals',
    description: 'Targeted outreach template for neighborhood rallies, municipal parks, schools, and public festival organizers.',
    defaultSubject: 'Local Food Truck Lineup for Your {{eventDate}} Community Event',
    smsBody: 'Hi {{clientName}}, coordinate vetted local food trucks for your {{eventDate}} event ({{headcount}} guests): {{magicLink}}',
    placeholders: ['clientName', 'headcount', 'eventDate', 'magicLink'],
  },
  {
    id: 'truck_location_alert',
    name: 'Live Food Truck Arrival Alert (Foodie)',
    category: 'onboarding',
    description: 'Sent to foodies when a favorited local food truck publishes a live shift in their community.',
    defaultSubject: '{{truckName}} Is Serving at {{locationName}} on {{date}}',
    smsBody: '{{truckName}} is serving at {{locationName}} ({{timeSlot}}). Menu & directions: {{magicLink}}',
    placeholders: ['truckName', 'locationName', 'address', 'date', 'timeSlot', 'magicLink'],
  },
  {
    id: 'kitchen_label_sheet',
    name: 'Kitchen Label Studio Printable Sheet',
    category: 'vendor',
    description: 'Sent when a truck owner emails themselves or their kitchen team a printable Avery allergen or menu label sheet.',
    defaultSubject: '{{truckName}} — Printable Kitchen Label Sheet: {{labelName}}',
    smsBody: 'Your printable Kitchen Label Sheet ({{labelName}}) for {{truckName}} has been sent to your email.',
    placeholders: ['truckName', 'labelName', 'sheetType'],
  },
];

export const PRELOADED_EMAIL_TEMPLATES: EmailTemplateDefinition[] = RAW_TEMPLATES.map((tpl) => {
  const draft: EmailTemplateDefinition = { ...tpl, htmlBody: '' };
  const { blocks, theme } = getDefaultBlocksForTemplate(draft);
  return {
    ...draft,
    htmlBody: compileEmailBlocksToHtml(blocks, theme),
  };
});
