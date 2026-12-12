import { jsPDF } from 'jspdf';
import { toPng, toJpeg } from 'html-to-image';
import QRCode from 'qrcode';
import { Truck, TruckMediaAsset } from '../types';
import { truckService } from './truckService';
import { SIGNAGE_FORMAT_SPECS } from './signageSvgEngine';
import { SignageTemplateFormat } from './qrCodeService';

export interface ExportSignageOptions {
  filename: string;
  title: string;
  truckName: string;
  qrDataUrl?: string;
  showCutLines?: boolean;
  pageFormat?: 'letter' | 'square' | 'card';
  layoutType?: 'single' | 'sheet';
  sheetCells?: any[];
  templateConfig?: {
    columns: number;
    rows: number;
    itemWidthInches: number;
    itemHeightInches: number;
    marginTopInches: number;
    marginLeftInches: number;
    gapXInches: number;
    gapYInches: number;
    isCircular?: boolean;
  };
}

export const qrExportService = {
  /**
   * Export razor-sharp zero-pixelation pure vector PDF sheet
   */

  /**
   * Rasterize any DOM element into an exact 300 DPI pre-scaled image data URL
   * Uses html-to-image which natively supports modern CSS (Tailwind v4 OKLCH colors, flex, grid, border radius).
   */
  async rasterizeElementToScaledImageDataUrl(element: HTMLElement, scale = 3): Promise<string> {
    try {
      return await toJpeg(element, {
        quality: 0.98,
        pixelRatio: scale,
        backgroundColor: '#ffffff',
        cacheBust: true,
        style: {
          margin: '0 auto',
          boxShadow: 'none',
          transform: 'none'
        }
      });
    } catch (err) {
      console.warn('toJpeg rasterization warning, attempting toPng fallback:', err);
      return await toPng(element, {
        quality: 0.98,
        pixelRatio: scale,
        backgroundColor: '#ffffff',
        cacheBust: true,
        style: {
          margin: '0 auto',
          boxShadow: 'none',
          transform: 'none'
        }
      });
    }
  },

  /**
   * Export as printable PDF using jsPDF with pixel-for-pixel 8.5" x 11" US Letter calibration.
   * Directly snapshots DOM element with html-to-image for 100% visual match.
   */
  async exportToPdf(element: HTMLElement | null, options: ExportSignageOptions): Promise<void> {
    const { filename, truckName, showCutLines } = options;

    const PAGE_WIDTH_INCHES = 8.5;
    const PAGE_HEIGHT_INCHES = 11.0;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [PAGE_WIDTH_INCHES, PAGE_HEIGHT_INCHES],
      compress: true
    });

    if (element) {
      try {
        let imgData: string;
        try {
          imgData = await toPng(element, {
            quality: 0.98,
            pixelRatio: 3,
            backgroundColor: '#ffffff',
            cacheBust: true,
            skipFonts: true,
            style: {
              boxShadow: 'none',
              transform: 'none',
              margin: '0'
            }
          });
        } catch (pngErr) {
          console.warn('toPng snapshot warning, attempting toJpeg:', pngErr);
          imgData = await toJpeg(element, {
            quality: 0.95,
            pixelRatio: 3,
            backgroundColor: '#ffffff',
            cacheBust: true,
            skipFonts: true
          });
        }

        // 100% Full-Bleed Edge-to-Edge Placement (0,0 to 8.5in x 11in)
        doc.addImage(imgData, 'PNG', 0, 0, PAGE_WIDTH_INCHES, PAGE_HEIGHT_INCHES, undefined, 'FAST');

        // Enforce strict Single-Page Output (purge any blank 2nd page)
        while (doc.getNumberOfPages() > 1) {
          doc.deletePage(2);
        }

        try {
          doc.save(`${filename}.pdf`);
        } catch (saveErr) {
          console.warn('doc.save failed, triggering blob URL fallback:', saveErr);
          const blob = doc.output('blob');
          const url = URL.createObjectURL(blob);
          this.downloadDataUri(url, `${filename}.pdf`);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        }
        return;
      } catch (err) {
        console.warn('html-to-image PDF generation failed, falling back to direct vector PDF render:', err);
      }
    }

    // Direct Vector PDF generation fallback
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_WIDTH_INCHES, PAGE_HEIGHT_INCHES, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(15, 23, 42);
    doc.text(truckName, 4.25, 1.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(14);
    doc.setTextColor(71, 85, 105);
    doc.text(options.title || 'SCAN TO ORDER', 4.25, 2.3, { align: 'center' });

    if (options.qrDataUrl) {
      doc.addImage(options.qrDataUrl, 'PNG', 2.125, 3.0, 4.25, 4.25);
    }

    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text('Point your smartphone camera to scan instantly', 4.25, 7.8, { align: 'center' });

    if (showCutLines) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineDashPattern([0.1, 0.1], 0);
      doc.rect(0.5, 0.5, 7.5, 10.0);
    }

    doc.save(`${filename}.pdf`);
  },

  /**
   * Export high-resolution JPG calibrated for 8.5" x 11" 300 DPI printing (2550 x 3300 px)
   */
  async exportToJpg(element: HTMLElement | null, fallbackDataUrl: string, filename: string): Promise<void> {
    if (element) {
      try {
        const jpgUrl = await toJpeg(element, {
          quality: 0.98,
          pixelRatio: 3,
          backgroundColor: '#ffffff',
          cacheBust: true,
          skipFonts: true,
          style: {
            boxShadow: 'none',
            transform: 'none',
            margin: '0'
          }
        });
        this.downloadDataUri(jpgUrl, `${filename}.jpg`);
        return;
      } catch (e) {
        console.warn('html-to-image JPG export failed, using canvas fallback:', e);
      }
    }

    // Fallback: 300 DPI standard canvas
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2550;
      canvas.height = 3300;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        const qrSize = 1600;
        const qrX = (canvas.width - qrSize) / 2;
        const qrY = (canvas.height - qrSize) / 2;
        ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

        this.downloadDataUri(canvas.toDataURL('image/jpeg', 0.95), `${filename}.jpg`);
      }
    };
    img.src = fallbackDataUrl;
  },

  /**
   * Export high-resolution master PNG
   */
  async exportToPng(element: HTMLElement | null, fallbackDataUrl: string, filename: string): Promise<void> {
    if (element) {
      try {
        const pngUrl = await toPng(element, {
          quality: 1.0,
          pixelRatio: 3,
          backgroundColor: '#ffffff',
          cacheBust: true,
          skipFonts: true,
          style: {
            boxShadow: 'none',
            transform: 'none',
            margin: '0'
          }
        });
        this.downloadDataUri(pngUrl, `${filename}.png`);
        return;
      } catch (e) {
        console.warn('html-to-image PNG export failed, using fallback:', e);
      }
    }

    this.downloadDataUri(fallbackDataUrl, `${filename}.png`);
  },

  /**
   * Export Scalable Vector Graphic (SVG)
   */
  async exportToSvg(url: string, filename: string, fgColor = '#0f172a', bgColor = '#ffffff'): Promise<void> {
    try {
      const svgString = await QRCode.toString(url, {
        type: 'svg',
        margin: 2,
        color: {
          dark: fgColor,
          light: bgColor
        }
      });

      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${filename}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch (e) {
      console.error('Failed to export vector SVG:', e);
      throw e;
    }
  },

  /**
   * Direct browser download helper
   */
  downloadDataUri(dataUri: string, filename: string) {
    const a = document.createElement('a');
    a.href = dataUri;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  },

  /**
   * Export a saved poster image/QR directly to a calibrated 8.5" x 11" US Letter PDF
   */
  exportPosterDataUrlToPdf(options: {
    filename: string;
    truckName: string;
    posterTitle: string;
    titleText?: string;
    subtitleText?: string;
    previewDataUrl?: string;
    qrDataUrl?: string;
    signTemplate?: SignageTemplateFormat;
  }): void {
    const PAGE_WIDTH_INCHES = 8.5;
    const PAGE_HEIGHT_INCHES = 11.0;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [PAGE_WIDTH_INCHES, PAGE_HEIGHT_INCHES],
      compress: true
    });

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_WIDTH_INCHES, PAGE_HEIGHT_INCHES, 'F');

    if (options.previewDataUrl && options.previewDataUrl.startsWith('data:image/')) {
      try {
        const format = options.previewDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
        const spec = options.signTemplate ? SIGNAGE_FORMAT_SPECS[options.signTemplate] : null;
        const wIn = spec ? spec.widthIn : 6.0;
        const hIn = spec ? spec.heightIn : 6.0;
        const xIn = Math.max(0, (PAGE_WIDTH_INCHES - wIn) / 2);
        const yIn = Math.max(0, (PAGE_HEIGHT_INCHES - hIn) / 2);

        doc.addImage(options.previewDataUrl, format, xIn, yIn, wIn, hIn, undefined, 'FAST');

        if (spec && spec.id !== 'flyer_poster') {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.01);
          doc.setLineDashPattern([0.08, 0.06], 0);
          doc.rect(xIn, yIn, wIn, hIn, 'S');
          doc.setLineDashPattern([], 0);
        }

        doc.save(`${options.filename}.pdf`);
        return;
      } catch (e) {
        console.warn('Preview image PDF embed fallback:', e);
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(15, 23, 42);
    doc.text(options.truckName, 4.25, 1.6, { align: 'center' });

    doc.setFontSize(18);
    doc.text(options.titleText || options.posterTitle || 'SCAN TO ORDER', 4.25, 2.3, { align: 'center' });

    if (options.qrDataUrl) {
      doc.addImage(options.qrDataUrl, 'PNG', 2.125, 3.0, 4.25, 4.25);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(71, 85, 105);
    doc.text(options.subtitleText || 'Point your smartphone camera to scan instantly', 4.25, 7.9, { align: 'center' });

    doc.save(`${options.filename}.pdf`);
  },

  /**
   * Print a poster or QR image using an in-DOM hidden iframe (no window.open popup)
   */
  printPosterDataUrl(
    imageDataUrl: string,
    title = 'Print QR Signage',
    signTemplate?: SignageTemplateFormat
  ): void {
    const existingFrame = document.getElementById('qr-print-iframe');
    if (existingFrame) {
      existingFrame.remove();
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'qr-print-iframe';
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
    if (!frameDoc) {
      window.print();
      return;
    }

    const spec = signTemplate ? SIGNAGE_FORMAT_SPECS[signTemplate] : null;
    const wIn = spec ? spec.widthIn : 6.0;
    const hIn = spec ? spec.heightIn : 6.0;
    const xIn = Math.max(0, (8.5 - wIn) / 2);
    const yIn = Math.max(0, (11.0 - hIn) / 2);
    const guideBorder = spec && spec.id !== 'flyer_poster' ? 'outline: 0.75pt dashed #94a3b8;' : '';

    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${title}</title>
          <style>
            @page { size: 8.5in 11in; margin: 0 !important; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            html, body {
              margin: 0;
              padding: 0;
              background: #ffffff;
            }
            .sheet {
              position: relative;
              width: 8.5in;
              height: 11in;
              overflow: hidden;
              background: #ffffff;
            }
            .cell {
              position: absolute;
              left: ${xIn.toFixed(4)}in;
              top: ${yIn.toFixed(4)}in;
              width: ${wIn}in;
              height: ${hIn}in;
              ${guideBorder}
            }
            .cell img {
              width: 100%;
              height: 100%;
              object-fit: contain;
              display: block;
            }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="cell">
              <img src="${imageDataUrl}" onload="setTimeout(function(){ window.focus(); window.print(); }, 200);" />
            </div>
          </div>
        </body>
      </html>
    `);
    frameDoc.close();
  },

  /**
   * Save directly into the Food Truck Owner Media Vault in Firestore
   */
  async saveToTruckMediaGallery(truck: Truck, dataUrl: string, title: string, caption?: string): Promise<void> {
    const assetId = `qr_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const newAsset: TruckMediaAsset = {
      id: assetId,
      url: dataUrl,
      title: title || 'Custom QR Printable Asset',
      category: 'menu_dish',
      caption: caption || 'Generated with QR Code Studio',
      uploadedAt: new Date().toISOString()
    };

    const existingVault = truck.mediaVault || [];
    const updatedVault = [newAsset, ...existingVault];

    await truckService.updateTruck(truck.id, {
      mediaVault: updatedVault
    });
  }
};
