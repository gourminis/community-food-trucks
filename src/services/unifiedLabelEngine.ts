import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { auth } from '../firebase';

export type LabelFormatId = 'avery_5160' | 'avery_5163' | 'thermal_2x1' | 'thermal_2x2';
export type LabelTypeId = 'prep' | 'wrap' | 'qr' | 'promo';
export type LabelFontFamily = 'sans' | 'serif' | 'mono';
export type LabelTextAlign = 'left' | 'center';

export interface LabelSheetSpec {
  id: LabelFormatId;
  name: string;
  shortName: string;
  description: string;
  isThermal: boolean;
  pageWidthIn: number;
  pageHeightIn: number;
  labelWidthIn: number;
  labelHeightIn: number;
  cols: number;
  rows: number;
  perSheet: number;
  marginLeftIn: number;
  marginTopIn: number;
  hPitchIn: number;
  vPitchIn: number;
}

/**
 * Exact calibrated Avery & Thermal Roll specifications (inches).
 * Avery 5160: 0.1875 + 2.625 + 0.125 + 2.625 + 0.125 + 2.625 + 0.1875 = 8.500"
 *             0.50 + (10 * 1.00) + 0.50 = 11.000"
 * Avery 5163: 0.15625 + 4.000 + 0.1875 + 4.000 + 0.15625 = 8.500"
 *             0.50 + (5 * 2.00) + 0.50 = 11.000"
 */
export const LABEL_FORMAT_SPECS: Record<LabelFormatId, LabelSheetSpec> = {
  avery_5160: {
    id: 'avery_5160',
    name: 'Avery 5160 (30-Up)',
    shortName: 'Avery 5160 · 30-Up',
    description: '2.625" × 1" · 3 cols × 10 rows · US Letter',
    isThermal: false,
    pageWidthIn: 8.5,
    pageHeightIn: 11.0,
    labelWidthIn: 2.625,
    labelHeightIn: 1.0,
    cols: 3,
    rows: 10,
    perSheet: 30,
    marginLeftIn: 0.1875,
    marginTopIn: 0.5,
    hPitchIn: 2.75,
    vPitchIn: 1.0
  },
  avery_5163: {
    id: 'avery_5163',
    name: 'Avery 5163 (10-Up)',
    shortName: 'Avery 5163 · 10-Up',
    description: '4" × 2" · 2 cols × 5 rows · US Letter',
    isThermal: false,
    pageWidthIn: 8.5,
    pageHeightIn: 11.0,
    labelWidthIn: 4.0,
    labelHeightIn: 2.0,
    cols: 2,
    rows: 5,
    perSheet: 10,
    marginLeftIn: 0.15625,
    marginTopIn: 0.5,
    hPitchIn: 4.1875,
    vPitchIn: 2.0
  },
  thermal_2x1: {
    id: 'thermal_2x1',
    name: 'Thermal Roll (2" × 1")',
    shortName: 'Thermal 2"×1"',
    description: '2" × 1" direct thermal roll · 1 label per page',
    isThermal: true,
    pageWidthIn: 2.0,
    pageHeightIn: 1.0,
    labelWidthIn: 2.0,
    labelHeightIn: 1.0,
    cols: 1,
    rows: 1,
    perSheet: 1,
    marginLeftIn: 0,
    marginTopIn: 0,
    hPitchIn: 2.0,
    vPitchIn: 1.0
  },
  thermal_2x2: {
    id: 'thermal_2x2',
    name: 'Thermal Roll (2" × 2")',
    shortName: 'Thermal 2"×2"',
    description: '2" × 2" square thermal roll · 1 label per page',
    isThermal: true,
    pageWidthIn: 2.0,
    pageHeightIn: 2.0,
    labelWidthIn: 2.0,
    labelHeightIn: 2.0,
    cols: 1,
    rows: 1,
    perSheet: 1,
    marginLeftIn: 0,
    marginTopIn: 0,
    hPitchIn: 2.0,
    vPitchIn: 2.0
  }
};

export interface CustomLabelElement {
  id: string;
  type: 'text' | 'logo' | 'qr' | 'badge' | 'line';
  /** Coordinates in design canvas units (300 units = 1 inch) */
  x: number;
  y: number;
  width: number;
  height: number;
  // Text & Badge properties
  text?: string;
  fontSize?: number; // in SVG 300-DPI units (e.g., 24..64)
  fontWeight?: 'normal' | 'bold';
  fontFamily?: LabelFontFamily;
  textAlign?: 'left' | 'center' | 'right';
  color?: string;
  bgColor?: string;
  borderColor?: string;
  borderRadius?: number;
  // QR & Image overrides
  qrUrl?: string;
  imageUrl?: string;
}

export interface SmartLabelConfig {
  id?: string;
  truckId: string;
  truckName: string;
  name: string;
  labelType: LabelTypeId;
  formatId: LabelFormatId;
  isReusableTemplate?: boolean;

  // Custom Freeform Element Designer Mode
  customMode?: boolean;
  customDesignWidth?: number;
  customDesignHeight?: number;
  customElements?: CustomLabelElement[];

  // Appearance
  fontFamily: LabelFontFamily;
  textAlign: LabelTextAlign;
  accentColor: string;
  showLogo: boolean;
  showBorder: boolean;
  logoUrl?: string;

  // Prep fields
  itemName: string;
  prepDate: string; // YYYY-MM-DD
  prepTime?: string;
  expDate: string; // YYYY-MM-DD
  storageTemp: string;
  staffInitials: string;
  allergens: string[];

  // Wrap / Menu fields
  itemSubtitle: string;
  priceText?: string;
  wrapDateNote?: string;

  // QR fields (used on 'qr', optional on 'wrap' & 'promo')
  includeQr: boolean;
  qrHeadline: string;
  qrSubtext: string;
  qrBadgeText: string;
  qrAssetId?: string;
  qrAssetTitle?: string;
  qrPresetType: 'menu' | 'review' | 'catering' | 'custom';
  qrTargetUrl: string;
  qrScanUrl: string;
  qrTracked: boolean;

  // Promo / Discount fields
  promoEyebrow: string;
  promoHeadline: string;
  promoCode: string;
  promoFinePrint: string;

  createdAt?: number;
  updatedAt?: number;
}

export interface SheetPrintOptions {
  formatId: LabelFormatId;
  /** For Avery sheets: map of 0-based slot index -> SmartLabelConfig */
  slotAssignments: Map<number, SmartLabelConfig>;
  /** For Thermal rolls: ordered list of { label, copies } */
  thermalJobs?: Array<{ label: SmartLabelConfig; copies: number }>;
  /** Optional fine printer alignment shift in millimeters */
  offsetXMm?: number;
  offsetYMm?: number;
  /** Optional faint dashed cut border for plain-paper alignment test */
  showCutGuides?: boolean;
}

export interface StarterLabelTemplate {
  id: string;
  title: string;
  category: LabelTypeId;
  description: string;
  defaults: Partial<SmartLabelConfig>;
}

export type LabelBadgeGroup = 'dietary_freshness' | 'contains_allergen' | 'custom';

export interface LabelBadgePreset {
  id: string;
  label: string;
  group: LabelBadgeGroup;
  bg: string;
  fg: string;
  border: string;
  isCustom?: boolean;
}

export const ALLERGEN_PILLS: LabelBadgePreset[] = [
  // Dietary & Freshness Safe Badges
  { id: 'GF', label: 'GF', group: 'dietary_freshness', bg: '#ecfdf5', fg: '#047857', border: '#6ee7b7' },
  { id: 'DF', label: 'DF', group: 'dietary_freshness', bg: '#f0f9ff', fg: '#0369a1', border: '#7dd3fc' },
  { id: 'NF', label: 'NF', group: 'dietary_freshness', bg: '#faf5ff', fg: '#7e22ce', border: '#d8b4fe' },
  { id: 'VEG', label: 'VEG', group: 'dietary_freshness', bg: '#f0fdf4', fg: '#15803d', border: '#86efac' },
  { id: 'VEGAN', label: 'VEGAN', group: 'dietary_freshness', bg: '#f0fdf4', fg: '#166534', border: '#4ade80' },
  { id: 'HALAL', label: 'HALAL', group: 'dietary_freshness', bg: '#fffbeb', fg: '#b45309', border: '#fcd34d' },
  { id: 'KOSHER', label: 'KOSHER', group: 'dietary_freshness', bg: '#eef2ff', fg: '#4338ca', border: '#a5b4fc' },
  { id: 'KETO', label: 'KETO', group: 'dietary_freshness', bg: '#ecfeff', fg: '#0e7490', border: '#67e8f9' },
  { id: 'FRESH', label: 'FRESH', group: 'dietary_freshness', bg: '#eff6ff', fg: '#1d4ed8', border: '#93c5fd' },
  { id: 'MADE TODAY', label: 'MADE TODAY', group: 'dietary_freshness', bg: '#ecfdf5', fg: '#065f46', border: '#34d399' },
  { id: 'KEEP COLD', label: 'KEEP COLD', group: 'dietary_freshness', bg: '#f0f9ff', fg: '#075985', border: '#38bdf8' },
  { id: 'SPICY', label: 'SPICY', group: 'dietary_freshness', bg: '#fef2f2', fg: '#b91c1c', border: '#fca5a5' },

  // FDA Major 9 + Additional Kitchen Allergen Warnings
  { id: 'CONTAINS: DAIRY', label: 'CONTAINS: DAIRY', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: MILK', label: 'CONTAINS: MILK', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: EGGS', label: 'CONTAINS: EGGS', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: PEANUTS', label: 'CONTAINS: PEANUTS', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: TREE NUTS', label: 'CONTAINS: TREE NUTS', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: WHEAT', label: 'CONTAINS: WHEAT', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: GLUTEN', label: 'CONTAINS: GLUTEN', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: SOY', label: 'CONTAINS: SOY', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: SOYBEAN OIL', label: 'CONTAINS: SOYBEAN OIL', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'CONTAINS: SESAME', label: 'CONTAINS: SESAME', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: SHELLFISH', label: 'CONTAINS: SHELLFISH', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: FISH', label: 'CONTAINS: FISH', group: 'contains_allergen', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'CONTAINS: COCONUT', label: 'CONTAINS: COCONUT', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'CONTAINS: CORN', label: 'CONTAINS: CORN', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'CONTAINS: MUSTARD', label: 'CONTAINS: MUSTARD', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'CONTAINS: ALLIUM', label: 'CONTAINS: ALLIUM', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'CONTAINS: SULFITES', label: 'CONTAINS: SULFITES', group: 'contains_allergen', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' }
];

export const CUSTOM_BADGE_COLOR_THEMES: Array<{
  id: string;
  name: string;
  bg: string;
  fg: string;
  border: string;
}> = [
  { id: 'allergen_red', name: 'Allergen Warning (Red)', bg: '#fef2f2', fg: '#991b1b', border: '#f87171' },
  { id: 'caution_orange', name: 'Caution / Contains (Orange)', bg: '#fff7ed', fg: '#9a3412', border: '#fb923c' },
  { id: 'fresh_emerald', name: 'Fresh / Safe (Emerald)', bg: '#ecfdf5', fg: '#047857', border: '#6ee7b7' },
  { id: 'cold_sky', name: 'Cold / Dairy-Free (Blue)', bg: '#f0f9ff', fg: '#0369a1', border: '#7dd3fc' },
  { id: 'dietary_violet', name: 'Specialty / Nut-Free (Violet)', bg: '#faf5ff', fg: '#7e22ce', border: '#d8b4fe' },
  { id: 'gold_amber', name: 'Highlight / Halal (Amber)', bg: '#fffbeb', fg: '#b45309', border: '#fcd34d' },
  { id: 'dark_ink', name: 'High-Contrast Thermal (B&W)', bg: '#0f172a', fg: '#ffffff', border: '#0f172a' }
];

let runtimeCustomBadgePresets: LabelBadgePreset[] = [];

export function setRuntimeCustomBadgePresets(badges: LabelBadgePreset[]): void {
  runtimeCustomBadgePresets = Array.isArray(badges) ? badges : [];
}

export function resolveBadgePreset(id: string, customBadges?: LabelBadgePreset[]): LabelBadgePreset {
  const pool = customBadges || runtimeCustomBadgePresets;
  const found =
    pool.find((p) => p.id === id || p.label === id) ||
    ALLERGEN_PILLS.find((p) => p.id === id || p.label === id);
  if (found) return found;
  const isWarning = /^contains\b/i.test(id);
  return {
    id,
    label: id,
    group: isWarning ? 'contains_allergen' : 'custom',
    bg: isWarning ? '#fef2f2' : '#f1f5f9',
    fg: isWarning ? '#991b1b' : '#334155',
    border: isWarning ? '#f87171' : '#cbd5e1'
  };
}

export const LABEL_ACCENT_COLORS = [
  { name: 'Red (Food Safety)', hex: '#dc2626' },
  { name: 'Slate (Classic)', hex: '#0f172a' },
  { name: 'Indigo (Brand)', hex: '#4f46e5' },
  { name: 'Emerald (Fresh)', hex: '#059669' },
  { name: 'Orange (Promo)', hex: '#ea580c' },
  { name: 'Amber (Gold)', hex: '#b45309' }
];

export const STORAGE_TEMP_OPTIONS = [
  'Keep ≤ 38°F (Deli / Cooler)',
  'Keep ≤ 41°F (Cold Hold)',
  'Keep ≤ 36°F (Raw Meat)',
  'Keep Frozen (≤ 0°F)',
  'Keep ≥ 135°F (Hot Hold)',
  'Dry / Room Temp'
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getStarterLabelTemplates(truckName: string): StarterLabelTemplate[] {
  const today = addDaysIso(0);
  return [
    {
      id: 'starter_deli_meat',
      title: 'Sliced Deli Meats (7-Day)',
      category: 'prep',
      description: 'Bold expiration banner, prep date, staff initials & ≤ 38°F hold temp.',
      defaults: {
        name: 'Sliced Deli Turkey',
        labelType: 'prep',
        itemName: 'Sliced Deli Turkey',
        prepDate: today,
        expDate: addDaysIso(7),
        storageTemp: 'Keep ≤ 38°F (Deli / Cooler)',
        staffInitials: 'JS',
        allergens: ['GF', 'DF'],
        accentColor: '#dc2626',
        showLogo: true,
        showBorder: true,
        includeQr: false
      }
    },
    {
      id: 'starter_sliced_veggies',
      title: 'Sliced Vegetables (3-Day)',
      category: 'prep',
      description: '3-day cold hold freshness tag for prepped tomatoes, lettuce, onions.',
      defaults: {
        name: 'Sliced Organic Tomatoes',
        labelType: 'prep',
        itemName: 'Sliced Organic Tomatoes',
        prepDate: today,
        expDate: addDaysIso(3),
        storageTemp: 'Keep ≤ 41°F (Cold Hold)',
        staffInitials: 'JS',
        allergens: ['GF', 'VEG', 'FRESH'],
        accentColor: '#059669',
        showLogo: true,
        showBorder: true,
        includeQr: false
      }
    },
    {
      id: 'starter_house_sauce',
      title: 'House Sauce / Dressing (5-Day)',
      category: 'prep',
      description: 'Squeeze-bottle & cambro prep date + allergen tag.',
      defaults: {
        name: 'House Chipotle Aioli',
        labelType: 'prep',
        itemName: 'House Chipotle Aioli',
        prepDate: today,
        expDate: addDaysIso(5),
        storageTemp: 'Keep ≤ 41°F (Cold Hold)',
        staffInitials: 'JS',
        allergens: ['GF'],
        accentColor: '#b45309',
        showLogo: true,
        showBorder: true,
        includeQr: false
      }
    },
    {
      id: 'starter_wrap_seal',
      title: 'Wrapped Sandwich / Burrito Seal',
      category: 'wrap',
      description: 'Quick product wrap seal with logo, item name, price & fresh stamp.',
      defaults: {
        name: 'Artisan Club Wrap',
        labelType: 'wrap',
        itemName: 'Artisan Club Wrap',
        itemSubtitle: 'Roasted turkey, crispy bacon, cheddar, avocado & herb aioli',
        priceText: '$13.50',
        wrapDateNote: `Made Fresh ${formatShortDate(today)}`,
        allergens: ['FRESH'],
        accentColor: '#0f172a',
        showLogo: true,
        showBorder: true,
        includeQr: false
      }
    },
    {
      id: 'starter_wrap_with_qr',
      title: 'Product Wrap + Menu QR',
      category: 'wrap',
      description: 'Food wrap sticker featuring your logo, dish name & tracked QR.',
      defaults: {
        name: 'Signature Street Tacos',
        labelType: 'wrap',
        itemName: 'Signature Street Tacos',
        itemSubtitle: 'Scan QR for full menu, daily stops & catering!',
        priceText: '$12.00',
        wrapDateNote: `${truckName} · Fresh Today`,
        allergens: ['GF'],
        accentColor: '#4f46e5',
        showLogo: true,
        showBorder: true,
        includeQr: true,
        qrPresetType: 'menu'
      }
    },
    {
      id: 'starter_qr_menu',
      title: 'Scan for Menu & Stops QR',
      category: 'qr',
      description: 'Tracked QR sticker for bags, cups, boxes & catering platters.',
      defaults: {
        name: 'Menu & Daily Stops QR',
        labelType: 'qr',
        qrHeadline: 'SCAN FOR MENU',
        qrSubtext: 'View daily truck stops, specials & order ahead',
        qrBadgeText: 'TRACKED QR',
        qrPresetType: 'menu',
        includeQr: true,
        accentColor: '#4f46e5',
        showLogo: true,
        showBorder: true
      }
    },
    {
      id: 'starter_qr_review',
      title: 'Leave Us a 5-Star Review QR',
      category: 'qr',
      description: 'Boost Google & storefront reviews right from food packaging.',
      defaults: {
        name: 'Review Us QR Sticker',
        labelType: 'qr',
        qrHeadline: 'LOVED YOUR MEAL?',
        qrSubtext: 'Scan to leave a quick review — thank you!',
        qrBadgeText: '5-STAR FEEDBACK',
        qrPresetType: 'review',
        includeQr: true,
        accentColor: '#b45309',
        showLogo: true,
        showBorder: true
      }
    },
    {
      id: 'starter_promo_discount',
      title: '15% OFF Next Order Coupon',
      category: 'promo',
      description: 'Bold discount sticker with promo code box & optional tracked QR.',
      defaults: {
        name: '15% Off Next Order Sticker',
        labelType: 'promo',
        promoEyebrow: 'VIP CUSTOMER PERK',
        promoHeadline: '15% OFF NEXT ORDER',
        promoCode: 'FRESH15',
        promoFinePrint: `Valid through ${formatShortDate(addDaysIso(30))} · Show at window`,
        accentColor: '#ea580c',
        showLogo: true,
        showBorder: true,
        includeQr: true,
        qrPresetType: 'menu'
      }
    }
  ];
}

// ============================================================================
// IMAGE PROXY & DATA-URL CACHE (ELIMINATES CORS MISSING LOGOS FOREVER)
// ============================================================================

const logoDataUrlCache = new Map<string, string>();

/**
 * Resolves any external/Firebase logo URL into a guaranteed local base64 Data URL
 * using our same-origin `/api/labels/proxy-image` route so SVG, Canvas, Print, and PDF
 * NEVER drop logos due to CORS tainting.
 */
export async function resolveLogoDataUrl(rawUrl?: string): Promise<string> {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (logoDataUrlCache.has(trimmed)) return logoDataUrlCache.get(trimmed)!;

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });

  // 1. Same-origin server proxy (works for Firebase Storage, Google, S3, custom domains)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const proxyRes = await fetch(`/api/labels/proxy-image?url=${encodeURIComponent(trimmed)}`);
      if (proxyRes.ok) {
        const blob = await proxyRes.blob();
        if (blob.size > 0) {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.startsWith('data:image/')) {
            logoDataUrlCache.set(trimmed, dataUrl);
            return dataUrl;
          }
        }
      }
    } catch {
      // Fall through to direct fetch
    }
  }

  // 2. Direct fetch fallback (works for same-origin /assets or CORS-enabled hosts)
  try {
    const directRes = await fetch(trimmed, { mode: 'cors' });
    if (directRes.ok) {
      const blob = await directRes.blob();
      if (blob.size > 0) {
        const dataUrl = await blobToDataUrl(blob);
        if (dataUrl.startsWith('data:image/')) {
          logoDataUrlCache.set(trimmed, dataUrl);
          return dataUrl;
        }
      }
    }
  } catch {
    // Final fallback: empty string (cleanly hides logo box instead of broken icon)
  }

  return '';
}

// ============================================================================
// DATE & TEXT FORMATTING / AUTO-FIT MEASUREMENT ENGINE
// ============================================================================

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '';
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[2]}/${m[3]}/${m[1].slice(2)}`;
  return dateStr;
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSvgFontStack(family: LabelFontFamily): string {
  if (family === 'serif') return "Georgia, 'Times New Roman', Times, serif";
  if (family === 'mono') return "'Courier New', Courier, monospace";
  return "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
}

/**
 * Calibrated text width estimator in SVG units (300 units = 1 inch).
 * Conservative (+8% safety factor) so text NEVER clips outside its container.
 */
function estimateTextWidth(text: string, fontSize: number, bold: boolean, family: LabelFontFamily): number {
  if (!text) return 0;
  let units = 0;
  const isMono = family === 'mono';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (isMono) {
      units += 0.62;
    } else if ('ilI1.,!|:\';` '.includes(ch)) {
      units += 0.31;
    } else if ('MW@#%&'.includes(ch)) {
      units += 0.88;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.68;
    } else if (ch >= '0' && ch <= '9') {
      units += 0.58;
    } else {
      units += 0.54;
    }
  }
  const boldFactor = bold ? 1.08 : 1.0;
  return units * fontSize * boldFactor * 1.06;
}

/**
 * Fits a single line of text strictly within `maxWidth` by scaling down font size
 * between `maxFont` and `minFont`, truncating with ellipsis only if still wider.
 */
function fitSingleLine(
  rawText: string,
  maxWidth: number,
  maxFont: number,
  minFont: number,
  bold: boolean,
  family: LabelFontFamily
): { text: string; fontSize: number } {
  const clean = (rawText || '').trim();
  if (!clean) return { text: '', fontSize: maxFont };

  let fontSize = maxFont;
  while (fontSize > minFont && estimateTextWidth(clean, fontSize, bold, family) > maxWidth) {
    fontSize -= 1.5;
  }
  fontSize = Math.max(minFont, fontSize);

  let out = clean;
  if (estimateTextWidth(out, fontSize, bold, family) > maxWidth) {
    while (out.length > 3 && estimateTextWidth(`${out}…`, fontSize, bold, family) > maxWidth) {
      out = out.slice(0, -1).trimEnd();
    }
    out = `${out}…`;
  }
  return { text: out, fontSize };
}

/**
 * Wraps text cleanly up to `maxLines`, shrinking font size automatically if needed
 * so long dish names or descriptions stay legible and never collide with neighboring sections.
 */
function fitWrappedLines(
  rawText: string,
  maxWidth: number,
  maxLines: number,
  maxFont: number,
  minFont: number,
  bold: boolean,
  family: LabelFontFamily
): { lines: string[]; fontSize: number } {
  const clean = (rawText || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { lines: [], fontSize: maxFont };

  const wrapAtSize = (fs: number): { lines: string[]; overflowed: boolean } => {
    const words = clean.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (estimateTextWidth(candidate, fs, bold, family) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    const widestOverflow = lines.some((l) => estimateTextWidth(l, fs, bold, family) > maxWidth);
    return { lines, overflowed: lines.length > maxLines || widestOverflow };
  };

  let fs = maxFont;
  let result = wrapAtSize(fs);
  while (result.overflowed && fs > minFont) {
    fs -= 1.5;
    result = wrapAtSize(fs);
  }
  fs = Math.max(minFont, fs);
  result = wrapAtSize(fs);

  const clamped = result.lines.slice(0, maxLines);
  if (result.lines.length > maxLines && clamped.length > 0) {
    let last = clamped[clamped.length - 1];
    while (last.length > 3 && estimateTextWidth(`${last}…`, fs, bold, family) > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    clamped[clamped.length - 1] = `${last}…`;
  }
  return { lines: clamped, fontSize: fs };
}

/**
 * Generates crisp vector SVG path markup for a QR code centered inside (x, y, size).
 */
function buildVectorQrSvg(url: string, x: number, y: number, size: number, fgColor = '#0f172a'): string {
  const safeUrl = (url || 'https://communityfoodtrucks.com').trim();
  try {
    const qr = QRCode.create(safeUrl, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const pad = size * 0.06;
    const inner = size - pad * 2;
    const mod = inner / count;
    const parts: string[] = [];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          const mx = (x + pad + c * mod).toFixed(2);
          const my = (y + pad + r * mod).toFixed(2);
          const ms = (mod + 0.25).toFixed(2);
          parts.push(`M${mx},${my}h${ms}v${ms}h-${ms}z`);
        }
      }
    }

    return `
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${(size * 0.05).toFixed(1)}" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" />
      <path d="${parts.join('')}" fill="${fgColor}" />
    `;
  } catch {
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#f1f5f9" stroke="#94a3b8" stroke-width="2" />`;
  }
}

/**
 * Renders allergen/safety pills right-aligned or left-aligned inside a footer bar.
 */
function buildAllergenPillsSvg(
  allergens: string[],
  rightEdgeX: number,
  centerY: number,
  pillH: number,
  fontSize: number,
  maxCount: number
): { svg: string; leftMostX: number } {
  const chosen = (allergens || []).slice(0, maxCount);
  if (chosen.length === 0) return { svg: '', leftMostX: rightEdgeX };

  let cursorRight = rightEdgeX;
  const parts: string[] = [];

  for (let i = chosen.length - 1; i >= 0; i--) {
    const id = chosen[i];
    const meta = resolveBadgePreset(id);
    const w = Math.max(pillH * 1.4, estimateTextWidth(meta.label, fontSize, true, 'sans') + pillH * 0.65);
    const x = cursorRight - w;
    const y = centerY - pillH / 2;

    parts.push(`
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${pillH.toFixed(1)}" rx="${(pillH * 0.28).toFixed(1)}" fill="${meta.bg}" stroke="${meta.border}" stroke-width="2" />
      <text x="${(x + w / 2).toFixed(1)}" y="${(centerY + fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${getSvgFontStack('sans')}" font-size="${fontSize.toFixed(1)}" font-weight="800" fill="${meta.fg}">${escapeXml(meta.label)}</text>
    `);
    cursorRight = x - pillH * 0.28;
  }

  return { svg: parts.join(''), leftMostX: cursorRight };
}

// ============================================================================
// SINGLE SOURCE OF TRUTH: UNIFIED SVG LABEL RENDERER (300 UNITS = 1 INCH)
// ============================================================================

export function buildLabelSvg(
  label: SmartLabelConfig,
  resolvedLogoDataUrl: string,
  formatOverride?: LabelFormatId
): string {
  const formatId = formatOverride || label.formatId || 'avery_5160';
  const spec = LABEL_FORMAT_SPECS[formatId] || LABEL_FORMAT_SPECS.avery_5160;
  const DPI = 300;
  const W = Math.round(spec.labelWidthIn * DPI); // 5160: 788, 5163: 1200, 2x1: 600, 2x2: 600
  const H = Math.round(spec.labelHeightIn * DPI); // 5160: 300, 5163: 600, 2x1: 300, 2x2: 600

  const isLarge = H >= 500; // Avery 5163 (4x2) or Thermal 2x2
  const isSquare = Math.abs(W - H) < 40; // Thermal 2x2
  const padX = isLarge ? 30 : 20;
  const padY = isLarge ? 26 : 16;
  const innerX = padX;
  const innerY = padY;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const fontStack = getSvgFontStack(label.fontFamily || 'sans');
  const monoStack = getSvgFontStack('mono');
  const accent = label.accentColor || '#0f172a';
  const hasLogo = Boolean(label.showLogo && resolvedLogoDataUrl);
  const truckUpper = (label.truckName || 'COMMUNITY FOOD TRUCKS').toUpperCase();
  const align = label.textAlign || 'left';
  const anchor = align === 'center' ? 'middle' : 'start';

  const borderSvg = label.showBorder
    ? `<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="${isLarge ? 18 : 10}" fill="#ffffff" stroke="#0f172a" stroke-width="${isLarge ? 4 : 3}" />`
    : `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />`;

  // Unique clipPath prefix per SVG instance so 30-up mixed sheets never collide on DOM IDs
  const uid = `cft_${Math.random().toString(36).slice(2, 8)}`;

  let bodySvg = '';

  // --------------------------------------------------------------------------
  // CUSTOM FREEFORM ELEMENT DESIGNER MODE (100% WYSIWYG SVG FOR PRINT & PDF)
  // --------------------------------------------------------------------------
  if (label.customMode && label.customElements && label.customElements.length > 0) {
    const baseW = label.customDesignWidth || W;
    const baseH = label.customDesignHeight || H;
    const sx = W / baseW;
    const sy = H / baseH;
    const sAvg = Math.min(sx, sy);

    const resolveDynamicText = (raw: string) =>
      (raw || '')
        .replace(/\{\{truckName\}\}/gi, label.truckName || 'Food Truck')
        .replace(/\{\{itemName\}\}/gi, label.itemName || 'Item')
        .replace(/\{\{itemSubtitle\}\}/gi, label.itemSubtitle || '')
        .replace(/\{\{wrapNote\}\}/gi, label.wrapDateNote || 'Freshly Made Today')
        .replace(/\{\{prepDate\}\}/gi, formatShortDate(label.prepDate) || 'Today')
        .replace(/\{\{expDate\}\}/gi, formatShortDate(label.expDate) || 'TBD')
        .replace(/\{\{temp\}\}/gi, label.storageTemp || 'Keep ≤ 41°F')
        .replace(/\{\{initials\}\}/gi, label.staffInitials || 'JS')
        .replace(/\{\{price\}\}/gi, label.priceText || '')
        .replace(/\{\{promoCode\}\}/gi, label.promoCode || 'SAVE15')
        .replace(/\{\{promoHeadline\}\}/gi, label.promoHeadline || '15% OFF NEXT ORDER')
        .replace(/\{\{promoEyebrow\}\}/gi, label.promoEyebrow || 'VIP PERK')
        .replace(/\{\{promoFinePrint\}\}/gi, label.promoFinePrint || 'Show at window')
        .replace(/\{\{qrHeadline\}\}/gi, label.qrHeadline || 'SCAN FOR MENU')
        .replace(/\{\{qrSubtext\}\}/gi, label.qrSubtext || 'Order ahead & view stops');

    const parts: string[] = [];
    label.customElements.forEach((el, idx) => {
      const ex = el.x * sx;
      const ey = el.y * sy;
      const ew = Math.max(12, el.width * sx);
      const eh = Math.max(4, el.height * sy);

      if (el.type === 'line') {
        const stroke = el.color || '#cbd5e1';
        parts.push(
          `<rect x="${ex.toFixed(1)}" y="${(ey + eh / 2 - Math.max(1.5, eh / 2)).toFixed(1)}" width="${ew.toFixed(1)}" height="${Math.max(2, eh).toFixed(1)}" rx="1" fill="${stroke}" />`
        );
      } else if (el.type === 'logo') {
        const imgSrc = el.imageUrl && el.imageUrl.startsWith('data:image/') ? el.imageUrl : resolvedLogoDataUrl;
        if (imgSrc) {
          const rx = (el.borderRadius ?? 10) * sAvg;
          const clipId = `${uid}_cust_logo_${idx}`;
          parts.push(
            `<defs><clipPath id="${clipId}"><rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" rx="${rx.toFixed(1)}" /></clipPath></defs>
             <image href="${imgSrc}" xlink:href="${imgSrc}" x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})" />`
          );
        } else {
          parts.push(
            `<rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" rx="8" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2" />
             <text x="${(ex + ew / 2).toFixed(1)}" y="${(ey + eh / 2 + 6).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${Math.max(12, 18 * sAvg).toFixed(1)}" font-weight="700" fill="#64748b">LOGO</text>`
          );
        }
      } else if (el.type === 'qr') {
        const qSize = Math.min(ew, eh);
        const qx = ex + (ew - qSize) / 2;
        const qy = ey + (eh - qSize) / 2;
        const target = el.qrUrl || label.qrScanUrl || label.qrTargetUrl || 'https://communityfoodtrucks.com';
        parts.push(buildVectorQrSvg(target, qx, qy, qSize, el.color || '#0f172a'));
      } else if (el.type === 'badge') {
        const txt = resolveDynamicText(el.text || 'BADGE');
        const bg = el.bgColor || '#ecfdf5';
        const fg = el.color || '#047857';
        const bd = el.borderColor || fg;
        const rx = (el.borderRadius ?? 8) * sAvg;
        const fsTarget = (el.fontSize || 20) * sAvg;
        const fit = fitSingleLine(txt, Math.max(20, ew - 14), fsTarget, 10, true, el.fontFamily || 'sans');
        parts.push(
          `<rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${bg}" stroke="${bd}" stroke-width="${Math.max(2, 2.5 * sAvg).toFixed(1)}" />
           <text x="${(ex + ew / 2).toFixed(1)}" y="${(ey + eh / 2 + fit.fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${getSvgFontStack(el.fontFamily || 'sans')}" font-size="${fit.fontSize.toFixed(1)}" font-weight="800" fill="${fg}">${escapeXml(fit.text)}</text>`
        );
      } else if (el.type === 'text') {
        const txt = resolveDynamicText(el.text || '');
        const fam = el.fontFamily || label.fontFamily || 'sans';
        const famStack = getSvgFontStack(fam);
        const isBold = el.fontWeight !== 'normal';
        const fsTarget = (el.fontSize || 28) * sAvg;
        const hasBg = Boolean(el.bgColor && el.bgColor !== 'transparent');
        const hasBorder = Boolean(el.borderColor && el.borderColor !== 'transparent');
        const pad = hasBg || hasBorder ? 10 * sAvg : 4 * sAvg;

        if (hasBg || hasBorder) {
          const rx = (el.borderRadius ?? 8) * sAvg;
          parts.push(
            `<rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="${ew.toFixed(1)}" height="${eh.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${hasBg ? el.bgColor : 'none'}" stroke="${hasBorder ? el.borderColor : 'none'}" stroke-width="${hasBorder ? Math.max(2, 2.5 * sAvg).toFixed(1) : '0'}" />`
          );
        }

        const estLines = Math.max(1, Math.min(4, Math.floor((eh - pad) / Math.max(12, fsTarget * 1.12))));
        const wrapped = fitWrappedLines(txt, Math.max(24, ew - pad * 2), estLines, fsTarget, Math.max(10, fsTarget * 0.55), isBold, fam);
        const lineH = wrapped.fontSize * 1.18;
        const totalTextH = wrapped.lines.length * lineH;
        const startY = ey + Math.max(pad, (eh - totalTextH) / 2) + wrapped.fontSize * 0.85;
        const elAlign = el.textAlign || 'left';
        const elAnchor = elAlign === 'center' ? 'middle' : elAlign === 'right' ? 'end' : 'start';
        const tx =
          elAlign === 'center'
            ? ex + ew / 2
            : elAlign === 'right'
            ? ex + ew - pad
            : ex + pad;

        if (wrapped.lines.length > 0) {
          const tspans = wrapped.lines
            .map((line, i) => `<tspan x="${tx.toFixed(1)}" dy="${i === 0 ? 0 : lineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
            .join('');
          parts.push(
            `<text x="${tx.toFixed(1)}" y="${startY.toFixed(1)}" text-anchor="${elAnchor}" font-family="${famStack}" font-size="${wrapped.fontSize.toFixed(1)}" font-weight="${isBold ? '800' : '500'}" fill="${el.color || '#0f172a'}">${tspans}</text>`
          );
        }
      }
    });

    bodySvg = parts.join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;">${borderSvg}${bodySvg}</svg>`;
  }

  // --------------------------------------------------------------------------
  // LAYOUT 1: FOOD PREP & EXPIRATION (DELI MEATS, VEGGIES, SAUCES, DAIRY)
  // --------------------------------------------------------------------------
  if (label.labelType === 'prep') {
    const headerH = isLarge ? 92 : 58;
    const expStr = `EXP: ${formatShortDate(label.expDate) || 'TBD'}`;
    const expFontMax = isLarge ? 34 : 24;
    const expW = Math.min(innerW * (isSquare ? 0.52 : 0.44), estimateTextWidth(expStr, expFontMax, true, 'mono') + (isLarge ? 34 : 24));
    const expFit = fitSingleLine(expStr, expW - 18, expFontMax, 15, true, 'mono');

    // Top Header Bar: [Logo] [Truck Name]       [RED EXP BADGE]
    const logoSize = hasLogo ? (isLarge ? 74 : 46) : 0;
    const brandX = innerX + (hasLogo ? logoSize + 14 : 0);
    const brandMaxW = Math.max(80, innerW - expW - (hasLogo ? logoSize + 24 : 12));
    const brandFit = fitSingleLine(truckUpper, brandMaxW, isLarge ? 26 : 19, 13, true, label.fontFamily);

    const logoSvg = hasLogo
      ? `<defs><clipPath id="${uid}_lp_logo"><rect x="${innerX}" y="${innerY}" width="${logoSize}" height="${logoSize}" rx="${isLarge ? 12 : 8}" /></clipPath></defs>
         <image href="${resolvedLogoDataUrl}" xlink:href="${resolvedLogoDataUrl}" x="${innerX}" y="${innerY}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${uid}_lp_logo)" />`
      : '';

    const expBoxX = innerX + innerW - expW;
    const expBoxH = isLarge ? 68 : 44;
    const expBoxY = innerY + (headerH - expBoxH) / 2 - (isLarge ? 6 : 4);

    // Item Name (Center Hero)
    const itemTopY = innerY + headerH + (isLarge ? 22 : 12);
    const itemFit = fitWrappedLines(
      (label.itemName || 'FOOD PREP ITEM').toUpperCase(),
      innerW,
      isLarge ? 2 : 1,
      isLarge ? 64 : 42,
      isLarge ? 30 : 22,
      true,
      label.fontFamily
    );
    const itemLineH = itemFit.fontSize * 1.15;
    const itemTextX = align === 'center' ? innerX + innerW / 2 : innerX;
    const itemTspans = itemFit.lines
      .map(
        (line, i) =>
          `<tspan x="${itemTextX.toFixed(1)}" dy="${i === 0 ? 0 : itemLineH.toFixed(1)}">${escapeXml(line)}</tspan>`
      )
      .join('');

    // Prep & Staff line
    const prepInfoY = itemTopY + itemFit.lines.length * itemLineH + (isLarge ? 24 : 14);
    const prepText = `PREP: ${formatShortDate(label.prepDate) || 'TODAY'}${label.prepTime ? ` ${label.prepTime}` : ''}  ·  STAFF: ${(label.staffInitials || '—').toUpperCase()}`;
    const prepFit = fitSingleLine(prepText, innerW, isLarge ? 28 : 20, 13, true, 'mono');

    // Footer Divider + Storage Temp + Allergen Pills
    const footerH = isLarge ? 86 : 50;
    const dividerY = innerY + innerH - footerH;
    const footerCenterY = dividerY + footerH * 0.56;
    const pills = buildAllergenPillsSvg(
      label.allergens,
      innerX + innerW,
      footerCenterY,
      isLarge ? 44 : 30,
      isLarge ? 20 : 14,
      isSquare ? 3 : 4
    );
    const tempMaxW = Math.max(120, pills.leftMostX - innerX - 10);
    const tempFit = fitSingleLine(label.storageTemp || 'Keep ≤ 41°F', tempMaxW, isLarge ? 26 : 19, 12, true, label.fontFamily);

    bodySvg = `
      ${logoSvg}
      <text x="${brandX.toFixed(1)}" y="${(innerY + (hasLogo ? logoSize * 0.58 : headerH * 0.45)).toFixed(1)}" font-family="${fontStack}" font-size="${brandFit.fontSize.toFixed(1)}" font-weight="800" fill="#334155">${escapeXml(brandFit.text)}</text>

      <rect x="${expBoxX.toFixed(1)}" y="${expBoxY.toFixed(1)}" width="${expW.toFixed(1)}" height="${expBoxH.toFixed(1)}" rx="${isLarge ? 12 : 8}" fill="#fef2f2" stroke="${accent}" stroke-width="${isLarge ? 3.5 : 2.5}" />
      <text x="${(expBoxX + expW / 2).toFixed(1)}" y="${(expBoxY + expBoxH / 2 + expFit.fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${monoStack}" font-size="${expFit.fontSize.toFixed(1)}" font-weight="900" fill="${accent}">${escapeXml(expFit.text)}</text>

      <text x="${itemTextX.toFixed(1)}" y="${(itemTopY + itemFit.fontSize * 0.85).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${itemFit.fontSize.toFixed(1)}" font-weight="900" fill="#020617">${itemTspans}</text>

      <text x="${itemTextX.toFixed(1)}" y="${(prepInfoY + prepFit.fontSize * 0.85).toFixed(1)}" text-anchor="${anchor}" font-family="${monoStack}" font-size="${prepFit.fontSize.toFixed(1)}" font-weight="700" fill="#475569">${escapeXml(prepFit.text)}</text>

      <line x1="${innerX}" y1="${dividerY.toFixed(1)}" x2="${innerX + innerW}" y2="${dividerY.toFixed(1)}" stroke="#cbd5e1" stroke-width="${isLarge ? 3 : 2}" />
      <text x="${innerX}" y="${(footerCenterY + tempFit.fontSize * 0.35).toFixed(1)}" font-family="${fontStack}" font-size="${tempFit.fontSize.toFixed(1)}" font-weight="800" fill="#0f172a">${escapeXml(tempFit.text)}</text>
      ${pills.svg}
    `;
  }

  // --------------------------------------------------------------------------
  // LAYOUT 2: QUICK WRAP / MENU ITEM PRODUCT SEAL
  // --------------------------------------------------------------------------
  else if (label.labelType === 'wrap') {
    const showMiniQr = Boolean(label.includeQr && (label.qrScanUrl || label.qrTargetUrl));
    const qrSize = showMiniQr ? (isLarge ? 230 : isSquare ? 140 : 170) : 0;
    const qrX = innerX + innerW - qrSize;
    const qrY = innerY + (innerH - qrSize) / 2;

    const logoSize = hasLogo ? (isLarge ? 160 : isSquare ? 96 : 132) : 0;
    const logoX = innerX;
    const logoY = innerY + (isLarge ? 32 : 24);

    const contentX = innerX + (hasLogo ? logoSize + (isLarge ? 24 : 16) : 0);
    const contentRight = showMiniQr ? qrX - (isLarge ? 22 : 16) : innerX + innerW;
    const contentW = Math.max(160, contentRight - contentX);

    // Top row: Truck Name + optional Price badge
    const priceStr = (label.priceText || '').trim();
    const priceW = priceStr ? Math.min(contentW * 0.36, estimateTextWidth(priceStr, isLarge ? 32 : 22, true, 'sans') + (isLarge ? 34 : 22)) : 0;
    const priceH = isLarge ? 52 : 34;
    const priceFit = priceStr ? fitSingleLine(priceStr, priceW - 14, isLarge ? 30 : 21, 14, true, 'sans') : null;

    const brandMaxW = Math.max(80, contentW - (priceW ? priceW + 12 : 0));
    const brandFit = fitSingleLine(truckUpper, brandMaxW, isLarge ? 24 : 17, 12, true, label.fontFamily);

    // Main dish name
    const titleY = innerY + (isLarge ? 74 : 44);
    const titleFit = fitWrappedLines(
      label.itemName || 'Fresh Wrap',
      contentW,
      isLarge ? 2 : 1,
      isLarge ? 58 : 38,
      isLarge ? 28 : 20,
      true,
      label.fontFamily
    );
    const titleLineH = titleFit.fontSize * 1.14;
    const titleX = align === 'center' ? contentX + contentW / 2 : contentX;
    const titleTspans = titleFit.lines
      .map((line, i) => `<tspan x="${titleX.toFixed(1)}" dy="${i === 0 ? 0 : titleLineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
      .join('');

    // Subtitle / ingredients
    const subY = titleY + titleFit.lines.length * titleLineH + (isLarge ? 18 : 10);
    const subFit = fitWrappedLines(
      label.itemSubtitle || '',
      contentW,
      isLarge ? 3 : 2,
      isLarge ? 28 : 19,
      isLarge ? 17 : 13,
      false,
      label.fontFamily
    );
    const subLineH = subFit.fontSize * 1.24;
    const subTspans = subFit.lines
      .map((line, i) => `<tspan x="${titleX.toFixed(1)}" dy="${i === 0 ? 0 : subLineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
      .join('');

    // Bottom bar: Fresh Note + Allergen Pills
    const footerH = isLarge ? 74 : 44;
    const footerDividerY = innerY + innerH - footerH;
    const footerCenterY = footerDividerY + footerH * 0.58;
    const footerRight = showMiniQr ? qrX - 16 : innerX + innerW;
    const pills = buildAllergenPillsSvg(
      label.allergens,
      footerRight,
      footerCenterY,
      isLarge ? 40 : 26,
      isLarge ? 18 : 13,
      3
    );
    const noteMaxW = Math.max(90, pills.leftMostX - innerX - 10);
    const noteFit = fitSingleLine(label.wrapDateNote || 'Freshly Made Today', noteMaxW, isLarge ? 24 : 17, 12, true, 'mono');

    const logoSvg = hasLogo
      ? `<defs><clipPath id="${uid}_wrap_logo"><rect x="${logoX}" y="${logoY}" width="${logoSize}" height="${logoSize}" rx="${isLarge ? 16 : 10}" /></clipPath></defs>
         <image href="${resolvedLogoDataUrl}" xlink:href="${resolvedLogoDataUrl}" x="${logoX}" y="${logoY}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${uid}_wrap_logo)" />`
      : '';

    const priceSvg =
      priceStr && priceFit
        ? `<rect x="${(contentRight - priceW).toFixed(1)}" y="${innerY.toFixed(1)}" width="${priceW.toFixed(1)}" height="${priceH.toFixed(1)}" rx="${(priceH * 0.28).toFixed(1)}" fill="${accent}" />
           <text x="${(contentRight - priceW / 2).toFixed(1)}" y="${(innerY + priceH / 2 + priceFit.fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${priceFit.fontSize.toFixed(1)}" font-weight="900" fill="#ffffff">${escapeXml(priceFit.text)}</text>`
        : '';

    const qrSvg = showMiniQr ? buildVectorQrSvg(label.qrScanUrl || label.qrTargetUrl, qrX, qrY, qrSize) : '';

    bodySvg = `
      ${logoSvg}
      <text x="${contentX.toFixed(1)}" y="${(innerY + brandFit.fontSize * 1.1).toFixed(1)}" font-family="${fontStack}" font-size="${brandFit.fontSize.toFixed(1)}" font-weight="800" fill="${accent}">${escapeXml(brandFit.text)}</text>
      ${priceSvg}

      <text x="${titleX.toFixed(1)}" y="${(titleY + titleFit.fontSize * 0.88).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${titleFit.fontSize.toFixed(1)}" font-weight="900" fill="#020617">${titleTspans}</text>
      ${
        subFit.lines.length > 0
          ? `<text x="${titleX.toFixed(1)}" y="${(subY + subFit.fontSize * 0.88).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${subFit.fontSize.toFixed(1)}" font-weight="500" fill="#475569">${subTspans}</text>`
          : ''
      }

      <line x1="${innerX}" y1="${footerDividerY.toFixed(1)}" x2="${footerRight.toFixed(1)}" y2="${footerDividerY.toFixed(1)}" stroke="#e2e8f0" stroke-width="${isLarge ? 3 : 2}" />
      <text x="${innerX}" y="${(footerCenterY + noteFit.fontSize * 0.35).toFixed(1)}" font-family="${monoStack}" font-size="${noteFit.fontSize.toFixed(1)}" font-weight="700" fill="#334155">${escapeXml(noteFit.text)}</text>
      ${pills.svg}
      ${qrSvg}
    `;
  }

  // --------------------------------------------------------------------------
  // LAYOUT 3: TRACKED QR CODE LABEL
  // --------------------------------------------------------------------------
  else if (label.labelType === 'qr') {
    const qrTarget = label.qrScanUrl || label.qrTargetUrl || 'https://communityfoodtrucks.com';

    if (isSquare) {
      // Thermal 2" x 2" vertical centered card layout
      const topLogoSize = hasLogo ? 68 : 0;
      const brandFit = fitSingleLine(truckUpper, innerW - (hasLogo ? topLogoSize + 16 : 0), 26, 15, true, label.fontFamily);
      const qrSize = 270;
      const qrX = (W - qrSize) / 2;
      const qrY = innerY + (hasLogo ? 82 : 48);
      const headY = qrY + qrSize + 24;
      const headFit = fitSingleLine((label.qrHeadline || 'SCAN FOR MENU').toUpperCase(), innerW, 34, 18, true, label.fontFamily);
      const subFit = fitWrappedLines(label.qrSubtext || '', innerW, 2, 22, 14, false, label.fontFamily);

      bodySvg = `
        ${
          hasLogo
            ? `<defs><clipPath id="${uid}_qr_sq_logo"><rect x="${innerX}" y="${innerY}" width="${topLogoSize}" height="${topLogoSize}" rx="10" /></clipPath></defs>
               <image href="${resolvedLogoDataUrl}" xlink:href="${resolvedLogoDataUrl}" x="${innerX}" y="${innerY}" width="${topLogoSize}" height="${topLogoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${uid}_qr_sq_logo)" />`
            : ''
        }
        <text x="${hasLogo ? innerX + topLogoSize + 14 : W / 2}" y="${(innerY + (hasLogo ? 44 : 28)).toFixed(1)}" text-anchor="${hasLogo ? 'start' : 'middle'}" font-family="${fontStack}" font-size="${brandFit.fontSize.toFixed(1)}" font-weight="900" fill="${accent}">${escapeXml(brandFit.text)}</text>
        ${buildVectorQrSvg(qrTarget, qrX, qrY, qrSize)}
        <text x="${(W / 2).toFixed(1)}" y="${(headY + headFit.fontSize * 0.85).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${headFit.fontSize.toFixed(1)}" font-weight="900" fill="#020617">${escapeXml(headFit.text)}</text>
        ${
          subFit.lines.length > 0
            ? `<text x="${(W / 2).toFixed(1)}" y="${(headY + headFit.fontSize * 1.15 + subFit.fontSize).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${subFit.fontSize.toFixed(1)}" font-weight="500" fill="#475569">${subFit.lines
                .map((l, i) => `<tspan x="${(W / 2).toFixed(1)}" dy="${i === 0 ? 0 : (subFit.fontSize * 1.25).toFixed(1)}">${escapeXml(l)}</tspan>`)
                .join('')}</text>`
            : ''
        }
      `;
    } else {
      // Horizontal Avery 5160, Avery 5163, Thermal 2x1
      const qrSize = Math.round(innerH * 0.94);
      const qrX = innerX;
      const qrY = innerY + (innerH - qrSize) / 2;

      const textX = qrX + qrSize + (isLarge ? 36 : 22);
      const textW = Math.max(140, innerX + innerW - textX);
      const textCenterX = textX + textW / 2;
      const drawX = align === 'center' ? textCenterX : textX;

      const logoSize = hasLogo ? (isLarge ? 74 : 44) : 0;
      const brandX = hasLogo ? textX + logoSize + 12 : drawX;
      const brandMaxW = Math.max(80, textW - (hasLogo ? logoSize + 14 : 0));
      const brandFit = fitSingleLine(truckUpper, brandMaxW, isLarge ? 26 : 18, 12, true, label.fontFamily);

      const headY = innerY + (hasLogo ? logoSize + (isLarge ? 26 : 14) : isLarge ? 60 : 38);
      const headFit = fitWrappedLines(
        (label.qrHeadline || 'SCAN FOR MENU').toUpperCase(),
        textW,
        isLarge ? 2 : 1,
        isLarge ? 56 : 36,
        isLarge ? 28 : 20,
        true,
        label.fontFamily
      );
      const headLineH = headFit.fontSize * 1.14;
      const headTspans = headFit.lines
        .map((line, i) => `<tspan x="${drawX.toFixed(1)}" dy="${i === 0 ? 0 : headLineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
        .join('');

      const subY = headY + headFit.lines.length * headLineH + (isLarge ? 18 : 10);
      const subFit = fitWrappedLines(
        label.qrSubtext || 'Scan with your smartphone camera',
        textW,
        isLarge ? 3 : 2,
        isLarge ? 28 : 19,
        isLarge ? 16 : 13,
        false,
        label.fontFamily
      );
      const subLineH = subFit.fontSize * 1.24;
      const subTspans = subFit.lines
        .map((line, i) => `<tspan x="${drawX.toFixed(1)}" dy="${i === 0 ? 0 : subLineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
        .join('');

      const badgeText = (label.qrBadgeText || 'SCAN WITH CAMERA').toUpperCase();
      const badgeH = isLarge ? 46 : 30;
      const badgeFont = isLarge ? 20 : 13;
      const badgeW = Math.min(textW, estimateTextWidth(badgeText, badgeFont, true, 'sans') + (isLarge ? 36 : 22));
      const badgeFit = fitSingleLine(badgeText, badgeW - 14, badgeFont, 11, true, 'sans');
      const badgeX = align === 'center' ? textCenterX - badgeW / 2 : textX;
      const badgeY = innerY + innerH - badgeH;

      bodySvg = `
        ${buildVectorQrSvg(qrTarget, qrX, qrY, qrSize)}
        ${
          hasLogo
            ? `<defs><clipPath id="${uid}_qr_h_logo"><rect x="${textX}" y="${innerY}" width="${logoSize}" height="${logoSize}" rx="${isLarge ? 12 : 8}" /></clipPath></defs>
               <image href="${resolvedLogoDataUrl}" xlink:href="${resolvedLogoDataUrl}" x="${textX}" y="${innerY}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${uid}_qr_h_logo)" />`
            : ''
        }
        <text x="${brandX.toFixed(1)}" y="${(innerY + (hasLogo ? logoSize * 0.62 : brandFit.fontSize * 1.1)).toFixed(1)}" text-anchor="${hasLogo ? 'start' : anchor}" font-family="${fontStack}" font-size="${brandFit.fontSize.toFixed(1)}" font-weight="800" fill="${accent}">${escapeXml(brandFit.text)}</text>

        <text x="${drawX.toFixed(1)}" y="${(headY + headFit.fontSize * 0.88).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${headFit.fontSize.toFixed(1)}" font-weight="900" fill="#020617">${headTspans}</text>
        ${
          subFit.lines.length > 0
            ? `<text x="${drawX.toFixed(1)}" y="${(subY + subFit.fontSize * 0.88).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${subFit.fontSize.toFixed(1)}" font-weight="500" fill="#475569">${subTspans}</text>`
            : ''
        }

        <rect x="${badgeX.toFixed(1)}" y="${badgeY.toFixed(1)}" width="${badgeW.toFixed(1)}" height="${badgeH.toFixed(1)}" rx="${(badgeH * 0.3).toFixed(1)}" fill="${accent}" />
        <text x="${(badgeX + badgeW / 2).toFixed(1)}" y="${(badgeY + badgeH / 2 + badgeFit.fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${badgeFit.fontSize.toFixed(1)}" font-weight="800" fill="#ffffff">${escapeXml(badgeFit.text)}</text>
      `;
    }
  }

  // --------------------------------------------------------------------------
  // LAYOUT 4: DISCOUNT & PROMO CODE LABEL (WITH OPTIONAL TRACKED QR)
  // --------------------------------------------------------------------------
  else {
    const showQr = Boolean(label.includeQr && (label.qrScanUrl || label.qrTargetUrl));
    const qrSize = showQr ? (isLarge ? (isSquare ? 180 : 290) : 185) : 0;
    const qrX = innerX + innerW - qrSize;
    const qrY = innerY + (innerH - qrSize) / 2;

    const textW = showQr ? Math.max(180, qrX - innerX - (isLarge ? 26 : 16)) : innerW;
    const centerX = innerX + textW / 2;
    const drawX = align === 'center' ? centerX : innerX;

    // Eyebrow + Logo
    const logoSize = hasLogo ? (isLarge ? 64 : 42) : 0;
    const eyebrowX = hasLogo ? innerX + logoSize + 12 : drawX;
    const eyebrowMaxW = Math.max(80, textW - (hasLogo ? logoSize + 14 : 0));
    const eyebrowFit = fitSingleLine(
      (label.promoEyebrow || truckUpper).toUpperCase(),
      eyebrowMaxW,
      isLarge ? 24 : 16,
      11,
      true,
      label.fontFamily
    );

    // Big Offer Headline
    const headY = innerY + (hasLogo ? logoSize + (isLarge ? 22 : 10) : isLarge ? 56 : 36);
    const headFit = fitWrappedLines(
      (label.promoHeadline || '15% OFF NEXT ORDER').toUpperCase(),
      textW,
      isLarge ? 2 : 1,
      isLarge ? 62 : 42,
      isLarge ? 28 : 20,
      true,
      label.fontFamily
    );
    const headLineH = headFit.fontSize * 1.12;
    const headTspans = headFit.lines
      .map((line, i) => `<tspan x="${drawX.toFixed(1)}" dy="${i === 0 ? 0 : headLineH.toFixed(1)}">${escapeXml(line)}</tspan>`)
      .join('');

    // Dashed Coupon Code Box
    const codeText = `CODE: ${(label.promoCode || 'SAVE15').toUpperCase()}`;
    const codeH = isLarge ? 74 : 48;
    const codeY = headY + headFit.lines.length * headLineH + (isLarge ? 24 : 12);
    const codeFont = isLarge ? 36 : 24;
    const codeBoxW = Math.min(textW, Math.max(textW * 0.65, estimateTextWidth(codeText, codeFont, true, 'mono') + 40));
    const codeBoxX = align === 'center' ? centerX - codeBoxW / 2 : innerX;
    const codeFit = fitSingleLine(codeText, codeBoxW - 20, codeFont, 15, true, 'mono');

    // Fine print footer
    const fineY = innerY + innerH - (isLarge ? 14 : 6);
    const fineFit = fitSingleLine(
      label.promoFinePrint || `${truckUpper} · Show at window`,
      textW,
      isLarge ? 22 : 15,
      11,
      false,
      label.fontFamily
    );

    bodySvg = `
      ${
        hasLogo
          ? `<defs><clipPath id="${uid}_promo_logo"><rect x="${innerX}" y="${innerY}" width="${logoSize}" height="${logoSize}" rx="${isLarge ? 12 : 8}" /></clipPath></defs>
             <image href="${resolvedLogoDataUrl}" xlink:href="${resolvedLogoDataUrl}" x="${innerX}" y="${innerY}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${uid}_promo_logo)" />`
          : ''
      }
      <text x="${eyebrowX.toFixed(1)}" y="${(innerY + (hasLogo ? logoSize * 0.62 : eyebrowFit.fontSize * 1.1)).toFixed(1)}" text-anchor="${hasLogo ? 'start' : anchor}" font-family="${fontStack}" font-size="${eyebrowFit.fontSize.toFixed(1)}" font-weight="800" fill="${accent}">${escapeXml(eyebrowFit.text)}</text>

      <text x="${drawX.toFixed(1)}" y="${(headY + headFit.fontSize * 0.88).toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${headFit.fontSize.toFixed(1)}" font-weight="900" fill="#020617">${headTspans}</text>

      <rect x="${codeBoxX.toFixed(1)}" y="${codeY.toFixed(1)}" width="${codeBoxW.toFixed(1)}" height="${codeH.toFixed(1)}" rx="${isLarge ? 12 : 8}" fill="#fffbeb" stroke="${accent}" stroke-width="${isLarge ? 4 : 3}" stroke-dasharray="${isLarge ? '12 8' : '8 6'}" />
      <text x="${(codeBoxX + codeBoxW / 2).toFixed(1)}" y="${(codeY + codeH / 2 + codeFit.fontSize * 0.35).toFixed(1)}" text-anchor="middle" font-family="${monoStack}" font-size="${codeFit.fontSize.toFixed(1)}" font-weight="900" fill="${accent}">${escapeXml(codeFit.text)}</text>

      <text x="${drawX.toFixed(1)}" y="${fineY.toFixed(1)}" text-anchor="${anchor}" font-family="${fontStack}" font-size="${fineFit.fontSize.toFixed(1)}" font-weight="600" fill="#64748b">${escapeXml(fineFit.text)}</text>
      ${showQr ? buildVectorQrSvg(label.qrScanUrl || label.qrTargetUrl, qrX, qrY, qrSize) : ''}
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;">${borderSvg}${bodySvg}</svg>`;
}

// ============================================================================
// SVG → 300 DPI PNG RASTERIZER (FOR PIXEL-EXACT PDF EXPORT)
// ============================================================================

async function rasterizeSvgToPngDataUrl(svgString: string, widthPx: number, heightPx: number): Promise<string> {
  // Strip responsive inline style so standalone Image() uses exact intrinsic widthPx x heightPx
  const standaloneSvg = svgString.replace(/\sstyle="width:100%;height:100%;display:block;"/g, '');
  const blob = new Blob([standaloneSvg], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(blobUrl);
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, widthPx, heightPx);
        ctx.drawImage(img, 0, 0, widthPx, heightPx);
        URL.revokeObjectURL(blobUrl);
        resolve(canvas.toDataURL('image/png', 1.0));
      } catch (err) {
        URL.revokeObjectURL(blobUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(blobUrl);
      reject(new Error('Failed to rasterize SVG label for PDF'));
    };
    img.src = blobUrl;
  });
}

/**
 * Converts any Smart Auto-Layout label into editable freeform elements
 * positioned cleanly for the active format (300 units = 1 inch).
 */
export function convertSmartLabelToCustomElements(
  label: SmartLabelConfig,
  formatOverride?: LabelFormatId
): { width: number; height: number; elements: CustomLabelElement[] } {
  const formatId = formatOverride || label.formatId || 'avery_5160';
  const spec = LABEL_FORMAT_SPECS[formatId] || LABEL_FORMAT_SPECS.avery_5160;
  const W = Math.round(spec.labelWidthIn * 300);
  const H = Math.round(spec.labelHeightIn * 300);
  const isLarge = H >= 500;
  const padX = isLarge ? 30 : 20;
  const padY = isLarge ? 26 : 16;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const accent = label.accentColor || '#dc2626';
  const els: CustomLabelElement[] = [];

  if (label.labelType === 'prep') {
    if (label.showLogo) {
      els.push({
        id: 'el_logo',
        type: 'logo',
        x: padX,
        y: padY,
        width: isLarge ? 76 : 48,
        height: isLarge ? 76 : 48,
        borderRadius: 10
      });
    }
    els.push({
      id: 'el_brand',
      type: 'text',
      x: padX + (label.showLogo ? (isLarge ? 88 : 58) : 0),
      y: padY + 4,
      width: innerW * 0.45,
      height: isLarge ? 56 : 36,
      text: (label.truckName || 'FOOD TRUCK').toUpperCase(),
      fontSize: isLarge ? 26 : 19,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: 'left',
      color: '#334155'
    });
    els.push({
      id: 'el_exp',
      type: 'badge',
      x: W - padX - Math.round(innerW * 0.42),
      y: padY,
      width: Math.round(innerW * 0.42),
      height: isLarge ? 64 : 44,
      text: `EXP: {{expDate}}`,
      fontSize: isLarge ? 30 : 21,
      fontWeight: 'bold',
      fontFamily: 'mono',
      color: accent,
      bgColor: '#fef2f2',
      borderColor: accent,
      borderRadius: 10
    });
    els.push({
      id: 'el_item',
      type: 'text',
      x: padX,
      y: padY + (isLarge ? 102 : 62),
      width: innerW,
      height: isLarge ? 130 : 62,
      text: '{{itemName}}',
      fontSize: isLarge ? 54 : 38,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#020617'
    });
    els.push({
      id: 'el_prep_meta',
      type: 'text',
      x: padX,
      y: padY + (isLarge ? 245 : 132),
      width: innerW,
      height: isLarge ? 48 : 34,
      text: 'PREP: {{prepDate}} · STAFF: {{initials}}',
      fontSize: isLarge ? 26 : 19,
      fontWeight: 'bold',
      fontFamily: 'mono',
      textAlign: label.textAlign,
      color: '#475569'
    });
    els.push({
      id: 'el_div',
      type: 'line',
      x: padX,
      y: H - padY - (isLarge ? 84 : 48),
      width: innerW,
      height: 3,
      color: '#cbd5e1'
    });
    els.push({
      id: 'el_temp',
      type: 'text',
      x: padX,
      y: H - padY - (isLarge ? 70 : 40),
      width: Math.round(innerW * 0.62),
      height: isLarge ? 56 : 36,
      text: '{{temp}}',
      fontSize: isLarge ? 24 : 18,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: 'left',
      color: '#0f172a'
    });
    let badgeRightCursor = W - padX;
    (label.allergens || []).slice(0, 4).forEach((al) => {
      const meta = resolveBadgePreset(al);
      const fs = isLarge ? 19 : 14;
      const ph = isLarge ? 44 : 30;
      const pw = Math.max(
        isLarge ? 86 : 58,
        Math.min(Math.round(W * 0.48), Math.round(estimateTextWidth(meta.label, fs, true, 'sans') + (isLarge ? 30 : 22)))
      );
      badgeRightCursor -= pw;
      els.push({
        id: `el_al_${al.replace(/[^a-zA-Z0-9]/g, '_')}`,
        type: 'badge',
        x: Math.max(padX, badgeRightCursor),
        y: H - padY - (isLarge ? 62 : 36),
        width: pw,
        height: ph,
        text: meta.label,
        fontSize: fs,
        fontWeight: 'bold',
        color: meta.fg,
        bgColor: meta.bg,
        borderColor: meta.border,
        borderRadius: 8
      });
      badgeRightCursor -= 8;
    });
  } else if (label.labelType === 'wrap') {
    const logoSize = label.showLogo ? (isLarge ? 160 : 124) : 0;
    const qrSize = label.includeQr ? (isLarge ? 210 : 155) : 0;
    const contentX = padX + (label.showLogo ? logoSize + 18 : 0);
    const contentW = Math.max(180, innerW - (label.showLogo ? logoSize + 18 : 0) - (label.includeQr ? qrSize + 18 : 0));

    if (label.showLogo) {
      els.push({
        id: 'el_logo',
        type: 'logo',
        x: padX,
        y: padY + (isLarge ? 30 : 20),
        width: logoSize,
        height: logoSize,
        borderRadius: 12
      });
    }
    els.push({
      id: 'el_brand',
      type: 'text',
      x: contentX,
      y: padY,
      width: Math.round(contentW * 0.65),
      height: isLarge ? 44 : 30,
      text: (label.truckName || 'FOOD TRUCK').toUpperCase(),
      fontSize: isLarge ? 24 : 18,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: 'left',
      color: accent
    });
    if (label.priceText) {
      els.push({
        id: 'el_price',
        type: 'badge',
        x: contentX + contentW - (isLarge ? 130 : 96),
        y: padY,
        width: isLarge ? 130 : 96,
        height: isLarge ? 48 : 34,
        text: '{{price}}',
        fontSize: isLarge ? 26 : 19,
        fontWeight: 'bold',
        color: '#ffffff',
        bgColor: accent,
        borderColor: accent,
        borderRadius: 10
      });
    }
    els.push({
      id: 'el_title',
      type: 'text',
      x: contentX,
      y: padY + (isLarge ? 62 : 38),
      width: contentW,
      height: isLarge ? 120 : 62,
      text: '{{itemName}}',
      fontSize: isLarge ? 50 : 34,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#020617'
    });
    els.push({
      id: 'el_sub',
      type: 'text',
      x: contentX,
      y: padY + (isLarge ? 190 : 106),
      width: contentW,
      height: isLarge ? 140 : 80,
      text: '{{itemSubtitle}}',
      fontSize: isLarge ? 26 : 18,
      fontWeight: 'normal',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#475569'
    });
    els.push({
      id: 'el_div',
      type: 'line',
      x: padX,
      y: H - padY - (isLarge ? 72 : 44),
      width: innerW - (label.includeQr ? qrSize + 18 : 0),
      height: 3,
      color: '#e2e8f0'
    });
    els.push({
      id: 'el_note',
      type: 'text',
      x: padX,
      y: H - padY - (isLarge ? 60 : 36),
      width: Math.round(innerW * 0.6),
      height: isLarge ? 48 : 32,
      text: '{{wrapNote}}',
      fontSize: isLarge ? 22 : 16,
      fontWeight: 'bold',
      fontFamily: 'mono',
      textAlign: 'left',
      color: '#334155'
    });
    if (label.includeQr) {
      els.push({
        id: 'el_qr',
        type: 'qr',
        x: W - padX - qrSize,
        y: Math.round((H - qrSize) / 2),
        width: qrSize,
        height: qrSize,
        qrUrl: label.qrScanUrl || label.qrTargetUrl
      });
    }
  } else if (label.labelType === 'qr') {
    const qrSize = Math.round(innerH * 0.9);
    const tx = padX + qrSize + (isLarge ? 30 : 20);
    const tw = Math.max(160, W - padX - tx);
    els.push({
      id: 'el_qr',
      type: 'qr',
      x: padX,
      y: Math.round((H - qrSize) / 2),
      width: qrSize,
      height: qrSize,
      qrUrl: label.qrScanUrl || label.qrTargetUrl
    });
    if (label.showLogo) {
      els.push({
        id: 'el_logo',
        type: 'logo',
        x: tx,
        y: padY,
        width: isLarge ? 68 : 42,
        height: isLarge ? 68 : 42,
        borderRadius: 8
      });
    }
    els.push({
      id: 'el_brand',
      type: 'text',
      x: tx + (label.showLogo ? (isLarge ? 78 : 50) : 0),
      y: padY + 4,
      width: tw - (label.showLogo ? (isLarge ? 78 : 50) : 0),
      height: isLarge ? 56 : 34,
      text: (label.truckName || 'FOOD TRUCK').toUpperCase(),
      fontSize: isLarge ? 24 : 17,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      color: accent
    });
    els.push({
      id: 'el_head',
      type: 'text',
      x: tx,
      y: padY + (isLarge ? 90 : 54),
      width: tw,
      height: isLarge ? 120 : 62,
      text: (label.qrHeadline || 'SCAN FOR MENU').toUpperCase(),
      fontSize: isLarge ? 48 : 32,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#020617'
    });
    els.push({
      id: 'el_sub',
      type: 'text',
      x: tx,
      y: padY + (isLarge ? 220 : 122),
      width: tw,
      height: isLarge ? 110 : 64,
      text: label.qrSubtext || 'Order ahead & view daily stops',
      fontSize: isLarge ? 26 : 18,
      fontWeight: 'normal',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#475569'
    });
    els.push({
      id: 'el_badge',
      type: 'badge',
      x: tx,
      y: H - padY - (isLarge ? 50 : 34),
      width: Math.min(tw, isLarge ? 300 : 210),
      height: isLarge ? 46 : 30,
      text: (label.qrBadgeText || 'SCAN WITH CAMERA').toUpperCase(),
      fontSize: isLarge ? 19 : 13,
      fontWeight: 'bold',
      color: '#ffffff',
      bgColor: accent,
      borderColor: accent,
      borderRadius: 10
    });
  } else {
    // Promo
    const qrSize = label.includeQr ? (isLarge ? 240 : 175) : 0;
    const tw = Math.max(180, innerW - (label.includeQr ? qrSize + 20 : 0));
    if (label.showLogo) {
      els.push({
        id: 'el_logo',
        type: 'logo',
        x: padX,
        y: padY,
        width: isLarge ? 64 : 42,
        height: isLarge ? 64 : 42,
        borderRadius: 8
      });
    }
    els.push({
      id: 'el_eyebrow',
      type: 'text',
      x: padX + (label.showLogo ? (isLarge ? 76 : 50) : 0),
      y: padY + 4,
      width: tw - (label.showLogo ? (isLarge ? 76 : 50) : 0),
      height: isLarge ? 48 : 32,
      text: '{{promoEyebrow}}',
      fontSize: isLarge ? 24 : 16,
      fontWeight: 'bold',
      color: accent
    });
    els.push({
      id: 'el_headline',
      type: 'text',
      x: padX,
      y: padY + (isLarge ? 80 : 48),
      width: tw,
      height: isLarge ? 120 : 66,
      text: '{{promoHeadline}}',
      fontSize: isLarge ? 52 : 36,
      fontWeight: 'bold',
      fontFamily: label.fontFamily,
      textAlign: label.textAlign,
      color: '#020617'
    });
    els.push({
      id: 'el_code',
      type: 'badge',
      x: padX,
      y: padY + (isLarge ? 220 : 124),
      width: Math.min(tw, isLarge ? 380 : 270),
      height: isLarge ? 72 : 48,
      text: 'CODE: {{promoCode}}',
      fontSize: isLarge ? 34 : 22,
      fontWeight: 'bold',
      fontFamily: 'mono',
      color: accent,
      bgColor: '#fffbeb',
      borderColor: accent,
      borderRadius: 10
    });
    els.push({
      id: 'el_fine',
      type: 'text',
      x: padX,
      y: H - padY - (isLarge ? 48 : 32),
      width: tw,
      height: isLarge ? 40 : 28,
      text: '{{promoFinePrint}}',
      fontSize: isLarge ? 20 : 15,
      fontWeight: 'normal',
      color: '#64748b'
    });
    if (label.includeQr) {
      els.push({
        id: 'el_qr',
        type: 'qr',
        x: W - padX - qrSize,
        y: Math.round((H - qrSize) / 2),
        width: qrSize,
        height: qrSize,
        qrUrl: label.qrScanUrl || label.qrTargetUrl
      });
    }
  }

  return { width: W, height: H, elements: els };
}

// ============================================================================
// READY-TO-PRINT PDF & DIRECT BROWSER PRINT ENGINE
// ============================================================================

export const unifiedLabelEngine = {
  /**
   * Generates a calibrated PDF for Avery 5160 (30-up), Avery 5163 (10-up),
   * Thermal 2"×1", or Thermal 2"×2" — supporting partial sheets AND mixed-label queues.
   */
  async generateSheetPdf(options: SheetPrintOptions): Promise<jsPDF> {
    const spec = LABEL_FORMAT_SPECS[options.formatId];
    const offsetXIn = (options.offsetXMm || 0) / 25.4;
    const offsetYIn = (options.offsetYMm || 0) / 25.4;
    const W = Math.round(spec.labelWidthIn * 300);
    const H = Math.round(spec.labelHeightIn * 300);

    const doc = new jsPDF({
      orientation: spec.pageWidthIn > spec.pageHeightIn ? 'landscape' : 'portrait',
      unit: 'in',
      format: [spec.pageWidthIn, spec.pageHeightIn],
      compress: true
    });

    // Cache rendered PNGs per unique label JSON so repeating 30 labels is super fast!
    const pngCache = new Map<string, string>();
    const getPngForLabel = async (lbl: SmartLabelConfig): Promise<string> => {
      const key = JSON.stringify({ ...lbl, formatId: spec.id });
      if (pngCache.has(key)) return pngCache.get(key)!;
      const logoData = lbl.showLogo ? await resolveLogoDataUrl(lbl.logoUrl) : '';
      const svg = buildLabelSvg(lbl, logoData, spec.id);
      const png = await rasterizeSvgToPngDataUrl(svg, W, H);
      pngCache.set(key, png);
      return png;
    };

    if (spec.isThermal) {
      const jobs =
        options.thermalJobs && options.thermalJobs.length > 0
          ? options.thermalJobs
          : Array.from(options.slotAssignments.values()).map((label) => ({ label, copies: 1 }));

      let pageIdx = 0;
      for (const job of jobs) {
        const png = await getPngForLabel(job.label);
        const count = Math.max(1, Math.min(100, job.copies || 1));
        for (let i = 0; i < count; i++) {
          if (pageIdx > 0) {
            doc.addPage([spec.pageWidthIn, spec.pageHeightIn], spec.pageWidthIn > spec.pageHeightIn ? 'landscape' : 'portrait');
          }
          doc.addImage(png, 'PNG', offsetXIn, offsetYIn, spec.labelWidthIn, spec.labelHeightIn, undefined, 'FAST');
          pageIdx++;
        }
      }
      return doc;
    }

    // Avery Sheet (5160 or 5163)
    let slotIdx = 0;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const x = spec.marginLeftIn + c * spec.hPitchIn + offsetXIn;
        const y = spec.marginTopIn + r * spec.vPitchIn + offsetYIn;

        if (options.showCutGuides) {
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.008);
          doc.setLineDashPattern([0.05, 0.05], 0);
          doc.rect(x, y, spec.labelWidthIn, spec.labelHeightIn, 'S');
          doc.setLineDashPattern([], 0);
        }

        const lbl = options.slotAssignments.get(slotIdx);
        if (lbl) {
          const png = await getPngForLabel(lbl);
          doc.addImage(png, 'PNG', x, y, spec.labelWidthIn, spec.labelHeightIn, undefined, 'FAST');
        }
        slotIdx++;
      }
    }

    return doc;
  },

  async downloadSheetPdf(options: SheetPrintOptions, filenameBase: string): Promise<void> {
    const doc = await this.generateSheetPdf(options);
    const safe = (filenameBase || 'kitchen_labels').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    doc.save(`${safe}_${options.formatId}.pdf`);
  },

  /**
   * Direct Browser Print using pure native vector SVGs placed at exact Avery / Thermal inch coordinates.
   * Zero PDF-iframe sandbox blocks, razor-sharp 1200 DPI text & QR codes, 100% guaranteed logos!
   */
  async printSheetDirect(options: SheetPrintOptions, documentTitle = 'Kitchen Labels'): Promise<void> {
    const spec = LABEL_FORMAT_SPECS[options.formatId];
    const offsetXIn = (options.offsetXMm || 0) / 25.4;
    const offsetYIn = (options.offsetYMm || 0) / 25.4;

    const svgCache = new Map<string, string>();
    const getSvgForLabel = async (lbl: SmartLabelConfig): Promise<string> => {
      const key = JSON.stringify({ ...lbl, formatId: spec.id });
      if (svgCache.has(key)) return svgCache.get(key)!;
      const logoData = lbl.showLogo ? await resolveLogoDataUrl(lbl.logoUrl) : '';
      const svg = buildLabelSvg(lbl, logoData, spec.id);
      svgCache.set(key, svg);
      return svg;
    };

    let pagesHtml = '';

    if (spec.isThermal) {
      const jobs =
        options.thermalJobs && options.thermalJobs.length > 0
          ? options.thermalJobs
          : Array.from(options.slotAssignments.values()).map((label) => ({ label, copies: 1 }));

      for (const job of jobs) {
        const svg = await getSvgForLabel(job.label);
        const count = Math.max(1, Math.min(100, job.copies || 1));
        for (let i = 0; i < count; i++) {
          pagesHtml += `
            <div class="sheet-page">
              <div class="label-cell" style="left:${offsetXIn.toFixed(4)}in;top:${offsetYIn.toFixed(4)}in;width:${spec.labelWidthIn}in;height:${spec.labelHeightIn}in;">
                ${svg}
              </div>
            </div>
          `;
        }
      }
    } else {
      let cellsHtml = '';
      let slotIdx = 0;
      for (let r = 0; r < spec.rows; r++) {
        for (let c = 0; c < spec.cols; c++) {
          const x = spec.marginLeftIn + c * spec.hPitchIn + offsetXIn;
          const y = spec.marginTopIn + r * spec.vPitchIn + offsetYIn;
          const lbl = options.slotAssignments.get(slotIdx);
          const guideStyle = options.showCutGuides ? 'outline:0.5pt dashed #cbd5e1;' : '';

          if (lbl) {
            const svg = await getSvgForLabel(lbl);
            cellsHtml += `<div class="label-cell" style="left:${x.toFixed(4)}in;top:${y.toFixed(4)}in;width:${spec.labelWidthIn}in;height:${spec.labelHeightIn}in;${guideStyle}">${svg}</div>`;
          } else if (options.showCutGuides) {
            cellsHtml += `<div class="label-cell" style="left:${x.toFixed(4)}in;top:${y.toFixed(4)}in;width:${spec.labelWidthIn}in;height:${spec.labelHeightIn}in;${guideStyle}"></div>`;
          }
          slotIdx++;
        }
      }
      pagesHtml = `<div class="sheet-page">${cellsHtml}</div>`;
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeXml(documentTitle)} (${spec.name})</title>
  <style>
    @page {
      size: ${spec.pageWidthIn}in ${spec.pageHeightIn}in;
      margin: 0 !important;
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .sheet-page {
      position: relative;
      width: ${spec.pageWidthIn}in;
      height: ${spec.pageHeightIn}in;
      overflow: hidden;
      page-break-after: always;
      background: #ffffff;
    }
    .sheet-page:last-child {
      page-break-after: auto;
    }
    .label-cell {
      position: absolute;
      overflow: hidden;
    }
    .label-cell svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  ${pagesHtml}
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 200);
    };
  </script>
</body>
</html>`;

    // Use a hidden print iframe first (instant print dialog without popup blockers)
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 60000);
    } else {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
      }
    }
  },

  /**
   * Generates a dedicated plain-paper calibration grid PDF for testing printer alignment
   * against an Avery 5160 or 5163 sheet before printing on real sticker stock.
   */
  downloadCalibrationSheetPdf(formatId: 'avery_5160' | 'avery_5163', offsetXMm = 0, offsetYMm = 0): void {
    const spec = LABEL_FORMAT_SPECS[formatId];
    const ox = offsetXMm / 25.4;
    const oy = offsetYMm / 25.4;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'in', format: 'letter' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Alignment Calibration Test — ${spec.name} (Print at 100% Actual Size · Offset X: ${offsetXMm}mm, Y: ${offsetYMm}mm)`,
      0.25,
      0.32
    );

    let idx = 1;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const x = spec.marginLeftIn + c * spec.hPitchIn + ox;
        const y = spec.marginTopIn + r * spec.vPitchIn + oy;
        doc.setDrawColor(79, 70, 229);
        doc.setLineWidth(0.012);
        doc.rect(x, y, spec.labelWidthIn, spec.labelHeightIn, 'S');

        // Center crosshair
        const cx = x + spec.labelWidthIn / 2;
        const cy = y + spec.labelHeightIn / 2;
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.006);
        doc.line(cx - 0.15, cy, cx + 0.15, cy);
        doc.line(cx, cy - 0.12, cx, cy + 0.12);

        doc.setFont('courier', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(`Slot #${idx}`, cx, cy - 0.16, { align: 'center' });
        idx++;
      }
    }

    doc.save(`alignment_test_${formatId}.pdf`);
  },

  /**
   * Email the generated PDF sheet via existing `/api/labels/send-email` endpoint.
   */
  async emailSheetPdf(
    options: SheetPrintOptions,
    recipientEmail: string,
    truckName: string,
    labelName: string
  ): Promise<{ success: boolean; message: string }> {
    const doc = await this.generateSheetPdf(options);
    const pdfBase64 = doc.output('datauristring');
    const idToken = await auth.currentUser?.getIdToken().catch(() => undefined);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

    const res = await fetch('/api/labels/send-email', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        recipientEmail,
        truckName,
        labelName,
        sheetType: options.formatId,
        pdfBase64
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.details || err.error || 'Failed to email label PDF');
    }
    return await res.json();
  }
};
