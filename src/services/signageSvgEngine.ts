import { jsPDF } from 'jspdf';
import { SignageTemplateFormat } from './qrCodeService';
import { resolveLogoDataUrl } from './unifiedLabelEngine';

export interface SignageFormatSpec {
  id: SignageTemplateFormat;
  name: string;
  shortName: string;
  description: string;
  /** Physical width in inches */
  widthIn: number;
  /** Physical height in inches */
  heightIn: number;
  /** SVG viewBox width (at 300 units per inch) */
  svgWidth: number;
  /** SVG viewBox height (at 300 units per inch) */
  svgHeight: number;
  /** Whether this format supports multi-up sheet printing on 8.5" x 11" US Letter */
  supportsMultiUp?: boolean;
  multiUpCols?: number;
  multiUpRows?: number;
}

export const SIGNAGE_FORMAT_SPECS: Record<SignageTemplateFormat, SignageFormatSpec> = {
  window_decal: {
    id: 'window_decal',
    name: 'Window Decal',
    shortName: '6" × 6" Window Decal',
    description: 'Square 6" × 6" glass decal',
    widthIn: 6.0,
    heightIn: 6.0,
    svgWidth: 1800,
    svgHeight: 1800
  },
  table_tent: {
    id: 'table_tent',
    name: 'Foldable Table Tent',
    shortName: '4" × 6" Table Tent',
    description: '4" × 6" countertop tent with top fold crease',
    widthIn: 4.0,
    heightIn: 6.0,
    svgWidth: 1200,
    svgHeight: 1800,
    supportsMultiUp: true,
    multiUpCols: 2,
    multiUpRows: 1
  },
  flyer_poster: {
    id: 'flyer_poster',
    name: 'Full-Page Poster',
    shortName: '8.5" × 11" US Letter',
    description: 'Full-bleed US Letter 8.5" × 11" poster',
    widthIn: 8.5,
    heightIn: 11.0,
    svgWidth: 2550,
    svgHeight: 3300
  },
  mini_card: {
    id: 'mini_card',
    name: 'Counter Mini Card',
    shortName: '3.5" × 2" Mini Card',
    description: '3.5" × 2" horizontal bag/counter insert',
    widthIn: 3.5,
    heightIn: 2.0,
    svgWidth: 1050,
    svgHeight: 600,
    supportsMultiUp: true,
    multiUpCols: 2,
    multiUpRows: 4
  }
};

export interface SignageRenderConfig {
  format: SignageTemplateFormat;
  truckName: string;
  posterTitle: string;
  titleText: string;
  subtitleText: string;
  promoBadgeText: string;
  fgColor: string;
  bgColor: string;
  logoUrl?: string;
  showLogo?: boolean;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (word.length > maxCharsPerLine) {
        current = word.slice(0, maxCharsPerLine - 1) + '…';
      } else {
        current = word;
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    const last = lines[maxLines - 1];
    if (!last.endsWith('…') && last.length > 3) {
      lines[maxLines - 1] = last.slice(0, Math.max(1, maxCharsPerLine - 1)) + '…';
    }
  }
  return lines;
}

/**
 * Pure SVG Signage Builder — 100% WYSIWYG between live preview, PNG, PDF, and Print.
 * All coordinates are at 300 units = 1 inch.
 */
export function buildSignageSvg(
  config: SignageRenderConfig,
  qrDataUrl: string,
  resolvedLogoDataUrl = ''
): string {
  const spec = SIGNAGE_FORMAT_SPECS[config.format] || SIGNAGE_FORMAT_SPECS.window_decal;
  const W = spec.svgWidth;
  const H = spec.svgHeight;
  const fg = config.fgColor || '#0f172a';
  const accent = '#f59e0b';
  const accentBg = '#fef3c7';
  const accentBorder = '#fcd34d';
  const fontStack = "Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  const monoStack = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const truckName = (config.truckName || 'Food Truck').trim();
  const promo = (config.promoBadgeText || '').trim();
  const title = (config.titleText || 'SCAN FOR LIVE MENU!').trim();
  const subtitle = (config.subtitleText || '').trim();
  const posterTitle = (config.posterTitle || spec.name).trim();

  const qrImageTag = (x: number, y: number, size: number) =>
    qrDataUrl
      ? `<image href="${escapeXml(qrDataUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" />`
      : `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="20" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="4" />
         <text x="${x + size / 2}" y="${y + size / 2}" text-anchor="middle" dominant-baseline="middle" font-family="${fontStack}" font-size="36" font-weight="800" fill="#94a3b8">QR</text>`;

  const logoTag = (cx: number, cy: number, r: number, clipId: string, strokeColor = '#0f172a') => {
    if (!resolvedLogoDataUrl || config.showLogo === false) return '';
    return `
      <defs>
        <clipPath id="${clipId}">
          <circle cx="${cx}" cy="${cy}" r="${r}" />
        </clipPath>
      </defs>
      <circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#ffffff" stroke="${strokeColor}" stroke-width="4" />
      <image href="${escapeXml(resolvedLogoDataUrl)}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />
    `;
  };

  // --------------------------------------------------------------------------
  // FORMAT 1: COUNTER MINI CARD (3.5" x 2" => 1050 x 600)
  // --------------------------------------------------------------------------
  if (spec.id === 'mini_card') {
    const titleLines = wrapTextLines(title, 22, 2);
    const subLines = wrapTextLines(subtitle, 34, 2);
    const hasLogo = Boolean(resolvedLogoDataUrl && config.showLogo !== false);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
      <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="32" fill="#ffffff" stroke="${fg}" stroke-width="8" />

      <!-- Left Content -->
      ${hasLogo ? logoTag(92, 92, 36, 'mini-logo', fg) : ''}
      <text x="${hasLogo ? 148 : 54}" y="104" font-family="${fontStack}" font-size="36" font-weight="900" fill="${fg}">${escapeXml(truckName.toUpperCase().slice(0, 22))}</text>

      ${promo ? `
        <rect x="54" y="150" width="${Math.min(540, Math.max(220, promo.length * 15 + 44))}" height="46" rx="12" fill="${accentBg}" stroke="${accentBorder}" stroke-width="3" />
        <text x="76" y="181" font-family="${fontStack}" font-size="22" font-weight="900" fill="#78350f">${escapeXml(promo.toUpperCase().slice(0, 32))}</text>
      ` : ''}

      ${titleLines.map((line, i) => `
        <text x="54" y="${(promo ? 256 : 210) + i * 50}" font-family="${fontStack}" font-size="42" font-weight="900" fill="${fg}">${escapeXml(line)}</text>
      `).join('')}

      ${subLines.map((line, i) => `
        <text x="54" y="${(promo ? 378 : 340) + i * 34}" font-family="${fontStack}" font-size="26" font-weight="600" fill="#475569">${escapeXml(line)}</text>
      `).join('')}

      <text x="54" y="536" font-family="${monoStack}" font-size="20" font-weight="700" fill="#94a3b8">3.5&quot; × 2&quot; COUNTER MINI CARD</text>

      <!-- Right QR Frame -->
      <rect x="640" y="88" width="356" height="424" rx="28" fill="#f8fafc" stroke="${fg}" stroke-width="6" />
      ${qrImageTag(668, 108, 300)}
      <text x="818" y="470" text-anchor="middle" font-family="${fontStack}" font-size="22" font-weight="900" fill="${fg}">SCAN TO ORDER</text>
    </svg>`;
  }

  // --------------------------------------------------------------------------
  // FORMAT 2: FOLDABLE TABLE TENT (4" x 6" => 1200 x 1800)
  // --------------------------------------------------------------------------
  if (spec.id === 'table_tent') {
    const titleLines = wrapTextLines(title, 22, 2);
    const subLines = wrapTextLines(subtitle, 34, 2);
    const hasLogo = Boolean(resolvedLogoDataUrl && config.showLogo !== false);
    const promoW = Math.min(1000, Math.max(420, promo.length * 22 + 90));

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
      <rect x="16" y="16" width="${W - 32}" height="${H - 32}" rx="42" fill="#ffffff" stroke="#cbd5e1" stroke-width="6" />

      <!-- Top Fold Crease Strip -->
      <rect x="19" y="19" width="${W - 38}" height="96" rx="38" fill="#f1f5f9" />
      <line x1="24" y1="115" x2="${W - 24}" y2="115" stroke="#94a3b8" stroke-width="4" stroke-dasharray="16 12" />
      <text x="${W / 2}" y="76" text-anchor="middle" font-family="${monoStack}" font-size="24" font-weight="700" fill="#64748b">--- FOLD ALONG TOP TENT CREASE (4&quot; × 6&quot;) ---</text>

      <!-- Header Brand -->
      ${hasLogo ? logoTag(240, 224, 52, 'tent-logo', fg) : ''}
      <text x="${hasLogo ? 320 : W / 2}" y="238" text-anchor="${hasLogo ? 'start' : 'middle'}" font-family="${fontStack}" font-size="52" font-weight="900" fill="${fg}">${escapeXml(truckName.toUpperCase().slice(0, 20))}</text>
      <line x1="90" y1="306" x2="${W - 90}" y2="306" stroke="${fg}" stroke-width="6" />

      <!-- Promo Pill -->
      ${promo ? `
        <rect x="${(W - promoW) / 2}" y="352" width="${promoW}" height="68" rx="34" fill="${accentBg}" stroke="${accentBorder}" stroke-width="4" />
        <text x="${W / 2}" y="395" text-anchor="middle" font-family="${fontStack}" font-size="28" font-weight="900" fill="#78350f">${escapeXml(promo.toUpperCase().slice(0, 34))}</text>
      ` : ''}

      <!-- Headline -->
      ${titleLines.map((line, i) => `
        <text x="${W / 2}" y="${(promo ? 500 : 440) + i * 74}" text-anchor="middle" font-family="${fontStack}" font-size="60" font-weight="900" fill="${fg}">${escapeXml(line)}</text>
      `).join('')}

      <!-- QR Frame -->
      <rect x="230" y="655" width="740" height="740" rx="48" fill="#f8fafc" stroke="${fg}" stroke-width="10" />
      ${qrImageTag(275, 700, 650)}

      <!-- Subtitle -->
      ${subLines.map((line, i) => `
        <text x="${W / 2}" y="${1485 + i * 48}" text-anchor="middle" font-family="${fontStack}" font-size="34" font-weight="700" fill="#475569">${escapeXml(line)}</text>
      `).join('')}

      <!-- Bottom Stand Strip -->
      <rect x="19" y="1660" width="${W - 38}" height="121" rx="32" fill="${fg}" />
      <text x="80" y="1732" font-family="${fontStack}" font-size="30" font-weight="900" fill="#ffffff">TABLE TENT STAND</text>
      <text x="${W - 80}" y="1732" text-anchor="end" font-family="${fontStack}" font-size="30" font-weight="900" fill="${accent}">SCAN WITH CAMERA</text>
    </svg>`;
  }

  // --------------------------------------------------------------------------
  // FORMAT 3: FULL-PAGE US LETTER POSTER (8.5" x 11" => 2550 x 3300)
  // --------------------------------------------------------------------------
  if (spec.id === 'flyer_poster') {
    const titleLines = wrapTextLines(title, 22, 2);
    const subLines = wrapTextLines(subtitle, 42, 2);
    const hasLogo = Boolean(resolvedLogoDataUrl && config.showLogo !== false);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
      <rect x="75" y="75" width="${W - 150}" height="${H - 150}" rx="72" fill="#ffffff" stroke="${fg}" stroke-width="18" />

      <!-- Top Dark Banner -->
      <rect x="145" y="145" width="${W - 290}" height="380" rx="48" fill="${fg}" />
      ${hasLogo ? logoTag(330, 315, 105, 'poster-logo', accent) : ''}
      <text x="${hasLogo ? 485 : W / 2}" y="${promo ? 295 : 335}" text-anchor="${hasLogo ? 'start' : 'middle'}" font-family="${fontStack}" font-size="108" font-weight="900" fill="#ffffff">${escapeXml(truckName.toUpperCase().slice(0, 18))}</text>
      ${promo ? `
        <text x="${hasLogo ? 485 : W / 2}" y="405" text-anchor="${hasLogo ? 'start' : 'middle'}" font-family="${fontStack}" font-size="48" font-weight="900" fill="${accent}">${escapeXml(promo.toUpperCase().slice(0, 38))}</text>
      ` : ''}

      <!-- Big Headline -->
      ${titleLines.map((line, i) => `
        <text x="${W / 2}" y="${725 + i * 145}" text-anchor="middle" font-family="${fontStack}" font-size="124" font-weight="900" fill="${fg}">${escapeXml(line)}</text>
      `).join('')}

      <!-- Giant QR Box -->
      <rect x="475" y="1020" width="1600" height="1600" rx="84" fill="#f8fafc" stroke="${fg}" stroke-width="20" />
      ${qrImageTag(565, 1110, 1420)}

      <!-- Subtitle -->
      ${subLines.map((line, i) => `
        <text x="${W / 2}" y="${2745 + i * 74}" text-anchor="middle" font-family="${fontStack}" font-size="54" font-weight="700" fill="#334155">${escapeXml(line)}</text>
      `).join('')}

      <!-- 3-Step Strip -->
      <rect x="170" y="2935" width="690" height="115" rx="28" fill="#f1f5f9" />
      <text x="515" y="3006" text-anchor="middle" font-family="${fontStack}" font-size="42" font-weight="900" fill="#1e293b">1. OPEN CAMERA</text>

      <rect x="930" y="2935" width="690" height="115" rx="28" fill="#f1f5f9" />
      <text x="1275" y="3006" text-anchor="middle" font-family="${fontStack}" font-size="42" font-weight="900" fill="#1e293b">2. SCAN CODE</text>

      <rect x="1690" y="2935" width="690" height="115" rx="28" fill="#f1f5f9" />
      <text x="2035" y="3006" text-anchor="middle" font-family="${fontStack}" font-size="42" font-weight="900" fill="#1e293b">3. TAP LINK</text>

      <!-- Footer -->
      <line x1="170" y1="3095" x2="${W - 170}" y2="3095" stroke="#e2e8f0" stroke-width="4" />
      <text x="170" y="3160" font-family="${monoStack}" font-size="34" font-weight="700" fill="#94a3b8">8.5&quot; × 11&quot; US LETTER POSTER</text>
      <text x="${W - 170}" y="3160" text-anchor="end" font-family="${monoStack}" font-size="34" font-weight="700" fill="#94a3b8">${escapeXml(posterTitle.slice(0, 32))}</text>
    </svg>`;
  }

  // --------------------------------------------------------------------------
  // FORMAT 4: WINDOW DECAL (6" x 6" => 1800 x 1800)
  // --------------------------------------------------------------------------
  const titleLines = wrapTextLines(title, 26, 2);
  const subLines = wrapTextLines(subtitle, 44, 2);
  const hasLogo = Boolean(resolvedLogoDataUrl && config.showLogo !== false);
  const promoW = Math.min(1400, Math.max(540, promo.length * 26 + 110));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
    <rect x="28" y="28" width="${W - 56}" height="${H - 56}" rx="80" fill="#ffffff" stroke="${fg}" stroke-width="18" />

    <!-- Header -->
    ${hasLogo ? logoTag(280, 175, 62, 'decal-logo', fg) : ''}
    <text x="${hasLogo ? 380 : W / 2}" y="196" text-anchor="${hasLogo ? 'start' : 'middle'}" font-family="${fontStack}" font-size="68" font-weight="900" fill="${fg}">${escapeXml(truckName.toUpperCase().slice(0, 22))}</text>
    <line x1="120" y1="275" x2="${W - 120}" y2="275" stroke="${fg}" stroke-width="8" />

    <!-- Promo Pill -->
    ${promo ? `
      <rect x="${(W - promoW) / 2}" y="325" width="${promoW}" height="76" rx="38" fill="${accentBg}" stroke="${accentBorder}" stroke-width="5" />
      <text x="${W / 2}" y="373" text-anchor="middle" font-family="${fontStack}" font-size="34" font-weight="900" fill="#78350f">${escapeXml(promo.toUpperCase().slice(0, 36))}</text>
    ` : ''}

    <!-- Headline -->
    ${titleLines.map((line, i) => `
      <text x="${W / 2}" y="${(promo ? 495 : 430) + i * 88}" text-anchor="middle" font-family="${fontStack}" font-size="74" font-weight="900" fill="${fg}">${escapeXml(line)}</text>
    `).join('')}

    <!-- QR Box -->
    <rect x="460" y="650" width="880" height="880" rx="56" fill="#f8fafc" stroke="${fg}" stroke-width="14" />
    ${qrImageTag(515, 705, 770)}

    <!-- Subtitle -->
    ${subLines.map((line, i) => `
      <text x="${W / 2}" y="${1605 + i * 48}" text-anchor="middle" font-family="${fontStack}" font-size="36" font-weight="700" fill="#475569">${escapeXml(line)}</text>
    `).join('')}

    <!-- Footer -->
    <line x1="120" y1="1685" x2="${W - 120}" y2="1685" stroke="#e2e8f0" stroke-width="4" />
    <text x="120" y="1736" font-family="${monoStack}" font-size="28" font-weight="700" fill="#94a3b8">Point camera to scan</text>
    <text x="${W - 120}" y="1736" text-anchor="end" font-family="${monoStack}" font-size="28" font-weight="700" fill="#94a3b8">6&quot; × 6&quot; WINDOW DECAL</text>
  </svg>`;
}

/**
 * Rasterize pure SVG string to crisp PNG data URL via offscreen Image + Canvas.
 */
export async function rasterizeSignageSvgToPng(
  svgString: string,
  widthPx: number,
  heightPx: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, widthPx, heightPx);
        ctx.drawImage(img, 0, 0, widthPx, heightPx);
        const png = canvas.toDataURL('image/png', 1.0);
        URL.revokeObjectURL(url);
        resolve(png);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG signage'));
    };
    img.src = url;
  });
}

export interface SignageExportOptions {
  config: SignageRenderConfig;
  qrDataUrl: string;
  filenameBase: string;
  showCutGuides?: boolean;
  multiUp?: boolean;
}

export const signageSvgEngine = {
  /**
   * Build resolved SVG markup (fetching & embedding logo via same-origin proxy).
   */
  async buildResolvedSvg(config: SignageRenderConfig, qrDataUrl: string): Promise<string> {
    const logoDataUrl =
      config.showLogo !== false && config.logoUrl
        ? await resolveLogoDataUrl(config.logoUrl)
        : '';
    return buildSignageSvg(config, qrDataUrl, logoDataUrl);
  },

  /**
   * Export high-res PNG matching exact signage aspect ratio (300 DPI).
   */
  async downloadSignagePng(config: SignageRenderConfig, qrDataUrl: string, filenameBase: string): Promise<string> {
    const spec = SIGNAGE_FORMAT_SPECS[config.format] || SIGNAGE_FORMAT_SPECS.window_decal;
    const svg = await this.buildResolvedSvg(config, qrDataUrl);
    const png = await rasterizeSignageSvgToPng(svg, spec.svgWidth, spec.svgHeight);
    const safe = (filenameBase || 'qr_signage').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const a = document.createElement('a');
    a.href = png;
    a.download = `${safe}_${spec.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return png;
  },

  /**
   * Export pure vector SVG file (with embedded logo & QR).
   */
  async downloadSignageSvg(config: SignageRenderConfig, qrDataUrl: string, filenameBase: string): Promise<void> {
    const spec = SIGNAGE_FORMAT_SPECS[config.format] || SIGNAGE_FORMAT_SPECS.window_decal;
    const svg = await this.buildResolvedSvg(config, qrDataUrl);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safe = (filenameBase || 'qr_signage').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safe}_${spec.id}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  },

  /**
   * Export calibrated 8.5" x 11" US Letter PDF with exact physical dimensions (no stretching!).
   * Supports 1-Up Centered or Multi-Up sheet (e.g., 8-Up Mini Cards, 2-Up Table Tents) + cut guides.
   */
  async downloadSignagePdf(options: SignageExportOptions): Promise<void> {
    const { config, qrDataUrl, filenameBase, showCutGuides = true, multiUp = false } = options;
    const spec = SIGNAGE_FORMAT_SPECS[config.format] || SIGNAGE_FORMAT_SPECS.window_decal;

    const PAGE_W = 8.5;
    const PAGE_H = 11.0;

    const svg = await this.buildResolvedSvg(config, qrDataUrl);
    // Use 200-300 DPI rasterization for fast, razor-sharp PDF embedding
    const targetW = Math.min(2550, Math.round(spec.widthIn * 250));
    const targetH = Math.min(3300, Math.round(spec.heightIn * 250));
    const pngDataUrl = await rasterizeSignageSvgToPng(svg, targetW, targetH);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [PAGE_W, PAGE_H],
      compress: true
    });

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    const cols = multiUp && spec.supportsMultiUp ? spec.multiUpCols || 1 : 1;
    const rows = multiUp && spec.supportsMultiUp ? spec.multiUpRows || 1 : 1;
    const gapIn = cols > 1 || rows > 1 ? 0.3 : 0;

    const gridW = cols * spec.widthIn + (cols - 1) * gapIn;
    const gridH = rows * spec.heightIn + (rows - 1) * gapIn;
    const startX = Math.max(0, (PAGE_W - gridW) / 2);
    const startY = Math.max(0, (PAGE_H - gridH) / 2);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (spec.widthIn + gapIn);
        const y = startY + r * (spec.heightIn + gapIn);

        doc.addImage(pngDataUrl, 'PNG', x, y, spec.widthIn, spec.heightIn, undefined, 'FAST');

        if (showCutGuides && spec.id !== 'flyer_poster') {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.01);
          doc.setLineDashPattern([0.08, 0.06], 0);
          doc.rect(x, y, spec.widthIn, spec.heightIn, 'S');
          doc.setLineDashPattern([], 0);
        }
      }
    }

    const safe = (filenameBase || 'qr_signage').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    doc.save(`${safe}_${spec.id}.pdf`);
  },

  /**
   * Direct Browser Print using pure native vector SVGs at exact physical inches on 8.5" x 11" US Letter.
   */
  async printSignageDirect(options: SignageExportOptions): Promise<void> {
    const { config, qrDataUrl, showCutGuides = true, multiUp = false } = options;
    const spec = SIGNAGE_FORMAT_SPECS[config.format] || SIGNAGE_FORMAT_SPECS.window_decal;

    const PAGE_W = 8.5;
    const PAGE_H = 11.0;

    const svg = await this.buildResolvedSvg(config, qrDataUrl);

    const cols = multiUp && spec.supportsMultiUp ? spec.multiUpCols || 1 : 1;
    const rows = multiUp && spec.supportsMultiUp ? spec.multiUpRows || 1 : 1;
    const gapIn = cols > 1 || rows > 1 ? 0.3 : 0;

    const gridW = cols * spec.widthIn + (cols - 1) * gapIn;
    const gridH = rows * spec.heightIn + (rows - 1) * gapIn;
    const startX = Math.max(0, (PAGE_W - gridW) / 2);
    const startY = Math.max(0, (PAGE_H - gridH) / 2);

    let cellsHtml = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (spec.widthIn + gapIn);
        const y = startY + r * (spec.heightIn + gapIn);
        const outline =
          showCutGuides && spec.id !== 'flyer_poster' ? 'outline:0.75pt dashed #94a3b8;' : '';
        cellsHtml += `<div class="sign-cell" style="left:${x.toFixed(4)}in;top:${y.toFixed(4)}in;width:${spec.widthIn}in;height:${spec.heightIn}in;${outline}">${svg}</div>`;
      }
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeXml(config.truckName)} - ${escapeXml(config.posterTitle || spec.name)}</title>
  <style>
    @page {
      size: 8.5in 11in;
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
      width: 8.5in;
      height: 11in;
      overflow: hidden;
      background: #ffffff;
    }
    .sign-cell {
      position: absolute;
      overflow: hidden;
    }
    .sign-cell svg {
      width: 100%;
      height: 100%;
      display: block;
    }
  </style>
</head>
<body>
  <div class="sheet-page">${cellsHtml}</div>
</body>
</html>`;

    const existing = document.getElementById('qr-signage-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'qr-signage-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      throw new Error('Could not open print frame.');
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        iframe.remove();
      }, 60_000);
    }, 300);
  }
};
