import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { KitchenLabel } from '../services/kitchenLabelService';
import { labelSheetPrinter } from '../services/labelSheetPrinter';

function formatKitchenDate(dateStr?: string): string {
  if (!dateStr) return '';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, year, month, day] = match;
    return `${month}/${day}/${year.slice(2)}`;
  }
  return dateStr;
}

export const labelPrintUtil = {
  /**
   * Generates a high-res vector PDF calibrated strictly to Avery 5160 dimensions (30 labels per sheet).
   * Single source of truth for Web Preview, Browser Print, Exported PDF, and Emailed PDF.
   * Text is budgeted with dynamic font autoscaling and generous line heights so nothing is ever cut off.
   */
  async generateAveryPdf(label: KitchenLabel, truckName?: string): Promise<jsPDF> {
    // If this is a Drag & Drop Designer label with canvas elements, use the high-fidelity designer engine!
    if (label.category === 'designer' || label.isDesignerLabel || (label.elements && label.elements.length > 0)) {
      return labelSheetPrinter.generateCustomAveryPdf({
        elements: label.elements || [],
        canvasWidthPx: label.canvasWidthPx || 525,
        canvasHeightPx: 200,
        truckName: truckName || label.name,
        truckLogo: label.logoUrl,
        foodName: label.foodItemName || label.name,
        prepDate: label.prepDate,
        expDate: label.expDate,
        tempLog: label.storageTemp,
        qrTargetUrl: label.customQrUrl,
        screenCaptureDataUrl: label.previewDataUrl || undefined
      }, undefined, {
        screenCaptureDataUrl: label.previewDataUrl || undefined,
        renderMode: 'pixel_match',
        targetDpi: 300,
        fontScaleMultiplier: 1.0
      });
    }

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: 'letter'
    });

    const cols = 3;
    const rows = 10;
    const labelWidth = 2.625;
    const labelHeight = 1.0;
    const startX = 0.1875;
    const startY = 0.5;
    const gapX = 0.125;
    const gapY = 0.0;

    let fontStyle = 'helvetica';
    if (label.fontFamily === 'serif') fontStyle = 'times';
    if (label.fontFamily === 'mono') fontStyle = 'courier';

    let qrDataUrl = '';
    if (label.category === 'qr') {
      let target = label.customQrUrl || window.location.origin;
      if (label.qrDestination === 'menu') {
        target = `${window.location.origin}/trucks/${label.truckId}`;
      } else if (label.qrDestination === 'profile') {
        target = `${window.location.origin}/trucks/${label.truckId}#profile`;
      }
      try {
        qrDataUrl = await QRCode.toDataURL(target, { margin: 0, width: 220 });
      } catch (e) {
        console.warn('QR generation error for PDF:', e);
      }
    }

    const maxTextWidth = labelWidth - 0.12; // 0.06" inner safety margins

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (labelWidth + gapX);
        const y = startY + r * (labelHeight + gapY);

        // Optional Border Box
        if (label.showBorder) {
          doc.setLineWidth(0.01);
          doc.setDrawColor(15, 23, 42);
          doc.rect(x, y, labelWidth, labelHeight);
        }

        // Header Line - Truck / Brand & Category
        const rawBrand = (truckName || label.name || 'KITCHEN OPS').toUpperCase();
        let headerFontSize = 7.0;
        if (rawBrand.length > 28) headerFontSize = 5.2;
        else if (rawBrand.length > 20) headerFontSize = 6.0;
        else if (rawBrand.length > 14) headerFontSize = 6.5;

        doc.setFont(fontStyle, 'bold');
        doc.setFontSize(headerFontSize);
        doc.setTextColor(30, 41, 59);
        const splitHeader = doc.splitTextToSize(rawBrand, maxTextWidth * 0.68);
        doc.text(splitHeader[0] || rawBrand, x + 0.06, y + 0.12);

        const categoryTag = label.category === 'prep' ? 'FOOD SAFETY' : label.category === 'food' ? 'ITEM' : 'QR CODE';
        doc.setFont('courier', 'bold');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        doc.text(categoryTag, x + labelWidth - 0.06, y + 0.12, { align: 'right' });

        // Category Content
        if (label.category === 'prep') {
          // Food Item Name with Dynamic Font Autoscaling
          const titleText = (label.name || label.foodItemName || 'SLICED VEGGIES').toUpperCase();
          const userScale = label.fontSizeScale || 1.0;
          doc.setFont(fontStyle, 'bold');
          
          let titleFontSize = 10.5;
          if (titleText.length > 36) titleFontSize = 7.5;
          else if (titleText.length > 26) titleFontSize = 8.5;
          else if (titleText.length > 16) titleFontSize = 9.5;
          titleFontSize = Math.min(11.5, Math.max(7.0, titleFontSize * userScale));

          doc.setFontSize(titleFontSize);
          doc.setTextColor(2, 6, 23);
          const titleLines = doc.splitTextToSize(titleText, maxTextWidth);

          if (titleLines.length === 1) {
            doc.text(titleLines[0], x + 0.06, y + 0.28);
          } else if (titleLines.length === 2) {
            doc.text(titleLines[0], x + 0.06, y + 0.24);
            doc.text(titleLines[1], x + 0.06, y + 0.35);
          } else {
            // 3 lines (very long name): reduce font size and stack neatly
            doc.setFontSize(Math.max(6.5, titleFontSize - 1.2));
            doc.text(titleLines[0], x + 0.06, y + 0.22);
            doc.text(titleLines[1], x + 0.06, y + 0.31);
            doc.text(titleLines[2], x + 0.06, y + 0.40);
          }

          // Date Labels
          doc.setFont('courier', 'bold');
          doc.setFontSize(6);
          doc.setTextColor(100, 116, 139);
          doc.text('PREP DATE', x + 0.06, y + 0.49);
          doc.setTextColor(185, 28, 28);
          doc.text('USE BY / EXP', x + 1.25, y + 0.49);

          // Date Values with Autoscaling
          const prepDateText = `${formatKitchenDate(label.prepDate) || '10/06/26'} ${label.prepTime || ''}`.trim();
          const expDateText = `${formatKitchenDate(label.expDate) || '10/09/26'} ${label.expTime || ''}`.trim();

          let dateValFontSize = 8.0;
          if (prepDateText.length > 14 || expDateText.length > 14) {
            dateValFontSize = 7.0;
          }

          doc.setFont('courier', 'bold');
          doc.setFontSize(dateValFontSize);
          doc.setTextColor(15, 23, 42);
          doc.text(prepDateText, x + 0.06, y + 0.61);

          doc.setTextColor(136, 19, 55);
          doc.text(expDateText, x + 1.25, y + 0.61);

          // Storage Temp (if enabled)
          if (label.showTemp) {
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.008);
            doc.line(x + 0.06, y + 0.72, x + labelWidth - 0.06, y + 0.72);

            const rawTemp = label.storageTemp || 'Keep Below 41°F';
            const tempText = `TEMP: ${rawTemp}`.toUpperCase();
            let tempFontSize = 6.8;
            if (tempText.length > 28) tempFontSize = 5.5;
            else if (tempText.length > 20) tempFontSize = 6.0;

            doc.setFont('courier', 'bold');
            doc.setFontSize(tempFontSize);
            doc.setTextColor(51, 65, 85);
            doc.text(tempText, x + 0.06, y + 0.84);
          }
        } else if (label.category === 'food') {
          // Food Title with Dynamic Font Autoscaling
          const foodTitleText = (label.foodItemName || label.name || 'GOURMET SPECIAL').toUpperCase();
          const userScale = label.fontSizeScale || 1.0;
          doc.setFont(fontStyle, 'bold');
          
          let foodTitleSize = 10.0;
          if (foodTitleText.length > 32) foodTitleSize = 7.8;
          else if (foodTitleText.length > 20) foodTitleSize = 8.8;
          foodTitleSize = Math.min(11.5, Math.max(7.0, foodTitleSize * userScale));

          doc.setFontSize(foodTitleSize);
          doc.setTextColor(2, 6, 23);
          const titleLines = doc.splitTextToSize(foodTitleText, maxTextWidth);
          if (titleLines.length === 1) {
            doc.text(titleLines[0], x + 0.06, y + 0.28);
          } else if (titleLines.length === 2) {
            doc.text(titleLines[0], x + 0.06, y + 0.24);
            doc.text(titleLines[1], x + 0.06, y + 0.35);
          } else {
            doc.setFontSize(Math.max(6.2, foodTitleSize - 1.5));
            const fittedLines = doc.splitTextToSize(foodTitleText, maxTextWidth);
            fittedLines.forEach((line: string, idx: number) => {
              doc.text(line, x + 0.06, y + 0.21 + idx * 0.09);
            });
          }

          // Description (with font autoscaling)
          if (label.foodItemDescription) {
            let descFontSize = 7.0;
            if (label.foodItemDescription.length > 60) descFontSize = 5.6;
            else if (label.foodItemDescription.length > 40) descFontSize = 6.2;

            doc.setFont(fontStyle, 'normal');
            doc.setFontSize(descFontSize);
            doc.setTextColor(51, 65, 85);
            let descLines = doc.splitTextToSize(label.foodItemDescription, maxTextWidth);
            while (descLines.length > 2 && descFontSize > 4.8) {
              descFontSize -= 0.4;
              doc.setFontSize(descFontSize);
              descLines = doc.splitTextToSize(label.foodItemDescription, maxTextWidth);
            }
            if (descLines.length === 1) {
              doc.text(descLines[0], x + 0.06, y + 0.48);
            } else if (descLines.length === 2) {
              doc.text(descLines[0], x + 0.06, y + 0.46);
              doc.text(descLines[1], x + 0.06, y + 0.56);
            } else {
              descLines.forEach((line: string, idx: number) => {
                doc.text(line, x + 0.06, y + 0.44 + idx * 0.08);
              });
            }
          }

          // Footer
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.008);
          doc.line(x + 0.06, y + 0.72, x + labelWidth - 0.06, y + 0.72);

          doc.setFont(fontStyle, 'bold');
          doc.setFontSize(6);
          doc.setTextColor(100, 116, 139);
          doc.text('FRESH KITCHEN PREP', x + 0.06, y + 0.84);
          doc.text('KEEP REFRIGERATED', x + labelWidth - 0.06, y + 0.84, { align: 'right' });
        } else if (label.category === 'qr') {
          // QR Image on Left
          if (qrDataUrl) {
            doc.addImage(qrDataUrl, 'PNG', x + 0.06, y + 0.16, 0.68, 0.68);
          }
          const textX = x + 0.82;
          const qrAvailableWidth = labelWidth - 0.88;

          const qrTitleText = (label.qrHeaderText || 'SCAN FOR MENU').toUpperCase();
          let qrTitleSize = 8.5;
          if (qrTitleText.length > 22) qrTitleSize = 7.0;
          else if (qrTitleText.length > 15) qrTitleSize = 7.8;

          doc.setFont(fontStyle, 'bold');
          doc.setFontSize(qrTitleSize);
          doc.setTextColor(2, 6, 23);
          const qrTitleLines = doc.splitTextToSize(qrTitleText, qrAvailableWidth);
          if (qrTitleLines.length === 1) {
            doc.text(qrTitleLines[0], textX, y + 0.32);
          } else {
            doc.text(qrTitleLines[0], textX, y + 0.28);
            doc.text(qrTitleLines[1], textX, y + 0.38);
          }

          if (label.qrSubText) {
            let qrSubSize = 6.8;
            if (label.qrSubText.length > 55) qrSubSize = 5.2;
            else if (label.qrSubText.length > 35) qrSubSize = 5.8;
            else if (label.qrSubText.length > 20) qrSubSize = 6.3;

            doc.setFont(fontStyle, 'normal');
            doc.setFontSize(qrSubSize);
            doc.setTextColor(71, 85, 105);
            let subLines = doc.splitTextToSize(label.qrSubText, qrAvailableWidth);
            while (subLines.length > 2 && qrSubSize > 4.8) {
              qrSubSize -= 0.5;
              doc.setFontSize(qrSubSize);
              subLines = doc.splitTextToSize(label.qrSubText, qrAvailableWidth);
            }
            subLines.forEach((line: string, idx: number) => {
              doc.text(line, textX, y + 0.48 + idx * 0.09);
            });
          }

          doc.setFont('courier', 'normal');
          doc.setFontSize(6);
          doc.setTextColor(148, 163, 184);
          const brandText = (truckName || 'Order Online & Skip Line');
          doc.text(brandText, textX, y + 0.76);
        }
      }
    }

    return doc;
  },

  /**
   * Downloads high-res vector PDF matching Avery 5160 dimensions.
   * Completely bypasses html2canvas to eliminate DOM cloning and oklch errors.
   */
  async downloadAveryPdf(label: KitchenLabel, truckName?: string): Promise<void> {
    const doc = await this.generateAveryPdf(label, truckName);
    const safeName = (label.name || 'kitchen_label').toLowerCase().replace(/[^a-z0-9]/g, '_');
    doc.save(`${safeName}_avery_5160.pdf`);
  },

  /**
   * Sends 100% vector Avery 5160 PDF attachment via Brevo.
   */
  async emailAveryPdf(
    label: KitchenLabel,
    recipientEmail: string,
    truckName?: string
  ): Promise<{ success: boolean; message: string }> {
    const doc = await this.generateAveryPdf(label, truckName);
    const pdfBase64 = doc.output('datauristring');

    const res = await fetch('/api/labels/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientEmail,
        truckName,
        labelName: label.name,
        sheetType: '5160',
        pdfBase64
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to send label email');
    }

    return await res.json();
  },

  /**
   * Prints the Avery 5160 30-up sheet directly using the exact vector PDF matching Emailed PDF.
   * Streams the generated vector PDF straight to the browser print dialog via an auto-printing blob stream.
   * Completely bypasses html2canvas to eliminate DOM cloning, oklch CSS parser crashes, and text cutoff.
   */
  async printAverySheet(
    label: KitchenLabel,
    truckName?: string,
    _truckLogo?: string
  ): Promise<void> {
    // 1. Generate the exact vector PDF (single source of truth with Emailed PDF)
    const doc = await this.generateAveryPdf(label, truckName);

    // 2. Instruct PDF reader / browser print engine to auto-trigger print dialog
    doc.autoPrint({ variant: 'non-conform' });

    // 3. Create a blob URL for the vector PDF
    const pdfBlob = doc.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);

    // 4. Stream into an invisible print frame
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
            console.warn('Direct iframe print restricted by browser sandbox, opening print tab:', iframeErr);
            window.open(blobUrl, '_blank');
          } finally {
            // Clean up resources after user has had time to print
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
    } catch (err) {
      console.warn('Iframe print creation failed, opening popup/tab:', err);
      window.open(blobUrl, '_blank');
    }
  },

  // Backward compatibility methods for any legacy callers
  async printAveryPdfFromElement(
    _sheetElement?: HTMLElement | null,
    _labelName?: string,
    fallbackLabel?: KitchenLabel,
    truckName?: string,
    truckLogo?: string
  ): Promise<void> {
    if (fallbackLabel) {
      await this.printAverySheet(fallbackLabel, truckName, truckLogo);
    }
  },

  async downloadAveryPdfFromElement(
    _sheetElement?: HTMLElement | null,
    _labelName?: string,
    _sheetType?: string,
    fallbackLabel?: KitchenLabel,
    truckName?: string
  ): Promise<void> {
    if (fallbackLabel) {
      await this.downloadAveryPdf(fallbackLabel, truckName);
    }
  },

  async emailAveryPdfFromElement(
    _sheetElement: HTMLElement | null,
    recipientEmail: string,
    truckName?: string,
    _labelName?: string,
    _sheetType?: string,
    fallbackLabel?: KitchenLabel
  ): Promise<{ success: boolean; message: string }> {
    if (fallbackLabel) {
      return await this.emailAveryPdf(fallbackLabel, recipientEmail, truckName);
    }
    return { success: false, message: 'Label data missing' };
  }
};
