import React, { useState, useMemo, useEffect, useRef } from 'react';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { 
  Code, Eye, Smartphone, Monitor, Tablet, Copy, Check, Send, 
  Sparkles, RefreshCw, FileText, Settings, AlertTriangle, CheckCircle2,
  Sliders, MessageSquare, Mail, Play, Info, Layers, Layers3, ChevronDown, ChevronUp,
  History, RotateCcw, Clock, Trash2, Plus, X, GitCompare, ArrowLeft,
  ShieldAlert, Wand2, AlertCircle, Cloud, Search, User, Truck, DollarSign, Link2, Tag
} from 'lucide-react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { renderTemplatePlaceholders, MessagingGatewayConfig } from '../../services/messagingTriggerService';
import { validateTemplate, ValidationIssue, ValidationSummary } from '../../utils/templateValidator';

export interface TemplateVersion {
  id: string;
  versionNumber: number;
  versionTag: string;
  createdAt: string;
  author: string;
  changeNote: string;
  subject: string;
  htmlCode: string;
  smsText: string;
}

export interface SplitPaneTemplatePreviewerProps {
  templateId?: string;
  initialSubject?: string;
  initialHtml?: string;
  initialSms?: string;
  gatewayConfig?: MessagingGatewayConfig;
  onSaveTemplate?: (subject: string, html: string, sms: string) => void;
  onSendTest?: (recipientEmail: string, subject: string, html: string) => Promise<any>;
  title?: string;
  subtitle?: string;
}

export const DEFAULT_SAMPLE_VARIABLES: Record<string, string> = {
  clientName: 'Sarah Jenkins',
  clientEmail: 'sarah.jenkins@techcorp.com',
  companyName: 'TechCorp Northwest',
  eventDate: 'October 24, 2026',
  guestCount: '175 Guests',
  truckName: 'Gourmet Sliders & Artisanal Tacos',
  bidTotal: '$3,450.00',
  depositAmount: '$862.50',
  magicLink: 'https://bellevuefoodtrucks.org/proposal/view/8912',
  locationName: 'Bellevue Downtown Park Hub',
  supportPhone: '(425) 555-0199'
};

const DEFAULT_PREVIEW_HTML = `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; overflow: hidden; border: 1px solid #334155; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
  <div style="background: linear-gradient(135deg, #1e293b, #0f172a); padding: 28px 24px; border-bottom: 1px solid #334155;">
    <div style="display: inline-block; background: rgba(245, 158, 11, 0.15); color: #f59e0b; padding: 6px 14px; border-radius: 20px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; border: 1px solid rgba(245, 158, 11, 0.3); margin-bottom: 12px;">
      Catering RFP Proposal
    </div>
    <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">
      Proposal Ready for {{companyName}} 🍱
    </h1>
    <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">
      Bellevue Food Trucks & Catering Hub Official Bid
    </p>
  </div>

  <div style="padding: 24px;">
    <p style="color: #cbd5e1; font-size: 14px; line-height: 1.6; margin: 0 0 16px 0;">
      Hello <strong>{{clientName}}</strong>,
    </p>
    <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
      We have compiled a formal catering bid for your upcoming event on <strong style="color: #f8fafc;">{{eventDate}}</strong> at <strong>{{locationName}}</strong>.
    </p>

    <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
      <h3 style="color: #f59e0b; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 12px 0;">
        Event & Bid Summary
      </h3>
      <table style="width: 100%; font-size: 13px; color: #cbd5e1; border-collapse: collapse;">
        <tr>
          <td style="padding: 4px 0; color: #64748b; width: 140px;">Selected Fleet:</td>
          <td style="padding: 4px 0; font-weight: bold; color: #38bdf8;">{{truckName}}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b;">Guest Count:</td>
          <td style="padding: 4px 0; color: #f8fafc;">{{guestCount}}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b;">Estimated Total:</td>
          <td style="padding: 4px 0; color: #10b981; font-weight: bold;">{{bidTotal}}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b;">Deposit (25%):</td>
          <td style="padding: 4px 0; color: #f59e0b; font-weight: bold;">{{depositAmount}}</td>
        </tr>
      </table>
    </div>

    <div style="text-align: center; margin: 28px 0 16px 0;">
      <a href="{{magicLink}}" style="display: inline-block; background: #d97706; color: #ffffff; font-weight: bold; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 10px; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.3);">
        Review & Accept Proposal
      </a>
    </div>
  </div>

  <div style="background: #090d16; padding: 14px 24px; border-top: 1px solid #1e293b; text-align: center; font-size: 11px; color: #64748b;">
    Questions? Call our dispatch desk at {{supportPhone}} or reply directly to this email.
  </div>
</div>`;

const DEFAULT_PREVIEW_MJML = `<mjml>
  <mj-body background-color="#0f172a">
    <mj-section background-color="#1e293b" padding="20px">
      <mj-column>
        <mj-text font-size="20px" color="#ffffff" font-weight="bold">
          Proposal Ready for {{companyName}} 🍱
        </mj-text>
        <mj-text font-size="14px" color="#cbd5e1">
          Hello {{clientName}}, your catering bid for {{eventDate}} is ready for review!
        </mj-text>
        <mj-button background-color="#d97706" color="#ffffff" href="{{magicLink}}">
          Review Proposal
        </mj-button>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

export const INITIAL_VERSION_HISTORY: TemplateVersion[] = [
  {
    id: 'ver_v1_0',
    versionNumber: 1,
    versionTag: 'v1.0 Baseline',
    createdAt: '2026-09-15T10:30:00Z',
    author: 'Admin (Gourminis)',
    changeNote: 'Initial baseline template created with basic table layout.',
    subject: '🍱 Catering RFP Proposal — Bellevue Food Trucks',
    htmlCode: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; padding: 20px; border-radius: 12px;">
  <h2>Proposal for {{companyName}}</h2>
  <p>Hello {{clientName}}, your catering proposal for {{eventDate}} is ready!</p>
  <p>Total: {{bidTotal}}</p>
  <a href="{{magicLink}}" style="color: #f59e0b;">View Proposal</a>
</div>`,
    smsText: 'Hi {{clientName}}, your catering bid for {{eventDate}} ({{bidTotal}}) is ready: {{magicLink}}'
  },
  {
    id: 'ver_v1_1',
    versionNumber: 2,
    versionTag: 'v1.1 Enhanced',
    createdAt: '2026-09-28T14:15:00Z',
    author: 'Gourminis Ops',
    changeNote: 'Added mobile responsive paddings, brand gradient header, and deposit row.',
    subject: '🍱 Catering Bid Proposal Ready — {{companyName}}',
    htmlCode: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #334155;">
  <div style="background: linear-gradient(135deg, #1e293b, #0f172a); padding: 20px; border-radius: 12px; margin-bottom: 16px;">
    <h1 style="color: #ffffff; margin: 0; font-size: 20px;">Proposal Ready for {{companyName}} 🍱</h1>
  </div>
  <p style="color: #cbd5e1;">Hello <strong>{{clientName}}</strong>, your bid for {{eventDate}} is ready for review.</p>
  <p style="color: #10b981; font-weight: bold;">Estimated Total: {{bidTotal}} (Deposit: {{depositAmount}})</p>
  <a href="{{magicLink}}" style="display: inline-block; background: #d97706; color: #ffffff; font-weight: bold; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Review Proposal</a>
</div>`,
    smsText: 'Hi {{clientName}}! Your catering proposal for {{companyName}} on {{eventDate}} ({{bidTotal}}) is ready for review: {{magicLink}}'
  },
  {
    id: 'ver_v1_2',
    versionNumber: 3,
    versionTag: 'v1.2 Current',
    createdAt: '2026-10-02T09:00:00Z',
    author: 'Super-Admin (Gourminis)',
    changeNote: 'Current active version with phone support footer, custom badge, and responsive CTA button.',
    subject: '🍱 Catering RFP Proposal — Bellevue Food Trucks',
    htmlCode: DEFAULT_PREVIEW_HTML,
    smsText: 'Hi {{clientName}}! Your catering proposal for {{eventDate}} ({{bidTotal}}) is ready for review: {{magicLink}}'
  }
];

function convertMjmlToHtml(mjmlCode: string): string {
  if (!mjmlCode) return '';
  let html = mjmlCode;
  html = html.replace(/<mjml>([\s\S]*?)<\/mjml>/gi, '$1');
  html = html.replace(/<mj-body background-color="([^"]+)">([\s\S]*?)<\/mj-body>/gi, (_match, bg, content) => {
    return `<div style="background-color: ${bg}; padding: 20px; font-family: Arial, sans-serif;">${content}</div>`;
  });
  html = html.replace(/<mj-section background-color="([^"]+)" padding="([^"]+)">([\s\S]*?)<\/mj-section>/gi, (_match, bg, pad, content) => {
    return `<div style="background-color: ${bg}; padding: ${pad}; border-radius: 12px; margin-bottom: 16px;">${content}</div>`;
  });
  html = html.replace(/<mj-column>([\s\S]*?)<\/mj-column>/gi, '$1');
  html = html.replace(/<mj-text font-size="([^"]+)" color="([^"]+)" font-weight="([^"]+)">([\s\S]*?)<\/mj-text>/gi, (_match, size, col, weight, text) => {
    return `<div style="font-size: ${size}; color: ${col}; font-weight: ${weight}; margin-bottom: 8px;">${text}</div>`;
  });
  html = html.replace(/<mj-text font-size="([^"]+)" color="([^"]+)">([\s\S]*?)<\/mj-text>/gi, (_match, size, col, text) => {
    return `<div style="font-size: ${size}; color: ${col}; margin-bottom: 8px;">${text}</div>`;
  });
  html = html.replace(/<mj-button background-color="([^"]+)" color="([^"]+)" href="([^"]+)">([\s\S]*?)<\/mj-button>/gi, (_match, bg, col, href, text) => {
    return `<div style="text-align: center; margin: 16px 0;"><a href="${href}" style="background-color: ${bg}; color: ${col}; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">${text}</a></div>`;
  });
  return html;
}

export interface VariableHelperItem {
  tag: string;
  label: string;
  sampleValue: string;
  alias?: string;
}

export interface VariableCategory {
  id: string;
  name: string;
  icon: string;
  description: string;
  variables: VariableHelperItem[];
}

export const HELPER_VARIABLE_CATEGORIES: VariableCategory[] = [
  {
    id: 'customer',
    name: 'Customer & Client',
    icon: 'user',
    description: 'Primary recipient details and contact info',
    variables: [
      { tag: '{{customer_name}}', label: 'Customer Full Name', sampleValue: 'Sarah Jenkins', alias: '{{clientName}}' },
      { tag: '{{customer_email}}', label: 'Customer Email', sampleValue: 'sarah.jenkins@techcorp.com', alias: '{{clientEmail}}' },
      { tag: '{{company_name}}', label: 'Company / Org Name', sampleValue: 'TechCorp Northwest', alias: '{{companyName}}' },
      { tag: '{{support_phone}}', label: 'Dispatch Support Phone', sampleValue: '(425) 555-0199', alias: '{{supportPhone}}' }
    ]
  },
  {
    id: 'fleet',
    name: 'Food Truck Fleet',
    icon: 'truck',
    description: 'Assigned food truck fleet and event location',
    variables: [
      { tag: '{{truck_name}}', label: 'Food Truck Name', sampleValue: 'Gourmet Sliders & Artisanal Tacos', alias: '{{truckName}}' },
      { tag: '{{location_name}}', label: 'Parking / Event Venue Location', sampleValue: 'Bellevue Downtown Park Hub', alias: '{{locationName}}' },
      { tag: '{{cuisine_type}}', label: 'Cuisine Category', sampleValue: 'Artisanal Street Food & BBQ' },
      { tag: '{{menu_items}}', label: 'Package Menu Overview', sampleValue: 'Signature Sliders + Truffle Fries + Agua Fresca' }
    ]
  },
  {
    id: 'event',
    name: 'Event & Bid Pricing',
    icon: 'dollar',
    description: 'Booking schedule, guest count, and pricing breakdown',
    variables: [
      { tag: '{{event_date}}', label: 'Event Date & Time', sampleValue: 'October 24, 2026', alias: '{{eventDate}}' },
      { tag: '{{guest_count}}', label: 'Expected Guest Count', sampleValue: '175 Guests', alias: '{{guestCount}}' },
      { tag: '{{bid_total}}', label: 'Proposal Total Amount', sampleValue: '$3,450.00', alias: '{{bidTotal}}' },
      { tag: '{{deposit_amount}}', label: '25% Deposit Required', sampleValue: '$862.50', alias: '{{depositAmount}}' },
      { tag: '{{rfp_id}}', label: 'RFP Reference ID', sampleValue: 'RFP-8912' }
    ]
  },
  {
    id: 'links',
    name: 'Action Links & CTAs',
    icon: 'link',
    description: '1-click magic links and interactive portal URLs',
    variables: [
      { tag: '{{magic_link}}', label: 'Direct Proposal Review URL', sampleValue: 'https://bellevuefoodtrucks.org/proposal/view/8912', alias: '{{magicLink}}' },
      { tag: '{{proposal_url}}', label: 'Catering Bid Portal', sampleValue: 'https://bellevuefoodtrucks.org/bid/8912' },
      { tag: '{{accept_bid_url}}', label: 'Instant Acceptance Link', sampleValue: 'https://bellevuefoodtrucks.org/accept/8912' }
    ]
  }
];

export const SplitPaneTemplatePreviewer: React.FC<SplitPaneTemplatePreviewerProps> = ({
  templateId = 'gateway_default_template',
  initialSubject = '🍱 Catering Bid Proposal — Bellevue Food Trucks',
  initialHtml = DEFAULT_PREVIEW_HTML,
  initialSms = 'Hi {{clientName}}! Your catering proposal for {{eventDate}} ({{bidTotal}}) is ready for review: {{magicLink}}',
  gatewayConfig,
  onSaveTemplate,
  onSendTest,
  title = 'Interactive Template Previewer Studio',
  subtitle = 'Dual-pane live editor with version history snapshots, device viewports, and variable injection'
}) => {
  // DOM element refs for cursor position injection
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const smsTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeFocusTarget, setActiveFocusTarget] = useState<'subject' | 'code' | 'sms'>('code');

  // Variable Helper Search & Active Category states
  const [isVariableHelperOpen, setIsVariableHelperOpen] = useState(true);
  const [varSearchQuery, setVarSearchQuery] = useState('');
  const [selectedVarCategory, setSelectedVarCategory] = useState<string>('all');

  // Channel state: email vs sms
  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  
  // Format state: html vs mjml
  const [codeFormat, setCodeFormat] = useState<'html' | 'mjml'>('html');

  // Device viewport state
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  // Code state
  const [subject, setSubject] = useState(initialSubject);
  const [htmlCode, setHtmlCode] = useState(initialHtml);
  const [mjmlCode, setMjmlCode] = useState(DEFAULT_PREVIEW_MJML);
  const [smsText, setSmsText] = useState(initialSms);

  // Variables state
  const [sampleVars, setSampleVars] = useState<Record<string, string>>(DEFAULT_SAMPLE_VARIABLES);
  const [isVarDrawerOpen, setIsVarDrawerOpen] = useState(false);

  // Version History states
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<TemplateVersion[]>(INITIAL_VERSION_HISTORY);
  const [previewingVersionId, setPreviewingVersionId] = useState<string | null>(null);
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [newVersionNote, setNewVersionNote] = useState('');
  const [versionToDelete, setVersionToDelete] = useState<string | null>(null);
  const [restoreToast, setRestoreToast] = useState<string | null>(null);

  // Inject tag at precise cursor position
  const handleInjectTagAtCursor = (tagToInject: string) => {
    if (channel === 'email' && activeFocusTarget === 'subject' && subjectInputRef.current) {
      const el = subjectInputRef.current;
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      const newText = subject.substring(0, start) + tagToInject + subject.substring(end);
      setSubject(newText);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + tagToInject.length, start + tagToInject.length);
      }, 50);
    } else if (channel === 'sms' && smsTextareaRef.current) {
      const el = smsTextareaRef.current;
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      const newText = smsText.substring(0, start) + tagToInject + smsText.substring(end);
      setSmsText(newText);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + tagToInject.length, start + tagToInject.length);
      }, 50);
    } else if (codeTextareaRef.current) {
      const el = codeTextareaRef.current;
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      if (codeFormat === 'mjml') {
        const newText = mjmlCode.substring(0, start) + tagToInject + mjmlCode.substring(end);
        setMjmlCode(newText);
      } else {
        const newText = htmlCode.substring(0, start) + tagToInject + htmlCode.substring(end);
        setHtmlCode(newText);
      }
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + tagToInject.length, start + tagToInject.length);
      }, 50);
    } else {
      if (channel === 'sms') setSmsText((prev) => prev + ' ' + tagToInject);
      else setHtmlCode((prev) => prev + ' ' + tagToInject);
    }

    setRestoreToast(`Injected ${tagToInject} at cursor!`);
    setTimeout(() => setRestoreToast(null), 2500);
  };

  // Validation Diagnostics States
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);

  const validationSummary: ValidationSummary = useMemo(() => {
    return validateTemplate({
      channel,
      codeFormat,
      subject,
      htmlCode,
      mjmlCode,
      smsText,
      sampleVars
    });
  }, [channel, codeFormat, subject, htmlCode, mjmlCode, smsText, sampleVars]);

  const handleApplyAutoFix = (issue: ValidationIssue) => {
    if (issue.id === 'img_missing_alt') {
      setHtmlCode((prev) => prev.replace(/<img(?![^>]*\balt=)([^>]*)>/gi, '<img alt="Catering Image"$1>'));
      setRestoreToast('Auto-fixed: Added alt="Catering Image" to images!');
    } else if (issue.id === 'subj_empty') {
      setSubject('🍱 Catering RFP Proposal — Bellevue Food Trucks');
      setRestoreToast('Auto-fixed: Added default subject line!');
    } else if (issue.id === 'missing_font_family') {
      setHtmlCode((prev) => `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">\n${prev}\n</div>`);
      setRestoreToast('Auto-fixed: Wrapped template in container with font-family!');
    } else if (issue.id === 'missing_magic_link') {
      setHtmlCode((prev) => `${prev}\n<div style="text-align: center; margin-top: 20px;"><a href="{{magicLink}}" style="background: #f59e0b; color: #0f172a; padding: 12px 24px; border-radius: 8px; font-weight: bold; text-decoration: none; display: inline-block;">Review Proposal</a></div>`);
      setRestoreToast('Auto-fixed: Inserted {{magicLink}} CTA button!');
    }
    setTimeout(() => setRestoreToast(null), 3500);
  };

  // Test send state
  const [testRecipient, setTestRecipient] = useState('gourminis@gmail.com');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savedStatus, setSavedStatus] = useState(false);

  // Background Auto-Save States
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'restored'>('idle');
  const [lastAutoSavedTime, setLastAutoSavedTime] = useState<string | null>(null);

  // 1. Check & restore draft from Firestore on initial mount
  useEffect(() => {
    const draftRef = doc(db, 'template_drafts', templateId);
    getDoc(draftRef).then((snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.subject || data.htmlCode || data.smsText) {
          if (data.subject) setSubject(data.subject);
          if (data.htmlCode) setHtmlCode(data.htmlCode);
          if (data.mjmlCode) setMjmlCode(data.mjmlCode);
          if (data.smsText) setSmsText(data.smsText);
          if (data.codeFormat) setCodeFormat(data.codeFormat);
          if (data.lastSavedAt) {
            setLastAutoSavedTime(new Date(data.lastSavedAt).toLocaleTimeString());
            setAutoSaveStatus('restored');
            setTimeout(() => setAutoSaveStatus('saved'), 4000);
          }
        }
      }
    }).catch((err) => {
      console.warn('Notice reading template draft from Firestore:', err);
    });
  }, [templateId]);

  // 2. Debounced Background Auto-Save Worker (1500ms debounce after user stops typing)
  useEffect(() => {
    const timer = setTimeout(async () => {
      setAutoSaveStatus('saving');
      try {
        const now = new Date().toISOString();
        await setDoc(doc(db, 'template_drafts', templateId), {
          templateId,
          subject,
          htmlCode,
          mjmlCode,
          smsText,
          codeFormat,
          lastSavedAt: now,
          updatedBy: 'Admin (Gourminis)'
        }, { merge: true });
        setLastAutoSavedTime(new Date(now).toLocaleTimeString());
        setAutoSaveStatus('saved');
      } catch (err) {
        console.warn('Background auto-save draft error:', err);
        setAutoSaveStatus('idle');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [subject, htmlCode, mjmlCode, smsText, codeFormat, templateId]);

  // Sync versions from Firestore
  useEffect(() => {
    const docRef = doc(db, 'template_version_history', templateId);
    const unsubscribe = onSnapshot(docRef, (snap) => {
      if (snap.exists() && snap.data()?.versions) {
        const remoteVers = snap.data().versions as TemplateVersion[];
        if (remoteVers && remoteVers.length > 0) {
          setVersions(remoteVers);
        }
      }
    }, (err) => {
      console.warn('Notice reading template_version_history from Firestore:', err);
    });

    return () => unsubscribe();
  }, [templateId]);

  // Compute active template code for email based on format
  const activeEmailCode = useMemo(() => {
    if (codeFormat === 'mjml') {
      return convertMjmlToHtml(mjmlCode);
    }
    return htmlCode;
  }, [codeFormat, htmlCode, mjmlCode]);

  // Active previewing version object (if user clicked Preview on a history item)
  const previewVersion = useMemo(() => {
    if (!previewingVersionId) return null;
    return versions.find((v) => v.id === previewingVersionId) || null;
  }, [previewingVersionId, versions]);

  // Active compare version object (if user clicked Compare)
  const compareVersion = useMemo(() => {
    if (!compareVersionId) return null;
    return versions.find((v) => v.id === compareVersionId) || null;
  }, [compareVersionId, versions]);

  // Effective code to render in right-pane
  const effectiveSubjectToRender = previewVersion ? previewVersion.subject : subject;
  const effectiveHtmlToRender = previewVersion ? previewVersion.htmlCode : activeEmailCode;
  const effectiveSmsToRender = previewVersion ? previewVersion.smsText : smsText;

  // Compute live rendered template with placeholders replaced
  const renderedSubject = useMemo(() => {
    return renderTemplatePlaceholders(effectiveSubjectToRender, sampleVars);
  }, [effectiveSubjectToRender, sampleVars]);

  const renderedHtml = useMemo(() => {
    return renderTemplatePlaceholders(effectiveHtmlToRender, sampleVars);
  }, [effectiveHtmlToRender, sampleVars]);

  const renderedSms = useMemo(() => {
    return renderTemplatePlaceholders(effectiveSmsToRender, sampleVars);
  }, [effectiveSmsToRender, sampleVars]);

  // Calculate SMS stats
  const smsCharCount = renderedSms.length;
  const smsSegments = Math.ceil(smsCharCount / 160) || 1;

  // Insert helper variable into active editor
  const handleInsertVariable = (varName: string) => {
    const placeholder = `{{${varName}}}`;
    if (channel === 'sms') {
      setSmsText((prev) => prev + ' ' + placeholder);
    } else if (codeFormat === 'mjml') {
      setMjmlCode((prev) => prev + ' ' + placeholder);
    } else {
      setHtmlCode((prev) => prev + ' ' + placeholder);
    }
  };

  const handleCopyRendered = () => {
    const textToCopy = channel === 'email' ? renderedHtml : renderedSms;
    navigator.clipboard.writeText(textToCopy);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleSave = () => {
    if (onSaveTemplate) {
      onSaveTemplate(subject, htmlCode, smsText);
      setSavedStatus(true);
      setTimeout(() => setSavedStatus(false), 3000);
    }
  };

  // Restore historical version into active editor
  const handleRestoreVersion = (ver: TemplateVersion) => {
    setSubject(ver.subject);
    setHtmlCode(ver.htmlCode);
    setSmsText(ver.smsText);
    setPreviewingVersionId(null);
    setCompareVersionId(null);
    setRestoreToast(`Restored ${ver.versionTag} into editor!`);
    setTimeout(() => setRestoreToast(null), 3500);
  };

  // Save current state as new snapshot version entry
  const handleCreateSnapshot = async () => {
    if (!newVersionNote.trim()) {
      alert('Please enter a brief note describing your changes in this version.');
      return;
    }
    const nextNum = versions.length > 0 ? Math.max(...versions.map((v) => v.versionNumber || 0)) + 1 : 1;
    const newVer: TemplateVersion = {
      id: `ver_${Date.now()}`,
      versionNumber: nextNum,
      versionTag: `v1.${nextNum - 1}`,
      createdAt: new Date().toISOString(),
      author: 'Admin (Gourminis)',
      changeNote: newVersionNote.trim(),
      subject,
      htmlCode,
      smsText
    };

    const updated = [newVer, ...versions];
    setVersions(updated);
    setNewVersionNote('');
    setIsCreatingSnapshot(false);
    setRestoreToast(`Created snapshot ${newVer.versionTag}!`);
    setTimeout(() => setRestoreToast(null), 3500);

    try {
      await setDoc(doc(db, 'template_version_history', templateId), {
        templateId,
        versions: updated,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.warn('Could not persist version snapshot to Firestore:', err);
    }
  };

  // Delete version entry
  const handleDeleteVersion = async (versionId: string) => {
    const updated = versions.filter((v) => v.id !== versionId);
    setVersions(updated);
    setVersionToDelete(null);
    if (previewingVersionId === versionId) setPreviewingVersionId(null);
    if (compareVersionId === versionId) setCompareVersionId(null);

    try {
      await setDoc(doc(db, 'template_version_history', templateId), {
        templateId,
        versions: updated,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.warn('Could not remove version from Firestore:', err);
    }
  };

  const handleExecuteTestSend = async () => {
    if (!testRecipient || !testRecipient.includes('@')) {
      alert('Please enter a valid recipient email address.');
      return;
    }
    setIsSendingTest(true);
    setTestFeedback(null);
    try {
      if (onSendTest) {
        const res = await onSendTest(testRecipient, renderedSubject, renderedHtml);
        setTestFeedback({
          success: res?.success !== false,
          message: res?.message || 'Test email dispatched successfully!'
        });
      } else {
        const res = await fetch('/api/messaging/send-test-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gatewayConfig,
            recipientEmail: testRecipient,
            subject: renderedSubject,
            html: renderedHtml
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setTestFeedback({
            success: true,
            message: `Test email sent to ${testRecipient} via ${data.provider || 'Gateway'}`
          });
        } else {
          setTestFeedback({
            success: false,
            message: data.error || 'Failed to dispatch test email.'
          });
        }
      }
    } catch (err: any) {
      setTestFeedback({
        success: false,
        message: err.message || 'Error communicating with test dispatch server.'
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col space-y-0 relative">
      {/* Toast Notification Bar */}
      {restoreToast && (
        <div className="bg-emerald-500 text-slate-950 font-bold px-4 py-2 text-xs text-center flex items-center justify-center space-x-2 animate-fade-in shadow-md z-30">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{restoreToast}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="bg-slate-950 px-5 py-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg">
              <Sparkles className="w-4 h-4" />
            </span>
            <h3 className="text-base font-bold text-white">{title}</h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        {/* Top Controls: Channel Toggle, Version History Button & Save Action */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Background Auto-Save Status Badge */}
          <div className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-[11px] font-semibold text-slate-300">
            {autoSaveStatus === 'saving' ? (
              <>
                <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                <span className="text-amber-300">Auto-saving...</span>
              </>
            ) : autoSaveStatus === 'restored' ? (
              <>
                <Sparkles className="w-3 h-3 text-sky-400" />
                <span className="text-sky-300">Draft Restored {lastAutoSavedTime ? `(${lastAutoSavedTime})` : ''}</span>
              </>
            ) : autoSaveStatus === 'saved' ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-slate-300">Auto-saved {lastAutoSavedTime ? `at ${lastAutoSavedTime}` : ''}</span>
              </>
            ) : (
              <>
                <Cloud className="w-3 h-3 text-slate-500" />
                <span className="text-slate-400">Auto-save Enabled</span>
              </>
            )}
          </div>

          {/* Version History Sidebar Toggle Button */}
          <button
            type="button"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center space-x-2 cursor-pointer border ${
              isHistoryOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                : 'bg-slate-900 text-slate-200 border-slate-800 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Version History</span>
            <span className="px-1.5 py-0.2 bg-slate-950/60 rounded text-[10px] font-mono text-amber-300">
              {versions.length}
            </span>
          </button>

          {/* Channel Selector */}
          <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs font-bold">
            <button
              onClick={() => setChannel('email')}
              className={`px-3 py-1 rounded-lg transition flex items-center space-x-1.5 cursor-pointer ${
                channel === 'email'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>HTML Email</span>
            </button>
            <button
              onClick={() => setChannel('sms')}
              className={`px-3 py-1 rounded-lg transition flex items-center space-x-1.5 cursor-pointer ${
                channel === 'sms'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>SMS Message</span>
            </button>
          </div>

          {onSaveTemplate && (
            <button
              onClick={handleSave}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 cursor-pointer shadow-md shadow-emerald-950"
            >
              {savedStatus ? <Check className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
              <span>{savedStatus ? 'Saved!' : 'Save Template'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Slide-over Version History Sidebar Drawer */}
      {isHistoryOpen && (
        <div className="bg-slate-950 border-b border-slate-800 p-5 space-y-4 animate-fade-in text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <h4 className="text-sm font-bold text-white">Template Version History Snapshots</h4>
              <span className="px-2 py-0.5 bg-amber-500/10 text-amber-300 border border-amber-500/20 rounded-full text-[10px]">
                {versions.length} versions logged
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setIsCreatingSnapshot(!isCreatingSnapshot)}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save New Snapshot</span>
              </button>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* New Snapshot Drawer Form */}
          {isCreatingSnapshot && (
            <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3.5 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between text-xs font-bold text-amber-400">
                <span>Create Version Snapshot</span>
                <span className="text-[10px] text-slate-400 font-normal">Saves current Subject, HTML Code & SMS text</span>
              </div>
              <input
                type="text"
                value={newVersionNote}
                onChange={(e) => setNewVersionNote(e.target.value)}
                placeholder="Brief change summary note (e.g. 'Updated mobile button styling and added deposit row')..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingSnapshot(false)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateSnapshot}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                >
                  Confirm & Save Snapshot
                </button>
              </div>
            </div>
          )}

          {/* Compare Diff Drawer Modal */}
          {compareVersion && (
            <div className="bg-slate-900 border border-sky-500/40 rounded-xl p-4 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center space-x-2 text-sky-400 font-bold text-xs">
                  <GitCompare className="w-4 h-4" />
                  <span>Comparing Current Editor vs {compareVersion.versionTag}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCompareVersionId(null)}
                  className="text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  Close Comparison
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
                  <span className="font-bold text-amber-400 block mb-1">Current Active Editor State</span>
                  <div className="text-slate-300 font-mono space-y-1">
                    <p>Subject Length: {subject.length} chars</p>
                    <p>HTML Body Length: {htmlCode.length} chars</p>
                    <p>SMS Body Length: {smsText.length} chars</p>
                  </div>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-sky-500/20 space-y-1">
                  <span className="font-bold text-sky-400 block mb-1">{compareVersion.versionTag} ({compareVersion.author})</span>
                  <div className="text-slate-300 font-mono space-y-1">
                    <p>Subject Length: {compareVersion.subject.length} chars ({subject.length - compareVersion.subject.length >= 0 ? '+' : ''}{subject.length - compareVersion.subject.length} delta)</p>
                    <p>HTML Body Length: {compareVersion.htmlCode.length} chars ({htmlCode.length - compareVersion.htmlCode.length >= 0 ? '+' : ''}{htmlCode.length - compareVersion.htmlCode.length} delta)</p>
                    <p>SMS Body Length: {compareVersion.smsText.length} chars</p>
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRestoreVersion(compareVersion)}
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center space-x-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore {compareVersion.versionTag} Content Into Editor</span>
                </button>
              </div>
            </div>
          )}

          {/* Timeline Version Cards List */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
            {versions.map((ver) => {
              const isPreviewing = previewingVersionId === ver.id;
              const isComparing = compareVersionId === ver.id;
              const isConfirmingDelete = versionToDelete === ver.id;

              return (
                <div
                  key={ver.id}
                  className={`p-3.5 rounded-xl border transition flex flex-col justify-between space-y-3 ${
                    isPreviewing
                      ? 'bg-amber-950/40 border-amber-500 shadow-md shadow-amber-500/10'
                      : isComparing
                      ? 'bg-sky-950/40 border-sky-500'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-amber-400 text-xs flex items-center space-x-1">
                        <span>{ver.versionTag}</span>
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Date(ver.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed font-normal italic">
                      "{ver.changeNote}"
                    </p>

                    <div className="text-[10px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-800/80">
                      <span>Author: <strong className="text-slate-400">{ver.author}</strong></span>
                      <span className="font-mono text-slate-400">{ver.htmlCode.length} chars</span>
                    </div>
                  </div>

                  {/* Actions for version */}
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-1">
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => setPreviewingVersionId(isPreviewing ? null : ver.id)}
                        className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer flex items-center space-x-1 ${
                          isPreviewing
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                        title="Preview rendered output on the right"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{isPreviewing ? 'Exit Preview' : 'Preview'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCompareVersionId(isComparing ? null : ver.id)}
                        className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer flex items-center space-x-1 ${
                          isComparing
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                        title="Compare delta with active editor"
                      >
                        <GitCompare className="w-3 h-3" />
                        <span>Compare</span>
                      </button>
                    </div>

                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(ver)}
                        className="px-2 py-1 bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-300 rounded text-[10px] font-bold transition cursor-pointer flex items-center space-x-1"
                        title="Restore this version into active editor"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center space-x-1 animate-fade-in">
                          <button
                            type="button"
                            onClick={() => handleDeleteVersion(ver.id)}
                            className="px-1.5 py-1 bg-rose-600 text-white rounded text-[10px] font-bold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setVersionToDelete(null)}
                            className="px-1.5 py-1 bg-slate-800 text-slate-300 rounded text-[10px]"
                          >
                            X
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setVersionToDelete(ver.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                          title="Delete version entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split Pane Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-800 min-h-[580px]">
        {/* ================= LEFT PANE: CODE VIEW ================= */}
        <div className="p-5 space-y-4 bg-slate-900/90 flex flex-col justify-between">
          <div className="space-y-4">
            {/* Editor Toolbar */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Code className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  {channel === 'email' ? `${codeFormat.toUpperCase()} Code View` : 'SMS Template Text'}
                </span>
              </div>

              {channel === 'email' && (
                <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px] font-semibold">
                  <button
                    onClick={() => setCodeFormat('html')}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      codeFormat === 'html' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    HTML
                  </button>
                  <button
                    onClick={() => setCodeFormat('mjml')}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      codeFormat === 'mjml' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    MJML
                  </button>
                </div>
              )}
            </div>

            {/* Real-time Code Editor Validation Diagnostics Bar */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden transition">
              <button
                type="button"
                onClick={() => setIsDiagnosticsOpen(!isDiagnosticsOpen)}
                className={`w-full px-3.5 py-2 flex items-center justify-between text-xs font-bold transition cursor-pointer border-b ${
                  validationSummary.errorCount > 0
                    ? 'bg-rose-950/60 text-rose-200 border-rose-500/30 hover:bg-rose-900/60'
                    : validationSummary.warningCount > 0
                    ? 'bg-amber-950/60 text-amber-200 border-amber-500/30 hover:bg-amber-900/60'
                    : 'bg-emerald-950/60 text-emerald-200 border-emerald-500/30 hover:bg-emerald-900/60'
                }`}
              >
                <div className="flex items-center space-x-2 truncate">
                  {validationSummary.errorCount > 0 ? (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : validationSummary.warningCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}

                  <span className="font-bold">
                    {validationSummary.errorCount > 0
                      ? `${validationSummary.errorCount} Error${validationSummary.errorCount > 1 ? 's' : ''}`
                      : validationSummary.warningCount > 0
                      ? `${validationSummary.warningCount} Warning${validationSummary.warningCount > 1 ? 's' : ''}`
                      : '100% Valid & Accessible'}
                  </span>

                  <div className="flex items-center space-x-1.5 ml-2">
                    {validationSummary.errorCount > 0 && (
                      <span className="px-2 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-full text-[10px]">
                        {validationSummary.errorCount} Err
                      </span>
                    )}
                    {validationSummary.warningCount > 0 && (
                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px]">
                        {validationSummary.warningCount} Warn
                      </span>
                    )}
                    {validationSummary.a11yCount > 0 && (
                      <span className="px-2 py-0.5 bg-sky-500/20 text-sky-300 border border-sky-500/30 rounded-full text-[10px]">
                        {validationSummary.a11yCount} A11y
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-900 rounded text-slate-300 border border-slate-800">
                    Health Score: {validationSummary.score}/100
                  </span>
                  {isDiagnosticsOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </div>
              </button>

              {/* Expandable Issues Checklist & Auto-Fix Drawer */}
              {isDiagnosticsOpen && (
                <div className="p-3.5 space-y-2 bg-slate-950/95 text-xs animate-fade-in max-h-64 overflow-y-auto">
                  {validationSummary.issues.length === 0 ? (
                    <div className="p-3 text-center text-emerald-400 font-semibold space-y-1">
                      <CheckCircle2 className="w-5 h-5 mx-auto" />
                      <p className="text-xs">No validation issues detected! Template is clean, valid, and accessible.</p>
                    </div>
                  ) : (
                    validationSummary.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`p-2.5 rounded-lg border text-xs space-y-1 flex items-start justify-between gap-2 ${
                          issue.type === 'error'
                            ? 'bg-rose-950/50 border-rose-500/30 text-rose-200'
                            : issue.type === 'warning'
                            ? 'bg-amber-950/50 border-amber-500/30 text-amber-200'
                            : issue.type === 'a11y'
                            ? 'bg-sky-950/50 border-sky-500/30 text-sky-200'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="space-y-0.5 flex-1">
                          <div className="flex items-center space-x-1.5 font-bold">
                            <span className="uppercase text-[9px] px-1.5 py-0.2 rounded bg-slate-900/80 border border-slate-700/50">
                              {issue.category}
                            </span>
                            <span>{issue.title}</span>
                          </div>
                          <p className="text-[11px] leading-relaxed opacity-90">{issue.message}</p>
                          {issue.fixSuggestion && (
                            <p className="text-[10px] text-amber-300/90 font-mono mt-1">
                              <strong>Fix Suggestion:</strong> {issue.fixSuggestion}
                            </p>
                          )}
                        </div>

                        {(issue.id === 'img_missing_alt' || issue.id === 'subj_empty' || issue.id === 'missing_font_family' || issue.id === 'missing_magic_link') && (
                          <button
                            type="button"
                            onClick={() => handleApplyAutoFix(issue)}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-[10px] transition cursor-pointer shrink-0 flex items-center space-x-1 shadow-xs"
                          >
                            <Wand2 className="w-3 h-3" />
                            <span>Auto-Fix</span>
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Email Subject Line (Only for Email) */}
            {channel === 'email' && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Subject Line</label>
                <input
                  ref={subjectInputRef}
                  onFocus={() => setActiveFocusTarget('subject')}
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500 font-semibold"
                  placeholder="Subject line with {{placeholders}}..."
                />
              </div>
            )}

            {/* Variable Helper Studio Panel */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center space-x-2">
                  <Tag className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Variable Helper Panel
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Click any chip to inject tag at cursor)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsVarDrawerOpen(!isVarDrawerOpen)}
                  className="text-[11px] text-amber-400 hover:underline flex items-center space-x-1 cursor-pointer self-start sm:self-auto"
                >
                  <Sliders className="w-3 h-3" />
                  <span>{isVarDrawerOpen ? 'Close Live Values' : 'Edit Live Test Values'}</span>
                </button>
              </div>

              {/* Editable Sample Variables Drawer (If Toggled) */}
              {isVarDrawerOpen && (
                <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3 text-xs space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                    <span className="font-bold text-amber-400 uppercase text-[10px] tracking-wider">
                      Live Sample Value Overrides
                    </span>
                    <span className="text-[10px] text-slate-500">Substituted in Live Render View</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                    {Object.entries(sampleVars).map(([key, val]) => (
                      <div key={key}>
                        <label className="block text-[10px] font-mono text-slate-400">{key}</label>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => setSampleVars({ ...sampleVars, [key]: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Variable Search Bar & Category Filter Pills */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={varSearchQuery}
                      onChange={(e) => setVarSearchQuery(e.target.value)}
                      placeholder="Search variables e.g. 'truck', 'customer', 'price', 'link'..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 font-medium"
                    />
                  </div>

                  {/* Category Filter Selector */}
                  <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[11px] overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedVarCategory('all')}
                      className={`px-2 py-0.5 rounded transition cursor-pointer font-semibold shrink-0 ${
                        selectedVarCategory === 'all' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All
                    </button>
                    {HELPER_VARIABLE_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedVarCategory(cat.id)}
                        className={`px-2 py-0.5 rounded transition cursor-pointer font-semibold shrink-0 ${
                          selectedVarCategory === cat.id ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filtered Variable Chips Grid */}
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1 pt-1">
                  {HELPER_VARIABLE_CATEGORIES
                    .filter((cat) => selectedVarCategory === 'all' || selectedVarCategory === cat.id)
                    .flatMap((cat) => cat.variables)
                    .filter((v) => {
                      if (!varSearchQuery.trim()) return true;
                      const q = varSearchQuery.toLowerCase();
                      return (
                        v.tag.toLowerCase().includes(q) ||
                        v.label.toLowerCase().includes(q) ||
                        v.sampleValue.toLowerCase().includes(q)
                      );
                    })
                    .map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => handleInjectTagAtCursor(item.tag)}
                        title={`${item.label} (Sample: "${item.sampleValue}") — Click to inject at cursor`}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-slate-800 hover:border-amber-400 rounded-lg text-[11px] font-mono transition cursor-pointer flex items-center space-x-1 shrink-0 group shadow-xs"
                      >
                        <span>+ {item.tag}</span>
                        <span className="text-[9px] text-slate-500 group-hover:text-slate-900 font-sans hidden md:inline">
                          ({item.label})
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
            <div>
              {channel === 'email' ? (
                codeFormat === 'html' ? (
                  <textarea
                    ref={codeTextareaRef}
                    onFocus={() => setActiveFocusTarget('code')}
                    rows={14}
                    value={htmlCode}
                    onChange={(e) => setHtmlCode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs font-mono text-emerald-300 focus:outline-none focus:border-amber-500 leading-relaxed shadow-inner"
                    placeholder="Enter HTML Code..."
                  />
                ) : (
                  <textarea
                    ref={codeTextareaRef}
                    onFocus={() => setActiveFocusTarget('code')}
                    rows={14}
                    value={mjmlCode}
                    onChange={(e) => setMjmlCode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs font-mono text-sky-300 focus:outline-none focus:border-amber-500 leading-relaxed shadow-inner"
                    placeholder="Enter MJML Markup..."
                  />
                )
              ) : (
                <div className="space-y-2">
                  <textarea
                    ref={smsTextareaRef}
                    onFocus={() => setActiveFocusTarget('sms')}
                    rows={10}
                    value={smsText}
                    onChange={(e) => setSmsText(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs font-sans text-amber-100 focus:outline-none focus:border-amber-500 leading-relaxed shadow-inner"
                    placeholder="Enter SMS message text..."
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>Character Count: <strong className="text-white">{smsCharCount}</strong></span>
                    <span>GSM Segments: <strong className="text-amber-400">{smsSegments}</strong> ({smsSegments * 160} max)</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Code Metrics Footer */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
            <span>Format: <strong className="text-slate-300 uppercase">{channel === 'email' ? codeFormat : 'SMS'}</strong></span>
            <span>Render Engine: <strong className="text-emerald-400">Live V3 Client Proxy</strong></span>
          </div>
        </div>

        {/* ================= RIGHT PANE: LIVE RENDER VIEW ================= */}
        <div className="p-5 space-y-4 bg-slate-950/80 flex flex-col justify-between">
          <div className="space-y-4">
            {/* Viewport Toolbar */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Eye className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">Live Render View</span>
              </div>

              {/* Viewport Devices (Only for Email) */}
              {channel === 'email' && (
                <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
                  <button
                    onClick={() => setViewport('desktop')}
                    title="Desktop Preview (100%)"
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewport === 'desktop' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setViewport('tablet')}
                    title="Tablet Viewport (768px)"
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewport === 'tablet' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Tablet className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setViewport('mobile')}
                    title="Mobile iPhone Viewport (375px)"
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      viewport === 'mobile' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Active Previewing Version Banner */}
            {previewVersion && (
              <div className="bg-amber-950/80 border border-amber-500/40 p-2.5 rounded-xl text-xs flex items-center justify-between text-amber-200 animate-fade-in">
                <div className="flex items-center space-x-2 truncate">
                  <Eye className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    Previewing <strong>{previewVersion.versionTag}</strong> ("{previewVersion.changeNote}")
                  </span>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRestoreVersion(previewVersion)}
                    className="px-2 py-1 bg-amber-500 text-slate-950 font-bold rounded text-[11px] cursor-pointer"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewingVersionId(null)}
                    className="text-slate-400 hover:text-white text-xs cursor-pointer"
                  >
                    Exit
                  </button>
                </div>
              </div>
            )}

            {/* Email Subject Header Preview (Only for Email) */}
            {channel === 'email' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                <div className="text-[11px] text-slate-400">Subject:</div>
                <div className="font-bold text-amber-300 truncate">{renderedSubject || 'No Subject Line Set'}</div>
              </div>
            )}

            {/* Live Render Canvas Container */}
            <div className="flex justify-center bg-slate-950 p-2 sm:p-4 rounded-xl border border-slate-800/80 min-h-[380px]">
              {channel === 'email' ? (
                <div
                  className={`transition-all duration-300 bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-700/50 ${
                    viewport === 'mobile'
                      ? 'w-[375px] max-w-full'
                      : viewport === 'tablet'
                      ? 'w-[768px] max-w-full'
                      : 'w-full'
                  }`}
                >
                  {/* Browser Bar Mockup */}
                  <div className="bg-slate-200 px-3 py-1.5 border-b border-slate-300 flex items-center space-x-2 text-[10px] text-slate-600">
                    <div className="flex space-x-1">
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <div className="bg-white px-3 py-0.5 rounded text-slate-500 flex-1 truncate font-mono text-[9px]">
                      https://mail.bellevuefoodtrucks.org/preview
                    </div>
                  </div>

                  {/* Rendered HTML Container */}
                  <div className="p-4 overflow-y-auto max-h-[460px]">
                    <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderedHtml) }} />
                  </div>
                </div>
              ) : (
                /* Smartphone SMS Mockup Frame */
                <div className="w-[320px] max-w-full bg-slate-900 rounded-3xl border-4 border-slate-800 p-4 shadow-2xl space-y-3">
                  <div className="text-center border-b border-slate-800 pb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                      Bellevue SMS Dispatch
                    </span>
                    <span className="text-xs text-white font-semibold">Bellevue Food Trucks</span>
                  </div>

                  <div className="space-y-2 py-4 min-h-[220px] flex flex-col justify-end">
                    <div className="bg-amber-500 text-slate-950 p-3 rounded-2xl rounded-br-xs text-xs font-medium leading-relaxed shadow-lg self-end max-w-[90%]">
                      {renderedSms || 'Enter SMS template text on the left...'}
                    </div>
                    <div className="text-[9px] text-slate-500 text-right pr-1">Now &bull; SMS Gateway</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane Action Bar */}
          <div className="pt-3 border-t border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCopyRendered}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center space-x-1.5"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied to Clipboard!' : 'Copy Rendered Code'}</span>
              </button>

              {/* Direct Test Dispatch Drawer Toggle */}
              <div className="flex items-center space-x-2">
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="test-email@example.com"
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 w-48"
                />
                <button
                  type="button"
                  onClick={handleExecuteTestSend}
                  disabled={isSendingTest}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center space-x-1 disabled:opacity-50 shrink-0"
                >
                  {isSendingTest ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Test Send</span>
                </button>
              </div>
            </div>

            {/* Test Send Feedback Banner */}
            {testFeedback && (
              <div
                className={`p-2.5 rounded-lg text-xs border flex items-center space-x-2 animate-fade-in ${
                  testFeedback.success
                    ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/80 border-rose-500/40 text-rose-200'
                }`}
              >
                {testFeedback.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span className="font-semibold">{testFeedback.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
