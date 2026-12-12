import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { CateringRequest, CateringBid, CateringChangeOrder } from '../types';

async function buildBriefQrDataUrl(request: CateringRequest): Promise<string | null> {
  try {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://www.communityfoodtrucks.com';
    // Public-only QR policy: never link a QR code to a private/protected client vault URL
    const awardedTruckId = (request as any).awardedTruckId || (request as any).selectedTruckId;
    const targetUrl = awardedTruckId
      ? `${baseUrl}/trucks/${encodeURIComponent(awardedTruckId)}`
      : `${baseUrl}/catering`;
    return await QRCode.toDataURL(targetUrl, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.warn('Could not generate PDF QR code:', err);
    return null;
  }
}

export const pdfEventBriefGenerator = {
  /**
   * Generates a beautifully formatted, high-contrast, vector-based PDF for an Event Brief
   * and triggers the browser-based download.
   */
  async downloadEventBriefPDF(
    request: CateringRequest,
    bids: CateringBid[],
    changeOrders: CateringChangeOrder[]
  ): Promise<void> {
    const qrDataUrl = await buildBriefQrDataUrl(request);
    const doc = this._generatePDF(request, bids, changeOrders, qrDataUrl);
    const formatCleanLabel = (raw?: string) => {
      if (!raw) return 'Catering Event';
      const map: Record<string, string> = {
        private_catering: 'Private Catering Event',
        PRIVATE_CATERING: 'Private Catering Event',
        public_street_food: 'Public Street Food Service',
        PUBLIC_EVENT: 'Public Community Event',
      };
      if (map[raw]) return map[raw];
      return raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    };

    const displayTitle = formatCleanLabel(request.eventTitle || request.eventType);
    const fileTitle = `EventBrief-${displayTitle.replace(/\s+/g, '_')}-${request.clientName.replace(/\s+/g, '_')}.pdf`;
    
    try {
      doc.save(fileTitle);
    } catch (saveErr) {
      console.warn('Standard jsPDF save failed, using Blob url fallback download:', saveErr);
      this._triggerBlobDownload(doc, fileTitle);
    }
  },

  /**
   * Generates PDF and triggers the browser-based print dialog.
   */
  async printEventBriefPDF(
    request: CateringRequest,
    bids: CateringBid[],
    changeOrders: CateringChangeOrder[]
  ): Promise<void> {
    const qrDataUrl = await buildBriefQrDataUrl(request);
    const doc = this._generatePDF(request, bids, changeOrders, qrDataUrl);
    doc.autoPrint({ variant: 'non-conform' });
    
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    
    // Create a hidden iframe
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    
    // Allow time for the PDF to load in the iframe
    setTimeout(() => {
      try {
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('Failed to trigger print:', err);
      }
      // Cleanup
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
        URL.revokeObjectURL(url);
      }, 1000);
    }, 500);
  },

  /**
   * Internal generator logic
   */
  _generatePDF(
    request: CateringRequest,
    bids: CateringBid[],
    changeOrders: CateringChangeOrder[],
    qrDataUrl?: string | null
  ): jsPDF {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'letter' // 612 x 792 points
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    const contentWidth = pageWidth - (margin * 2);

    let currentY = margin;

    // -------------------------------------------------------------
    // 1. HEADER BANNER
    // -------------------------------------------------------------
    // Deep Indigo Primary Background
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, currentY, contentWidth, 75, 'F');

    // Golden Orange Left Accent Stripe
    doc.setFillColor(245, 158, 11);
    doc.rect(margin, currentY, 6, 75, 'F');

    // Title & Subtitle text inside banner
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text('BELLEVUE FOOD TRUCK NETWORK', margin + 20, currentY + 30);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184); // Slate-400
    doc.text('OFFICIAL CATERING EVENT BRIEF & LOGISTICS REGISTER', margin + 20, currentY + 48);

    // Unique Access Token / Reference ID indicator
    const strippedId = (request.id || '000000').replace(/^(?:catering[-_]?request[-_]?|cat[-_]?req[-_]?|rfp[-_]?|req[-_]?)/i, '').toUpperCase();
    doc.setFontSize(8);
    doc.setTextColor(251, 191, 36); // Amber-400
    doc.text(`REF ID: RFP-${strippedId}  •  SCAN QR FOR PUBLIC CATERING PAGE`, margin + 20, currentY + 62);

    // Document Generation Date & Optional QR Code
    const dateStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const rightTextOffset = qrDataUrl ? pageWidth - margin - 78 : pageWidth - margin - 20;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`Generated: ${dateStr}`, rightTextOffset, currentY + 32, { align: 'right' });

    if (qrDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(pageWidth - margin - 66, currentY + 9, 56, 56, 4, 4, 'F');
      doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 63, currentY + 12, 50, 50);
    }

    currentY += 95;

    // -------------------------------------------------------------
    // 2. CORE EVENT METADATA
    // -------------------------------------------------------------
    const cleanEventTitle = (() => {
      const raw = request.eventTitle || request.eventType || 'Private Catering Event';
      const map: Record<string, string> = {
        private_catering: 'Private Catering Event',
        PRIVATE_CATERING: 'Private Catering Event',
        public_street_food: 'Public Street Food Service',
        PUBLIC_EVENT: 'Public Community Event',
      };
      if (map[raw]) return map[raw];
      return raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    })();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanEventTitle.toUpperCase(), margin, currentY);

    // Status Badge Drawing
    let statusText = 'INQUIRY SUBMITTED';
    let badgeBg = [241, 245, 249]; // Slate-100
    let badgeText = [71, 85, 105]; // Slate-600

    if (request.status === 'BIDDING_OPEN') {
      statusText = 'OPEN FOR PROPOSALS';
      badgeBg = [209, 250, 229]; // Emerald-100
      badgeText = [6, 95, 70]; // Emerald-800
    } else if (request.status === 'AWARDED') {
      statusText = 'CONTRACT SECURED & BOOKED';
      badgeBg = [243, 232, 255]; // Purple-100
      badgeText = [107, 33, 168]; // Purple-800
    } else if (request.status === 'cancellation_pending') {
      statusText = 'CANCELLATION PENDING';
      badgeBg = [254, 242, 242]; // Rose-50
      badgeText = [153, 27, 27]; // Rose-800
    } else if (request.status === 'CANCELLED') {
      statusText = 'CANCELLED';
      badgeBg = [241, 245, 249];
      badgeText = [30, 41, 59];
    }

    const statusWidth = doc.getTextWidth(statusText) + 12;
    doc.setFillColor(badgeBg[0], badgeBg[1], badgeBg[2]);
    doc.roundedRect(pageWidth - margin - statusWidth, currentY - 14, statusWidth, 18, 4, 4, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(badgeText[0], badgeText[1], badgeText[2]);
    doc.text(statusText, pageWidth - margin - statusWidth + 6, currentY - 2);

    currentY += 18;

    // Organizer details line
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Organized by: `, margin, currentY);
    
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`${request.clientName} (${request.clientEmail})`, margin + 65, currentY);

    currentY += 25;

    // -------------------------------------------------------------
    // 3. LOGISTICS DETAILS TABLE (jspdf-autotable)
    // -------------------------------------------------------------
    const budgetFormatted = request.budgetType === 'PER_PERSON' 
      ? `$${request.budgetAmount} per guest (Target: $${(request.budgetAmount * request.headcount).toLocaleString()})`
      : `$${request.budgetAmount.toLocaleString()} flat budget rate`;

    const formattedStartTime = request.serviceStartTime.replace('T', ' at ');
    const formattedEndTime = request.serviceEndTime.split('T')[1] || request.serviceEndTime;

    autoTable(doc, {
      startY: currentY,
      margin: { left: margin, right: margin },
      theme: 'plain',
      styles: {
        fontSize: 9,
        cellPadding: 6,
        textColor: [51, 65, 85],
        lineColor: [226, 232, 240],
        lineWidth: 0.5
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 130, textColor: [15, 23, 42] },
        1: { cellWidth: contentWidth - 130 }
      },
      body: [
        ['Venue Address', request.eventAddress],
        ['Service Schedule', `${formattedStartTime} to ${formattedEndTime}`],
        ['Guest Headcount', `${request.headcount} Attendees`],
        ['Target Budget Set', budgetFormatted],
        [
          'Dietary Restrictions',
          request.dietaryPreferences && request.dietaryPreferences.length > 0 
            ? request.dietaryPreferences.join(', ') 
            : 'Standard Menu (No restrictive parameters defined)'
        ],
        ['Beverages Requested', request.drinksNeeded ? 'Yes, beverages are requested from food trucks.' : 'No beverages needed from trucks.']
      ]
    });

    currentY = (doc as any).lastAutoTable.finalY + 15;

    // -------------------------------------------------------------
    // 4. SPECIAL REQUESTS CALLOUT (if present)
    // -------------------------------------------------------------
    if (request.specialRequests && request.specialRequests.trim().length > 0) {
      doc.setFillColor(254, 251, 236); // Amber-50
      doc.setDrawColor(251, 191, 36); // Amber-400
      doc.setLineWidth(1);
      
      // Measure heights safely
      const specialText = `Special Instructions:\n${request.specialRequests}`;
      const splitText = doc.splitTextToSize(specialText, contentWidth - 24);
      const boxHeight = (splitText.length * 12) + 16;

      doc.roundedRect(margin, currentY, contentWidth, boxHeight, 5, 5, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(146, 64, 14); // Amber-800
      doc.text(splitText, margin + 12, currentY + 12);

      currentY += boxHeight + 15;
    }

    // -------------------------------------------------------------
    // 5. BOOKED VENDOR CONTRACT PANEL (if awarded)
    // -------------------------------------------------------------
    const isAwarded = request.status === 'AWARDED';
    const winningBid = isAwarded ? bids.find(b => b.id === request.awardedBidId || b.status === 'SELECTED') : null;

    if (isAwarded && winningBid) {
      doc.setFillColor(243, 232, 255); // Purple-50/100
      doc.setDrawColor(147, 51, 234); // Purple-600
      doc.setLineWidth(1.5);

      const heading = 'LOCKED IN FOOD TRUCK PARTNER';
      const vendorText = `${winningBid.truckName} (${winningBid.vendorCuisine || 'Bellevue Certified Truck'})`;
      const totalCostText = `Contract Subtotal: $${winningBid.totalBidAmount.toLocaleString()}${winningBid.perPersonRate ? ` ($${winningBid.perPersonRate} / attendee rate)` : ''}`;
      const guarantees = `Service Guarantee: Certified & Permitted Mobile Vendor. Guaranteed arrival 45 minutes prior to services.`;

      const detailsLines = [heading, vendorText, totalCostText, guarantees];
      const boxHeight = 70;

      doc.roundedRect(margin, currentY, contentWidth, boxHeight, 6, 6, 'FD');

      // Draw text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(107, 33, 168); // Purple-800
      doc.text(heading, margin + 16, currentY + 16);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(vendorText, margin + 16, currentY + 32);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(totalCostText, margin + 16, currentY + 46);
      doc.text(guarantees, margin + 16, currentY + 58);

      currentY += boxHeight + 15;
    }

    // Page Break safety guard
    if (currentY > pageHeight - 150) {
      doc.addPage();
      currentY = margin;
    }

    // -------------------------------------------------------------
    // 6. CONTRACT CHANGE ORDERS (if present)
    // -------------------------------------------------------------
    const approvedCOs = changeOrders.filter(co => co.requestId === request.id);
    if (isAwarded && approvedCOs.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('CONTRACT AMENDMENTS & CHANGE ORDERS', margin, currentY);
      currentY += 12;

      const tableBody = approvedCOs.map(co => {
        const deltaSign = co.deltaAmount >= 0 ? `+$${co.deltaAmount.toLocaleString()}` : `-$${Math.abs(co.deltaAmount).toLocaleString()}`;
        return [
          `CO #${co.changeOrderNumber}`,
          co.explanationNotes || co.reasonCode || 'Scope Adjustment',
          deltaSign,
          `$${co.adjustedContractTotal.toLocaleString()}`,
          co.status === 'CLIENT_APPROVED' ? 'Approved & Applied' : co.status === 'CLIENT_REJECTED' ? 'Declined' : 'Pending Review'
        ];
      });

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [['CO ID', 'Explanation & Description', 'Financial Delta', 'New Adjusted Total', 'Status']],
        body: tableBody,
        styles: { fontSize: 8, cellPadding: 5 },
        headStyles: { fillColor: [124, 58, 237], textColor: [255, 255, 255], fontStyle: 'bold' } // Purple-600
      });

      currentY = (doc as any).lastAutoTable.finalY + 15;
    }

    if (currentY > pageHeight - 120) {
      doc.addPage();
      currentY = margin;
    }

    // -------------------------------------------------------------
    // 7. RECEIVED PROPOSALS COMPARISON TABLE
    // -------------------------------------------------------------
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('PROPOSALS COMPARISON AUDIT', margin, currentY);
    currentY += 12;

    if (bids.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text('No active food truck proposals have been logged yet for this brief.', margin, currentY);
    } else {
      const bidsBody = bids.map(bid => {
        const isSelected = bid.status === 'SELECTED' || request.awardedBidId === bid.id;
        const statusText = isSelected ? 'SELECTED & AWARDED' : isAwarded ? 'DECLINED' : 'OPEN PROPOSAL';
        const speedText = bid.servingsPerHourRate ? `${bid.servingsPerHourRate}/hr` : 'N/A';
        return [
          bid.truckName,
          bid.vendorCuisine || 'Catering',
          `$${bid.totalBidAmount.toLocaleString()}${bid.perPersonRate ? ` ($${bid.perPersonRate}/guest)` : ''}`,
          speedText,
          bid.proposalNotes ? (bid.proposalNotes.length > 50 ? `${bid.proposalNotes.substring(0, 47)}...` : bid.proposalNotes) : 'View in online portal',
          statusText
        ];
      });

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [['Food Truck Vendor', 'Cuisine Style', 'Total Bid Amount', 'Throughput Speed', 'Proposal Remarks', 'Status']],
        body: bidsBody,
        styles: { fontSize: 7.5, cellPadding: 5 },
        headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold' }, // Slate-600
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 100 },
          1: { cellWidth: 75 },
          2: { cellWidth: 95 },
          3: { cellWidth: 70 },
          4: { cellWidth: 120 },
          5: { fontStyle: 'bold', cellWidth: 75 }
        }
      });

      currentY = (doc as any).lastAutoTable.finalY + 20;
    }

    // -------------------------------------------------------------
    // 8. LEGAL SIGNATURE & COMPLIANCE FOOTER
    // -------------------------------------------------------------
    if (currentY > pageHeight - 80) {
      doc.addPage();
      currentY = margin;
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 50, pageWidth - margin, pageHeight - 50);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('This Event Brief constitutes a verified request copy registered within the Bellevue Food Truck Network system. Agreements generated are fully subject to individual food truck contractor terms.', margin, pageHeight - 38);
    
    const pageCount = (doc as any).internal.getNumberOfPages();
    doc.text(`Page 1 of ${pageCount}`, pageWidth - margin, pageHeight - 38, { align: 'right' });

    return doc;
  },

  _triggerBlobDownload(doc: jsPDF, fileTitle: string): void {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileTitle;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 5000);
  }
};
