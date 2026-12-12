import type { EmailTemplateDefinition } from '../data/emailTemplatesData';

export type EmailBlockType =
  | 'header'
  | 'hero'
  | 'text'
  | 'image'
  | 'button'
  | 'callout'
  | 'details_table'
  | 'divider'
  | 'spacer'
  | 'footer';

export interface EmailDetailRow {
  id: string;
  label: string;
  value: string;
}

export interface EmailBlock {
  id: string;
  type: EmailBlockType;
  // Shared typography / layout
  align?: 'left' | 'center' | 'right';
  paddingY?: number;
  // Header
  brandName?: string;
  subtitle?: string;
  badgeText?: string;
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
  // Hero / Text / Callout
  eyebrow?: string;
  heading?: string;
  body?: string;
  fontSize?: number;
  // Image
  imageUrl?: string;
  altText?: string;
  caption?: string;
  borderRadius?: number;
  // Button
  buttonText?: string;
  buttonUrl?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  fullWidth?: boolean;
  // Details Table
  tableTitle?: string;
  rows?: EmailDetailRow[];
  // Divider / Spacer
  dividerColor?: string;
  height?: number;
  // Footer
  companyName?: string;
  companyAddress?: string;
  footerNote?: string;
}

export interface EmailThemeConfig {
  preset: 'cft_signature' | 'clean_light' | 'midnight_dark' | 'warm_culinary';
  outerBg: string;
  cardBg: string;
  cardBorder: string;
  textColor: string;
  mutedTextColor: string;
  accentColor: string;
  cardRadius: number;
  maxWidth: number;
  fontFamily: string;
}

export const EMAIL_THEME_PRESETS: Record<EmailThemeConfig['preset'], EmailThemeConfig> = {
  cft_signature: {
    preset: 'cft_signature',
    outerBg: '#f4f4f5',
    cardBg: '#ffffff',
    cardBorder: '#e4e4e7',
    textColor: '#0f172a',
    mutedTextColor: '#475569',
    accentColor: '#f97316',
    cardRadius: 16,
    maxWidth: 600,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  clean_light: {
    preset: 'clean_light',
    outerBg: '#f1f5f9',
    cardBg: '#ffffff',
    cardBorder: '#e2e8f0',
    textColor: '#0f172a',
    mutedTextColor: '#475569',
    accentColor: '#4f46e5',
    cardRadius: 16,
    maxWidth: 600,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  midnight_dark: {
    preset: 'midnight_dark',
    outerBg: '#09090b',
    cardBg: '#0f172a',
    cardBorder: '#1e293b',
    textColor: '#f8fafc',
    mutedTextColor: '#cbd5e1',
    accentColor: '#f97316',
    cardRadius: 16,
    maxWidth: 600,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  warm_culinary: {
    preset: 'warm_culinary',
    outerBg: '#fef3c7',
    cardBg: '#fffbeb',
    cardBorder: '#fde68a',
    textColor: '#1c1917',
    mutedTextColor: '#57534e',
    accentColor: '#ea580c',
    cardRadius: 16,
    maxWidth: 600,
    fontFamily: "Georgia, 'Times New Roman', serif",
  },
};

export const SAMPLE_PLACEHOLDER_DATA: Record<string, string> = {
  clientName: 'Jordan Taylor',
  userEmail: 'jordan.taylor@example.com',
  favoriteCuisine: 'Artisan Tacos & Wood-Fired Grill',
  magicLink: 'https://communityfoodtrucks.com/catering/portal/sample-vault',
  truckName: 'Rolling Hearth Kitchen',
  ownerName: 'Alex Morgan',
  ownerEmail: 'chef@rollinghearth.example.com',
  eventTitle: 'Quarterly Team Appreciation Lunch',
  eventDate: 'Fri, Dec 18, 2026',
  serviceWindow: '11:30 AM – 2:00 PM',
  headcount: '120',
  requestId: 'cat-req-94a21c',
  bidAmount: '2,850',
  amountDue: '2,850.00',
  dueDate: 'Dec 11, 2026',
  invoiceId: 'INV-2026-0412',
  locationName: 'Midtown Commons Plaza',
  date: 'Fri, Dec 18, 2026',
  timeSlot: '11:30 AM – 2:00 PM',
  documentType: 'Local Health Department Permit',
  expiryDate: 'Jan 15, 2027',
  companyName: 'Summit Innovations Group',
  labelName: 'Smoked Brisket Slider (Allergen Label)',
  sheetType: 'Avery 5160 (30 per sheet)',
  address: '450 Main Street Plaza, Suite 100',
};

export function createBlockId(prefix = 'blk'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultBlock(type: EmailBlockType, theme: EmailThemeConfig): EmailBlock {
  const isDark = theme.preset === 'midnight_dark';
  switch (type) {
    case 'header':
      return {
        id: createBlockId('hdr'),
        type: 'header',
        brandName: 'CommunityFoodTrucks.com',
        subtitle: 'Local Food Trucks & Caterers in Your Community',
        badgeText: 'COMMUNITY FOOD TRUCKS',
        bgColor: '#0f172a',
        textColor: '#ffffff',
        accentColor: theme.accentColor,
        align: 'center',
        paddingY: 26,
      };
    case 'hero':
      return {
        id: createBlockId('hero'),
        type: 'hero',
        eyebrow: 'COMMUNITY UPDATE',
        heading: 'Hello, {{clientName}}',
        body: 'CommunityFoodTrucks.com connects you directly with vetted, permitted food trucks and local caterers right in your neighborhood.',
        align: 'left',
        paddingY: 20,
      };
    case 'text':
      return {
        id: createBlockId('txt'),
        type: 'text',
        body: 'Add your message details, event notes, or next steps here. Everything compiles to clean, mobile-responsive email HTML.',
        fontSize: 15,
        align: 'left',
        paddingY: 10,
      };
    case 'image':
      return {
        id: createBlockId('img'),
        type: 'image',
        imageUrl: 'https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?auto=format&fit=crop&w=900&q=80',
        altText: 'Local food trucks serving fresh street food',
        caption: 'Vetted local food trucks and independent caterers in your community',
        borderRadius: 12,
        align: 'center',
        paddingY: 12,
      };
    case 'button':
      return {
        id: createBlockId('btn'),
        type: 'button',
        buttonText: 'Open Your Portal',
        buttonUrl: '{{magicLink}}',
        buttonBgColor: theme.accentColor,
        buttonTextColor: '#ffffff',
        borderRadius: 10,
        align: 'center',
        fullWidth: false,
        paddingY: 18,
      };
    case 'callout':
      return {
        id: createBlockId('call'),
        type: 'callout',
        heading: 'Direct Local Connection',
        body: 'No middleman markups. Compare transparent menus, message truck owners directly, and book with confidence.',
        bgColor: isDark ? '#1e293b' : '#fff7ed',
        accentColor: theme.accentColor,
        textColor: isDark ? '#e2e8f0' : '#334155',
        paddingY: 12,
      };
    case 'details_table':
      return {
        id: createBlockId('tbl'),
        type: 'details_table',
        tableTitle: 'Event Summary',
        bgColor: isDark ? '#1e293b' : '#f8fafc',
        rows: [
          { id: createBlockId('row'), label: 'Event', value: '{{eventTitle}}' },
          { id: createBlockId('row'), label: 'Date', value: '{{eventDate}}' },
          { id: createBlockId('row'), label: 'Estimated Guests', value: '{{headcount}} guests' },
        ],
        paddingY: 12,
      };
    case 'divider':
      return {
        id: createBlockId('div'),
        type: 'divider',
        dividerColor: isDark ? '#334155' : '#e2e8f0',
        paddingY: 12,
      };
    case 'spacer':
      return {
        id: createBlockId('spc'),
        type: 'spacer',
        height: 18,
      };
    case 'footer':
      return {
        id: createBlockId('ftr'),
        type: 'footer',
        companyName: 'CommunityFoodTrucks.com',
        companyAddress: 'Connecting Local Food Trucks & Caterers Across the USA',
        footerNote: 'Direct bookings · Zero brokerage markups · Local community hospitality',
        align: 'center',
        paddingY: 20,
      };
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTextWithBreaks(raw: string): string {
  return escapeHtml(raw).replace(/\n/g, '<br />');
}

function sanitizeUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('{{') && trimmed.endsWith('}}')) return trimmed;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed;
  return '#';
}

export function compileEmailBlocksToHtml(blocks: EmailBlock[], theme: EmailThemeConfig): string {
  const renderedBlocks = blocks
    .map((block) => {
      const align = block.align || 'left';
      const padY = block.paddingY ?? 12;

      switch (block.type) {
        case 'header': {
          const bg = block.bgColor || '#0f172a';
          const fg = block.textColor || '#ffffff';
          const accent = block.accentColor || theme.accentColor;
          const badgeHtml = block.badgeText
            ? `<div style="margin-bottom:10px;"><span style="display:inline-block;background:${accent};color:${
                accent.toLowerCase() === '#f59e0b' || accent.toLowerCase() === '#38bdf8' ? '#0f172a' : '#ffffff'
              };font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;padding:4px 11px;border-radius:999px;">${escapeHtml(
                block.badgeText
              )}</span></div>`
            : '';
          const subHtml = block.subtitle
            ? `<p style="margin:6px 0 0 0;color:#94a3b8;font-size:13px;line-height:1.45;">${escapeHtml(
                block.subtitle
              )}</p>`
            : '';
          return `
<tr>
  <td align="${align}" style="background:${bg};padding:${padY}px 32px;border-bottom:3px solid ${accent};text-align:${align};">
    ${badgeHtml}
    <h1 style="margin:0;color:${fg};font-size:22px;font-weight:800;letter-spacing:-0.02em;line-height:1.25;">${escapeHtml(
      block.brandName || 'CommunityFoodTrucks.com'
    )}</h1>
    ${subHtml}
  </td>
</tr>`;
        }

        case 'hero': {
          const eyebrowHtml = block.eyebrow
            ? `<p style="margin:0 0 6px 0;color:${theme.accentColor};font-size:11px;font-weight:800;letter-spacing:0.09em;text-transform:uppercase;">${escapeHtml(
                block.eyebrow
              )}</p>`
            : '';
          const bodyHtml = block.body
            ? `<p style="margin:10px 0 0 0;color:${theme.mutedTextColor};font-size:15px;line-height:1.65;">${formatTextWithBreaks(
                block.body
              )}</p>`
            : '';
          return `
<tr>
  <td align="${align}" style="padding:${padY}px 32px;text-align:${align};">
    ${eyebrowHtml}
    <h2 style="margin:0;color:${theme.textColor};font-size:22px;font-weight:800;letter-spacing:-0.02em;line-height:1.3;">${escapeHtml(
      block.heading || ''
    )}</h2>
    ${bodyHtml}
  </td>
</tr>`;
        }

        case 'text':
          return `
<tr>
  <td align="${align}" style="padding:${padY}px 32px;text-align:${align};">
    <p style="margin:0;color:${block.textColor || theme.mutedTextColor};font-size:${
      block.fontSize || 15
    }px;line-height:1.65;">${formatTextWithBreaks(block.body || '')}</p>
  </td>
</tr>`;

        case 'image': {
          const radius = block.borderRadius ?? 12;
          const captionHtml = block.caption
            ? `<p style="margin:8px 0 0 0;color:${theme.mutedTextColor};font-size:12px;text-align:${align};">${escapeHtml(
                block.caption
              )}</p>`
            : '';
          return `
<tr>
  <td align="${align}" style="padding:${padY}px 32px;text-align:${align};">
    <img src="${escapeHtml(sanitizeUrl(block.imageUrl || ''))}" alt="${escapeHtml(
      block.altText || ''
    )}" style="display:block;width:100%;max-width:100%;height:auto;border-radius:${radius}px;border:0;" />
    ${captionHtml}
  </td>
</tr>`;
        }

        case 'button': {
          const btnBg = block.buttonBgColor || theme.accentColor;
          const btnFg = block.buttonTextColor || '#ffffff';
          const radius = block.borderRadius ?? 10;
          const widthStyle = block.fullWidth
            ? 'display:block;width:100%;box-sizing:border-box;text-align:center;'
            : 'display:inline-block;';
          return `
<tr>
  <td align="${align}" style="padding:${padY}px 32px;text-align:${align};">
    <a href="${escapeHtml(sanitizeUrl(block.buttonUrl || '#'))}" style="${widthStyle}background:${btnBg};color:${btnFg};font-weight:700;font-size:14px;padding:13px 28px;text-decoration:none;border-radius:${radius}px;line-height:1.25;">${escapeHtml(
      block.buttonText || 'Open Portal'
    )}</a>
  </td>
</tr>`;
        }

        case 'callout': {
          const callBg = block.bgColor || (theme.preset === 'midnight_dark' ? '#1e293b' : '#fff7ed');
          const accent = block.accentColor || theme.accentColor;
          const titleHtml = block.heading
            ? `<p style="margin:0 0 6px 0;font-weight:800;font-size:14px;color:${accent};">${escapeHtml(
                block.heading
              )}</p>`
            : '';
          return `
<tr>
  <td style="padding:${padY}px 32px;">
    <div style="background:${callBg};border-left:4px solid ${accent};padding:16px 18px;border-radius:10px;">
      ${titleHtml}
      <p style="margin:0;color:${block.textColor || theme.mutedTextColor};font-size:14px;line-height:1.6;">${formatTextWithBreaks(
        block.body || ''
      )}</p>
    </div>
  </td>
</tr>`;
        }

        case 'details_table': {
          const tblBg = block.bgColor || (theme.preset === 'midnight_dark' ? '#1e293b' : '#f8fafc');
          const rowBorder = theme.preset === 'midnight_dark' ? '#334155' : '#e2e8f0';
          const titleHtml = block.tableTitle
            ? `<p style="margin:0 0 10px 0;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:${theme.accentColor};">${escapeHtml(
                block.tableTitle
              )}</p>`
            : '';
          const rowsHtml = (block.rows || [])
            .map(
              (r, idx) => `
      <tr>
        <td style="padding:8px 0;${idx > 0 ? `border-top:1px solid ${rowBorder};` : ''}color:${
          theme.mutedTextColor
        };font-size:13px;width:42%;">${escapeHtml(r.label)}</td>
        <td style="padding:8px 0;${idx > 0 ? `border-top:1px solid ${rowBorder};` : ''}color:${
          theme.textColor
        };font-size:13px;font-weight:700;text-align:right;">${escapeHtml(r.value)}</td>
      </tr>`
            )
            .join('');
          return `
<tr>
  <td style="padding:${padY}px 32px;">
    <div style="background:${tblBg};border:1px solid ${rowBorder};border-radius:12px;padding:16px 20px;">
      ${titleHtml}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${rowsHtml}
      </table>
    </div>
  </td>
</tr>`;
        }

        case 'divider':
          return `
<tr>
  <td style="padding:${padY}px 32px;">
    <hr style="border:0;border-top:1px solid ${block.dividerColor || theme.cardBorder};margin:0;" />
  </td>
</tr>`;

        case 'spacer':
          return `
<tr>
  <td style="height:${block.height || 20}px;line-height:${block.height || 20}px;font-size:1px;">&nbsp;</td>
</tr>`;

        case 'footer': {
          const borderCol = theme.cardBorder;
          return `
<tr>
  <td align="${align}" style="padding:${padY}px 32px;background:${
    theme.preset === 'midnight_dark' ? '#09090b' : '#fafafa'
  };border-top:1px solid ${borderCol};text-align:${align};">
    <p style="margin:0;color:${theme.textColor};font-size:12px;font-weight:800;letter-spacing:-0.01em;">${escapeHtml(
      block.companyName || 'CommunityFoodTrucks.com'
    )}</p>
    ${
      block.companyAddress
        ? `<p style="margin:4px 0 0 0;color:${theme.mutedTextColor};font-size:11px;">${escapeHtml(
            block.companyAddress
          )}</p>`
        : ''
    }
    ${
      block.footerNote
        ? `<p style="margin:8px 0 0 0;color:${theme.mutedTextColor};font-size:11px;opacity:0.8;">${escapeHtml(
            block.footerNote
          )}</p>`
        : ''
    }
  </td>
</tr>`;
        }
      }
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:28px 12px;background-color:${theme.outerBg};font-family:${theme.fontFamily};color:${theme.textColor};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${theme.outerBg};">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:${theme.maxWidth}px;background-color:${theme.cardBg};border:1px solid ${theme.cardBorder};border-radius:${theme.cardRadius}px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          ${renderedBlocks}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function applySamplePlaceholders(htmlOrText: string): string {
  return String(htmlOrText || '').replace(/\{\{(\w+)\}\}/g, (_match, key) => {
    return SAMPLE_PLACEHOLDER_DATA[key] ?? `{{${key}}}`;
  });
}

const CFT_FOOTER = (idPrefix: string, note: string): EmailBlock => ({
  id: `${idPrefix}_ftr`,
  type: 'footer',
  companyName: 'CommunityFoodTrucks.com',
  companyAddress: 'Local Food Trucks & Caterers in Your Community · Nationwide USA',
  footerNote: note,
  align: 'center',
  paddingY: 20,
});

export function getDefaultBlocksForTemplate(
  template: EmailTemplateDefinition
): { blocks: EmailBlock[]; theme: EmailThemeConfig } {
  if (template.blocks && template.blocks.length > 0 && template.theme) {
    return { blocks: template.blocks, theme: template.theme };
  }

  const signatureTheme = { ...EMAIL_THEME_PRESETS.cft_signature };

  switch (template.id) {
    case 'welcome_foodie':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'wf_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Food Trucks & Local Caterers in Your Community',
            badgeText: 'WELCOME TO THE COMMUNITY',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'wf_hero',
            type: 'hero',
            eyebrow: 'YOUR LOCAL FOOD TRUCK NETWORK',
            heading: 'Welcome, {{clientName}}!',
            body: 'Your Foodie Portal is ready. Discover where local trucks are serving today, follow your favorite chefs for instant arrival alerts, message owners directly, and request free catering quotes from independent local caterers.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'wf_call',
            type: 'callout',
            heading: 'What You Can Do in Your Foodie Portal',
            body: '• Track live daily food truck schedules and community spots near you\n• Save favorite trucks and turn on instant arrival alerts\n• Message truck owners directly about menus or dietary needs\n• Compare custom catering quotes for private parties or office events at zero cost',
            bgColor: '#fff7ed',
            accentColor: '#f97316',
            textColor: '#334155',
            paddingY: 12,
          },
          {
            id: 'wf_btn',
            type: 'button',
            buttonText: 'Explore Live Local Food Trucks',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('wf', 'You are connected directly with local food trucks in your community.'),
        ],
      };

    case 'vendor_registration':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'vr_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Local Fleet & Catering Partner Network',
            badgeText: 'FLEET PARTNER ONBOARDING',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'vr_hero',
            type: 'hero',
            eyebrow: 'OWNER PORTAL READY',
            heading: 'Welcome to the Network, {{truckName}}',
            body: 'Hello {{ownerName}}, your truck profile is live on CommunityFoodTrucks.com. We connect local food trucks and independent caterers directly with neighborhood diners, corporate campuses, and private event hosts across the USA.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'vr_call',
            type: 'callout',
            heading: 'Complete Your 3-Step Launch Checklist',
            body: '1. Upload your local health permit, fire inspection, and Certificate of Insurance\n2. Publish your daily street schedule & catering menu packages\n3. Enable instant catering RFP alerts so you can send custom quotes directly to hosts',
            bgColor: '#f8fafc',
            accentColor: '#4f46e5',
            textColor: '#334155',
            paddingY: 12,
          },
          {
            id: 'vr_btn',
            type: 'button',
            buttonText: 'Open Your Owner Portal',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#0f172a',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('vr', 'Built for independent local food trucks and mobile caterers nationwide.'),
        ],
      };

    case 'catering_rfp_received':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'cr_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Direct Local Food Truck Catering',
            badgeText: 'CATERING REQUEST CONFIRMED',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'cr_hero',
            type: 'hero',
            eyebrow: 'PROPOSALS UNDERWAY',
            heading: 'We Received Your Catering Request, {{clientName}}',
            body: 'Your event details for {{eventTitle}} are logged and ready for vetted local food trucks in your community. As trucks submit custom menus and per-guest pricing, you can compare every quote side-by-side in your Private Catering Vault.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'cr_tbl',
            type: 'details_table',
            tableTitle: 'Event Snapshot',
            bgColor: '#f8fafc',
            rows: [
              { id: 'cr_r1', label: 'Event', value: '{{eventTitle}}' },
              { id: 'cr_r2', label: 'Event Date', value: '{{eventDate}}' },
              { id: 'cr_r3', label: 'Estimated Guests', value: '{{headcount}} guests' },
              { id: 'cr_r4', label: 'Reference ID', value: '{{requestId}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'cr_txt',
            type: 'text',
            body: 'All catering quotes come directly from permitted local food truck owners — with transparent pricing, verified destination sales tax, and zero booking markups.',
            fontSize: 14,
            align: 'left',
            paddingY: 8,
          },
          {
            id: 'cr_btn',
            type: 'button',
            buttonText: 'Open My Private Catering Vault',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('cr', 'Bookmark your Private Catering Vault to compare proposals, message trucks, and approve your booking.'),
        ],
      };

    case 'vendor_bid_submitted':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'vb_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Custom Local Catering Proposal',
            badgeText: 'NEW PROPOSAL RECEIVED',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#10b981',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'vb_hero',
            type: 'hero',
            eyebrow: 'NEW QUOTE READY TO REVIEW',
            heading: '{{truckName}} Sent a Custom Proposal',
            body: 'Hi {{clientName}}, {{truckName}} reviewed your event ({{eventTitle}}) and submitted a tailored menu and pricing proposal directly to your Private Catering Vault.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'vb_tbl',
            type: 'details_table',
            tableTitle: 'Proposal Overview',
            bgColor: '#f8fafc',
            rows: [
              { id: 'vb_r1', label: 'Local Caterer', value: '{{truckName}}' },
              { id: 'vb_r2', label: 'Event', value: '{{eventTitle}}' },
              { id: 'vb_r3', label: 'Quoted Total', value: '${{bidAmount}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'vb_btn',
            type: 'button',
            buttonText: 'Review Menu & Accept Proposal',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#10b981',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('vb', 'Compare proposals side-by-side or chat directly with truck owners in your Client Vault.'),
        ],
      };

    case 'catering_contract_awarded':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'ca_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Local Catering Booking Confirmed',
            badgeText: 'BOOKING AWARDED',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#10b981',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'ca_hero',
            type: 'hero',
            eyebrow: 'CONGRATULATIONS',
            heading: '{{truckName}} Was Selected for {{eventTitle}}',
            body: 'Great news! {{clientName}} accepted your catering proposal for {{eventDate}} ({{headcount}} guests). Open your Owner Portal to send your itemized invoice and confirm load-in details.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'ca_tbl',
            type: 'details_table',
            tableTitle: 'Booked Event Summary',
            bgColor: '#f8fafc',
            rows: [
              { id: 'ca_r1', label: 'Event Host', value: '{{clientName}}' },
              { id: 'ca_r2', label: 'Event Date', value: '{{eventDate}}' },
              { id: 'ca_r3', label: 'Guest Count', value: '{{headcount}} guests' },
              { id: 'ca_r4', label: 'Accepted Quote', value: '${{bidAmount}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'ca_btn',
            type: 'button',
            buttonText: 'Issue Client Invoice in Owner Portal',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('ca', 'Coordinate directly with your event host via Live Messenger inside your Owner Portal.'),
        ],
      };

    case 'catering_invoice_issued':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'ci_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Direct Catering Billing & Receipts',
            badgeText: 'INVOICE {{invoiceId}}',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#4f46e5',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'ci_hero',
            type: 'hero',
            eyebrow: 'INVOICE READY',
            heading: 'Your Catering Invoice from {{truckName}}',
            body: 'Hello {{clientName}}, {{truckName}} has issued your official itemized catering invoice for {{eventTitle}}. Review the line items and complete payment online to finalize your event schedule.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'ci_tbl',
            type: 'details_table',
            tableTitle: 'Invoice Summary',
            bgColor: '#f8fafc',
            rows: [
              { id: 'ci_r1', label: 'Invoice Number', value: '{{invoiceId}}' },
              { id: 'ci_r2', label: 'Local Caterer', value: '{{truckName}}' },
              { id: 'ci_r3', label: 'Amount Due', value: '${{amountDue}}' },
              { id: 'ci_r4', label: 'Due Date', value: '{{dueDate}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'ci_btn',
            type: 'button',
            buttonText: 'Review & Pay Invoice Securely',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#4f46e5',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('ci', 'Instant payment receipts and full event documentation are stored in your Client Vault.'),
        ],
      };

    case 'schedule_booking_confirmed':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'sb_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Community Hub & Daily Spot Scheduling',
            badgeText: 'SPOT CONFIRMED',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#0ea5e9',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'sb_hero',
            type: 'hero',
            eyebrow: 'SHIFT PUBLISHED LIVE',
            heading: '{{truckName}} is Confirmed at {{locationName}}',
            body: 'Your community parking spot is locked in and published to the live CommunityFoodTrucks.com schedule map so local diners can find you and browse your menu.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'sb_tbl',
            type: 'details_table',
            tableTitle: 'Confirmed Shift Details',
            bgColor: '#f8fafc',
            rows: [
              { id: 'sb_r1', label: 'Community Location', value: '{{locationName}}' },
              { id: 'sb_r2', label: 'Service Date', value: '{{date}}' },
              { id: 'sb_r3', label: 'Service Window', value: '{{timeSlot}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'sb_btn',
            type: 'button',
            buttonText: 'View Live Schedule Calendar',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#0ea5e9',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('sb', 'Plan to arrive 30 minutes prior to service for smooth setup.'),
        ],
      };

    case 'compliance_permit_expiring':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'cp_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Vendor Permit & Insurance Vault',
            badgeText: 'ACTION REQUIRED',
            bgColor: '#7f1d1d',
            textColor: '#ffffff',
            accentColor: '#f43f5e',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'cp_hero',
            type: 'hero',
            eyebrow: 'COMPLIANCE RENEWAL REMINDER',
            heading: '{{documentType}} Expires on {{expiryDate}}',
            body: 'Hello {{ownerName}}, our compliance monitor noticed that the {{documentType}} on file for {{truckName}} is approaching expiration. Upload your renewed document in your Owner Portal to keep receiving catering RFPs and community hub spots without interruption.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'cp_call',
            type: 'callout',
            heading: 'Keep Your Verified Badge Active',
            body: 'Corporate campuses, wedding venues, and community hubs verify active local health permits, fire inspections, and COI coverage before approving trucks.',
            bgColor: '#fff1f2',
            accentColor: '#e11d48',
            textColor: '#881337',
            paddingY: 12,
          },
          {
            id: 'cp_btn',
            type: 'button',
            buttonText: 'Upload Renewed Document',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#e11d48',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('cp', 'Automated compliance reminder from CommunityFoodTrucks.com.'),
        ],
      };

    case 'utm_proposal_corporate':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'uc_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Corporate & Office Campus Food Truck Catering',
            badgeText: 'CORPORATE CATERING',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'uc_hero',
            type: 'hero',
            eyebrow: 'TURNKEY WORKPLACE HOSPITALITY',
            heading: 'Custom Food Truck Lineup for {{companyName}}',
            body: 'Hi {{clientName}}, bring the best local food trucks in your community directly to your office for {{eventDate}} ({{headcount}} guests). Compare transparent per-person proposals from permitted local caterers.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'uc_call',
            type: 'callout',
            heading: 'Built for Busy Corporate Event Planners',
            body: '• Fully Permitted & Insured: Local health permits and COI verified before arrival\n• High-Speed Service: Multi-truck rotations scaled for 50 to 1,000+ employees\n• Direct Transparent Invoicing: Automated tax calculations and zero brokerage markups',
            bgColor: '#f8fafc',
            accentColor: '#f97316',
            textColor: '#334155',
            paddingY: 12,
          },
          {
            id: 'uc_btn',
            type: 'button',
            buttonText: 'View Curated Local Trucks',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('uc', 'Connecting workplaces with vetted local food trucks across the USA.'),
        ],
      };

    case 'utm_proposal_wedding':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'uw_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Wedding & Private Celebration Catering',
            badgeText: 'PRIVATE CELEBRATIONS',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f43f5e',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'uw_hero',
            type: 'hero',
            eyebrow: 'MEMORABLE LOCAL CULINARY EXPERIENCES',
            heading: 'Food Truck Catering for Your Celebration, {{clientName}}',
            body: 'Congratulations on your upcoming celebration on {{eventDate}}! Whether you envision a full dinner service for {{headcount}} guests or a late-night street food bar, we connect you directly with top local chef-owned food trucks.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'uw_call',
            type: 'callout',
            heading: 'Tailored for Weddings & Private Parties',
            body: '• Custom chef-curated menus with vegetarian, vegan, and gluten-free options\n• Direct messaging with truck owners to plan tastings and service timelines\n• Transparent per-guest quotes with zero hidden venue surcharges',
            bgColor: '#fff1f2',
            accentColor: '#f43f5e',
            textColor: '#334155',
            paddingY: 12,
          },
          {
            id: 'uw_btn',
            type: 'button',
            buttonText: 'Explore Wedding-Ready Trucks',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f43f5e',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('uw', 'Local caterers who bring unforgettable flavor to your special day.'),
        ],
      };

    case 'utm_proposal_festival':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'uf_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Public Festivals, Rallies & Community Events',
            badgeText: 'FESTIVAL & RALLY FLEET',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#8b5cf6',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'uf_hero',
            type: 'hero',
            eyebrow: 'MULTI-TRUCK EVENT COORDINATION',
            heading: 'Local Food Truck Lineup for Your {{eventDate}} Event',
            body: 'Hi {{clientName}}, organizing a public rally, neighborhood festival, or community gathering for {{headcount}} attendees? Connect with permitted local food trucks ready for high-volume service.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'uf_call',
            type: 'callout',
            heading: 'Streamlined Public Event Logistics',
            body: '• Diverse culinary lineups — no duplicate cuisines competing side-by-side\n• Verified local health, fire, and liability documentation on file\n• Simple coordinator dashboard to manage applications, spots, and arrival times',
            bgColor: '#f5f3ff',
            accentColor: '#8b5cf6',
            textColor: '#334155',
            paddingY: 12,
          },
          {
            id: 'uf_btn',
            type: 'button',
            buttonText: 'Review Festival Fleet Options',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#8b5cf6',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('uf', 'Powering neighborhood food truck rallies and festivals nationwide.'),
        ],
      };

    case 'truck_location_alert':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'tl_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Live Neighborhood Food Truck Alerts',
            badgeText: 'SERVING NEAR YOU',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'tl_hero',
            type: 'hero',
            eyebrow: 'LIVE ARRIVAL ALERT',
            heading: '{{truckName}} is Serving at {{locationName}}',
            body: 'One of your favorite local food trucks just published a live shift in your community. Check the hours below and stop by for fresh, made-to-order street food!',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'tl_tbl',
            type: 'details_table',
            tableTitle: 'Where & When',
            bgColor: '#f8fafc',
            rows: [
              { id: 'tl_r1', label: 'Location', value: '{{locationName}}' },
              { id: 'tl_r2', label: 'Address', value: '{{address}}' },
              { id: 'tl_r3', label: 'Date', value: '{{date}}' },
              { id: 'tl_r4', label: 'Serving Hours', value: '{{timeSlot}}' },
            ],
            paddingY: 12,
          },
          {
            id: 'tl_btn',
            type: 'button',
            buttonText: 'View Menu & Get Directions',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('tl', 'Manage your favorite trucks and arrival alerts anytime in your Foodie Portal.'),
        ],
      };

    case 'kitchen_label_sheet':
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'kl_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Kitchen Label Studio · Printable Vector Sheets',
            badgeText: 'PRINT READY',
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'kl_hero',
            type: 'hero',
            eyebrow: 'KITCHEN OPERATIONS',
            heading: 'Printable Label Sheet: {{labelName}}',
            body: 'Attached is your high-resolution printable label sheet for {{truckName}}, formatted for standard US Letter Avery label stock.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'kl_tbl',
            type: 'details_table',
            tableTitle: 'Recommended Print Settings',
            bgColor: '#f8fafc',
            rows: [
              { id: 'kl_r1', label: 'Food Truck', value: '{{truckName}}' },
              { id: 'kl_r2', label: 'Sheet Format', value: '{{sheetType}}' },
              { id: 'kl_r3', label: 'Paper Size', value: 'US Letter (8.5" x 11")' },
              { id: 'kl_r4', label: 'Print Scale', value: '100% Actual Size (No Fit-to-Page)' },
            ],
            paddingY: 12,
          },
          CFT_FOOTER('kl', 'Generated via Kitchen Label Studio on CommunityFoodTrucks.com.'),
        ],
      };

    default:
      return {
        theme: signatureTheme,
        blocks: [
          {
            id: 'def_hdr',
            type: 'header',
            brandName: 'CommunityFoodTrucks.com',
            subtitle: 'Local Food Trucks & Caterers in Your Community',
            badgeText: template.category.replace('_', ' ').toUpperCase(),
            bgColor: '#0f172a',
            textColor: '#ffffff',
            accentColor: '#f97316',
            align: 'center',
            paddingY: 28,
          },
          {
            id: 'def_hero',
            type: 'hero',
            eyebrow: template.category.replace('_', ' ').toUpperCase(),
            heading: template.defaultSubject,
            body: template.description || 'Customize this email template using drag-and-drop blocks.',
            align: 'left',
            paddingY: 20,
          },
          {
            id: 'def_btn',
            type: 'button',
            buttonText: 'Open Portal',
            buttonUrl: '{{magicLink}}',
            buttonBgColor: '#f97316',
            buttonTextColor: '#ffffff',
            borderRadius: 10,
            align: 'center',
            paddingY: 20,
          },
          CFT_FOOTER('def', 'Sent via CommunityFoodTrucks.com.'),
        ],
      };
  }
}
