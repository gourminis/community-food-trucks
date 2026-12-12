import React, { useState, useEffect } from 'react';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import {
  Mail,
  MessageSquare,
  Server,
  Key,
  Send,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Save,
  Info,
  ExternalLink,
  Check,
  Code,
  Eye,
  FileText,
  ChevronDown,
  ChevronUp,
  Globe,
  Zap,
  Wrench,
  Terminal,
  Clock,
  Bell,
  BellOff
} from 'lucide-react';
import {
  getWebPushPublicConfig,
  saveWebPushPublicConfig,
  enableWebPushForCurrentUser,
  disableWebPushForCurrentUser,
  showLocalBrowserTestNotification,
  sendServerWebPush,
  listRegisteredPushDevices,
  WebPushSubscriptionRecord
} from '../../services/webPushService';
import {
  getGatewayConfig,
  MessagingGatewayConfig,
  sendTestEmail,
  verifyBrevoCredentials,
  verifySmtpConnection,
  fetchEmailDispatchLogs,
  TestEmailDispatchResult,
  EmailDispatchLogEntry
} from '../../services/messagingTriggerService';
import { saveGatewayConfigToDb } from '../../services/masterCrmService';

const DEFAULT_TEST_HTML_TEMPLATE = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; color: #0f172a; border-radius: 16px; border: 1px solid #e4e4e7; overflow: hidden;">
  <div style="background: #0f172a; padding: 24px 28px; text-align: center; border-bottom: 3px solid #f97316;">
    <span style="display: inline-block; background: #f97316; color: #ffffff; padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;">Verified Connectivity Test</span>
    <h1 style="color: #ffffff; margin: 10px 0 0 0; font-size: 20px; font-weight: 800;">CommunityFoodTrucks.com</h1>
  </div>
  <div style="padding: 24px 28px;">
    <p style="color: #334155; font-size: 14px; line-height: 1.65; margin-top: 0;">
      This test confirms your outbound email gateway is configured and delivering live emails to foodies, catering hosts, and local food truck owners.
    </p>
    <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px 16px; margin: 18px 0;">
      <p style="margin: 0; color: #166534; font-weight: 700; font-size: 13px;">Status: Outbound Email Pipeline Operational</p>
    </div>
  </div>
</div>`;

const CATERING_PROPOSAL_HTML_TEMPLATE = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; color: #0f172a; border-radius: 16px; border: 1px solid #e4e4e7; overflow: hidden;">
  <div style="background: #0f172a; padding: 24px 28px; text-align: center; border-bottom: 3px solid #f97316;">
    <span style="display: inline-block; background: #f97316; color: #ffffff; padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;">Catering Proposal</span>
    <h1 style="color: #ffffff; margin: 10px 0 0 0; font-size: 20px; font-weight: 800;">CommunityFoodTrucks.com</h1>
  </div>
  <div style="padding: 24px 28px;">
    <h2 style="margin: 0 0 8px 0; font-size: 18px;">Custom Local Food Truck Proposal</h2>
    <p style="font-size: 14px; color: #475569; line-height: 1.6;">
      Your local food truck caterer has submitted a transparent proposal for your upcoming event.
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 18px 0;">
      <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
        <tr><td style="padding: 5px 0; color: #64748b;">Event Date:</td><td style="font-weight: 700; text-align: right;">Dec 18, 2026</td></tr>
        <tr><td style="padding: 5px 0; color: #64748b;">Guest Count:</td><td style="font-weight: 700; text-align: right;">150 Guests</td></tr>
        <tr><td style="padding: 5px 0; color: #64748b;">Estimated Total:</td><td style="font-weight: 700; text-align: right; color: #059669;">$3,450.00</td></tr>
      </table>
    </div>
    <div style="text-align: center; margin-top: 20px;">
      <a href="https://communityfoodtrucks.com" style="display: inline-block; background: #f97316; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 26px; border-radius: 10px;">
        Review Proposal in Client Vault
      </a>
    </div>
  </div>
</div>`;

const VENDOR_WELCOME_HTML_TEMPLATE = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; color: #0f172a; border-radius: 16px; border: 1px solid #e4e4e7; overflow: hidden;">
  <div style="background: #0f172a; padding: 24px 28px; text-align: center; border-bottom: 3px solid #10b981;">
    <span style="display: inline-block; background: #10b981; color: #ffffff; padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;">Fleet Partner Approved</span>
    <h1 style="color: #ffffff; margin: 10px 0 0 0; font-size: 20px; font-weight: 800;">CommunityFoodTrucks.com</h1>
  </div>
  <div style="padding: 24px 28px;">
    <h2 style="margin: 0 0 8px 0; font-size: 18px;">Welcome to the Network!</h2>
    <p style="color: #475569; font-size: 14px; line-height: 1.6;">
      Your food truck profile is active. Publish your daily community shifts, manage catering menus, and bid directly on local event requests with zero brokerage markups.
    </p>
    <div style="text-align: center; margin-top: 20px;">
      <a href="https://communityfoodtrucks.com/portal" style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 700; text-decoration: none; padding: 12px 26px; border-radius: 10px;">
        Open Owner Portal
      </a>
    </div>
  </div>
</div>`;

const SMTP_HOST_PRESETS = [
  { label: 'cPanel / Web Hosting', host: 'mail.communityfoodtrucks.com', port: 465, secure: true },
  { label: 'Google Workspace', host: 'smtp.gmail.com', port: 587, secure: false },
  { label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, secure: true },
  { label: 'Namecheap PrivateEmail', host: 'mail.privateemail.com', port: 465, secure: true },
  { label: 'Microsoft 365', host: 'smtp.office365.com', port: 587, secure: false },
];

const EMAIL_PROVIDERS: {
  id: MessagingGatewayConfig['emailProvider'];
  label: string;
  tier: string;
  icon: React.ReactNode;
}[] = [
  { id: 'BREVO', label: 'Brevo', tier: '300/day Free', icon: <Mail className="w-4 h-4" /> },
  { id: 'CUSTOM_SMTP', label: 'Own Hosting SMTP', tier: 'Free w/ Host', icon: <Globe className="w-4 h-4" /> },
  { id: 'RESEND', label: 'Resend API', tier: '3,000/mo Free', icon: <Send className="w-4 h-4" /> },
  { id: 'SENDGRID', label: 'SendGrid', tier: 'API Relay', icon: <Zap className="w-4 h-4" /> },
  { id: 'SIMULATION', label: 'Simulation', tier: 'Log Only', icon: <Wrench className="w-4 h-4" /> },
];

export const GatewaySettingsConsole: React.FC = () => {
  const [config, setConfig] = useState<MessagingGatewayConfig>({
    emailProvider: 'SIMULATION',
    smtpHost: 'mail.communityfoodtrucks.com',
    smtpPort: 465,
    smtpSecure: true,
    smtpUser: 'catering@communityfoodtrucks.com',
    smtpPass: '',
    resendApiKey: '',
    sendgridApiKey: '',
    brevoApiKey: '',
    brevoSmtpLogin: '',
    fromName: 'CommunityFoodTrucks.com',
    fromEmail: 'gourminis@gmail.com',
    replyToEmail: 'support@communityfoodtrucks.com',
    smsProvider: 'SIMULATION',
    twilioAccountSid: '',
    twilioAuthToken: '',
    twilioFromPhone: ''
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isVerifyingBrevo, setIsVerifyingBrevo] = useState(false);
  const [isVerifyingSmtp, setIsVerifyingSmtp] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showBrevoHelp, setShowBrevoHelp] = useState(false);

  // Unified Test Email & SMTP Diagnostic state
  const [testEmail, setTestEmail] = useState('gourminis@gmail.com');
  const [testResult, setTestResult] = useState<TestEmailDispatchResult | null>(null);
  const [smtpDiagnostic, setSmtpDiagnostic] = useState<TestEmailDispatchResult | null>(null);

  // Live Outbound Log Viewer state
  const [dispatchLogs, setDispatchLogs] = useState<EmailDispatchLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Firebase Cloud Messaging (Web Push) state
  const [vapidKey, setVapidKey] = useState('');
  const [webPushEnabled, setWebPushEnabled] = useState(false);
  const [browserPushToken, setBrowserPushToken] = useState<string>(() => {
    try {
      return localStorage.getItem('cft_fcm_token') || '';
    } catch {
      return '';
    }
  });
  const [registeredDevices, setRegisteredDevices] = useState<WebPushSubscriptionRecord[]>([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<{ success: boolean; message: string; guidance?: string } | null>(null);

  // Test Content Customization State
  const [isTestContentExpanded, setIsTestContentExpanded] = useState(false);
  const [testContentTab, setTestContentTab] = useState<'code' | 'preview'>('code');
  const [testSubject, setTestSubject] = useState('CommunityFoodTrucks.com — Gateway Delivery Test');
  const [testHtml, setTestHtml] = useState(DEFAULT_TEST_HTML_TEMPLATE);

  // Brevo verification state
  const [brevoDiagnostic, setBrevoDiagnostic] = useState<{
    isValid: boolean;
    keyType?: string;
    message: string;
    accountEmail?: string;
    verifiedSenders?: string[];
    isSenderVerified?: boolean;
    guidance?: string;
  } | null>(null);

  useEffect(() => {
    loadSettings();
    refreshDispatchLogs();
    loadWebPushState();
  }, []);

  const loadWebPushState = async () => {
    const [pubCfg, devices] = await Promise.all([
      getWebPushPublicConfig(),
      listRegisteredPushDevices(),
    ]);
    setVapidKey(pubCfg.vapidKey || '');
    setWebPushEnabled(pubCfg.enabled);
    setRegisteredDevices(devices);
  };

  const refreshDispatchLogs = async () => {
    setLoadingLogs(true);
    try {
      const logs = await fetchEmailDispatchLogs();
      setDispatchLogs(logs);
      if (logs.length > 0 && !expandedLogId) {
        setExpandedLogId(logs[0].id);
      }
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const active = await getGatewayConfig();
      setConfig((prev) => ({
        ...prev,
        ...active,
        fromEmail: active.fromEmail || 'gourminis@gmail.com'
      }));
      if (active.fromEmail) {
        setTestEmail(active.fromEmail);
      }
    } catch (err) {
      console.error('Failed to load gateway config:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    setTestResult(null);
    try {
      await saveGatewayConfigToDb(config);
      await saveWebPushPublicConfig({
        enabled: config.smsProvider === 'FIREBASE_WEB_PUSH' || webPushEnabled,
        vapidKey,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      alert(`Failed to save settings: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadPreset = (presetKey: 'default' | 'catering' | 'vendor') => {
    if (presetKey === 'default') {
      setTestSubject('CommunityFoodTrucks.com — Gateway Delivery Test');
      setTestHtml(DEFAULT_TEST_HTML_TEMPLATE);
    } else if (presetKey === 'catering') {
      setTestSubject('Catering Proposal — CommunityFoodTrucks.com');
      setTestHtml(CATERING_PROPOSAL_HTML_TEMPLATE);
    } else if (presetKey === 'vendor') {
      setTestSubject('Welcome to CommunityFoodTrucks.com — Truck Profile Approved');
      setTestHtml(VENDOR_WELCOME_HTML_TEMPLATE);
    }
  };

  const handleSendTestEmail = async () => {
    const target = (testEmail || '').trim();
    if (!target || !target.includes('@')) {
      alert('Please enter a valid recipient email address for testing.');
      return;
    }
    setIsSendingTest(true);
    setTestResult(null);
    try {
      // Persist latest settings first so server uses current provider & keys
      await saveGatewayConfigToDb(config);
      const res = await sendTestEmail(target, config, testSubject, testHtml);
      setTestResult(res);
      if (res.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
      await refreshDispatchLogs();
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Network error executing email test.',
        provider: config.emailProvider
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleVerifySmtp = async () => {
    setIsVerifyingSmtp(true);
    setSmtpDiagnostic(null);
    try {
      const res = await verifySmtpConnection(config);
      setSmtpDiagnostic(res);
      await refreshDispatchLogs();
    } catch (err: any) {
      setSmtpDiagnostic({
        success: false,
        message: err.message || 'Failed to verify SMTP login.',
        provider: 'CUSTOM_SMTP',
      });
    } finally {
      setIsVerifyingSmtp(false);
    }
  };

  const handleVerifyBrevo = async () => {
    if (!config.brevoApiKey) {
      alert('Please enter a Brevo API Key or SMTP Key first.');
      return;
    }
    setIsVerifyingBrevo(true);
    setBrevoDiagnostic(null);
    try {
      const res = await verifyBrevoCredentials(
        config.brevoApiKey,
        config.fromEmail,
        config.brevoSmtpLogin
      );
      setBrevoDiagnostic(res);
    } catch (err: any) {
      setBrevoDiagnostic({
        isValid: false,
        message: err.message || 'Failed to verify Brevo credentials.'
      });
    } finally {
      setIsVerifyingBrevo(false);
    }
  };

  const trimmedBrevoKey = (config.brevoApiKey || '').trim();
  const isBrevoSmtpKey = trimmedBrevoKey.startsWith('xsmtpsib-');
  const isBrevoApiKey = trimmedBrevoKey.startsWith('xkeysib-');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500 dark:text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-indigo-600" />
        <span className="text-sm font-medium">Loading Messaging Gateway Settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Unified Light/Dark Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 shrink-0">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Email &amp; SMS Gateway
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                Active: {config.emailProvider}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect Brevo, your own hosting SMTP server, Resend, or SendGrid for transactional alerts, catering proposals, and receipts.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
        >
          {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Gateway settings saved — all outgoing emails will use this configuration immediately.</span>
        </div>
      )}

      {/* Main 12-Column Responsive Layout (7 / 5 split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7/12): Email Provider & Sender Identity */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-5 shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Email Delivery Provider</span>
              </h3>
            </div>

            {/* Clean Visual Provider Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {EMAIL_PROVIDERS.map((p) => {
                const isActive = config.emailProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setConfig({ ...config, emailProvider: p.id })}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      isActive
                        ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-500 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                        : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className={isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                      {p.icon}
                    </span>
                    <span className="text-xs font-bold leading-tight">{p.label}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{p.tier}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* BREVO PANEL */}
          {config.emailProvider === 'BREVO' && (
            <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Brevo API / SMTP Key</span>
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowBrevoHelp((prev) => !prev)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    {showBrevoHelp ? 'Hide key help' : 'API vs SMTP?'}
                  </button>
                  <a
                    href="https://app.brevo.com/settings/keys/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Brevo Keys</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {showBrevoHelp && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                  <div>
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">REST API Key (Recommended)</p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                      Starts with <code>xkeysib-...</code>. Connects over HTTPS with zero SMTP port setup.
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-amber-700 dark:text-amber-400">SMTP Relay Key</p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                      Starts with <code>xsmtpsib-...</code>. Requires your exact Brevo SMTP Login below.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="xkeysib-... (REST API) or xsmtpsib-... (SMTP)"
                  value={config.brevoApiKey || ''}
                  onChange={(e) => setConfig({ ...config, brevoApiKey: e.target.value })}
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyBrevo}
                  disabled={isVerifyingBrevo || !config.brevoApiKey}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isVerifyingBrevo ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>Verify Key</span>
                </button>
              </div>

              {isBrevoApiKey && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 rounded-lg px-3 py-2">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Valid Brevo REST API Key detected (<code>xkeysib-...</code>) — zero SMTP ports required.</span>
                </div>
              )}

              {(isBrevoSmtpKey || !isBrevoApiKey) && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Brevo SMTP Login {isBrevoSmtpKey ? '(Required for SMTP key)' : '(Only needed for xsmtpsib- keys)'}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. you@domain.com or 7xxxx@smtp-brevo.com"
                    value={config.brevoSmtpLogin || ''}
                    onChange={(e) => setConfig({ ...config, brevoSmtpLogin: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              {brevoDiagnostic && (
                <div
                  className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                    brevoDiagnostic.isValid
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {brevoDiagnostic.isValid ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="font-semibold">{brevoDiagnostic.message}</p>
                    {brevoDiagnostic.verifiedSenders && brevoDiagnostic.verifiedSenders.length > 0 && (
                      <p className="text-[11px] opacity-90">
                        Verified Senders: {brevoDiagnostic.verifiedSenders.join(', ')}
                      </p>
                    )}
                    {brevoDiagnostic.guidance && (
                      <p className="text-[11px] opacity-90">{brevoDiagnostic.guidance}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* OWN HOSTING SMTP PANEL */}
          {config.emailProvider === 'CUSTOM_SMTP' && (
            <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Own Hosting / Custom SMTP Server</span>
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Use Port 465 (SSL) or 587 (STARTTLS)
                </span>
              </div>

              {/* 1-Click Hosting Presets */}
              <div className="flex flex-wrap gap-1.5">
                {SMTP_HOST_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        smtpHost: preset.host,
                        smtpPort: preset.port,
                        smtpSecure: preset.secure,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    SMTP Host Server
                  </label>
                  <input
                    type="text"
                    placeholder="mail.communityfoodtrucks.com"
                    value={config.smtpHost || ''}
                    onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Port
                  </label>
                  <input
                    type="number"
                    value={config.smtpPort || 465}
                    onChange={(e) => setConfig({ ...config, smtpPort: parseInt(e.target.value, 10) || 587 })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(config.smtpSecure)}
                      onChange={(e) => setConfig({ ...config, smtpSecure: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>SSL (465)</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    SMTP Username / Email
                  </label>
                  <input
                    type="text"
                    placeholder="catering@communityfoodtrucks.com"
                    value={config.smtpUser || ''}
                    onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    SMTP Password / App Password
                  </label>
                  <input
                    type="password"
                    placeholder="••••••••••••••••"
                    value={config.smtpPass || ''}
                    onChange={(e) => setConfig({ ...config, smtpPass: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Ensure SPF, DKIM, and DMARC DNS records are set on your domain.</span>
                </p>
                <button
                  type="button"
                  onClick={handleVerifySmtp}
                  disabled={isVerifyingSmtp || !config.smtpHost}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isVerifyingSmtp ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>{isVerifyingSmtp ? 'Testing Login...' : 'Verify SMTP Login'}</span>
                </button>
              </div>

              {/* From-Domain Mismatch Helper */}
              {config.smtpUser &&
                config.fromEmail &&
                config.smtpUser.includes('@') &&
                config.fromEmail.includes('@') &&
                config.smtpUser.split('@')[1]?.toLowerCase() !== config.fromEmail.split('@')[1]?.toLowerCase() && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>From Email mismatch:</strong> Sending as <code>{config.fromEmail}</code> through{' '}
                        <code>{config.smtpUser}</code> often causes silent drops or Spam filtering.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfig({ ...config, fromEmail: config.smtpUser || config.fromEmail })}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Match From Email
                    </button>
                  </div>
                )}

              {smtpDiagnostic && (
                <div
                  className={`p-3 rounded-xl text-xs border space-y-1.5 ${
                    smtpDiagnostic.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {smtpDiagnostic.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 flex-1">
                      <p className="font-bold">{smtpDiagnostic.message}</p>
                      {smtpDiagnostic.responseCode && (
                        <p className="text-[11px] font-mono">
                          SMTP Code: {smtpDiagnostic.responseCode} {smtpDiagnostic.errorCode ? `(${smtpDiagnostic.errorCode})` : ''}
                          {smtpDiagnostic.command ? ` · Command: ${smtpDiagnostic.command}` : ''}
                        </p>
                      )}
                      {smtpDiagnostic.guidance && <p className="text-[11px] opacity-90">{smtpDiagnostic.guidance}</p>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* RESEND PANEL */}
          {config.emailProvider === 'RESEND' && (
            <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200">Resend API Key</label>
                <a
                  href="https://resend.com/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>Resend Dashboard</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <input
                type="password"
                placeholder="re_123456789..."
                value={config.resendApiKey || ''}
                onChange={(e) => setConfig({ ...config, resendApiKey: e.target.value })}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {/* SENDGRID PANEL */}
          {config.emailProvider === 'SENDGRID' && (
            <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">SendGrid API Key</label>
              <input
                type="password"
                placeholder="SG.xxxxxxxx..."
                value={config.sendgridApiKey || ''}
                onChange={(e) => setConfig({ ...config, sendgridApiKey: e.target.value })}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {/* Default Sender Identity */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Default Sender Identity
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  From Name
                </label>
                <input
                  type="text"
                  value={config.fromName}
                  onChange={(e) => setConfig({ ...config, fromName: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  From Email {config.emailProvider === 'BREVO' && <span className="text-amber-600 dark:text-amber-400 font-normal">(Verified in Brevo)</span>}
                </label>
                <input
                  type="email"
                  value={config.fromEmail}
                  onChange={(e) => setConfig({ ...config, fromEmail: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Reply-To Email
                </label>
                <input
                  type="email"
                  value={config.replyToEmail || ''}
                  onChange={(e) => setConfig({ ...config, replyToEmail: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5/12): Unified Live Test Email + SMS Gateway */}
        <div className="lg:col-span-5 space-y-5">
          {/* UNIFIED LIVE TEST EMAIL CARD */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Send Test Email</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Saves &amp; verifies live delivery via {config.emailProvider}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Recipient Email Address
                </label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Collapsible Test Content Customizer */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsTestContentExpanded(!isTestContentExpanded)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-between cursor-pointer transition"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Customize Test Content &amp; Presets</span>
                  </span>
                  {isTestContentExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {isTestContentExpanded && (
                  <div className="p-3.5 space-y-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadPreset('default')}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Connectivity Test
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadPreset('catering')}
                        className="px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Catering Proposal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadPreset('vendor')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Vendor Welcome
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Subject</label>
                      <input
                        type="text"
                        value={testSubject}
                        onChange={(e) => setTestSubject(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Body</label>
                        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px]">
                          <button
                            type="button"
                            onClick={() => setTestContentTab('code')}
                            className={`px-2 py-0.5 rounded font-semibold cursor-pointer flex items-center gap-1 ${
                              testContentTab === 'code'
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                                : 'text-slate-500'
                            }`}
                          >
                            <Code className="w-3 h-3" />
                            <span>HTML</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setTestContentTab('preview')}
                            className={`px-2 py-0.5 rounded font-semibold cursor-pointer flex items-center gap-1 ${
                              testContentTab === 'preview'
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                                : 'text-slate-500'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        </div>
                      </div>

                      {testContentTab === 'code' ? (
                        <textarea
                          rows={6}
                          value={testHtml}
                          onChange={(e) => setTestHtml(e.target.value)}
                          className="w-full bg-slate-900 text-emerald-300 border border-slate-800 rounded-lg p-2.5 text-[11px] font-mono leading-relaxed"
                        />
                      ) : (
                        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 max-h-56 overflow-y-auto">
                          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(testHtml) }} />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSendTestEmail}
                disabled={isSendingTest}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {isSendingTest ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Test Email...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Email via {config.emailProvider}</span>
                  </>
                )}
              </button>

              {testResult && (
                <div
                  className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                    testResult.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 flex-1 min-w-0">
                    <p className="font-bold">{testResult.message}</p>
                    {testResult.smtpResponse && (
                      <p className="text-[11px] font-mono opacity-90 break-all">
                        Server Reply: {testResult.smtpResponse}
                      </p>
                    )}
                    {testResult.accepted && testResult.accepted.length > 0 && (
                      <p className="text-[11px] opacity-90">
                        Accepted: <span className="font-mono">{testResult.accepted.join(', ')}</span>
                      </p>
                    )}
                    {testResult.rejected && testResult.rejected.length > 0 && (
                      <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        Rejected: <span className="font-mono">{testResult.rejected.join(', ')}</span>
                      </p>
                    )}
                    {testResult.messageId && (
                      <p className="text-[11px] font-mono opacity-80 truncate">ID: {testResult.messageId}</p>
                    )}
                    {testResult.warnings && testResult.warnings.length > 0 && (
                      <div className="mt-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[11px] space-y-1">
                        {testResult.warnings.map((w, i) => (
                          <p key={i}>⚠ {w}</p>
                        ))}
                      </div>
                    )}
                    {testResult.guidance && (
                      <p className="text-[11px] opacity-90 pt-1 font-medium">{testResult.guidance}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SMS & FREE WEB PUSH GATEWAY CARD */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  {config.smsProvider === 'FIREBASE_WEB_PUSH' ? <Bell className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Push &amp; SMS Alerts</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Free Firebase Web Push or Twilio SMS for owners &amp; foodies
                  </p>
                </div>
              </div>
              {config.smsProvider === 'FIREBASE_WEB_PUSH' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                  100% Free
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Active Mobile Alert Channel
              </label>
              <select
                value={config.smsProvider}
                onChange={(e) => setConfig({ ...config, smsProvider: e.target.value as any })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="FIREBASE_WEB_PUSH">🔔 Firebase Cloud Messaging (Web Push — 100% Free Forever)</option>
                <option value="TWILIO">📱 Twilio SMS API (Pay-per-text)</option>
                <option value="SIMULATION">🛠️ Simulation Mode (Logged to Outbound Queue)</option>
              </select>
            </div>

            {config.smsProvider === 'FIREBASE_WEB_PUSH' && (
              <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    1. Web Push VAPID Public Key
                  </span>
                  <a
                    href="https://console.firebase.google.com/project/project-ff78bf16-87d2-4f22-b3a/settings/cloudmessaging"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Get Key in Firebase</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <input
                  type="text"
                  placeholder="BExxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx..."
                  value={vapidKey}
                  onChange={(e) => setVapidKey(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Firebase Console → Project Settings → Cloud Messaging → Web Push certificates → <strong>Generate key pair</strong>.
                </p>

                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      2. Service Account JSON <span className="font-normal text-slate-500">(for server pushes)</span>
                    </label>
                    <a
                      href="https://console.firebase.google.com/project/project-ff78bf16-87d2-4f22-b3a/settings/serviceaccounts/adminsdk"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Generate JSON</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <textarea
                    rows={3}
                    placeholder='{"type":"service_account","project_id":"project-ff78bf16-87d2-4f22-b3a",...}'
                    value={config.fcmServiceAccountJson || ''}
                    onChange={(e) => setConfig({ ...config, fcmServiceAccountJson: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Live Browser Subscription & Test Buttons */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Subscribed Devices: <strong className="font-mono text-slate-900 dark:text-white">{registeredDevices.length}</strong>
                    </span>
                    {browserPushToken && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">This browser subscribed</span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={async () => {
                        setPushBusy(true);
                        setPushStatus(null);
                        try {
                          if (vapidKey.trim()) {
                            await saveWebPushPublicConfig({ enabled: true, vapidKey: vapidKey.trim() });
                          }
                          const res = await enableWebPushForCurrentUser(vapidKey.trim());
                          if (res.success && res.token) {
                            setBrowserPushToken(res.token);
                            setWebPushEnabled(true);
                            setPushStatus({
                              success: true,
                              message: 'This browser is now subscribed to free Firebase Web Push alerts!',
                            });
                            await loadWebPushState();
                          } else {
                            setPushStatus({ success: false, message: res.error || 'Could not subscribe browser.' });
                          }
                        } finally {
                          setPushBusy(false);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{browserPushToken ? 'Refresh Browser Token' : 'Enable Push on This Browser'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={async () => {
                        setPushBusy(true);
                        setPushStatus(null);
                        try {
                          if (browserPushToken && config.fcmServiceAccountJson?.trim()) {
                            await saveGatewayConfigToDb(config);
                            const res = await sendServerWebPush({
                              token: browserPushToken,
                              title: 'CommunityFoodTrucks.com · Live Push Test',
                              body: 'Your free Firebase Cloud Messaging Web Push alerts are working!',
                              url: '/admin?tab=messaging-gateway',
                              serviceAccountJson: config.fcmServiceAccountJson,
                            });
                            setPushStatus({
                              success: res.success,
                              message: res.success ? res.message || 'Live FCM Web Push sent!' : res.error || 'Failed to send FCM push.',
                              guidance: res.guidance,
                            });
                          } else {
                            const localRes = await showLocalBrowserTestNotification(
                              'CommunityFoodTrucks.com · Push Preview',
                              'Browser notifications work! Add your Service Account JSON above to trigger background pushes from the server.'
                            );
                            setPushStatus({
                              success: localRes.success,
                              message: localRes.success
                                ? 'Local browser notification displayed! (Add Service Account JSON to test server-triggered FCM v1 pushes.)'
                                : localRes.error || 'Failed to preview notification.',
                            });
                          }
                        } finally {
                          setPushBusy(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Test Push</span>
                    </button>

                    {browserPushToken && (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={async () => {
                          setPushBusy(true);
                          await disableWebPushForCurrentUser();
                          setBrowserPushToken('');
                          setPushStatus({ success: true, message: 'Unsubscribed this browser from Web Push.' });
                          await loadWebPushState();
                          setPushBusy(false);
                        }}
                        className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-600 dark:text-slate-300 hover:text-rose-600 transition cursor-pointer"
                        title="Unsubscribe this browser"
                      >
                        <BellOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {pushStatus && (
                    <div
                      className={`p-3 rounded-xl text-xs border ${
                        pushStatus.success
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <p className="font-semibold">{pushStatus.message}</p>
                      {pushStatus.guidance && <p className="text-[11px] opacity-90 mt-1">{pushStatus.guidance}</p>}
                    </div>
                  )}
                </div>
              </div>
            )}

            {config.smsProvider === 'TWILIO' && (
              <div className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Twilio Account SID</label>
                  <input
                    type="text"
                    placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxx"
                    value={config.twilioAccountSid || ''}
                    onChange={(e) => setConfig({ ...config, twilioAccountSid: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Twilio Auth Token</label>
                  <input
                    type="password"
                    placeholder="••••••••••••••••"
                    value={config.twilioAuthToken || ''}
                    onChange={(e) => setConfig({ ...config, twilioAuthToken: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Twilio From Phone Number</label>
                  <input
                    type="text"
                    placeholder="+14255550199"
                    value={config.twilioFromPhone || ''}
                    onChange={(e) => setConfig({ ...config, twilioFromPhone: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* LIVE SMTP HANDSHAKE & OUTBOUND DELIVERY LOG VIEWER */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Live SMTP Login &amp; Outbound Delivery Log
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Inspect real-time server handshakes, auth errors (535/EAUTH), accepted/rejected recipients, and SMTP replies.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={refreshDispatchLogs}
            disabled={loadingLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </button>
        </div>

        {dispatchLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-300">No SMTP handshakes or outbound emails logged in this server session yet.</p>
            <p>Click <strong>Verify SMTP Login</strong> or <strong>Send Test Email</strong> above to inspect the full live server transcript.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {dispatchLogs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              const isOk = log.status === 'SENT' || log.status === 'VERIFIED';
              return (
                <div key={log.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          isOk
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : log.status === 'SIMULATED'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                        }`}
                      >
                        {log.action === 'SMTP_VERIFY' ? (isOk ? 'LOGIN OK' : 'LOGIN FAILED') : log.status}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                        {log.host ? `${log.host}:${log.port}` : log.provider}
                      </span>
                      {log.to && (
                        <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {log.from ? `${log.from} → ` : '→ '}
                          <strong>{log.to}</strong>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {log.durationMs}ms · {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                      {log.transcript && log.transcript.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Hide Transcript' : `SMTP Transcript (${log.transcript.length})`}
                        </button>
                      )}
                    </div>
                  </div>

                  {log.smtpResponse && (
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-lg px-3 py-1.5 break-all">
                      {log.smtpResponse}
                    </p>
                  )}

                  {log.error && (
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-1.5">
                      Error{log.responseCode ? ` (${log.responseCode})` : ''}: {log.error}
                    </p>
                  )}

                  {log.warnings && log.warnings.length > 0 && (
                    <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-1.5 space-y-0.5">
                      {log.warnings.map((w, idx) => (
                        <p key={idx}>⚠ {w}</p>
                      ))}
                    </div>
                  )}

                  {isExpanded && log.transcript && log.transcript.length > 0 && (
                    <pre className="bg-slate-950 text-emerald-300 border border-slate-800 rounded-xl p-3 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-64 overflow-y-auto">
                      {log.transcript.join('\n')}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
