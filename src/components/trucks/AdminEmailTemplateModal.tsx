import React, { useState, useEffect } from 'react';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { 
  X, Save, Mail, Key, Sparkles, Eye, EyeOff, Check, Loader2, RefreshCw, AlertTriangle, Code, Play
} from 'lucide-react';
import { 
  labelEmailTemplateService, 
  LabelEmailTemplateConfig, 
  DEFAULT_LABEL_EMAIL_TEMPLATE 
} from '../../services/labelEmailTemplateService';

interface AdminEmailTemplateModalProps {
  userEmail?: string;
  onClose: () => void;
  onSaved?: () => void;
}

export const AdminEmailTemplateModal: React.FC<AdminEmailTemplateModalProps> = ({
  userEmail,
  onClose,
  onSaved
}) => {
  const [config, setConfig] = useState<LabelEmailTemplateConfig>(DEFAULT_LABEL_EMAIL_TEMPLATE);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');

  // Test email state
  const [testRecipient, setTestRecipient] = useState<string>(userEmail || 'gourminis@gmail.com');
  const [sendingTest, setSendingTest] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Global Feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    async function loadConfig() {
      setLoading(true);
      const data = await labelEmailTemplateService.getTemplateConfig();
      setConfig(data);
      setLoading(false);
    }
    loadConfig();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await labelEmailTemplateService.saveTemplateConfig(config, userEmail);
      setFeedback({ type: 'success', message: 'Brevo email template and settings saved successfully!' });
      if (onSaved) onSaved();
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Failed saving template config:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to save email template.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (window.confirm('Reset template to system default HTML design?')) {
      setConfig({
        ...config,
        subjectTemplate: DEFAULT_LABEL_EMAIL_TEMPLATE.subjectTemplate,
        htmlBodyTemplate: DEFAULT_LABEL_LABEL_BODY_DEFAULT()
      });
    }
  };

  const handleSendTest = async () => {
    if (!testRecipient || !testRecipient.includes('@')) {
      alert('Please enter a valid test recipient email address.');
      return;
    }

    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/labels/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: testRecipient,
          truckName: 'Gourminis Test Truck',
          labelName: 'Sample Kitchen Prep Label',
          sheetType: '5160',
          brevoApiKey: config.brevoApiKey,
          customSubject: config.subjectTemplate,
          customHtml: config.htmlBodyTemplate,
          fromName: config.fromName,
          fromEmail: config.fromEmail
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setTestResult({
          success: true,
          message: data.message || `Test label email sent via Brevo to ${testRecipient}!`
        });
      } else {
        setTestResult({
          success: false,
          message: data.error || data.details || 'Brevo dispatch failed. Please check your API Key and sender email.'
        });
      }
    } catch (err: any) {
      console.error('Error sending test email:', err);
      setTestResult({
        success: false,
        message: err.message || 'Network error attempting Brevo test dispatch.'
      });
    } finally {
      setSendingTest(false);
    }
  };

  const insertTag = (tag: string) => {
    setConfig((prev) => ({
      ...prev,
      htmlBodyTemplate: prev.htmlBodyTemplate + ` ${tag}`
    }));
  };

  // Helper template
  function DEFAULT_LABEL_LABEL_BODY_DEFAULT() {
    return DEFAULT_LABEL_EMAIL_TEMPLATE.htmlBodyTemplate;
  }

  // Render Preview string with sample values
  const renderedPreviewSubject = config.subjectTemplate
    .replace(/\{\{\s*truckName\s*\}\}/g, 'Gourminis Food Truck')
    .replace(/\{\{\s*labelName\s*\}\}/g, 'Sliced Veggies (Prep Label)')
    .replace(/\{\{\s*sheetType\s*\}\}/g, 'Avery 5160 (30-Up)')
    .replace(/\{\{\s*recipientEmail\s*\}\}/g, testRecipient);

  const renderedPreviewHtml = config.htmlBodyTemplate
    .replace(/\{\{\s*truckName\s*\}\}/g, 'Gourminis Food Truck')
    .replace(/\{\{\s*labelName\s*\}\}/g, 'Sliced Veggies (Prep Label)')
    .replace(/\{\{\s*sheetType\s*\}\}/g, 'Avery 5160 (30-Up / 3x10 Grid)')
    .replace(/\{\{\s*recipientEmail\s*\}\}/g, testRecipient);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full text-white shadow-2xl flex flex-col my-auto max-h-[90vh] overflow-hidden">
        
        {/* Modal Top Header */}
        <div className="bg-slate-950 border-b border-slate-800 px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-black uppercase">
                  Super Admin Config
                </span>
                <h3 className="font-black text-sm text-white">Brevo Label Email Template Studio</h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Customize Brevo credentials, subject line, and responsive HTML email template for label dispatches.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Feedback Banner */}
        {feedback && (
          <div
            className={`px-6 py-3 text-xs font-bold flex items-center space-x-2 shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-b border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-b border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Modal Body Content */}
        {loading ? (
          <div className="p-12 text-center text-slate-400 font-bold text-xs space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-500" />
            <p>Loading Brevo configuration & template...</p>
          </div>
        ) : (
          <div className="flex-1 p-6 overflow-y-auto space-y-6 scrollbar-thin">
            
            {/* 1. Brevo Account & API Key Section */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <label className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center space-x-2">
                  <Key className="w-4 h-4" />
                  <span>1. Brevo Account & API Gateway</span>
                </label>
                <span className="text-[10px] font-mono text-slate-500">
                  Brevo REST API v3 / SMTP
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Brevo API Key */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">
                    Brevo REST API Key (xkeysib-...):
                  </label>
                  <div className="relative">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={config.brevoApiKey || ''}
                      onChange={(e) => setConfig({ ...config, brevoApiKey: e.target.value })}
                      placeholder="e.g. xkeysib-1234567890abcdef..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-3 pr-10 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                    >
                      {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Obtain from your Brevo Dashboard under <strong>SMTP & API Keys</strong>.
                  </p>
                </div>

                {/* Sender Name */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">
                    Sender Name:
                  </label>
                  <input
                    type="text"
                    value={config.fromName}
                    onChange={(e) => setConfig({ ...config, fromName: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    placeholder="Gourminis Kitchen Label Studio"
                  />
                </div>

                {/* Sender Email */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">
                    Verified Brevo Sender Email:
                  </label>
                  <input
                    type="email"
                    value={config.fromEmail}
                    onChange={(e) => setConfig({ ...config, fromEmail: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    placeholder="catering@bellevuefoodtrucks.com"
                  />
                </div>
              </div>
            </div>

            {/* 2. Email Subject & Template Editor */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <label className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center space-x-2">
                  <Code className="w-4 h-4" />
                  <span>2. Label Email Template</span>
                </label>

                {/* Tab toggle: Editor vs Live Preview */}
                <div className="flex items-center space-x-1 bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('editor')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      activeTab === 'editor'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    HTML Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      activeTab === 'preview'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Live Preview
                  </button>
                </div>
              </div>

              {/* Subject Line Template */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 block">
                  Subject Line Template:
                </label>
                <input
                  type="text"
                  value={config.subjectTemplate}
                  onChange={(e) => setConfig({ ...config, subjectTemplate: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  placeholder="{{truckName}} - Printable Label Sheet: {{labelName}}"
                />
              </div>

              {/* Available Placeholder Tags */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 block mb-1">
                  Click to Insert Dynamic Placeholders:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['{{truckName}}', '{{labelName}}', '{{sheetType}}', '{{recipientEmail}}'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => insertTag(tag)}
                      className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg font-mono text-[10px] text-emerald-400 transition cursor-pointer"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* HTML Body Editor Tab vs Live Preview Tab */}
              {activeTab === 'editor' ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-300 block">
                      Email HTML Body Template:
                    </label>
                    <button
                      type="button"
                      onClick={handleResetDefault}
                      className="text-[10px] font-bold text-slate-400 hover:text-amber-300 flex items-center space-x-1 transition"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reset Default Template</span>
                    </button>
                  </div>
                  <textarea
                    rows={12}
                    value={config.htmlBodyTemplate}
                    onChange={(e) => setConfig({ ...config, htmlBodyTemplate: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-emerald-500 scrollbar-thin"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
                    <span className="text-[10px] text-slate-500 uppercase font-mono block">Subject Preview:</span>
                    <span className="font-bold text-xs text-emerald-300 block mt-0.5">{renderedPreviewSubject}</span>
                  </div>
                  <div className="p-4 bg-white text-slate-950 rounded-2xl border border-slate-300 max-h-96 overflow-y-auto">
                    <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderedPreviewHtml) }} />
                  </div>
                </div>
              )}
            </div>

            {/* 3. Send Test Email via Brevo Action Box */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              <label className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center space-x-2">
                <Play className="w-4 h-4" />
                <span>3. Live Brevo Dispatch Test</span>
              </label>

              {testResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center space-x-2 ${
                    testResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {testResult.success ? <Check className="w-4 h-4 shrink-0 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="Enter test recipient email..."
                  className="flex-1 w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={sendingTest}
                  className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700 transition flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 text-blue-400" />}
                  <span>Send Test Email via Brevo</span>
                </button>
              </div>
            </div>

          </div>
        )}

        {/* Modal Bottom Action Bar */}
        <div className="bg-slate-950 border-t border-slate-800 px-6 py-4 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-slate-950 font-black rounded-2xl text-xs shadow-lg transition flex items-center space-x-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Template & Brevo Config</span>
          </button>
        </div>

      </div>
    </div>
  );
};
