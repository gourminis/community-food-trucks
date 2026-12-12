import React, { useState } from 'react';
import { X, Share2, Copy, Check, Mail, MessageSquare, ExternalLink, Send, Zap, FileText, CheckCircle2 } from 'lucide-react';
import { ManualQuote } from '../../types';

interface QuoteSharingModalProps {
  quote: ManualQuote;
  isOpen: boolean;
  onClose: () => void;
  onOpenClientPortal: (quoteUuid: string) => void;
}

export function QuoteSharingModal({ quote, isOpen, onClose, onOpenClientPortal }: QuoteSharingModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  if (!isOpen) return null;

  const publicUrl = `${window.location.protocol}//${window.location.host}/#public-quote?uuid=${quote.publicUuid}`;

  const smsText = `Hi ${quote.clientName.split(' ')[0]}, here is your custom catering quote for ${quote.eventDate}: ${publicUrl}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleCopySms = () => {
    navigator.clipboard.writeText(smsText);
    setCopiedSms(true);
    setTimeout(() => setCopiedSms(false), 3000);
  };

  const handleSendEmail = () => {
    const subject = encodeURIComponent(`Catering Quote Proposal for ${quote.clientName}`);
    const body = encodeURIComponent(
      `Hi ${quote.clientName},\n\n` +
      `Thank you for reaching out regarding catering on ${quote.eventDate} in ${quote.eventLocation}.\n\n` +
      `We have compiled your custom catering quote proposal ($${quote.totalAmount.toFixed(2)} for ${quote.guestCount} guests).\n\n` +
      `You can review the full itemized proposal and accept online here:\n${publicUrl}\n\n` +
      `Valid until ${quote.validUntil}.\n\n` +
      `Best regards,\nFood Truck Catering Team`
    );
    window.open(`mailto:${quote.clientEmail}?subject=${subject}&body=${body}`, '_blank');
    setEmailSent(true);
    setTimeout(() => setEmailSent(false), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg my-8 overflow-hidden">
        {/* Header */}
        <div className="bg-emerald-600 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white text-emerald-700 rounded-xl font-bold">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg leading-tight">Quote Link Generated!</h3>
              <p className="text-xs text-emerald-100">Ready for Instant Multi-Channel Distribution</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-emerald-200 hover:text-white hover:bg-emerald-700 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Status Badge */}
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-emerald-900">
                Quote #{quote.publicUuid.substring(0, 10)} (${quote.totalAmount.toFixed(2)})
              </p>
              <p className="text-[11px] text-emerald-700">
                Logged for {quote.clientName} ({quote.guestCount} guests)
              </p>
            </div>
          </div>

          {/* Hero Action: View Quote Instantly */}
          <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-indigo-600 text-white rounded-lg">
                <ExternalLink className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-indigo-950">Review Client Experience</p>
                <p className="text-[10px] text-indigo-700">Open interactive client proposal page immediately</p>
              </div>
            </div>
            <button
              onClick={() => {
                onOpenClientPortal(quote.publicUuid);
                onClose();
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Quote</span>
            </button>
          </div>

          {/* Section 1: Public URL */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Direct Public Quote Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none"
              />
              <button
                onClick={handleCopyLink}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Section 2: Email Dispatch */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              2. Instant Email Dispatch
            </label>
            <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <p className="text-xs font-bold text-slate-900">{quote.clientEmail}</p>
                <p className="text-[10px] text-slate-500">Launches email app with pre-filled quote template</p>
              </div>
              <button
                onClick={handleSendEmail}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-all flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{emailSent ? 'Opening Mail...' : 'Send Email'}</span>
              </button>
            </div>
          </div>

          {/* Section 3: SMS / DM Quick Template */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              3. SMS & Direct Message Copy Template
            </label>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <p className="text-xs font-mono text-slate-700 bg-white p-2 rounded-lg border border-slate-200 leading-relaxed">
                "{smsText}"
              </p>
              <button
                onClick={handleCopySms}
                className="w-full py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-slate-600" />
                <span>{copiedSms ? 'Text Copied to Clipboard!' : 'Copy Text for Phone / Instagram DM'}</span>
              </button>
            </div>
          </div>

          {/* Direct Link Preview */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500">Want to test how the client views this proposal?</span>
            <button
              onClick={() => {
                onOpenClientPortal(quote.publicUuid);
                onClose();
              }}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
            >
              <span>Preview Client View</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          <button
            onClick={() => {
              onOpenClientPortal(quote.publicUuid);
              onClose();
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Quote</span>
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
