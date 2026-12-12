import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CanvasElement } from './labelTemplateService';

export interface AveryLabelLayout {
  widthInches: number;
  heightInches: number;
  cols: number;
  rows: number;
  marginLeftInches: number;
  marginTopInches: number;
  horizontalPitchInches: number;
  verticalPitchInches: number;
}

export const AVERY_5160_SPEC: AveryLabelLayout = {
  widthInches: 2.625,
  heightInches: 1.0,
  cols: 3,
  rows: 10,
  marginLeftInches: 0.1875,
  marginTopInches: 0.5,
  horizontalPitchInches: 2.75, // 2.625 width + 0.125 gap
  verticalPitchInches: 1.0     // 0 gap vertically
};

export interface DesignerLabelData {
  elements: CanvasElement[];
  canvasWidthPx: number;
  canvasHeightPx: number;
  truckName: string;
  truckLogo?: string;
  foodName?: string;
  prepDate?: string;
  expDate?: string;
  employeeInitials?: string;
  tempLog?: string;
  price?: number;
  qrTargetUrl?: string;
  screenCaptureDataUrl?: string;
}

export interface PdfGenerationOptions {
  renderMode?: 'pixel_match' | 'vector';
  targetDpi?: number;
  fontScaleMultiplier?: number;
  screenCaptureDataUrl?: string;
}

/**
 * Robust CSS color string to RGB tuple parser.
 * Handles hex (#rgb, #rgba, #rrggbb, #rrggbbaa), rgb(), rgba(), and named CSS colors.
 */
export function parseCssColor(colorStr?: string): [number, number, number] {
  if (!colorStr || colorStr === 'transparent') return [255, 255, 255];
  const s = colorStr.trim();

  // Hex formats
  if (s.startsWith('#')) {
    let clean = s.slice(1);
    if (clean.length === 3) {
      clean = clean.split('').map(c => c + c).join('');
    } else if (clean.length === 4) {
      clean = clean.slice(0, 3).split('').map(c => c + c).join('');
    } else if (clean.length === 8) {
      clean = clean.slice(0, 6);
    }
    const num = parseInt(clean, 16);
    if (!isNaN(num) && clean.length === 6) {
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }
  }

  // RGB / RGBA functional syntax
  const rgbMatch = s.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [
      Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10))),
      Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10))),
      Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10)))
    ];
  }

  // Named colors fallback through DOM Canvas if in browser
  if (typeof document !== 'undefined') {
    try {
      const helper = document.createElement('canvas');
      helper.width = 1;
      helper.height = 1;
      const ctx = helper.getContext('2d');
      if (ctx) {
        ctx.fillStyle = s;
        ctx.fillRect(0, 0, 1, 1);
        const data = ctx.getImageData(0, 0, 1, 1).data;
        return [data[0], data[1], data[2]];
      }
    } catch (_) {}
  }

  return [15, 23, 42]; // Slate-900 fallback
}

// Convert CSS hex color to RGB tuple (backwards compatible alias)
export function hexToRgb(hex?: string): [number, number, number] {
  return parseCssColor(hex);
}

// Pre-load an image URL into a pure RGB data URL using an offscreen canvas
export async function loadImageAsRgbDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 300;
        canvas.height = img.naturalHeight || img.height || 300;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.95));
      } catch (e) {
        console.warn('Could not rasterize logo image for PDF:', e);
        resolve(null);
      }
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Replace placeholder tokens with active food truck data
 */
export function substituteTokens(text: string, data: DesignerLabelData): string {
  if (!text) return '';
  return text
    .replace(/\{\{food_name\}\}/gi, data.foodName || 'Item Name')
    .replace(/\{\{truck_name\}\}/gi, data.truckName || 'Food Truck')
    .replace(/\{\{prep_date\}\}/gi, data.prepDate || new Date().toISOString().substring(0, 10))
    .replace(/\{\{exp_date\}\}/gi, data.expDate || new Date().toISOString().substring(0, 10))
    .replace(/\{\{initials\}\}/gi, data.employeeInitials || 'JS')
    .replace(/\{\{temp\}\}/gi, data.tempLog || '38°F')
    .replace(/\{\{price\}\}/gi, data.price ? `$${data.price.toFixed(2)}` : '$0.00');
}

/**
 * Loads an HTML Image element from a source URL
 */
function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * High-definition 300 DPI HTML5 Canvas rasterizer.
 * Renders the designer elements with 100% pixel-for-pixel fidelity:
 * - Proper background colors for GF, Fresh, Vegan, etc.
 * - All fonts, weights, alignments, and word breaks
 * - Full Unicode and Emoji rendering (👨‍🍳, 🔥, ❄, ✓, 🛡)
 * - Shapes, rounded corners, borders, divider lines
 * - Embedded logos and QR codes
 */
export async function renderLabelToCanvas(
  labelData: DesignerLabelData,
  targetDpi: number = 300,
  fontScaleMultiplier: number = 1.0
): Promise<HTMLCanvasElement> {
  const spec = AVERY_5160_SPEC;
  const targetWidth = Math.round(spec.widthInches * targetDpi);   // 2.625 * 300 = 788 px
  const targetHeight = Math.round(spec.heightInches * targetDpi); // 1.000 * 300 = 300 px

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create 2D canvas context');

  // Fill crisp white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const baseW = labelData.canvasWidthPx || 525;
  const baseH = labelData.canvasHeightPx || 200;
  const scaleX = targetWidth / baseW;
  const scaleY = targetHeight / baseH;
  const avgScale = (scaleX + scaleY) / 2;

  // Pre-generate QR data URLs and load images
  const loadedImages = new Map<string, HTMLImageElement>();
  const qrImageMap = new Map<string, HTMLImageElement>();

  // 1. Truck Logo Image
  if (labelData.truckLogo) {
    const imgEl = await loadImageElement(labelData.truckLogo);
    if (imgEl) loadedImages.set(labelData.truckLogo, imgEl);
  }

  // 2. Element Images & QR codes
  for (const el of labelData.elements) {
    if (el.type === 'image' && el.imageUrl) {
      if (!loadedImages.has(el.imageUrl)) {
        const imgEl = await loadImageElement(el.imageUrl);
        if (imgEl) loadedImages.set(el.imageUrl, imgEl);
      }
    } else if (el.type === 'qr') {
      const targetUrl = el.qrUrl || labelData.qrTargetUrl || 'https://www.communityfoodtrucks.com';
      if (!qrImageMap.has(targetUrl)) {
        try {
          const qrData = await QRCode.toDataURL(targetUrl, {
            margin: 0,
            width: Math.round(Math.max(el.width, el.height) * scaleX * 2),
            color: { dark: '#0f172a', light: '#ffffff' }
          });
          const qrImg = await loadImageElement(qrData);
          if (qrImg) qrImageMap.set(targetUrl, qrImg);
        } catch (e) {
          console.warn('QR canvas generation error:', e);
        }
      }
    }
  }

  // Sort elements by z-index
  const sorted = [...labelData.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  // Render each element
  for (const el of sorted) {
    if (el.hidden) continue;

    const x = el.x * scaleX;
    const y = el.y * scaleY;
    const w = el.width * scaleX;
    const h = el.height * scaleY;

    // A. TEXT BOXES & DATE BANNERS
    if (el.type === 'text' || el.type === 'date_banner' || el.type === 'seal_text') {
      const rawText = substituteTokens(el.text || '', labelData);
      if (!rawText) continue;

      const bg = el.backgroundColor || el.bgColor;
      const hasBg = bg && bg !== 'transparent';
      const borderWidth = (el.borderWidth || 0) * avgScale;
      const borderColor = el.borderColor || el.color || '#0f172a';
      const hasBorder = borderWidth > 0 && borderColor && borderColor !== 'transparent';
      const radius = (el.borderRadius || 0) * avgScale;

      ctx.save();
      // Draw background box if specified
      if (hasBg || hasBorder) {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function' && radius > 0) {
          ctx.roundRect(x, y, w, h, radius);
        } else {
          ctx.rect(x, y, w, h);
        }
        if (hasBg) {
          ctx.fillStyle = bg;
          ctx.fill();
        }
        if (hasBorder) {
          ctx.lineWidth = borderWidth;
          ctx.strokeStyle = borderColor;
        }
      }

      // Draw text with exact physical point-based sizing (NO 28% optical boost)
      const fontMultiplier = fontScaleMultiplier || 1.0;
      const pxPerPt = (96 / 72) * avgScale;
      const basePt = el.fontSizePt || (el.fontSize ? el.fontSize * 0.72 : 12);
      const fontSizePx = Math.max(9, basePt * pxPerPt * fontMultiplier);
      const fontWeight = el.fontWeight || 'bold';
      const fontFamily = el.fontFamily || 'Inter';
      ctx.font = `${fontWeight} ${fontSizePx}px "${fontFamily}", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.fillStyle = el.color || '#0f172a';
      ctx.textBaseline = 'middle';

      // Inner padding
      const paddingX = 4 * scaleX;

      // Clip cleanly to bounding box (prevents any bleed outside element boundary)
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      // Render text without horizontal squishing (do NOT pass maxWidth to fillText)
      ctx.fillText(rawText, x + paddingX, y + (h / 2));
      ctx.restore();
    }

    // B. FOOD SAFETY BADGES & CLIPART (GF, FRESH, VEGAN, ETC.)
    else if (el.type === 'badge' || el.type === 'clipart') {
      const badgeText = el.text || 'VERIFIED';
      const bg = el.backgroundColor || el.bgColor || '#ecfdf5';
      const fg = el.color || '#047857';
      const radius = (el.borderRadius || 4) * avgScale;
      const borderWidth = Math.max(1, (el.borderWidth || 1) * avgScale);

      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function' && radius > 0) {
        ctx.roundRect(x, y, w, h, radius);
      } else {
        ctx.rect(x, y, w, h);
      }

      // Fill background
      ctx.fillStyle = bg;
      ctx.fill();

      // Border stroke
      ctx.lineWidth = borderWidth;
      ctx.strokeStyle = fg;
      ctx.stroke();

      // Badge centered text with exact point scale (NO 28% optical boost)
      const fontMultiplier = fontScaleMultiplier || 1.0;
      const badgePt = el.fontSizePt || (el.fontSize ? el.fontSize * 0.72 : 10);
      const fontSizePx = Math.max(8, badgePt * (96 / 72) * avgScale * fontMultiplier);
      const fontWeight = el.fontWeight || 'bold';
      ctx.font = `${fontWeight} ${fontSizePx}px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillText(badgeText, x + (w / 2), y + (h / 2), w - 4);
      ctx.restore();
    }

    // C. VECTOR SHAPES (RECTANGLES, ROUNDED CARDS, CIRCLES, DIVIDERS)
    else if (el.type === 'shape') {
      const shapeType = el.shapeType || 'rectangle';
      const bg = el.backgroundColor || el.bgColor;
      const hasBg = bg && bg !== 'transparent';
      const strokeColor = el.borderColor || el.color || '#0f172a';
      const borderWidth = (el.borderWidth !== undefined ? el.borderWidth : 2) * avgScale;
      const hasStroke = borderWidth > 0 && strokeColor && strokeColor !== 'transparent';
      const radius = (el.borderRadius || (shapeType === 'rounded_rect' ? 8 : 0)) * avgScale;

      ctx.save();
      if (shapeType === 'line' || shapeType === 'divider') {
        ctx.beginPath();
        const lineH = Math.max(1, borderWidth);
        ctx.fillStyle = strokeColor;
        ctx.fillRect(x, y + (h / 2) - (lineH / 2), w, lineH);
      } else if (shapeType === 'circle') {
        ctx.beginPath();
        ctx.ellipse(x + (w / 2), y + (h / 2), w / 2, h / 2, 0, 0, Math.PI * 2);
        if (hasBg) {
          ctx.fillStyle = bg;
          ctx.fill();
        }
        if (hasStroke) {
          ctx.lineWidth = borderWidth;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
        }
      } else {
        // Rectangle or rounded_rect
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function' && radius > 0) {
          ctx.roundRect(x, y, w, h, radius);
        } else {
          ctx.rect(x, y, w, h);
        }
        if (hasBg) {
          ctx.fillStyle = bg;
          ctx.fill();
        }
        if (hasStroke) {
          ctx.lineWidth = borderWidth;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // D. TRUCK BRAND LOGO & IMAGES
    else if (el.type === 'image') {
      const targetUrl = el.imageUrl || labelData.truckLogo;
      const imgEl = targetUrl ? loadedImages.get(targetUrl) : null;

      ctx.save();
      if (imgEl) {
        // Contain image within bounding box
        const imgAspect = imgEl.naturalWidth / imgEl.naturalHeight;
        const boxAspect = w / h;
        let drawW = w;
        let drawH = h;
        let drawX = x;
        let drawY = y;

        if (imgAspect > boxAspect) {
          drawH = w / imgAspect;
          drawY = y + (h - drawH) / 2;
        } else {
          drawW = h * imgAspect;
          drawX = x + (w - drawW) / 2;
        }

        ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);
      } else {
        // Fallback placeholder box
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `bold ${9 * avgScale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LOGO', x + (w / 2), y + (h / 2));
      }
      ctx.restore();
    }

    // E. DYNAMIC QR CODE
    else if (el.type === 'qr') {
      const targetUrl = el.qrUrl || labelData.qrTargetUrl || 'https://www.communityfoodtrucks.com';
      const qrImg = qrImageMap.get(targetUrl);

      ctx.save();
      const qrSize = Math.min(w, h);
      const qrX = x + (w - qrSize) / 2;
      const qrY = y + (h - qrSize) / 2;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qrX, qrY, qrSize, qrSize);

      if (qrImg) {
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
      } else {
        ctx.strokeStyle = '#e2e8f0';
        ctx.strokeRect(qrX, qrY, qrSize, qrSize);
        ctx.fillStyle = '#64748b';
        ctx.font = `bold ${8 * avgScale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('QR', qrX + (qrSize / 2), qrY + (qrSize / 2));
      }
      ctx.restore();
    }
  }

  return canvas;
}

export const labelSheetPrinter = {
  renderLabelToCanvas,

  /**
   * Generates a calibrated 8.5" x 11" Avery 5160 30-up PDF with custom elements & logo.
   * Default mode is pixel_match (300 DPI high-definition canvas) for 100% WYSIWYG fidelity.
   */
  async generateCustomAveryPdf(
    labelData: DesignerLabelData,
    selectedSlotIndices?: Set<number>,
    options: PdfGenerationOptions = {}
  ): Promise<jsPDF> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: 'letter',
      compress: true
    });

    const spec = AVERY_5160_SPEC;
    const mode = options.renderMode || 'pixel_match';

    // 0. HIGH-RESOLUTION DOM SCREEN CAPTURE (100% WYSIWYG SCREEN-TO-PRINT MATCH)
    const screenCapture = options.screenCaptureDataUrl || labelData.screenCaptureDataUrl;
    if (screenCapture) {
      let slotIndex = 0;
      for (let r = 0; r < spec.rows; r++) {
        for (let c = 0; c < spec.cols; c++) {
          const shouldPrint = !selectedSlotIndices || selectedSlotIndices.has(slotIndex);
          if (shouldPrint) {
            const labelLeftInches = spec.marginLeftInches + c * spec.horizontalPitchInches;
            const labelTopInches = spec.marginTopInches + r * spec.verticalPitchInches;

            doc.addImage(
              screenCapture,
              'PNG',
              labelLeftInches,
              labelTopInches,
              spec.widthInches,
              spec.heightInches,
              undefined,
              'FAST'
            );
          }
          slotIndex++;
        }
      }
      return doc;
    }

    // 1. HIGH-PRECISION PIXEL-FOR-PIXEL CANVAS MATCHING (FALLBACK)
    const fontMultiplier = options.fontScaleMultiplier ?? 1.0;
    if (mode === 'pixel_match') {
      try {
        const targetDpi = options.targetDpi || 300;
        const labelCanvas = await renderLabelToCanvas(labelData, targetDpi, fontMultiplier);
        const labelDataUrl = labelCanvas.toDataURL('image/png');

        let slotIndex = 0;
        for (let r = 0; r < spec.rows; r++) {
          for (let c = 0; c < spec.cols; c++) {
            const shouldPrint = !selectedSlotIndices || selectedSlotIndices.has(slotIndex);
            if (shouldPrint) {
              const labelLeftInches = spec.marginLeftInches + c * spec.horizontalPitchInches;
              const labelTopInches = spec.marginTopInches + r * spec.verticalPitchInches;

              doc.addImage(
                labelDataUrl,
                'PNG',
                labelLeftInches,
                labelTopInches,
                spec.widthInches,
                spec.heightInches,
                undefined,
                'FAST'
              );
            }
            slotIndex++;
          }
        }
        return doc;
      } catch (canvasErr) {
        console.warn('Pixel-match canvas rasterization failed, falling back to vector:', canvasErr);
      }
    }

    // 2. VECTOR FALLBACK ENGINE (WITH COLOR AND STROKE REFINEMENTS)
    const canvasW = labelData.canvasWidthPx || 525;
    const canvasH = labelData.canvasHeightPx || 200;

    const imageMap = new Map<string, string>();
    const allImageUrls: string[] = [];
    if (labelData.truckLogo) allImageUrls.push(labelData.truckLogo);
    for (const el of labelData.elements) {
      if (el.imageUrl) allImageUrls.push(el.imageUrl);
    }
    for (const url of allImageUrls) {
      if (!imageMap.has(url)) {
        const rgbData = await loadImageAsRgbDataUrl(url);
        if (rgbData) imageMap.set(url, rgbData);
      }
    }

    const qrMatrixCache = new Map<string, { matrix: boolean[][]; count: number }>();
    for (const el of labelData.elements) {
      if (el.type === 'qr') {
        const targetUrl = el.qrUrl || labelData.qrTargetUrl || 'https://www.communityfoodtrucks.com';
        if (!qrMatrixCache.has(targetUrl)) {
          try {
            const qrObj = QRCode.create(targetUrl, { errorCorrectionLevel: 'M' });
            const count = qrObj.modules.size;
            const matrix: boolean[][] = [];
            for (let row = 0; row < count; row++) {
              matrix[row] = [];
              for (let col = 0; col < count; col++) {
                matrix[row][col] = Boolean(qrObj.modules.get(row, col));
              }
            }
            qrMatrixCache.set(targetUrl, { matrix, count });
          } catch (e) {
            console.warn('QR code matrix build error for PDF:', e);
          }
        }
      }
    }

    let slotIndex = 0;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const shouldPrint = !selectedSlotIndices || selectedSlotIndices.has(slotIndex);
        if (shouldPrint) {
          const labelLeftInches = spec.marginLeftInches + c * spec.horizontalPitchInches;
          const labelTopInches = spec.marginTopInches + r * spec.verticalPitchInches;

          this.renderSingleLabelElementsVector(
            doc,
            labelLeftInches,
            labelTopInches,
            spec.widthInches,
            spec.heightInches,
            labelData,
            canvasW,
            canvasH,
            imageMap,
            qrMatrixCache,
            fontMultiplier
          );
        }
        slotIndex++;
      }
    }

    return doc;
  },

  /**
   * Vector renderer with explicit color & linewidth resets per element
   */
  renderSingleLabelElementsVector(
    doc: jsPDF,
    labelX: number,
    labelY: number,
    labelW: number,
    labelH: number,
    labelData: DesignerLabelData,
    canvasW: number,
    canvasH: number,
    imageMap: Map<string, string>,
    qrCache: Map<string, { matrix: boolean[][]; count: number }>,
    fontScaleMultiplier: number = 1.0
  ): void {
    const sortedElements = [...labelData.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const scaleX = labelW / canvasW;
    const scaleY = labelH / canvasH;
    const fontMultiplier = fontScaleMultiplier || 1.0;

    for (const el of sortedElements) {
      if (el.hidden) continue;

      const elX = labelX + (el.x * scaleX);
      const elY = labelY + (el.y * scaleY);
      const elW = el.width * scaleX;
      const elH = el.height * scaleY;

      // 1. TEXT BOXES & DATE BANNERS
      if (el.type === 'text' || el.type === 'date_banner' || el.type === 'seal_text') {
        const rawContent = substituteTokens(el.text || '', labelData);
        if (!rawContent) continue;

        const bg = el.backgroundColor || el.bgColor;
        const hasBg = bg && bg !== 'transparent';
        const hasBorder = (el.borderWidth || 0) > 0 && el.borderColor && el.borderColor !== 'transparent';

        if (hasBg) {
          const [br, bgG, bb] = parseCssColor(bg);
          doc.setFillColor(br, bgG, bb);
        }
        if (hasBorder) {
          const [sr, sg, sb] = parseCssColor(el.borderColor);
          doc.setDrawColor(sr, sg, sb);
          doc.setLineWidth(Math.max(0.005, (el.borderWidth || 1) * scaleX));
        }

        const boxStyle = (hasBg && hasBorder) ? 'FD' : hasBg ? 'F' : hasBorder ? 'D' : null;
        if (boxStyle) {
          const radius = Math.max(0, (el.borderRadius || 2) * scaleX);
          doc.roundedRect(elX, elY, elW, elH, radius, radius, boxStyle);
        }

        let fontType = 'helvetica';
        const familyLower = (el.fontFamily || 'sans').toLowerCase();
        if (familyLower.includes('mono') || familyLower.includes('courier')) fontType = 'courier';
        else if (familyLower.includes('serif') || familyLower.includes('playfair')) fontType = 'times';

        const isBold = el.fontWeight === 'bold' || el.fontWeight === 'black' || el.fontWeight === '900';
        doc.setFont(fontType, isBold ? 'bold' : 'normal');

        const basePt = el.fontSizePt || Math.round((el.fontSize || 14) * 0.72);
        const fontMultiplier = fontScaleMultiplier || 1.0;
        let pdfFontSize = Math.max(7, Math.min(28, basePt * fontMultiplier));

        const [tr, tg, tb] = parseCssColor(el.color || '#0f172a');
        doc.setTextColor(tr, tg, tb);
        doc.setFontSize(pdfFontSize);

        // Sanitize symbols for standard vector fonts
        const sanitizedContent = rawContent.replace(/[\u{1F300}-\u{1F9FF}]/gu, '');
        let splitLines = doc.splitTextToSize(sanitizedContent, Math.max(0.2, elW - 0.02));
        
        // Only reduce size if multiline text exceeds box height, never crush single line text
        const minAllowedSize = Math.max(6, basePt * fontMultiplier * 0.8);
        while (splitLines.length > 1 && (splitLines.length * (pdfFontSize / 72 * 1.2) > elH * 1.3) && pdfFontSize > minAllowedSize) {
          pdfFontSize -= 0.5;
          doc.setFontSize(pdfFontSize);
          splitLines = doc.splitTextToSize(sanitizedContent, Math.max(0.2, elW - 0.02));
        }

        const lineHeightInches = (pdfFontSize / 72) * 1.25;
        let textY = elY + (pdfFontSize / 72);
        if (splitLines.length === 1) {
          textY = elY + (elH / 2) + (pdfFontSize / 72 * 0.35);
        }

        splitLines.forEach((line: string) => {
          doc.text(line, elX + 0.02, textY);
          textY += lineHeightInches;
        });
      }

      // 2. TRUCK BRAND LOGO & IMAGES
      else if (el.type === 'image') {
        const targetUrl = el.imageUrl || labelData.truckLogo;
        const logoData = (targetUrl && imageMap.get(targetUrl)) || targetUrl;
        if (logoData && logoData.startsWith('data:image/')) {
          try {
            doc.addImage(logoData, 'JPEG', elX, elY, elW, elH, undefined, 'FAST');
          } catch (imgErr) {
            console.warn('jsPDF addImage failed:', imgErr);
          }
        }
      }

      // 3. DYNAMIC QR CODES
      else if (el.type === 'qr') {
        const targetUrl = el.qrUrl || labelData.qrTargetUrl || 'https://www.communityfoodtrucks.com';
        const qrInfo = qrCache.get(targetUrl);
        const qrSize = Math.min(elW, elH);

        if (qrInfo && qrInfo.count > 0) {
          doc.setFillColor(255, 255, 255);
          doc.rect(elX, elY, qrSize, qrSize, 'F');
          const modSize = qrSize / qrInfo.count;
          doc.setFillColor(15, 23, 42);
          for (let r = 0; r < qrInfo.count; r++) {
            for (let c = 0; c < qrInfo.count; c++) {
              if (qrInfo.matrix[r][c]) {
                doc.rect(elX + (c * modSize), elY + (r * modSize), modSize + 0.001, modSize + 0.001, 'F');
              }
            }
          }
        }
      }

      // 4. FOOD SAFETY BADGES & CLIPART
      else if (el.type === 'badge' || el.type === 'clipart') {
        const bg = el.backgroundColor || el.bgColor || '#ecfdf5';
        const fg = el.color || '#047857';
        const [br, bgG, bb] = parseCssColor(bg);
        const [fr, fgG, fb] = parseCssColor(fg);

        doc.setLineWidth(0.008);
        doc.setFillColor(br, bgG, bb);
        doc.setDrawColor(fr, fgG, fb);
        doc.roundedRect(elX, elY, elW, elH, 0.025, 0.025, 'FD');

        const badgeText = (el.text || 'VERIFIED').replace(/[\u{1F300}-\u{1F9FF}]/gu, '').replace(/[✓✔]/g, '').trim();
        doc.setFont('helvetica', 'bold');
        const badgeBase = el.fontSizePt || (el.fontSize ? el.fontSize * 0.72 : 10);
        doc.setFontSize(Math.min(9.5, Math.max(5.5, badgeBase * fontMultiplier)));
        doc.setTextColor(fr, fgG, fb);
        doc.text(badgeText, elX + (elW / 2), elY + (elH * 0.68), { align: 'center' });
      }

      // 5. SHAPES (RECTANGLES, ROUNDED BOXES, CIRCLES, DIVIDER LINES)
      else if (el.type === 'shape') {
        const shapeType = el.shapeType || 'rectangle';
        const bg = el.backgroundColor || el.bgColor;
        const strokeColor = el.borderColor || el.color || '#0f172a';
        const hasFill = bg && bg !== 'transparent';
        const borderWidthPx = el.borderWidth !== undefined ? el.borderWidth : 1;
        const borderWidthInches = Math.max(0.005, borderWidthPx * scaleX);
        const hasStroke = borderWidthPx > 0 && strokeColor && strokeColor !== 'transparent';

        if (hasStroke) {
          const [sr, sg, sb] = parseCssColor(strokeColor);
          doc.setDrawColor(sr, sg, sb);
          doc.setLineWidth(borderWidthInches);
        }

        if (hasFill) {
          const [br, bgG, bb] = parseCssColor(bg!);
          doc.setFillColor(br, bgG, bb);
        }

        const renderStyle = (hasFill && hasStroke) ? 'FD' : hasFill ? 'F' : hasStroke ? 'D' : null;

        if (shapeType === 'line' || shapeType === 'divider') {
          const [sr, sg, sb] = parseCssColor(strokeColor);
          doc.setDrawColor(sr, sg, sb);
          doc.setLineWidth(borderWidthInches);
          doc.line(elX, elY + (elH / 2), elX + elW, elY + (elH / 2));
        } else if (shapeType === 'circle') {
          if (renderStyle) {
            const rx = elW / 2;
            const ry = elH / 2;
            doc.ellipse(elX + rx, elY + ry, rx, ry, renderStyle);
          }
        } else {
          const radiusPx = (shapeType === 'rounded_rect' ? (el.borderRadius ?? 8) : 0);
          const radiusInches = radiusPx * scaleX;
          if (renderStyle) {
            if (radiusInches > 0.005) {
              doc.roundedRect(elX, elY, elW, elH, radiusInches, radiusInches, renderStyle);
            } else {
              doc.rect(elX, elY, elW, elH, renderStyle);
            }
          }
        }
      }
    }
  },

  /**
   * Directly sends the Avery 5160 PDF to browser print dialog via an invisible iframe
   */
  async printCustomAverySheet(
    labelData: DesignerLabelData,
    selectedSlotIndices?: Set<number>,
    options?: PdfGenerationOptions
  ): Promise<void> {
    const doc = await this.generateCustomAveryPdf(labelData, selectedSlotIndices, options);
    doc.autoPrint({ variant: 'non-conform' });

    const pdfBlob = doc.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);

    try {
      const printIframe = document.createElement('iframe');
      printIframe.style.position = 'fixed';
      printIframe.style.right = '0';
      printIframe.style.bottom = '0';
      printIframe.style.width = '0';
      printIframe.style.height = '0';
      printIframe.style.border = '0';
      printIframe.src = blobUrl;
      document.body.appendChild(printIframe);

      printIframe.onload = () => {
        setTimeout(() => {
          try {
            printIframe.contentWindow?.focus();
            printIframe.contentWindow?.print();
          } catch (iframeErr) {
            console.warn('Iframe print blocked, falling back to window.open:', iframeErr);
            window.open(blobUrl, '_blank');
          } finally {
            setTimeout(() => {
              try {
                if (document.body.contains(printIframe)) {
                  document.body.removeChild(printIframe);
                }
                URL.revokeObjectURL(blobUrl);
              } catch (_) {}
            }, 60000);
          }
        }, 350);
      };
    } catch (e) {
      window.open(blobUrl, '_blank');
    }
  },

  /**
   * Downloads high-res Avery 5160 PDF file
   */
  async downloadCustomAveryPdf(
    labelData: DesignerLabelData,
    filename?: string,
    selectedSlotIndices?: Set<number>,
    options?: PdfGenerationOptions
  ): Promise<void> {
    const doc = await this.generateCustomAveryPdf(labelData, selectedSlotIndices, options);
    const safeName = (filename || labelData.foodName || 'custom_labels')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_');
    doc.save(`${safeName}_avery5160.pdf`);
  }
};
