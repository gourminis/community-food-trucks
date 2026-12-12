import React, { useState } from 'react';
import { 
  X, Printer, Download, Mail, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Check, Loader2, Home, Edit3, Settings
} from 'lucide-react';
import { KitchenLabel } from '../../services/kitchenLabelService';
import { FullAverySheet } from './VectorLabelCanvas';
import { labelPrintUtil } from '../../utils/labelPrintUtil';
import { AdminEmailTemplateModal } from './AdminEmailTemplateModal';

interface LivePreviewModalProps {
  labels: KitchenLabel[];
  activeLabelIndex: number;
  truckName?: string;
  truckLogo?: string;
  userEmail?: string;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onEditLabel: (label: KitchenLabel) => void;
}

export const LivePreviewModal: React.FC<LivePreviewModalProps> = ({
  labels,
  activeLabelIndex,
  truckName,
  truckLogo,
  userEmail,
  onClose,
  onSelectIndex,
  onEditLabel
}) => {
  const currentLabel = labels[activeLabelIndex] || labels[0];
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const sheetContainerRef = React.useRef<HTMLDivElement>(null);

  // Email state
  const [showEmailPrompt, setShowEmailPrompt] = useState<boolean>(false);
  const [recipientEmail, setRecipientEmail] = useState<string>(userEmail || '');
  const [sendingEmail, setSendingEmail] = useState<boolean>(false);
  const [emailStatus, setEmailSuccess] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Admin Modal State
  const [showAdminTemplateModal, setShowAdminTemplateModal] = useState<boolean>(false);
  const isSuperAdmin = userEmail?.toLowerCase() === 'gourminis@gmail.com';

  // Print & Download High-Res States
  const [printingSheet, setPrintingSheet] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  if (!currentLabel) return null;

  const handlePrev = () => {
    if (activeLabelIndex > 0) {
      onSelectIndex(activeLabelIndex - 1);
    } else {
      onSelectIndex(labels.length - 1);
    }
  };

  const handleNext = () => {
    if (activeLabelIndex < labels.length - 1) {
      onSelectIndex(activeLabelIndex + 1);
    } else {
      onSelectIndex(0);
    }
  };

  const handlePrint = async () => {
    setPrintingSheet(true);
    try {
      await labelPrintUtil.printAverySheet(currentLabel, truckName, truckLogo);
    } catch (err) {
      console.error('Failed to print sheet:', err);
    } finally {
      setPrintingSheet(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await labelPrintUtil.downloadAveryPdf(currentLabel, truckName);
    } catch (err) {
      console.error('Failed to download PDF:', err);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSendEmail = async () => {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      setEmailError('Please enter a valid email address.');
      setTimeout(() => setEmailError(null), 3500);
      return;
    }

    setSendingEmail(true);
    setEmailSuccess(null);
    setEmailError(null);
    try {
      await labelPrintUtil.emailAveryPdf(currentLabel, recipientEmail, truckName);
      setEmailSuccess(`Label PDF sent successfully to ${recipientEmail}!`);
      setTimeout(() => {
        setEmailSuccess(null);
        setShowEmailPrompt(false);
      }, 2500);
    } catch (err: any) {
      console.error('Failed to send email:', err);
      setEmailError(err.message || 'Failed to send label email.');
      setTimeout(() => setEmailError(null), 4000);
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col justify-between p-4 md:p-6 overflow-hidden">
      
      {/* Top Header & Navigation Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 text-white flex items-center justify-between shadow-xl shrink-0 gap-3">
        {/* Navigation Controls */}
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={labels.length <= 1}
            className="p-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-xl transition cursor-pointer flex items-center space-x-1 text-xs font-bold"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Previous Label</span>
          </button>

          <span className="text-xs font-mono font-bold text-slate-300 px-2">
            Label {activeLabelIndex + 1} of {labels.length}
          </span>

          <button
            type="button"
            onClick={handleNext}
            disabled={labels.length <= 1}
            className="p-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-xl transition cursor-pointer flex items-center space-x-1 text-xs font-bold"
          >
            <span className="hidden sm:inline">Next Label</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Center Title */}
        <div className="hidden md:flex items-center space-x-2">
          <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-black uppercase tracking-wider">
            Avery 5160 (30-Up)
          </span>
          <h2 className="font-black text-sm text-white truncate max-w-xs">{currentLabel.name}</h2>
        </div>

        {/* Zoom Controls, Edit & Close */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl px-2 py-1 text-xs font-bold">
            <span className="text-slate-400 mr-2 text-[11px] hidden sm:inline">Zoom:</span>
            {[50, 75, 100, 125, 150].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomPercent(z)}
                className={`px-2 py-0.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                  zoomPercent === z
                    ? 'bg-emerald-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {z}%
              </button>
            ))}
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminTemplateModal(true)}
              className="px-2.5 py-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 rounded-xl transition cursor-pointer flex items-center space-x-1 text-xs font-bold"
              title="Configure Brevo API Key & Email Template"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden lg:inline">Brevo Config</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEditLabel(currentLabel)}
            className="px-3 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl transition cursor-pointer flex items-center space-x-1.5 text-xs font-bold"
            title="Edit this label in Simple Label Editor"
          >
            <Edit3 className="w-4 h-4" />
            <span className="hidden sm:inline">Edit Label</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
            title="Gallery Home / Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>


      {/* Center Live Sheet Display Canvas */}
      <div className="flex-1 my-4 overflow-auto flex items-start justify-center p-4 scrollbar-thin">
        <div ref={sheetContainerRef} className="inline-block bg-white text-slate-950">
          <FullAverySheet
            label={currentLabel}
            truckName={truckName}
            truckLogo={truckLogo}
            zoomPercent={zoomPercent}
          />
        </div>
      </div>

      {/* Email Prompt Drawer */}
      {showEmailPrompt && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-2xl text-white max-w-md mx-auto mb-3 w-full space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-xs uppercase tracking-wider text-emerald-400">
              Email Label Sheet via Brevo
            </h4>
            <button
              type="button"
              onClick={() => setShowEmailPrompt(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {emailStatus ? (
            <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-bold flex items-center space-x-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{emailStatus}</span>
            </div>
          ) : (
            <>
              {emailError && (
                <div className="p-2 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-bold flex items-center space-x-2">
                  <X className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{emailError}</span>
                </div>
              )}
              <div className="flex items-center space-x-2">
                <input
                  type="email"
                  placeholder="Enter recipient email..."
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSendEmail}
                  disabled={sendingEmail}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  {sendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Send</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Bottom Action Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-white flex flex-wrap items-center justify-between gap-3 shadow-xl shrink-0">
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Gallery Home</span>
          </button>
        </div>

        <div className="flex items-center space-x-2">
          {/* Edit Label Button */}
          <button
            type="button"
            onClick={() => onEditLabel(currentLabel)}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs shadow-lg transition flex items-center space-x-2 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit Label</span>
          </button>

          {/* Print Button */}
          <button
            type="button"
            onClick={handlePrint}
            disabled={printingSheet}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-lg transition flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            title="Prints exact high-res 1:1 Avery 5160 sheet matching Emailed PDF"
          >
            {printingSheet ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
            <span>{printingSheet ? 'Preparing Print...' : 'Print Sheet'}</span>
          </button>

          {/* Export High Res PDF Button */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700 transition flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            title="Exports exact high-res 1:1 Avery 5160 PDF matching Emailed PDF"
          >
            {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-emerald-400" />}
            <span>{downloadingPdf ? 'Generating PDF...' : 'Export High Res PDF'}</span>
          </button>

          {/* Email Button */}
          <button
            type="button"
            onClick={() => setShowEmailPrompt(!showEmailPrompt)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700 transition flex items-center space-x-2 cursor-pointer"
          >
            <Mail className="w-4 h-4 text-blue-400" />
            <span>Email PDF</span>
          </button>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {showAdminTemplateModal && (
        <AdminEmailTemplateModal
          userEmail={userEmail}
          onClose={() => setShowAdminTemplateModal(false)}
        />
      )}

    </div>
  );
};
