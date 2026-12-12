import React, { useState } from 'react';
import { Mail, MessageSquare, Send, X, CheckCircle2, RefreshCw, Sparkles, Users } from 'lucide-react';
import { CrmContact, dispatchBroadcastCampaign } from '../../services/masterCrmService';
import { PRELOADED_EMAIL_TEMPLATES, EmailTemplateDefinition } from '../../data/emailTemplatesData';

interface BulkCampaignModalProps {
  selectedContacts: CrmContact[];
  onClose: () => void;
  onSuccess: () => void;
}

export const BulkCampaignModal: React.FC<BulkCampaignModalProps> = ({
  selectedContacts,
  onClose,
  onSuccess
}) => {
  const [campaignTitle, setCampaignTitle] = useState(`Bulk Campaign - ${new Date().toLocaleDateString()}`);
  const [channel, setChannel] = useState<'EMAIL' | 'SMS' | 'BOTH'>('BOTH');
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateDefinition>(PRELOADED_EMAIL_TEMPLATES[0]);
  const [subject, setSubject] = useState(PRELOADED_EMAIL_TEMPLATES[0].defaultSubject);
  const [htmlBody, setHtmlBody] = useState(PRELOADED_EMAIL_TEMPLATES[0].htmlBody);
  const [smsBody, setSmsBody] = useState(PRELOADED_EMAIL_TEMPLATES[0].smsBody);

  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ targetCount: number; emailSentCount: number; smsSentCount: number } | null>(null);

  const handleTemplateSelect = (templateId: string) => {
    const tpl = PRELOADED_EMAIL_TEMPLATES.find((t) => t.id === templateId);
    if (tpl) {
      setSelectedTemplate(tpl);
      setSubject(tpl.defaultSubject);
      setHtmlBody(tpl.htmlBody);
      setSmsBody(tpl.smsBody);
    }
  };

  const handleBroadcast = async () => {
    setIsSending(true);
    setSendResult(null);

    try {
      const res = await dispatchBroadcastCampaign(
        {
          title: campaignTitle,
          targetRole: 'ALL',
          channel,
          subject,
          emailHtml: htmlBody,
          smsMessage: smsBody,
          templateIdUsed: selectedTemplate.id
        },
        selectedContacts
      );

      setSendResult(res);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: any) {
      alert(`Broadcast error: ${err?.message || err}`);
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
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">Bulk Multi-Channel Broadcast</h3>
              <p className="text-xs text-slate-400">Selected Recipients: <strong className="text-amber-400">{selectedContacts.length} Contacts</strong></p>
            </div>
          </div>

          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Campaign Name */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">Campaign Title (Internal Log)</label>
          <input
            type="text"
            value={campaignTitle}
            onChange={(e) => setCampaignTitle(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        {/* Delivery Channel */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-2">Delivery Channels</label>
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

        {/* Template Select */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center space-x-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Select Preset Template Pack</span>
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

        {/* Email Subject & Content */}
        {(channel === 'EMAIL' || channel === 'BOTH') && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Email Subject Line</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">HTML Content Body</label>
              <textarea
                rows={4}
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        )}

        {/* SMS Body */}
        {(channel === 'SMS' || channel === 'BOTH') && (
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">SMS Alert Body</label>
            <textarea
              rows={3}
              value={smsBody}
              onChange={(e) => setSmsBody(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        )}

        {sendResult && (
          <div className="p-4 bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 rounded-xl text-xs space-y-1">
            <div className="font-bold flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Broadcast Dispatched to {sendResult.targetCount} Selected Recipients!</span>
            </div>
            <div>Emails Sent: {sendResult.emailSentCount} | SMS Sent: {sendResult.smsSentCount}</div>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end space-x-3 pt-2">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleBroadcast}
            disabled={isSending}
            className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-2 disabled:opacity-50"
          >
            {isSending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isSending ? 'Broadcasting to Selection...' : `Broadcast to ${selectedContacts.length} Contacts`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
