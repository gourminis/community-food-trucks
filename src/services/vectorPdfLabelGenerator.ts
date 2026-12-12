import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { sheetLayoutService, SheetTemplateId, SheetCellCoordinate } from './sheetLayoutService';

export interface VectorLabelData {
  truckName: string;
  itemName: string;
  preparedBy: string;
  prepDateTime: string;
  useByDateTime: string;
  storageTemp: string;
  allergens?: {
    glutenFree?: boolean;
    dairyFree?: boolean;
    nutFree?: boolean;
    vegan?: boolean;
    halal?: boolean;
    [key: string]: boolean | undefined;
  };
  headcount?: number;
  promoBadgeText?: string;
  targetUrl?: string;
  logoUrl?: string;
  labelStyle?: 'food_prep' | 'catering_tray' | 'cup_seal' | 'promo_qr' | 'custom';
}

export interface VectorPdfOptions {
  filename?: string;
  templateId: SheetTemplateId;
  showCutLines?: boolean;
  accentColorHex?: string;
}

/**
 * Pure Native Vector PDF Generation Engine
 * Renders mathematical vector paths, text glyphs, vector shapes, and pure vector QR matrix modules directly with jsPDF.
 * Zero raster pixelation at any print scale or DPI.
 */
export const vectorPdfLabelGenerator = {
  /**
   * Generates a 100% scalable vector PDF for an 8.5" x 11" Avery Multi-Label sheet
   */
  generateVectorSheet(labelData: VectorLabelData, options: VectorPdfOptions): jsPDF {
    const tmplId = options.templateId || 'sheet_5160';
    const tmpl = sheetLayoutService.getTemplate(tmplId);
    const cells = sheetLayoutService.calculateGridCoordinates(tmplId);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [8.5, 11.0],
      compress: true
    });

    // Extract QR Module matrix for vector drawing if targetUrl exists
    let qrMatrix: boolean[][] | null = null;
    let qrModulesCount = 0;
    if (labelData.targetUrl) {
      try {
        const qrObj = QRCode.create(labelData.targetUrl, { errorCorrectionLevel: 'M' });
        qrModulesCount = qrObj.modules.size;
        qrMatrix = [];
        for (let r = 0; r < qrModulesCount; r++) {
          const row: boolean[] = [];
          for (let c = 0; c < qrModulesCount; c++) {
            row.push(Boolean(qrObj.modules.get(r, c)));
          }
          qrMatrix.push(row);
        }
      } catch (err) {
        console.warn('Vector QR matrix generation warning:', err);
      }
    }

    const primaryRgb: [number, number, number] = [15, 23, 42]; // Slate-900
    const expRedRgb: [number, number, number] = [220, 38, 38]; // Red-600
    const borderRgb: [number, number, number] = [226, 232, 240]; // Slate-200

    // Render each label cell on the page using native vector coordinates
    cells.forEach((cell) => {
      this.drawSingleVectorLabel(doc, cell, labelData, {
        showCutLines: Boolean(options.showCutLines),
        qrMatrix,
        qrModulesCount,
        primaryRgb,
        expRedRgb,
        borderRgb
      });
    });

    // Enforce strict single page output
    while (doc.getNumberOfPages() > 1) {
      doc.deletePage(2);
    }

    return doc;
  },

  /**
   * Draws a single label cell using vector shapes, text, and vector QR matrix
   */
  drawSingleVectorLabel(
    doc: jsPDF, 
    cell: SheetCellCoordinate, 
    data: VectorLabelData, 
    renderOpts: {
      showCutLines: boolean;
      qrMatrix: boolean[][] | null;
      qrModulesCount: number;
      primaryRgb: [number, number, number];
      expRedRgb: [number, number, number];
      borderRgb: [number, number, number];
    }
  ) {
    const { leftInches: x, topInches: y, widthInches: w, heightInches: h, isCircular } = cell;
    const style = data.labelStyle || 'food_prep';

    // Cell outer border or cut guide
    if (renderOpts.showCutLines) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineDashPattern([0.05, 0.05], 0);
      if (isCircular) {
        doc.circle(x + w / 2, y + h / 2, w / 2, 'S');
      } else {
        doc.rect(x, y, w, h, 'S');
      }
      doc.setLineDashPattern([], 0); // reset dash
    }

    // Single label inner margin padding
    const p = 0.05; // 0.05 inch padding
    const ix = x + p;
    const iy = y + p;
    const iw = w - (p * 2);
    const ih = h - (p * 2);

    // =========================================================================
    // STYLE 1: FOOD SAFETY & KITCHEN PREP LOG (WITH OVERSIZED EXP DATE BANNERS)
    // =========================================================================
    if (style === 'food_prep') {
      // Top Brand & Expiration Banner
      const bannerHeight = Math.min(0.25, ih * 0.28);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(ix, iy, iw, bannerHeight, 0.03, 0.03, 'FD');

      // Brand Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(9, Math.max(6, Math.floor(iw * 3.2))));
      doc.setTextColor(15, 23, 42);
      doc.text(data.truckName || 'FOOD TRUCK', ix + 0.04, iy + (bannerHeight * 0.65), { maxWidth: iw * 0.45 });

      // OVERSIZED HIGH-CONTRAST EXPIRATION TIMESTAMP
      doc.setFont('courier', 'bold');
      doc.setFontSize(Math.min(10, Math.max(7, Math.floor(iw * 3.5))));
      doc.setTextColor(220, 38, 38);
      const expText = `EXP: ${data.useByDateTime ? data.useByDateTime.replace('T', ' ') : 'TBD'}`;
      doc.text(expText, ix + iw - 0.04, iy + (bannerHeight * 0.65), { align: 'right' });

      // Food Item Name (Oversized, Bold Uppercase)
      let currentY = iy + bannerHeight + 0.08;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(12, Math.max(8, Math.floor(iw * 4.2))));
      doc.setTextColor(2, 6, 23);
      doc.text((data.itemName || 'FOOD ITEM').toUpperCase(), ix + 0.04, currentY, { maxWidth: iw - 0.08 });

      // Prep Date & Staff Initials Subtext
      currentY += 0.12;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(Math.min(7.5, Math.max(5.5, Math.floor(iw * 2.8))));
      doc.setTextColor(71, 85, 105);
      const prepStr = `Prep: ${data.prepDateTime ? data.prepDateTime.replace('T', ' ') : 'Now'} | Staff: ${data.preparedBy || 'Line 1'}`;
      doc.text(prepStr, ix + 0.04, currentY, { maxWidth: iw - 0.08 });

      // Storage Temp & Vector Allergen Badges (Footer Bar)
      const footerY = iy + ih - 0.08;
      doc.setDrawColor(226, 232, 240);
      doc.line(ix + 0.04, footerY - 0.06, ix + iw - 0.04, footerY - 0.06);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(7, Math.max(5, Math.floor(iw * 2.5))));
      doc.setTextColor(71, 85, 105);
      doc.text(data.storageTemp || 'Keep Refrigerated (< 41°F)', ix + 0.04, footerY);

      // Render Vector Allergen Badges
      let badgeX = ix + iw - 0.04;
      if (data.allergens?.glutenFree) {
        badgeX = this.drawVectorBadge(doc, badgeX, footerY - 0.08, 'GF', [4, 120, 87], [236, 253, 245]);
      }
      if (data.allergens?.dairyFree) {
        badgeX = this.drawVectorBadge(doc, badgeX, footerY - 0.08, 'DF', [2, 132, 199], [240, 249, 255]);
      }
      if (data.allergens?.nutFree) {
        badgeX = this.drawVectorBadge(doc, badgeX, footerY - 0.08, 'NF', [126, 34, 206], [250, 245, 255]);
      }
      return;
    }

    // =========================================================================
    // STYLE 2: CATERING TRAY & BULK CONTAINER TAG
    // =========================================================================
    if (style === 'catering_tray') {
      const qrSize = Math.min(0.65, ih * 0.8);
      const qrX = ix + 0.04;
      const qrY = iy + (ih - qrSize) / 2;

      // Draw Vector QR Code
      if (renderOpts.qrMatrix && renderOpts.qrModulesCount > 0) {
        this.drawVectorQrCode(doc, qrX, qrY, qrSize, renderOpts.qrMatrix, renderOpts.qrModulesCount);
      } else {
        doc.setFillColor(241, 245, 249);
        doc.rect(qrX, qrY, qrSize, qrSize, 'F');
      }

      const textX = qrX + qrSize + 0.08;
      const textW = iw - qrSize - 0.12;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(8, Math.floor(textW * 3.0)));
      doc.setTextColor(180, 83, 9); // Amber-700
      doc.text(`${(data.truckName || 'CATERING').toUpperCase()} CATERING PLATTER`, textX, iy + 0.15, { maxWidth: textW });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(11, Math.floor(textW * 3.8)));
      doc.setTextColor(15, 23, 42);
      doc.text(data.itemName || 'Catering Dish', textX, iy + 0.32, { maxWidth: textW });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(Math.min(7.5, Math.floor(textW * 2.8)));
      doc.setTextColor(71, 85, 105);
      doc.text(`Servings: ~${data.headcount || 25} Guests`, textX, iy + 0.46);

      doc.setFont('courier', 'bold');
      doc.setFontSize(Math.min(7, Math.floor(textW * 2.6)));
      doc.setTextColor(220, 38, 38);
      doc.text(`EXP: ${data.useByDateTime ? data.useByDateTime.replace('T', ' ') : 'Event Day'}`, textX, iy + 0.58);
      return;
    }

    // =========================================================================
    // STYLE 3: CUP SEAL & TAMPER-EVIDENT STRIP
    // =========================================================================
    if (style === 'cup_seal' || isCircular) {
      const centerX = x + (w / 2);
      const centerY = y + (h / 2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(9, Math.floor(w * 3.2)));
      doc.setTextColor(15, 23, 42);
      doc.text(data.truckName || 'SEALED DRINK', centerX, centerY - 0.1, { align: 'center' });

      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(167, 243, 208);
      doc.roundedRect(centerX - 0.45, centerY + 0.02, 0.9, 0.18, 0.09, 0.09, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(4, 120, 87);
      doc.text('✓ FRESHLY SEALED', centerX, centerY + 0.12, { align: 'center' });
      return;
    }

    // =========================================================================
    // DEFAULT PROMO QR & CUSTOM LABELS
    // =========================================================================
    const qrSize = Math.min(0.65, ih * 0.8);
    const qrX = ix + iw - qrSize - 0.04;
    const qrY = iy + (ih - qrSize) / 2;

    if (renderOpts.qrMatrix && renderOpts.qrModulesCount > 0) {
      this.drawVectorQrCode(doc, qrX, qrY, qrSize, renderOpts.qrMatrix, renderOpts.qrModulesCount);
    }

    const textW = iw - qrSize - 0.12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.min(10, Math.floor(textW * 3.8)));
    doc.setTextColor(15, 23, 42);
    doc.text((data.itemName || data.promoBadgeText || data.truckName).toUpperCase(), ix + 0.04, iy + 0.2, { maxWidth: textW });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.min(8, Math.floor(textW * 3.0)));
    doc.setTextColor(217, 119, 6);
    doc.text(data.promoBadgeText || 'ORDER AHEAD & SKIP LINE', ix + 0.04, iy + 0.35, { maxWidth: textW });

    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(220, 38, 38);
    doc.text(`EXP: ${data.useByDateTime ? data.useByDateTime.replace('T', ' ') : 'Daily'}`, ix + 0.04, iy + 0.5);
  },

  /**
   * Pure Mathematical Vector QR Code Renderer
   * Iterates through the QR module matrix and draws pure vector square rectangles onto jsPDF.
   */
  drawVectorQrCode(
    doc: jsPDF, 
    x: number, 
    y: number, 
    size: number, 
    matrix: boolean[][], 
    modulesCount: number
  ) {
    if (!matrix || modulesCount <= 0) return;

    // Draw white quiet background
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, size, size, 'F');

    const modSize = size / modulesCount;
    doc.setFillColor(15, 23, 42); // Slate-900 vector QR modules

    for (let r = 0; r < modulesCount; r++) {
      for (let c = 0; c < modulesCount; c++) {
        if (matrix[r][c]) {
          const modX = x + (c * modSize);
          const modY = y + (r * modSize);
          doc.rect(modX, modY, modSize + 0.001, modSize + 0.001, 'F');
        }
      }
    }
  },

  /**
   * Helper to draw pure vector pill badge for GF/DF/NF allergens
   */
  drawVectorBadge(
    doc: jsPDF, 
    rightX: number, 
    topY: number, 
    label: string, 
    textRgb: [number, number, number], 
    bgRgb: [number, number, number]
  ): number {
    const badgeW = 0.18;
    const badgeH = 0.12;
    const badgeX = rightX - badgeW;

    doc.setFillColor(bgRgb[0], bgRgb[1], bgRgb[2]);
    doc.setDrawColor(textRgb[0], textRgb[1], textRgb[2]);
    doc.roundedRect(badgeX, topY, badgeW, badgeH, 0.02, 0.02, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
    doc.text(label, badgeX + (badgeW / 2), topY + (badgeH * 0.72), { align: 'center' });

    return badgeX - 0.03; // return next rightX
  },

  /**
   * Trigger vector PDF download directly
   */
  exportVectorSheetPdf(labelData: VectorLabelData, options: VectorPdfOptions): void {
    const doc = this.generateVectorSheet(labelData, options);
    const fileName = options.filename || `Labels-${labelData.truckName.replace(/\s+/g, '_')}-${Date.now()}.pdf`;
    
    try {
      doc.save(fileName);
    } catch (saveErr) {
      console.warn('doc.save warning, using Blob download fallback:', saveErr);
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 5000);
    }
  }
};
