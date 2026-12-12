import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toPng, toJpeg } from 'html-to-image';
import { CateringInvoice, InvoiceCustomizerConfig } from '../types';
import { DEFAULT_CORPORATE_IDENTITY } from './platformSettingsService';
import { sanitizeHtml } from '../utils/sanitizeHtml';

// Helper to convert hex color to RGB tuple
function hexToRgb(hex: string): [number, number, number] {
  let cleanHex = (hex || '').replace('#', '').trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(c => c + c).join('');
  }
  const num = parseInt(cleanHex, 16);
  if (isNaN(num)) return [15, 23, 42]; // Fallback to slate-900
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Format currency
function formatCurrency(amount: number): string {
  return `$${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const pdfInvoiceGenerator = {
  /**
   * Captures an HTML DOM element (e.g. #printable-invoice-canvas) and converts it into
   * a high-resolution, pixel-perfect Letter-size PDF document mirroring the popup window exactly.
   * Uses html-to-image which natively supports modern CSS color functions like OKLCH in Tailwind v4.
   */
  async exportHtmlToPDF(
    element: HTMLElement,
    fileName: string,
    options?: { scale?: number; invoiceFallback?: CateringInvoice; configFallback?: InvoiceCustomizerConfig }
  ): Promise<void> {
    try {
      const pixelRatio = options?.scale || 2.5;

      let imgData: string;
      const imgWidth = element.offsetWidth || 794;
      const imgHeight = element.scrollHeight || element.offsetHeight || 1123;

      const filterNode = (node: Node) => {
        if (node instanceof HTMLElement && node.getAttribute('data-pdf-ignore') === 'true') {
          return false;
        }
        return true;
      };

      try {
        imgData = await toPng(element, {
          quality: 0.98,
          pixelRatio: pixelRatio,
          backgroundColor: '#FFFFFF',
          cacheBust: true,
          skipFonts: true,
          filter: filterNode,
          style: {
            boxShadow: 'none',
            borderRadius: '0px',
            margin: '0 auto',
          },
        });
      } catch (pngErr) {
        console.warn('toPng snapshot warning, falling back to toJpeg:', pngErr);
        imgData = await toJpeg(element, {
          quality: 0.95,
          pixelRatio: pixelRatio,
          backgroundColor: '#FFFFFF',
          cacheBust: true,
          skipFonts: true,
          filter: filterNode,
        });
      }

      // Letter Dimensions in points: 8.5 x 11 inches = 612 x 792 pt
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'letter', // 612 x 792 pt
      });

      const pdfWidth = pdf.internal.pageSize.getWidth(); // 612 pt
      const pdfHeight = pdf.internal.pageSize.getHeight(); // 792 pt
      const margin = 16; // 16pt margin (~0.22 in)

      const availWidth = pdfWidth - (margin * 2); // 580 pt
      const availHeight = pdfHeight - (margin * 2); // 760 pt

      // Calculate proportional auto-scale factor to fit strictly onto 1 Letter page
      const scaleX = availWidth / imgWidth;
      const scaleY = availHeight / imgHeight;
      const scaleFactor = Math.min(scaleX, scaleY);

      const renderWidth = imgWidth * scaleFactor;
      const renderHeight = imgHeight * scaleFactor;

      // Horizontally and vertically center on the single Letter page
      const offsetX = margin + (availWidth - renderWidth) / 2;
      const offsetY = margin + Math.max(0, (availHeight - renderHeight) / 2);

      // Add image to the single 8.5" x 11" Letter page
      pdf.addImage(imgData, 'PNG', offsetX, offsetY, renderWidth, renderHeight, undefined, 'FAST');

      // Trigger download
      try {
        pdf.save(fileName);
      } catch (saveErr) {
        console.warn('pdf.save failed, using Blob URL download fallback:', saveErr);
        const blob = pdf.output('blob');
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
    } catch (error) {
      console.error('Failed to export HTML to PDF via html-to-image:', error);
      if (options?.invoiceFallback && options?.configFallback) {
        console.info('Falling back to direct vector PDF generator...');
        const doc = this.generateDocument(options.invoiceFallback, options.configFallback);
        doc.save(fileName);
        return;
      }
      throw error;
    }
  },

  /**
   * Generates a fully-branded jsPDF instance using vector coordinates.
   */
  generateDocument(invoice: CateringInvoice, config: InvoiceCustomizerConfig): jsPDF {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'letter', // 612 x 792 pt
    });

    const safeConfig = config || {
      theme: { primaryColor: '#0F172A', accentColor: '#F59E0B', fontFamily: 'sans', headerStyle: 'modern_split' },
      branding: { showLogo: false, displayCollectiveBadge: true },
      layout: { showItemDescriptions: true, showCategoryTags: true, showServingSpeedGuarantee: true, showDepositMilestoneBox: true },
      paymentTerms: { depositPercentage: 25, depositDueDaysBefore: 7, acceptedPaymentMethods: ['Credit Card', 'ACH'], cancellationPolicy: 'Non-refundable deposit' }
    };

    const pageWidth = doc.internal.pageSize.getWidth(); // 612
    const pageHeight = doc.internal.pageSize.getHeight(); // 792
    const margin = 36; // 0.5 in margins
    const contentWidth = pageWidth - (margin * 2);

    const primaryRgb = hexToRgb(safeConfig.theme?.primaryColor || '#0F172A');
    const accentRgb = hexToRgb(safeConfig.theme?.accentColor || '#F59E0B');

    // Font selection
    let fontName = 'helvetica';
    if (safeConfig.theme?.fontFamily === 'serif') fontName = 'times';
    if (safeConfig.theme?.fontFamily === 'mono') fontName = 'courier';
    doc.setFont(fontName);

    let cursorY = margin;

    const isQuote = 
      (invoice.status as any) === 'QUOTE' || 
      invoice.status === 'draft' || 
      invoice.invoiceNumber?.startsWith('QUOTE') || 
      invoice.invoiceNumber?.startsWith('EST') || 
      invoice.invoiceNumber?.startsWith('QT-') ||
      invoice.id?.startsWith('quote-');

    // -------------------------------------------------------------
    // 0. OPTIONAL WATERMARK
    // -------------------------------------------------------------
    if (safeConfig.theme?.showWatermark) {
      try {
        doc.saveGraphicsState();
        doc.setFont(fontName, 'bold');
        doc.setFontSize(44);
        doc.setTextColor(230, 230, 235);
        const text = safeConfig.theme.watermarkText || (isQuote ? 'OFFICIAL ESTIMATE' : 'OFFICIAL INVOICE');
        doc.text(text, pageWidth / 2, pageHeight / 2, {
          align: 'center',
          angle: 45,
        });
        doc.restoreGraphicsState();
      } catch (e) {
        console.warn('Watermark render skipped:', e);
      }
    }

    // -------------------------------------------------------------
    // 1. TOP HEADER & BRAND BANNER
    // -------------------------------------------------------------
    // Top colored banner bar
    doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.rect(margin, cursorY, contentWidth, 70, 'F');

    // Accent highlight stripe on the left
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(margin, cursorY, 6, 70, 'F');

    // Title in banner
    doc.setFont(fontName, 'bold');
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.text((invoice.truckName || 'Food Truck Vendor').toUpperCase(), margin + 18, cursorY + 28);

    doc.setFont(fontName, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(215, 220, 230);
    doc.text(
      safeConfig.branding?.tagline || (isQuote ? 'Official Catering Proposal & Price Estimate' : 'Licensed & Permitted Mobile Food & Catering Agreement'),
      margin + 18,
      cursorY + 44
    );

    // Invoice / Quote status badge on top right of banner
    doc.setFont(fontName, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(isQuote ? 'CATERING QUOTE & ESTIMATE' : 'CATERING INVOICE', pageWidth - margin - 18, cursorY + 28, { align: 'right' });

    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(251, 191, 36); // Amber light
    doc.text(`${isQuote ? 'QUOTE NO.' : 'NO.'} ${invoice.invoiceNumber || (isQuote ? 'QUOTE-2026-0001' : 'INV-2026-0001')}`, pageWidth - margin - 18, cursorY + 44, { align: 'right' });

    cursorY += 80;

    // -------------------------------------------------------------
    // 2. BRANDING LOGO & CONTRACTOR DETAILS
    // -------------------------------------------------------------
    let logoDrawn = false;
    if (safeConfig.branding?.showLogo && safeConfig.branding?.logoUrl) {
      try {
        if (safeConfig.branding.logoUrl.startsWith('data:image')) {
          const logoWidth = (safeConfig.branding.logoHeight || 50) * 1.5;
          const logoHeight = safeConfig.branding.logoHeight || 50;
          let logoX = margin;

          if (safeConfig.branding.logoPosition === 'RIGHT') {
            logoX = pageWidth - margin - logoWidth;
          } else if (safeConfig.branding.logoPosition === 'CENTER') {
            logoX = (pageWidth - logoWidth) / 2;
          }

          if (safeConfig.branding.logoShape === 'badge') {
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(226, 232, 240);
            doc.roundedRect(logoX - 4, cursorY - 4, logoWidth + 8, logoHeight + 8, 4, 4, 'FD');
          }

          const isPng = safeConfig.branding.logoUrl.includes('image/png');
          const format = isPng ? 'PNG' : 'JPEG';
          doc.addImage(safeConfig.branding.logoUrl, format, logoX, cursorY, logoWidth, logoHeight);
          logoDrawn = true;
        }
      } catch (err) {
        console.warn('PDF logo rendering safely skipped:', err);
      }
    }

    // Contractor details block
    const infoX = (logoDrawn && safeConfig.branding?.logoPosition === 'LEFT') ? margin + 95 : margin;
    doc.setFont(fontName, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text('CATERING CONTRACTOR:', infoX, cursorY + 10);

    doc.setFont(fontName, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);

    const contactPhone = safeConfig.branding?.contactPhone || DEFAULT_CORPORATE_IDENTITY.phone;
    const contactEmail = safeConfig.branding?.contactEmail || DEFAULT_CORPORATE_IDENTITY.email;

    doc.text(`Vendor: ${invoice.truckName || 'Mobile Food Truck Vendor'}`, infoX, cursorY + 22);
    doc.text(`Phone: ${contactPhone} | Email: ${contactEmail}`, infoX, cursorY + 33);
    doc.text(`Permitting: Washington State Dept of Health & Municipal Fire Compliant`, infoX, cursorY + 44);

    cursorY += 56;

    // -------------------------------------------------------------
    // 3. EVENT SPECIFICATIONS & CLIENT CARD
    // -------------------------------------------------------------
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    const cardHeight = 72;
    doc.roundedRect(margin, cursorY, contentWidth, cardHeight, 8, 8, 'FD');

    // Left Column: Client Info
    doc.setFont(fontName, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text('BILLED TO CLIENT:', margin + 12, cursorY + 18);

    doc.setFont(fontName, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.clientName || 'Valued Host Client', margin + 12, cursorY + 32);

    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Email: ${invoice.clientEmail || 'N/A'} ${invoice.clientPhone ? `| Phone: ${invoice.clientPhone}` : ''}`, margin + 12, cursorY + 44);
    doc.text(`Venue: ${invoice.eventAddress || 'Washington State'}`, margin + 12, cursorY + 56);

    // Right Column: Event Snapshot
    const col2X = margin + (contentWidth / 2) + 10;
    doc.setFont(fontName, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text('EVENT SPECIFICATIONS:', col2X, cursorY + 18);

    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Event Date:`, col2X, cursorY + 29);
    doc.setFont(fontName, 'bold');
    doc.text(`${invoice.eventDate || 'TBD'}${invoice.eventTime ? ` (${invoice.eventTime})` : ''}`, col2X + 90, cursorY + 29);

    doc.setFont(fontName, 'normal');
    doc.text(`Headcount:`, col2X, cursorY + 40);
    doc.setFont(fontName, 'bold');
    doc.text(`${invoice.headcount || 0} Guests`, col2X + 90, cursorY + 40);

    doc.setFont(fontName, 'normal');
    doc.text(`Payment Status:`, col2X, cursorY + 51);
    doc.setFont(fontName, 'bold');
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(invoice.status || 'ISSUED', col2X + 90, cursorY + 51);

    doc.setFont(fontName, 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Deposit Due By:`, col2X, cursorY + 62);
    doc.setFont(fontName, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.depositDueDate || 'Upon Acceptance', col2X + 90, cursorY + 62);

    cursorY += cardHeight + 14;

    // -------------------------------------------------------------
    // 4. ITEMIZED LINE ITEMS TABLE
    // -------------------------------------------------------------
    const tableHeaders = ['Item Description', 'Category', 'Qty', 'Unit Rate', 'Subtotal'];
    const safeLineItems = invoice.lineItems && invoice.lineItems.length > 0 ? invoice.lineItems : [
      { title: 'Catering Menu Package Service', price: invoice.subtotalAmount || 0, category: 'entree' as const }
    ];

    const tableData = safeLineItems.map(item => {
      const categoryLabel = (item.category || 'Entree').toUpperCase();
      let descriptionText = item.title;
      if (safeConfig.layout?.showItemDescriptions && item.description && item.description !== item.title) {
        descriptionText += `\n${item.description}`;
      }
      const isFlatOrSingle = item.category === 'service' || item.unitLabel === 'flat fee' || item.quantity === 1;
      const qty = item.quantity !== undefined ? item.quantity : (isFlatOrSingle ? 1 : (invoice.headcount || 1));
      const unitRate = Number(item.unitPrice !== undefined ? item.unitPrice : item.price || 0);
      const sub = item.totalPrice !== undefined ? Number(item.totalPrice) : unitRate * qty;
      const isUpgradeRow = Boolean(item.isUpgrade) || item.category === 'upgrade';
      const unitRateDisplay = `${isUpgradeRow && unitRate > 0 ? '+' : ''}${formatCurrency(unitRate)}${item.unitLabel ? ` (${item.unitLabel})` : ''}`;

      return [
        descriptionText,
        categoryLabel,
        String(qty),
        unitRateDisplay,
        `${isUpgradeRow && sub > 0 ? '+' : ''}${formatCurrency(sub)}`,
      ];
    });

    let headFillColor: [number, number, number] = primaryRgb;
    let headTextColor: [number, number, number] = [255, 255, 255];

    const applyAutoTable = typeof autoTable === 'function' ? autoTable : (autoTable as any)?.default;
    if (typeof applyAutoTable === 'function') {
      applyAutoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [tableHeaders],
        body: tableData,
        theme: 'striped',
        headStyles: {
          fillColor: headFillColor,
          textColor: headTextColor,
          fontSize: 8.5,
          fontStyle: 'bold',
          font: fontName,
          cellPadding: 6,
        },
        bodyStyles: {
          fontSize: 8,
          font: fontName,
          textColor: [30, 41, 59],
          cellPadding: 5.5,
        },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { cellWidth: 70 },
          2: { cellWidth: 40, halign: 'center' },
          3: { cellWidth: 65, halign: 'right' },
          4: { cellWidth: 70, halign: 'right', fontStyle: 'bold' },
        },
      });
    }

    const lastTableY = (doc as any).lastAutoTable?.finalY;
    cursorY = (typeof lastTableY === 'number' && !isNaN(lastTableY)) ? lastTableY + 12 : cursorY + 120;

    // Page Break Guard
    if (cursorY + 180 > pageHeight - margin) {
      doc.addPage();
      cursorY = margin + 20;
    }

    // -------------------------------------------------------------
    // 5. FINANCIAL SUMMARY & MILESTONES BOX
    // -------------------------------------------------------------
    const summaryWidth = 240;
    const summaryX = pageWidth - margin - summaryWidth;

    // Summary box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(summaryX, cursorY, summaryWidth, 90, 6, 6, 'FD');

    doc.setFont(fontName, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);

    doc.text('Subtotal Contract Amount:', summaryX + 12, cursorY + 18);
    doc.setFont(fontName, 'bold');
    doc.text(formatCurrency(invoice.subtotalAmount), summaryX + summaryWidth - 12, cursorY + 18, { align: 'right' });

    doc.setFont(fontName, 'normal');
    const taxLabel = invoice.taxJurisdictionName 
      ? `Sales Tax (${invoice.taxRatePct}% - ${invoice.taxJurisdictionCode || 'WA'}):` 
      : `WA State & Local Tax (${invoice.taxRatePct || 10.1}%):`;
    doc.text(taxLabel, summaryX + 12, cursorY + 32);
    doc.setFont(fontName, 'bold');
    doc.text(formatCurrency(invoice.taxAmount), summaryX + summaryWidth - 12, cursorY + 32, { align: 'right' });

    doc.setDrawColor(203, 213, 225);
    doc.line(summaryX + 12, cursorY + 40, summaryX + summaryWidth - 12, cursorY + 40);

    doc.setFont(fontName, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text('TOTAL CONTRACT VALUE:', summaryX + 12, cursorY + 54);
    doc.text(formatCurrency(invoice.totalAmount), summaryX + summaryWidth - 12, cursorY + 54, { align: 'right' });

    // Deposit due line
    const isFullUpfront = Boolean(
      invoice.collect100PercentUpfront ||
      invoice.depositPercentage === 100 ||
      (invoice.totalAmount > 0 && Math.abs((invoice.depositDueAmount || 0) - invoice.totalAmount) < 0.01)
    );
    const effectivePct = isFullUpfront
      ? 100
      : (invoice.depositPercentage ?? safeConfig.paymentTerms?.depositPercentage ?? 25);

    doc.setFontSize(8.5);
    doc.setTextColor(217, 119, 6); // Amber
    doc.text(
      isFullUpfront
        ? 'Upfront Payment Due (100%):'
        : invoice.isCustomDepositAmount
        ? 'Required Deposit Due (Custom):'
        : `Deposit Due (${effectivePct}%):`,
      summaryX + 12,
      cursorY + 70
    );
    doc.text(formatCurrency(invoice.depositDueAmount), summaryX + summaryWidth - 12, cursorY + 70, { align: 'right' });

    // Balance due line
    doc.setTextColor(71, 85, 105);
    doc.text('Remaining Balance Due:', summaryX + 12, cursorY + 82);
    doc.text(formatCurrency(invoice.balanceDueAmount), summaryX + summaryWidth - 12, cursorY + 82, { align: 'right' });

    // Left Milestone Box (Deposit required note)
    const milestoneWidth = contentWidth - summaryWidth - 14;
    doc.setFillColor(254, 243, 199); // Amber-100
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(margin, cursorY, milestoneWidth, 90, 6, 6, 'FD');

    doc.setFont(fontName, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(146, 64, 14); // Amber-900
    doc.text(
      isFullUpfront
        ? '⚡ 100% UPFRONT PAYMENT REQUIRED'
        : isQuote
        ? '⚡ ESTIMATED DEPOSIT MILESTONE'
        : '⚡ REQUIRED DEPOSIT MILESTONE',
      margin + 10,
      cursorY + 18
    );

    doc.setFont(fontName, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(180, 83, 9);
    if (isFullUpfront) {
      doc.text(`100% upfront payment of ${formatCurrency(invoice.depositDueAmount)} is required`, margin + 10, cursorY + 32);
      doc.text(`by ${invoice.depositDueDate || 'Acceptance'} to guarantee food truck calendar reservation.`, margin + 10, cursorY + 43);
      doc.text(`Remaining balance is $0.00 once upfront payment is completed.`, margin + 10, cursorY + 58);
    } else {
      doc.text(
        invoice.isCustomDepositAmount
          ? `A deposit of ${formatCurrency(invoice.depositDueAmount)} is required`
          : `A ${effectivePct}% deposit of ${formatCurrency(invoice.depositDueAmount)} is required`,
        margin + 10,
        cursorY + 32
      );
      doc.text(`by ${invoice.depositDueDate || 'Acceptance'} to guarantee food truck calendar reservation.`, margin + 10, cursorY + 43);
      doc.text(`Remaining balance (${formatCurrency(invoice.balanceDueAmount)}) due on or before`, margin + 10, cursorY + 58);
      doc.text(`event date (${invoice.eventDate || 'Event Day'}).`, margin + 10, cursorY + 69);
    }

    cursorY += 105;

    // -------------------------------------------------------------
    // 6. PAYMENT INSTRUCTIONS & TERMS FOOTER
    // -------------------------------------------------------------
    doc.setFont(fontName, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.text('STANDARD DEPOSIT TERMS & CONDITIONS:', margin, cursorY);

    doc.setFont(fontName, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const policy =
      invoice.depositTermsAndConditions ||
      safeConfig.paymentTerms?.depositTermsAndConditions ||
      invoice.paymentTermsNotes ||
      safeConfig.paymentTerms?.cancellationPolicy ||
      'Standard catering terms apply. Deposits non-refundable within 72 hours of scheduled load-in.';
    doc.text(policy, margin, cursorY + 10, { maxWidth: contentWidth });

    // Footer bottom banner
    doc.setFont(fontName, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${invoice.truckName || 'Mobile Food Vendor'} • Official Catering Agreement & Record • ${new Date().toLocaleDateString('en-US')}`,
      pageWidth / 2,
      pageHeight - 16,
      { align: 'center' }
    );

    return doc;
  },

  /**
   * Generates a Data URI string (base64) of the PDF document.
   */
  generateDataUri(invoice: CateringInvoice, config: InvoiceCustomizerConfig): string {
    const doc = this.generateDocument(invoice, config);
    return doc.output('datauristring');
  },

  /**
   * Generates a Blob of the PDF document.
   */
  generateBlob(invoice: CateringInvoice, config: InvoiceCustomizerConfig): Blob {
    const doc = this.generateDocument(invoice, config);
    return doc.output('blob');
  },

  /**
   * Diagnostic test function for verifying PDF generation and export buffer
   */
  async downloadTestHtmlPDF(customHtml?: string): Promise<{ success: boolean; mode: string; message: string }> {
    const fileName = `Diagnostic-Test-${Date.now()}.pdf`;
    try {
      const tempDiv = document.createElement('div');
      tempDiv.id = 'temp-pdf-diagnostic';
      tempDiv.style.position = 'fixed';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      tempDiv.style.width = '700px';
      tempDiv.style.backgroundColor = '#ffffff';
      tempDiv.style.padding = '32px';
      tempDiv.innerHTML = sanitizeHtml(customHtml) || `
        <div style="font-family: Arial, sans-serif; color: #0F172A;">
          <h1 style="color: #EA580C; font-size: 20px; margin: 0 0 8px 0;">PDF Engine Diagnostic Test</h1>
          <p style="font-size: 12px; color: #475569; margin: 0 0 16px 0;">
            High-Resolution HTML DOM-to-Canvas Snapshot Engine Diagnostic.
          </p>
          <div style="border: 1px solid #CBD5E1; background-color: #F8FAFC; padding: 16px; border-radius: 8px;">
            <h3 style="margin: 0 0 8px 0; font-size: 14px; color: #0F172A;">Engine Status: OPERATIONAL</h3>
            <p style="font-size: 11px; color: #334155; margin: 0;">
              DOM Rendering & PDF Export pipeline verified with scale 2.5 letter typography.
            </p>
          </div>
        </div>
      `;
      document.body.appendChild(tempDiv);

      await this.exportHtmlToPDF(tempDiv, fileName);
      document.body.removeChild(tempDiv);

      return {
        success: true,
        mode: 'HTML_CANVAS_ENGINE',
        message: 'High-res PDF generated and downloaded successfully!'
      };
    } catch (err: any) {
      console.error('Test PDF generation error:', err);
      return {
        success: false,
        mode: 'FAILED',
        message: err?.message || 'Error generating test PDF.'
      };
    }
  },

  /**
   * Downloads high-resolution PDF of an invoice.
   * If a DOM element (or #printable-invoice-canvas) is available, captures it with pixel-perfection.
   */
  async downloadPDF(
    invoice: CateringInvoice,
    config: InvoiceCustomizerConfig,
    domElement?: HTMLElement | null
  ): Promise<void> {
    const isQuote = 
      (invoice.status as any) === 'QUOTE' || 
      invoice.status === 'draft' || 
      invoice.invoiceNumber?.startsWith('QUOTE') || 
      invoice.invoiceNumber?.startsWith('EST') || 
      invoice.invoiceNumber?.startsWith('QT-') ||
      invoice.id?.startsWith('quote-');

    const fileName = `${isQuote ? 'Quote' : 'Invoice'}-${invoice.invoiceNumber || '0000'}-${(invoice.truckName || 'Truck').replace(/\s+/g, '_')}.pdf`;

    // Attempt pixel-perfect HTML capture first if DOM element is provided or available
    const targetElement = domElement || document.getElementById('printable-invoice-canvas');
    if (targetElement) {
      try {
        await this.exportHtmlToPDF(targetElement, fileName, { invoiceFallback: invoice, configFallback: config });
        return;
      } catch (domErr) {
        console.warn('HTML-to-PDF capture fallback to direct vector generator:', domErr);
      }
    }

    // Direct vector generator fallback
    try {
      const doc = this.generateDocument(invoice, config);
      try {
        doc.save(fileName);
        return;
      } catch (saveErr) {
        console.warn('doc.save failed, using Blob URL download:', saveErr);
      }

      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 5000);
    } catch (err) {
      console.error('Failed to trigger PDF download:', err);
      window.print();
    }
  },

  /**
   * Triggers browser print dialog for the invoice.
   */
  printDocument(invoice: CateringInvoice, config: InvoiceCustomizerConfig, domElement?: HTMLElement | null): void {
    try {
      window.print();
    } catch {
      // Fallback
      this.downloadPDF(invoice, config, domElement);
    }
  }
};
