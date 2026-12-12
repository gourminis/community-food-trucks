import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { resolveLogoDataUrl } from './unifiedLabelEngine';

export type CustomSignPaperSize = 'letter' | 'legal' | 'tabloid';
export type CustomSignOrientation = 'portrait' | 'landscape';
export type CustomSignPurpose =
  | 'menu_board'
  | 'private_event'
  | 'daily_specials'
  | 'wedding_event'
  | 'custom_announcement';

export type CustomSignTemplateId =
  | 'street_marquee'
  | 'split_editorial'
  | 'editorial_bistro'
  | 'gala_botanical'
  | 'craft_chalkboard'
  | 'sunlit_cards';

// Keep legacy IDs mapped cleanly so previously saved signs upgrade automatically
export type CustomSignThemeId =
  | CustomSignTemplateId
  | 'artisan_bistro'
  | 'modern_slate'
  | 'warm_parchment'
  | 'executive_event'
  | 'dark_chalkboard';

export type SignColorPaletteId =
  | 'espresso_gold'
  | 'midnight_amber'
  | 'forest_champagne'
  | 'terracotta_sand'
  | 'burgundy_rose'
  | 'obsidian_ember'
  | 'slate_indigo'
  | 'sage_linen';

export type LogoFrameStyle = 'contain_clean' | 'rounded_card' | 'circle';
export type CoBrandingLayout = 'side_by_side' | 'split_corners';

export interface SignPaperSpec {
  id: CustomSignPaperSize;
  name: string;
  shortLabel: string;
  portraitWidthIn: number;
  portraitHeightIn: number;
  description: string;
}

export const SIGN_PAPER_SPECS: Record<CustomSignPaperSize, SignPaperSpec> = {
  letter: {
    id: 'letter',
    name: 'US Letter (8.5" × 11")',
    shortLabel: '8.5" × 11"',
    portraitWidthIn: 8.5,
    portraitHeightIn: 11,
    description: 'Countertop acrylic frame, clipboard menu & window flyer'
  },
  legal: {
    id: 'legal',
    name: 'US Legal (8.5" × 14")',
    shortLabel: '8.5" × 14"',
    portraitWidthIn: 8.5,
    portraitHeightIn: 14,
    description: 'Tall editorial menu board for multi-category menus'
  },
  tabloid: {
    id: 'tabloid',
    name: 'Tabloid / Ledger (11" × 17")',
    shortLabel: '11" × 17"',
    portraitWidthIn: 11,
    portraitHeightIn: 17,
    description: 'Large service-window menu poster & A-frame event sign'
  }
};

export interface StudioTemplateMeta {
  id: CustomSignTemplateId;
  name: string;
  vibe: string;
  description: string;
  defaultPalette: SignColorPaletteId;
  fontDisplayLabel: string;
  isDark?: boolean;
}

export const STUDIO_TEMPLATES: Record<CustomSignTemplateId, StudioTemplateMeta> = {
  street_marquee: {
    id: 'street_marquee',
    name: 'Bold Street Marquee',
    vibe: 'Food Truck Flagship',
    description: 'Angled dark editorial header, massive condensed type & high-visibility dishes',
    defaultPalette: 'obsidian_ember',
    fontDisplayLabel: 'Bebas Neue + Outfit'
  },
  split_editorial: {
    id: 'split_editorial',
    name: 'Executive Split-Rail',
    vibe: 'Corporate & Catering',
    description: 'Architectural brand sidebar for huge co-branded logos + airy editorial menu',
    defaultPalette: 'midnight_amber',
    fontDisplayLabel: 'Outfit + Plus Jakarta'
  },
  editorial_bistro: {
    id: 'editorial_bistro',
    name: 'Atelier Bistro',
    vibe: 'Magazine Editorial',
    description: 'Warm gallery ivory paper, sculptural Playfair serifs & refined minimal rules',
    defaultPalette: 'espresso_gold',
    fontDisplayLabel: 'Playfair Display + Jakarta'
  },
  gala_botanical: {
    id: 'gala_botanical',
    name: 'Grand Event & Gala',
    vibe: 'Weddings & VIP',
    description: 'Champagne stock with delicate botanical vector line art & arched centerpiece',
    defaultPalette: 'forest_champagne',
    fontDisplayLabel: 'Cormorant + Outfit'
  },
  craft_chalkboard: {
    id: 'craft_chalkboard',
    name: 'Artisan Charcoal Board',
    vibe: 'Bistro & Digital TV',
    description: 'Deep matte charcoal with frosted logo halos, warm gold & Fraunces headlines',
    defaultPalette: 'espresso_gold',
    fontDisplayLabel: 'Fraunces + Outfit',
    isDark: true
  },
  sunlit_cards: {
    id: 'sunlit_cards',
    name: 'Modern Bento Cards',
    vibe: 'Elevated Casual',
    description: 'Curved studio header with floating elevated menu category cards & price pills',
    defaultPalette: 'terracotta_sand',
    fontDisplayLabel: 'Outfit Bold + Jakarta'
  }
};

export interface SignColorPalette {
  id: SignColorPaletteId;
  name: string;
  primary: string; // Deep header / rail / strong ink color
  primaryDeep: string; // Gradient partner for primary
  accent: string; // Highlight / category / price / ornament color
  accentSoft: string; // Soft tinted pill / callout background
  paper: string; // Warm/clean light paper background
  ink: string; // Main dark text on light paper
  muted: string; // Secondary description text
}

export const SIGN_COLOR_PALETTES: Record<SignColorPaletteId, SignColorPalette> = {
  espresso_gold: {
    id: 'espresso_gold',
    name: 'Espresso & Gold',
    primary: '#1E1916',
    primaryDeep: '#2F2620',
    accent: '#B97A1B',
    accentSoft: '#FBF3E4',
    paper: '#FAF7F2',
    ink: '#1C1917',
    muted: '#57534E'
  },
  midnight_amber: {
    id: 'midnight_amber',
    name: 'Midnight & Amber',
    primary: '#0F172A',
    primaryDeep: '#1E293B',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    paper: '#FFFFFF',
    ink: '#0F172A',
    muted: '#475569'
  },
  forest_champagne: {
    id: 'forest_champagne',
    name: 'Forest & Champagne',
    primary: '#16332B',
    primaryDeep: '#21493E',
    accent: '#B08A4E',
    accentSoft: '#F5EFE3',
    paper: '#FDFBF7',
    ink: '#172823',
    muted: '#4B5E57'
  },
  terracotta_sand: {
    id: 'terracotta_sand',
    name: 'Terracotta & Sand',
    primary: '#8C3419',
    primaryDeep: '#6B2410',
    accent: '#C84B1D',
    accentSoft: '#FCEEE8',
    paper: '#FAF6F0',
    ink: '#261C18',
    muted: '#66544D'
  },
  burgundy_rose: {
    id: 'burgundy_rose',
    name: 'Cabernet & Gold',
    primary: '#4A1822',
    primaryDeep: '#330F17',
    accent: '#B07B27',
    accentSoft: '#FAF0F2',
    paper: '#FDFBFA',
    ink: '#241418',
    muted: '#5E474C'
  },
  obsidian_ember: {
    id: 'obsidian_ember',
    name: 'Obsidian & Ember',
    primary: '#121318',
    primaryDeep: '#22242E',
    accent: '#EA580C',
    accentSoft: '#FFF1E8',
    paper: '#FCFBF9',
    ink: '#14151A',
    muted: '#4B5563'
  },
  slate_indigo: {
    id: 'slate_indigo',
    name: 'Executive Cobalt',
    primary: '#16203A',
    primaryDeep: '#24345E',
    accent: '#4F46E5',
    accentSoft: '#EEF2FF',
    paper: '#FFFFFF',
    ink: '#0F172A',
    muted: '#475569'
  },
  sage_linen: {
    id: 'sage_linen',
    name: 'Botanical Sage',
    primary: '#2C4236',
    primaryDeep: '#3C5949',
    accent: '#5A7D65',
    accentSoft: '#EDF5EF',
    paper: '#FAFBF9',
    ink: '#1D2B24',
    muted: '#516359'
  }
};

export function normalizeTemplateId(themeId?: string): CustomSignTemplateId {
  switch (themeId) {
    case 'street_marquee':
    case 'split_editorial':
    case 'editorial_bistro':
    case 'gala_botanical':
    case 'craft_chalkboard':
    case 'sunlit_cards':
      return themeId;
    case 'modern_slate':
      return 'street_marquee';
    case 'executive_event':
      return 'split_editorial';
    case 'warm_parchment':
      return 'gala_botanical';
    case 'dark_chalkboard':
      return 'craft_chalkboard';
    case 'artisan_bistro':
    default:
      return 'editorial_bistro';
  }
}

export function resolveSignPalette(config: CustomSignConfig): SignColorPalette {
  const tplId = normalizeTemplateId(config.themeId);
  const paletteId = config.paletteId || STUDIO_TEMPLATES[tplId].defaultPalette;
  const base = SIGN_COLOR_PALETTES[paletteId] || SIGN_COLOR_PALETTES.espresso_gold;
  const customAccent = (config.customAccentColor || '').trim();
  if (!customAccent) return base;
  return {
    ...base,
    accent: customAccent
  };
}

export interface CustomSignMenuItem {
  id: string;
  sourceMenuItemId?: string;
  name: string;
  description: string;
  price?: number | string;
  dietaryTags?: string[];
  allergens?: string[];
  featured?: boolean;
}

export interface CustomSignCategory {
  id: string;
  title: string;
  subtitle?: string;
  items: CustomSignMenuItem[];
}

export interface CustomSignConfig {
  id?: string;
  ownerId?: string;
  truckId: string;
  truckName: string;
  docKind: 'custom_sign';
  isTemplate?: boolean;
  signName: string;
  purpose: CustomSignPurpose;
  paperSize: CustomSignPaperSize;
  orientation: CustomSignOrientation;
  themeId: CustomSignThemeId;
  paletteId?: SignColorPaletteId;
  customAccentColor?: string;
  columns: 1 | 2;
  fontScale: 'compact' | 'balanced' | 'large' | 'xlarge';

  // Optional Hero / Food Banner Photo (from Truck Media or custom upload)
  showHeroPhoto?: boolean;
  heroPhotoUrl?: string;

  // Logos & Co-Branding
  showTruckLogo: boolean;
  truckLogoUrl?: string;
  showClientLogo: boolean;
  clientLogoUrl?: string;
  clientName?: string;
  logoFrameStyle: LogoFrameStyle;
  coBrandingLayout: CoBrandingLayout;
  logoScale: number; // 0.7 to 1.6 (default 1.15 -> genuinely large!)

  // Header & Event Copy
  eyebrowText: string;
  headlineText: string;
  subheadlineText: string;
  announcementBody?: string;
  mealOptionsTagline?: string; // e.g. "Choose 2 Items" displayed prominently above menu categories

  // Menu Display Options
  showPrices: boolean;
  showDescriptions: boolean;
  showAllergens?: boolean;
  allergenPrefix?: string; // e.g. "Contains:" or "Allergens:" or ""
  showBorderFrame: boolean;
  categories: CustomSignCategory[];

  // Footer & Optional QR
  footerText: string;
  showQrCode: boolean;
  qrPresetType?: 'menu' | 'review' | 'catering' | 'custom';
  qrUrl?: string;
  qrDestinationUrl?: string;
  qrCaption?: string;
  qrPlacement?: 'footer_right' | 'footer_center' | 'spotlight_body';
  qrSize?: 'compact' | 'standard' | 'large';
  qrTracked?: boolean;
  qrAssetId?: string;
  qrAssetTitle?: string;

  createdAt?: number;
  updatedAt?: number;
}

export const QUICK_CATEGORY_SUGGESTIONS: string[] = [
  'Grilled Sandwiches',
  'Salads',
  'Soup',
  'Signature Mains',
  'Sides & Extras',
  'Desserts',
  'Beverages',
  'Kids Menu',
  'Chef Specials'
];

export const SIGN_DIETARY_TAG_OPTIONS: { code: string; bg: string; fg: string }[] = [
  { code: 'GF', bg: '#DCFCE7', fg: '#166534' },
  { code: 'VEG', bg: '#DCFCE7', fg: '#15803D' },
  { code: 'VEGAN', bg: '#D1FAE5', fg: '#065F46' },
  { code: 'DF', bg: '#E0F2FE', fg: '#075985' },
  { code: 'NF', bg: '#FEF3C7', fg: '#92400E' },
  { code: 'SPICY', bg: '#FEE2E2', fg: '#991B1B' },
  { code: 'POPULAR', bg: '#FEF3C7', fg: '#B45309' },
  { code: 'NEW', bg: '#EEF2FF', fg: '#3730A3' }
];

export interface SignAllergenOption {
  id: string;
  label: string;
  bg: string;
  fg: string;
  border: string;
  primary?: boolean;
}

export const SIGN_ALLERGEN_OPTIONS: SignAllergenOption[] = [
  // Primary everyday food truck allergens (always visible first)
  { id: 'Wheat', label: 'Wheat', bg: '#FEF3C7', fg: '#92400E', border: '#F59E0B', primary: true },
  { id: 'Tree Nuts', label: 'Tree Nuts', bg: '#FEE2E2', fg: '#991B1B', border: '#F87171', primary: true },
  { id: 'Milk', label: 'Milk', bg: '#E0F2FE', fg: '#075985', border: '#38BDF8', primary: true },
  { id: 'Soybean Oil', label: 'Soybean Oil', bg: '#FFEDD5', fg: '#9A3412', border: '#FB923C', primary: true },
  { id: 'Eggs', label: 'Eggs', bg: '#FEF9C3', fg: '#854D0E', border: '#EAB308', primary: true },
  { id: 'Dairy', label: 'Dairy', bg: '#E0E7FF', fg: '#3730A3', border: '#818CF8', primary: true },
  // Additional major FDA / kitchen allergens
  { id: 'Peanuts', label: 'Peanuts', bg: '#FEE2E2', fg: '#991B1B', border: '#F87171' },
  { id: 'Sesame', label: 'Sesame', bg: '#FFEDD5', fg: '#9A3412', border: '#FB923C' },
  { id: 'Gluten', label: 'Gluten', bg: '#FEF3C7', fg: '#92400E', border: '#F59E0B' },
  { id: 'Soy', label: 'Soy', bg: '#FFEDD5', fg: '#9A3412', border: '#FB923C' },
  { id: 'Shellfish', label: 'Shellfish', bg: '#FCE7F3', fg: '#9D174D', border: '#F472B6' },
  { id: 'Fish', label: 'Fish', bg: '#E0F2FE', fg: '#075985', border: '#38BDF8' }
];

/**
 * Exact physical inches + calibrated 96-CSS-px-per-inch canvas dimensions
 * (e.g., Letter Portrait = 816 x 1056px, Legal = 816 x 1344px, Tabloid = 1056 x 1632px).
 */
export function getSignPhysicalDimensions(
  paperSize: CustomSignPaperSize,
  orientation: CustomSignOrientation
): { widthIn: number; heightIn: number; canvasWidth: number; canvasHeight: number } {
  const spec = SIGN_PAPER_SPECS[paperSize] || SIGN_PAPER_SPECS.letter;
  const widthIn = orientation === 'landscape' ? spec.portraitHeightIn : spec.portraitWidthIn;
  const heightIn = orientation === 'landscape' ? spec.portraitWidthIn : spec.portraitHeightIn;
  return {
    widthIn,
    heightIn,
    canvasWidth: Math.round(widthIn * 96),
    canvasHeight: Math.round(heightIn * 96)
  };
}

export function formatSignPrice(price?: number | string): string {
  if (price === undefined || price === null || price === '') return '';
  if (typeof price === 'number') {
    if (Number.isNaN(price) || price <= 0) return '';
    return `$${price % 1 === 0 ? price.toFixed(0) : price.toFixed(2)}`;
  }
  const raw = String(price).trim();
  if (!raw) return '';
  const num = Number(raw.replace(/[^0-9.-]/g, ''));
  if (!Number.isNaN(num) && /^[0-9.$]+$/.test(raw)) {
    if (num <= 0) return '';
    return `$${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)}`;
  }
  return raw;
}

export interface ResolvedSignAssets {
  truckLogoDataUrl?: string;
  clientLogoDataUrl?: string;
  heroPhotoDataUrl?: string;
  qrDataUrl?: string;
}

/**
 * Resolves external / Firebase Storage URLs into clean base64 data URLs and generates QR PNGs
 * so html-to-image, jsPDF, and browser Print never suffer from CORS tainting or missing logos.
 */
export async function resolveSignAssets(config: CustomSignConfig): Promise<ResolvedSignAssets> {
  const [truckLogoDataUrl, clientLogoDataUrl, heroPhotoDataUrl, qrDataUrl] = await Promise.all([
    config.showTruckLogo && config.truckLogoUrl
      ? resolveLogoDataUrl(config.truckLogoUrl).catch(() => '')
      : Promise.resolve(''),
    config.showClientLogo && config.clientLogoUrl
      ? resolveLogoDataUrl(config.clientLogoUrl).catch(() => '')
      : Promise.resolve(''),
    config.showHeroPhoto && config.heroPhotoUrl
      ? resolveLogoDataUrl(config.heroPhotoUrl).catch(() => '')
      : Promise.resolve(''),
    config.showQrCode && config.qrUrl?.trim()
      ? QRCode.toDataURL(config.qrUrl.trim(), {
          width: 420,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' }
        }).catch(() => '')
      : Promise.resolve('')
  ]);

  return {
    truckLogoDataUrl: truckLogoDataUrl || '',
    clientLogoDataUrl: clientLogoDataUrl || '',
    heroPhotoDataUrl: heroPhotoDataUrl || '',
    qrDataUrl: qrDataUrl || ''
  };
}

const GOOGLE_FONTS_STYLESHEET =
  'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500;1,600&family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Oswald:wght@600;700&family=Outfit:wght@500;600;700;800;900&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,500;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';

let cachedFontEmbedCssPromise: Promise<string | undefined> | null = null;

/**
 * Fetches & base64-inlines all studio Google Fonts so html-to-image (<foreignObject>) renders
 * exact Outfit / Playfair / Bebas / Fraunces / Cormorant font metrics with zero fallback wrapping!
 */
function getEmbeddedGoogleFontsCss(): Promise<string | undefined> {
  if (cachedFontEmbedCssPromise) return cachedFontEmbedCssPromise;

  cachedFontEmbedCssPromise = (async () => {
    try {
      const cssRes = await fetch(GOOGLE_FONTS_STYLESHEET, { mode: 'cors' });
      if (!cssRes.ok) return undefined;
      let cssText = await cssRes.text();

      const urlRegex = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g;
      const urls = Array.from(
        new Set(Array.from(cssText.matchAll(urlRegex)).map((m) => m[1].replace(/['"]/g, '')))
      );

      await Promise.all(
        urls.map(async (fontUrl) => {
          try {
            const fontRes = await fetch(fontUrl, { mode: 'cors' });
            if (!fontRes.ok) return;
            const blob = await fontRes.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result || ''));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            if (dataUrl) {
              cssText = cssText.split(fontUrl).join(dataUrl);
            }
          } catch {
            // ignore individual font subset error
          }
        })
      );

      return cssText;
    } catch {
      cachedFontEmbedCssPromise = null;
      return undefined;
    }
  })();

  return cachedFontEmbedCssPromise;
}

async function waitForFontsAndImages(el: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }
  const imgs = Array.from(el.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 1200);
      });
    })
  );
  // Wait 2 animation frames so React useLayoutEffect auto-fit scaling settles 100%
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
}

function makeSafeFilename(config: CustomSignConfig, filenameBase?: string): string {
  const safe = (filenameBase || config.signName || config.headlineText || 'custom_sign')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return `${safe || 'custom_sign'}_${config.paperSize}_${config.orientation}`;
}

/**
 * Serializes the self-contained inline-styled CustomSignRenderer DOM node directly into an SVG
 * <foreignObject> with embedded base64 Google Fonts — WITHOUT html-to-image's getComputedStyle().cssText
 * width/height/block-size/inline-size locks, guaranteeing zero line-wrap overlap!
 */
async function buildCleanForeignObjectSvg(
  node: HTMLElement,
  config: CustomSignConfig,
  pixelRatio = 1
): Promise<{ svgMarkup: string; outWidth: number; outHeight: number }> {
  const dims = getSignPhysicalDimensions(config.paperSize, config.orientation);
  const [, fontEmbedCSS] = await Promise.all([
    waitForFontsAndImages(node),
    getEmbeddedGoogleFontsCss()
  ]);

  const clone = node.cloneNode(true) as HTMLElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');

  // Ensure every <img> inside clone is a safe data: URI so canvas export is never CORS-tainted
  const cloneImgs = Array.from(clone.querySelectorAll('img'));
  await Promise.all(
    cloneImgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      try {
        const resolved = await resolveLogoDataUrl(src);
        if (resolved && resolved.startsWith('data:')) {
          img.setAttribute('src', resolved);
        } else {
          img.remove();
        }
      } catch {
        img.remove();
      }
    })
  );

  const xhtml = new XMLSerializer().serializeToString(clone);
  const outWidth = Math.round(dims.canvasWidth * pixelRatio);
  const outHeight = Math.round(dims.canvasHeight * pixelRatio);

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="0 0 ${dims.canvasWidth} ${dims.canvasHeight}">
  <defs>
    <style type="text/css"><![CDATA[
      * { box-sizing: border-box; -webkit-font-smoothing: antialiased; }
      ${fontEmbedCSS || ''}
    ]]></style>
  </defs>
  <foreignObject x="0" y="0" width="${dims.canvasWidth}" height="${dims.canvasHeight}">
    ${xhtml}
  </foreignObject>
</svg>`;

  return { svgMarkup, outWidth, outHeight };
}

async function rasterizeSvgMarkupToPngDataUrl(
  svgMarkup: string,
  outWidth: number,
  outHeight: number
): Promise<string> {
  // Encode SVG as base64 data URI (more reliable across Chromium/Edge/Safari for embedded @font-face in foreignObject than blob: URLs)
  const utf8Bytes = new TextEncoder().encode(svgMarkup);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < utf8Bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...utf8Bytes.subarray(i, i + chunkSize));
  }
  const svgDataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = outWidth;
        canvas.height = outHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize 2D canvas context.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outWidth, outHeight);
        ctx.drawImage(img, 0, 0, outWidth, outHeight);
        resolve(canvas.toDataURL('image/png', 1.0));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to rasterize sign SVG canvas.'));
    img.src = svgDataUrl;
  });
}

/**
 * Calibrated XHTML-SVG + jsPDF + Native Print export suite.
 * Captures the unscaled 1:1 studio canvas DOM node with embedded Google Fonts & natural CSS Flexbox flow.
 */
export const customSignEngine = {
  async captureNodeToPngDataUrl(
    node: HTMLElement,
    config: CustomSignConfig,
    pixelRatio = 2.6
  ): Promise<string> {
    const { svgMarkup, outWidth, outHeight } = await buildCleanForeignObjectSvg(
      node,
      config,
      pixelRatio
    );
    return rasterizeSvgMarkupToPngDataUrl(svgMarkup, outWidth, outHeight);
  },

  async downloadSignPdf(
    node: HTMLElement,
    config: CustomSignConfig,
    filenameBase?: string
  ): Promise<void> {
    const dims = getSignPhysicalDimensions(config.paperSize, config.orientation);
    const pixelRatio = config.paperSize === 'tabloid' ? 2.25 : 2.6;
    const pngDataUrl = await this.captureNodeToPngDataUrl(node, config, pixelRatio);

    const doc = new jsPDF({
      orientation: config.orientation === 'landscape' ? 'landscape' : 'portrait',
      unit: 'in',
      format: [dims.widthIn, dims.heightIn],
      compress: true
    });

    doc.addImage(pngDataUrl, 'PNG', 0, 0, dims.widthIn, dims.heightIn, undefined, 'FAST');
    doc.save(`${makeSafeFilename(config, filenameBase)}.pdf`);
  },

  async downloadSignPng(
    node: HTMLElement,
    config: CustomSignConfig,
    filenameBase?: string
  ): Promise<string> {
    const pixelRatio = config.paperSize === 'tabloid' ? 2.0 : 2.5;
    const png = await this.captureNodeToPngDataUrl(node, config, pixelRatio);
    const a = document.createElement('a');
    a.href = png;
    a.download = `${makeSafeFilename(config, filenameBase)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return png;
  },

  async renderSignEmailProofPng(node: HTMLElement, config: CustomSignConfig): Promise<string> {
    return this.captureNodeToPngDataUrl(node, config, 1.6);
  },

  async downloadSignSvg(
    node: HTMLElement,
    config: CustomSignConfig,
    filenameBase?: string
  ): Promise<void> {
    const { svgMarkup } = await buildCleanForeignObjectSvg(node, config, 1);
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${makeSafeFilename(config, filenameBase)}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  },

  /**
   * Direct Native Browser Print at exact 8.5x11, 8.5x14, or 11x17 physical inches with live Google Fonts!
   */
  async printSignDirect(node: HTMLElement, config: CustomSignConfig): Promise<void> {
    const dims = getSignPhysicalDimensions(config.paperSize, config.orientation);
    await waitForFontsAndImages(node);

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${(config.signName || config.headlineText || 'Custom Sign').replace(/</g, '&lt;')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${GOOGLE_FONTS_STYLESHEET}" rel="stylesheet" />
  <style>
    @page {
      size: ${dims.widthIn}in ${dims.heightIn}in;
      margin: 0 !important;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: ${dims.widthIn}in;
      height: ${dims.heightIn}in;
      overflow: hidden;
      background: #ffffff;
    }
    .print-page-root {
      width: ${dims.widthIn}in;
      height: ${dims.heightIn}in;
      overflow: hidden;
    }
    .print-page-root > * {
      width: 100% !important;
      height: 100% !important;
    }
  </style>
</head>
<body>
  <div class="print-page-root">${node.outerHTML}</div>
</body>
</html>`;

    const existing = document.getElementById('custom-sign-studio-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'custom-sign-studio-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = frameWin?.document;
    if (!frameDoc || !frameWin) {
      throw new Error('Could not open print preview frame.');
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    const triggerPrint = () => {
      frameWin.focus();
      frameWin.print();
      setTimeout(() => {
        iframe.remove();
      }, 60_000);
    };

    if (frameDoc.fonts?.ready) {
      frameDoc.fonts.ready.then(() => setTimeout(triggerPrint, 250)).catch(() => setTimeout(triggerPrint, 450));
    } else {
      setTimeout(triggerPrint, 450);
    }
  }
};
