import React, { useState } from 'react';
import { Mail, MessageSquare, Send, X, CheckCircle2, RefreshCw, Sparkles, User } from 'lucide-react';
import { CrmContact } from '../../services/masterCrmService';
import { PRELOADED_EMAIL_TEMPLATES, EmailTemplateDefinition } from '../../data/emailTemplatesData';
import { sendOutboundEmail, sendOutboundSms, renderTemplatePlaceholders } from '../../services/messagingTriggerService';

interface SingleContactMessageModalProps {
  contact: CrmContact;
  initialChannel?: 'EMAIL' | 'SMS';
  onClose: () => void;
}

export const SingleContactMessageModal: React.FC<SingleContactMessageModalProps> = ({
  contact,
  initialChannel = 'EMAIL',
  onClose
}) => {
  const [channel, setChannel] = useState<'EMAIL' | 'SMS' | 'BOTH'>(initialChannel);
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateDefinition>(PRELOADED_EMAIL_TEMPLATES[0]);
  const [subject, setSubject] = useState(
    renderTemplatePlaceholders(PRELOADED_EMAIL_TEMPLATES[0].defaultSubject, { clientName: contact.name, truckName: contact.companyOrTruckName || 'Food Truck' })
  );
  const [htmlBody, setHtmlBody] = useState(
    renderTemplatePlaceholders(PRELOADED_EMAIL_TEMPLATES[0].htmlBody, { clientName: contact.name, magicLink: window.location.origin })
  );
  const [smsBody, setSmsBody] = useState(
    renderTemplatePlaceholders(PRELOADED_EMAIL_TEMPLATES[0].smsBody, { clientName: contact.name, magicLink: window.location.origin })
  );

  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTemplateSelect = (templateId: string) => {
    const tpl = PRELOADED_EMAIL_TEMPLATES.find((t) => t.id === templateId);
    if (tpl) {
      setSelectedTemplate(tpl);
      const replacements = {
        clientName: contact.name,
        truckName: contact.companyOrTruckName || 'Food Truck',
        magicLink: window.location.origin,
        userEmail: contact.email
      };
      setSubject(renderTemplatePlaceholders(tpl.defaultSubject, replacements));
      setHtmlBody(renderTemplatePlaceholders(tpl.htmlBody, replacements));
      setSmsBody(renderTemplatePlaceholders(tpl.smsBody, replacements));
    }
  };

  const handleSend = async () => {
    setIsSending(true);
    setErrorMessage(null);
    setSendSuccess(false);

    try {
      if (channel === 'EMAIL' || channel === 'BOTH') {
        if (!contact.email) throw new Error('Contact email address missing.');
        await sendOutboundEmail({
          toEmail: contact.email,
          subject,
          htmlBody,
          eventType: 'SINGLE_CONTACT_MANUAL_EMAIL',
          metadata: { contactId: contact.id, contactName: contact.name }
        });
      }

      if (channel === 'SMS' || channel === 'BOTH') {
        if (!contact.phone) throw new Error('Contact phone number missing.');
        await sendOutboundSms({
          toPhone: contact.phone,
          smsBody,
          eventType: 'SINGLE_CONTACT_MANUAL_SMS',
          metadata: { contactId: contact.id, contactName: contact.name }
        });
      }

      setSendSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to dispatch message.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 md:p-8 space-y-6 text-slate-100 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">Direct Message to {contact.name}</h3>
              <p className="text-xs text-slate-400">{contact.email} {contact.phone ? `• ${contact.phone}` : ''}</p>
            </div>
          </div>

          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Channel Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-2">Message Channel</label>
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={() => setChannel('EMAIL')}
              className={`flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer border ${
                channel === 'EMAIL' ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>Email Only</span>
            </button>

            <button
              onClick={() => setChannel('SMS')}
              className={`flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer border ${
                channel === 'SMS' ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>SMS Only</span>
            </button>

            <button
              onClick={() => setChannel('BOTH')}
              className={`flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer border ${
                channel === 'BOTH' ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>Email & SMS</span>
            </button>
          </div>
        </div>

        {/* Template Quick Preset */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center space-x-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Load Quick Preset Template</span>
          </label>
          <select
            value={selectedTemplate.id}
            onChange={(e) => handleTemplateSelect(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
          >
            {PRELOADED_EMAIL_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {/* Email Fields */}
        {(channel === 'EMAIL' || channel === 'BOTH') && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Email Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">HTML Message Content</label>
              <textarea
                rows={5}
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        )}

        {/* SMS Field */}
        {(channel === 'SMS' || channel === 'BOTH') && (
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">SMS Text Alert Body</label>
            <textarea
              rows={3}
              value={smsBody}
              onChange={(e) => setSmsBody(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-rose-950/80 border border-rose-500/50 text-rose-200 rounded-xl text-xs">
            {errorMessage}
          </div>
        )}

        {sendSuccess && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 rounded-xl text-xs flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Message sent successfully to {contact.name}!</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-3 pt-2">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={isSending}
            className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-2 disabled:opacity-50"
          >
            {isSending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isSending ? 'Sending Message...' : 'Send Message Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
