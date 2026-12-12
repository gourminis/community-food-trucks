import React, { useState } from 'react';
import { 
  X, 
  Printer, 
  MapPin, 
  Clock, 
  Users, 
  Phone, 
  User, 
  Truck, 
  Share2, 
  Check, 
  FileText, 
  Compass, 
  AlertCircle,
  ExternalLink
} from 'lucide-react';
import { CateringInvoice } from '../../types';

interface RunOfShowModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: CateringInvoice;
  requestDetails?: {
    eventType?: string;
    specialDietaryNotes?: string;
    setupNotes?: string;
    serviceStartTime?: string;
    serviceEndTime?: string;
  };
}

export function RunOfShowModal({
  isOpen,
  onClose,
  invoice,
  requestDetails,
}: RunOfShowModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  if (!isOpen || !invoice) return null;

  const eventDate = invoice.eventDate || 'Date TBD';
  const foodServiceTime = 
    invoice.foodServiceStartTime && invoice.foodServiceEndTime
      ? `${invoice.foodServiceStartTime} - ${invoice.foodServiceEndTime}`
      : invoice.eventTime || requestDetails?.serviceStartTime || 'Service Time TBD';
  const loadInTime = invoice.loadInTime || '1 Hour Prior to Service';
  const headcount = invoice.headcount || 0;
  const address = invoice.eventAddress || 'Bellevue, WA';
  const contactName = invoice.eventContactName || invoice.clientName || 'Event Host';
  const contactPhone = invoice.eventContactPhone || invoice.clientPhone || '';
  const parkingInfo = invoice.parkingInfo || 'Standard truck parking space designated on-site.';
  const specialNotes = 
    invoice.specialNotes || 
    requestDetails?.specialDietaryNotes || 
    requestDetails?.setupNotes || 
    'None specified by host.';

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  const appleMapsUrl = `https://maps.apple.com/?q=${encodeURIComponent(address)}`;

  const handlePrint = () => {
    window.print();
  };

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}/catering?mode=lookup&id=${encodeURIComponent(invoice.requestId)}&view=run-of-show`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyTextBrief = () => {
    const textBrief = `📋 RUN OF SHOW / DRIVER DISPATCH BRIEF
🚚 Truck: ${invoice.truckName}
📅 Date: ${eventDate}
⏰ Service Time: ${foodServiceTime} (Load-in: ${loadInTime})
👥 Guests: ${headcount}
📍 Location: ${address}
🗺️ Google Maps: ${googleMapsUrl}
🗺️ Apple Maps: ${appleMapsUrl}
🅿️ Parking: ${parkingInfo}
👤 Contact: ${contactName} (${contactPhone})
📝 Special Notes: ${specialNotes}

🍽️ MENU PACKAGES & SELECTIONS:
${invoice.lineItems.map(item => `• ${item.title}${item.quantity ? ` (Qty: ${item.quantity})` : ''}${item.description ? ` - ${item.description}` : ''}`).join('\n')}
(Confidential Operational Brief - No Financials)`;

    navigator.clipboard.writeText(textBrief);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2500);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-y-auto my-auto border border-neutral-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-6 py-4 bg-slate-900 text-white border-b border-slate-800 shadow-md print:hidden">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-white">
                  Driver & Host Run of Show
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full">
                  Operations Brief
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Logistics, timing, map links, and contact details (Zero pricing info)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyTextBrief}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl transition-all border border-slate-700 shadow-xs cursor-pointer"
              title="Copy formatted text summary for SMS or Slack"
            >
              {copiedBrief ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5 text-slate-400" />}
              <span className="hidden sm:inline">{copiedBrief ? 'Copied Brief!' : 'Copy Brief'}</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-black text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
              title="Print Run of Show document"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Run of Show Document Canvas */}
        <div id="printable-run-of-show" className="p-6 sm:p-8 space-y-6 bg-white text-slate-900">
          
          {/* Header & Truck Info */}
          <div className="border-b border-slate-200 pb-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-amber-600">
                  Confirmed Catering Dispatch
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-0.5 tracking-tight">
                  {invoice.truckName}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Event Reference: <span className="font-mono font-bold text-slate-700">{invoice.invoiceNumber || invoice.requestId}</span>
                  {invoice.squareInvoiceId && (
                    <span className="ml-2 font-mono text-emerald-700">· Square Confirmed</span>
                  )}
                </p>
              </div>

              <div className="sm:text-right shrink-0">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold text-xs">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>Service: {foodServiceTime}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Suggested Load-in: <strong className="text-slate-800">{loadInTime}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Date & Timing</span>
              </div>
              <div className="text-base font-black text-slate-900">
                {eventDate}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Service: {foodServiceTime}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Guest Count</span>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono">
                {headcount}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Expected Attendees
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
                <User className="w-4 h-4 text-emerald-600" />
                <span>On-Site Contact</span>
              </div>
              <div className="text-base font-black text-slate-900 truncate">
                {contactName}
              </div>
              {contactPhone ? (
                <a 
                  href={`tel:${contactPhone.replace(/[^0-9+]/g, '')}`} 
                  className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1 mt-0.5"
                >
                  <Phone className="w-3 h-3" />
                  <span>{contactPhone}</span>
                </a>
              ) : (
                <div className="text-xs text-slate-400">Phone not provided</div>
              )}
            </div>
          </div>

          {/* Location & Navigation Links */}
          <div className="p-5 bg-gradient-to-br from-indigo-50/60 to-slate-50 border border-indigo-200/80 rounded-2xl space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-indigo-950 font-black text-sm">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <span>Event Service Location</span>
                </div>
                <div className="text-base font-bold text-slate-900">
                  {address}
                </div>
              </div>

              {/* Direct Map Links */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-all shadow-2xs"
                >
                  <Compass className="w-3.5 h-3.5 text-blue-600" />
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </a>

                <a
                  href={appleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-all shadow-2xs"
                >
                  <Compass className="w-3.5 h-3.5 text-purple-600" />
                  <span>Apple Maps</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </a>
              </div>
            </div>

            {/* Parking Instructions */}
            <div className="pt-2 border-t border-indigo-100 text-xs">
              <strong className="text-indigo-950">Parking & Load-In Details:</strong>{' '}
              <span className="text-slate-700">{parkingInfo}</span>
            </div>
          </div>

          {/* Special Notes & Host Instructions */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider mb-1">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Special Instructions & Dietary Notes</span>
            </div>
            <p className="text-xs text-amber-950 leading-relaxed font-medium">
              {specialNotes}
            </p>
          </div>

          {/* Catering Packages & Add-ons (STRICTLY NO PRICING INFO) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-500" />
                <span>Service Packages & Line Items</span>
              </h4>
              <span className="text-[11px] text-slate-500 font-mono">
                {invoice.lineItems.length} items configured
              </span>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
              {invoice.lineItems.map((item, idx) => (
                <div key={idx} className="p-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>{item.title}</span>
                      {item.isUpgrade && (
                        <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 rounded">
                          Add-on
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {item.quantity && (
                    <div className="text-right shrink-0">
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-800 font-mono font-bold text-xs rounded-lg">
                        Qty: {item.quantity}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Footer Notice */}
          <div className="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
            <span>Official Run of Show Document · Bellevue Food Truck Collective · Operations Dispatch Copy</span>
          </div>
        </div>
      </div>
    </div>
  );
}
