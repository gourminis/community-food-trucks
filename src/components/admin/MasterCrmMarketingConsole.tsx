import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import {
  Users, Mail, Send, Sparkles, Filter, RefreshCw, BarChart3,
  CheckCircle2, Search, FileSpreadsheet, Eye, Zap,
  Plus, Edit2, Trash2, Settings, ToggleLeft, ToggleRight, DollarSign,
  CheckSquare, Square, Calendar, AlertTriangle, X, Truck, Award,
  Briefcase, Table, GitMerge, Tag, SlidersHorizontal, UserPlus,
  Monitor, Smartphone, ExternalLink, Copy, Layers, MailOpen, HelpCircle, Link2
} from 'lucide-react';
import { applySamplePlaceholders } from '../../utils/emailBlockCompiler';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';

import {
  fetchUnifiedCrmDirectory, CrmContact, CrmVipTier, dispatchBroadcastCampaign,
  fetchMarketingTemplates, saveMarketingTemplate, deleteMarketingTemplate,
  fetchUtmTriggers, saveUtmTrigger, deleteUtmTrigger, UtmTriggerRule,
  updateContactAutomationSettings, updateCrmContactRecord, createManualCrmContact,
  deleteCrmContactRecord, bulkUpdateCrmContacts, mergeCrmContacts,
  seedRichRelationalCrmDemoData
} from '../../services/masterCrmService';
import { fetchCrmAnalytics, clearAnalyticsData, restoreSeedAnalytics, CrmAnalyticsData, TimeRangeOption } from '../../services/crmAnalyticsService';
import { EmailTemplateDefinition } from '../../data/emailTemplatesData';
import { sendTestEmail } from '../../services/messagingTriggerService';
import { CrmContact360DossierModal } from './CrmContact360DossierModal';
import { CrmSpreadsheetExportModal } from './CrmSpreadsheetExportModal';
import { CrmLiveAnalyticsTab } from './CrmLiveAnalyticsTab';
import {
  QUICK_EMAIL_TEMPLATES,
  STANDARD_CAMPAIGN_BLUEPRINTS,
  CampaignBlueprint,
  QuickEmailTemplate,
  personalizeForContact,
  htmlToPlainText,
  buildNativeMailtoUrl
} from '../../data/crmCampaignPresets';

export const MasterCrmMarketingConsole: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'directory' | 'campaigns' | 'templates' | 'triggers' | 'analytics'>('directory');
  const [campaignPreviewDevice, setCampaignPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [availableTrucks, setAvailableTrucks] = useState<Array<{ id: string; name: string; cuisine?: string }>>([]);
  const [templates, setTemplates] = useState<EmailTemplateDefinition[]>([]);
  const [triggers, setTriggers] = useState<UtmTriggerRule[]>([]);
  const [analytics, setAnalytics] = useState<CrmAnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Time Range Filter State for Analytics
  const [timeRange, setTimeRange] = useState<TimeRangeOption>('ALL');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  });
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Clear Analytics Confirmation Modal State
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [isClearing, setIsClearing] = useState(false);

  // Directory Filters, Sorting & Spreadsheet Mode
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [vipFilter, setVipFilter] = useState<string>('ALL');
  const [utmFilter, setUtmFilter] = useState<string>('ALL');
  const [truckRelationFilter, setTruckRelationFilter] = useState<string>('ALL');
  const [onlyWithCateringLeads, setOnlyWithCateringLeads] = useState(false);
  const [onlyWithWonBids, setOnlyWithWonBids] = useState(false);
  const [onlyWithFollowedTrucks, setOnlyWithFollowedTrucks] = useState(false);
  const [sortBy, setSortBy] = useState<'RELATIONAL_SCORE' | 'WINNING_BID_VALUE' | 'CATERING_LEADS' | 'FOLLOWED_TRUCKS' | 'LIFETIME_SPEND' | 'NAME'>('RELATIONAL_SCORE');
  const [isSpreadsheetMode, setIsSpreadsheetMode] = useState(false);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  // 360 Dossier & Export Modals
  const [dossierContactEmail, setDossierContactEmail] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Add Contact Modal
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactRole, setNewContactRole] = useState<CrmContact['role']>('GUEST_LEAD');
  const [newContactVipTier, setNewContactVipTier] = useState<CrmVipTier>('CORPORATE_BUYER');
  const [newContactCompany, setNewContactCompany] = useState('');
  const [newContactLocation, setNewContactLocation] = useState('');
  const [newContactNotes, setNewContactNotes] = useState('');

  // Bulk Action Controls & Merge Modal
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [primaryMergeContactId, setPrimaryMergeContactId] = useState<string>('');
  const [isExecutingBulk, setIsExecutingBulk] = useState(false);

  // Single Contact Quick Email + Template Gallery Modal
  const [selectedContact, setSelectedContact] = useState<CrmContact | null>(null);
  const [quickModalMode, setQuickModalMode] = useState<'TEMPLATES' | 'CUSTOM'>('TEMPLATES');
  const [quickSelectedTemplateId, setQuickSelectedTemplateId] = useState<string | null>(null);
  const [quickSelectedIsStudio, setQuickSelectedIsStudio] = useState<boolean>(false);
  const [quickSubject, setQuickSubject] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickHtmlBody, setQuickHtmlBody] = useState('');
  const [quickSuccess, setQuickSuccess] = useState(false);
  const [isSendingQuick, setIsSendingQuick] = useState(false);

  // Per-User Automation Controls Modal
  const [automationContact, setAutomationContact] = useState<CrmContact | null>(null);
  const [assignedDrip, setAssignedDrip] = useState<string>('CATERING_NURTURE');
  const [automationActive, setAutomationActive] = useState<boolean>(true);

  // Template CMS State
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplateDefinition | null>(null);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);

  // UTM Trigger Modal State
  const [editingTrigger, setEditingTrigger] = useState<UtmTriggerRule | null>(null);
  const [isTriggerModalOpen, setIsTriggerModalOpen] = useState(false);

  // Campaign Builder State
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateDefinition | null>(null);
  const [includedTemplateIds, setIncludedTemplateIds] = useState<string[]>([]);
  const [activeBlueprintId, setActiveBlueprintId] = useState<string | null>(null);
  const [campaignTitle, setCampaignTitle] = useState('Corporate Catering Outreach');
  const [targetRole, setTargetRole] = useState<'ALL' | 'GUEST_LEAD' | 'FOODIE' | 'FOOD_TRUCK' | 'LOCATION_MANAGER' | 'ADMIN'>('ALL');
  const [recipientMode, setRecipientMode] = useState<'ROLE' | 'SELECTED'>('ROLE');
  const [channel, setChannel] = useState<'EMAIL' | 'SMS' | 'BOTH'>('EMAIL');
  const [subjectLine, setSubjectLine] = useState('');
  const [htmlContent, setHtmlContent] = useState('');
  const [smsContent, setSmsContent] = useState('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<{ targetCount: number; emailSentCount: number; smsSentCount: number } | null>(null);

  // Interactive UTM Link Builder State
  const [utmBasePath, setUtmBasePath] = useState<'/catering' | '/' | '/trucks'>('/catering');
  const [utmGenSource, setUtmGenSource] = useState('linkedin');
  const [utmGenMedium, setUtmGenMedium] = useState('social');
  const [utmGenCampaign, setUtmGenCampaign] = useState('corporate_catering');
  const [utmCopied, setUtmCopied] = useState(false);

  // Send Test Email State
  const [isTestEmailModalOpen, setIsTestEmailModalOpen] = useState(false);
  const [testEmailRecipient, setTestEmailRecipient] = useState('gourminis@gmail.com');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testEmailFeedback, setTestEmailFeedback] = useState<{
    success: boolean;
    message: string;
    provider?: string;
    messageId?: string;
    guidance?: string;
  } | null>(null);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 4000);
  };

  useEffect(() => {
    loadAllData();
  }, [timeRange, customStartDate, customEndDate]);

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const [cList, tList, trList, aData, trucksSnap] = await Promise.all([
        fetchUnifiedCrmDirectory(),
        fetchMarketingTemplates(),
        fetchUtmTriggers(),
        fetchCrmAnalytics(timeRange, customStartDate, customEndDate),
        getDocs(collection(db, 'trucks')).catch(() => null)
      ]);
      setContacts(cList);
      setTemplates(tList);
      setTriggers(trList);
      setAnalytics(aData);

      if (trucksSnap) {
        const tArr: Array<{ id: string; name: string; cuisine?: string }> = [];
        trucksSnap.forEach((d) => {
          const data = d.data();
          tArr.push({ id: d.id, name: data.name || 'Food Truck', cuisine: data.cuisine });
        });
        setAvailableTrucks(tArr);
      }

      if (tList.length > 0 && !selectedTemplate) {
        setSelectedTemplate(tList[0]);
        setIncludedTemplateIds([tList[0].id]);
        setSubjectLine(tList[0].defaultSubject);
        setHtmlContent(tList[0].htmlBody);
        setSmsContent(tList[0].smsBody);
      }
    } catch (err) {
      console.error('Error loading CRM data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSeedRelationalDemo = async () => {
    setIsSeedingDemo(true);
    try {
      await seedRichRelationalCrmDemoData();
      await loadAllData();
      showToast('Relational catering leads, competing bids, winning bids, and followed trucks synced.');
    } catch (err: any) {
      alert(`Failed to seed demo data: ${err?.message || err}`);
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleExecuteSendTestEmail = async () => {
    if (!testEmailRecipient || !testEmailRecipient.includes('@')) {
      alert('Please enter a valid email address.');
      return;
    }
    setIsSendingTestEmail(true);
    setTestEmailFeedback(null);
    try {
      const res = await sendTestEmail(testEmailRecipient);
      setTestEmailFeedback(res);
    } catch (err: any) {
      setTestEmailFeedback({
        success: false,
        message: err.message || 'Failed to dispatch test email.'
      });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    const found = templates.find((t) => t.id === templateId);
    if (found) {
      setSelectedTemplate(found);
      setSubjectLine(found.defaultSubject);
      setHtmlContent(found.htmlBody);
      setSmsContent(found.smsBody);
      if (!includedTemplateIds.includes(found.id)) {
        setIncludedTemplateIds((prev) => [...prev, found.id]);
      }
    }
  };

  const toggleCampaignTemplate = (templateId: string) => {
    const isIncluded = includedTemplateIds.includes(templateId);
    if (isIncluded) {
      if (includedTemplateIds.length === 1) return; // keep at least 1 template in campaign
      const next = includedTemplateIds.filter((id) => id !== templateId);
      setIncludedTemplateIds(next);
      if (selectedTemplate?.id === templateId && next.length > 0) {
        const fallback = templates.find((t) => t.id === next[0]);
        if (fallback) {
          setSelectedTemplate(fallback);
          setSubjectLine(fallback.defaultSubject);
          setHtmlContent(fallback.htmlBody);
          setSmsContent(fallback.smsBody);
        }
      }
    } else {
      setIncludedTemplateIds((prev) => [...prev, templateId]);
      const found = templates.find((t) => t.id === templateId);
      if (found) {
        setSelectedTemplate(found);
        setSubjectLine(found.defaultSubject);
        setHtmlContent(found.htmlBody);
        setSmsContent(found.smsBody);
      }
    }
  };

  const handleApplyCampaignBlueprint = (bp: CampaignBlueprint) => {
    setActiveBlueprintId(bp.id);
    setCampaignTitle(bp.name);
    setTargetRole(bp.targetRole);
    setRecipientMode('ROLE');
    setChannel('EMAIL');
    setDispatchResult(null);

    const matchedTemplates = bp.recommendedTemplateIds
      .map((id) => templates.find((t) => t.id === id))
      .filter((t): t is EmailTemplateDefinition => Boolean(t));

    if (matchedTemplates.length > 0) {
      setIncludedTemplateIds(matchedTemplates.map((t) => t.id));
      setSelectedTemplate(matchedTemplates[0]);
      setSubjectLine(bp.defaultSubject || matchedTemplates[0].defaultSubject);
      setHtmlContent(matchedTemplates[0].htmlBody);
      setSmsContent(bp.defaultSms || matchedTemplates[0].smsBody);
    } else {
      setIncludedTemplateIds([]);
      setSelectedTemplate(null);
      setSubjectLine(bp.defaultSubject);
      setHtmlContent(bp.fallbackHtml);
      setSmsContent(bp.defaultSms);
    }
    showToast(`Loaded "${bp.name}" campaign blueprint.`);
  };

  const campaignRecipients = useMemo(() => {
    if (recipientMode === 'SELECTED') {
      const set = new Set(selectedContactIds);
      return contacts.filter((c) => set.has(c.id));
    }
    if (targetRole === 'ALL') return contacts;
    return contacts.filter((c) => c.role === targetRole);
  }, [contacts, recipientMode, selectedContactIds, targetRole]);

  // Distinct Truck Names across Wins & Subscriptions for the Relational Filter
  const distinctRelationalTrucks = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      c.winningTruckNames.forEach((n) => set.add(n));
      c.followedTrucks.forEach((f) => set.add(f.truckName));
    });
    availableTrucks.forEach((t) => set.add(t.name));
    return Array.from(set).filter(Boolean).sort();
  }, [contacts, availableTrucks]);

  // Filtered & Sorted Contacts
  const filteredContacts = useMemo(() => {
    const list = contacts.filter((c) => {
      if (roleFilter !== 'ALL' && c.role !== roleFilter) return false;
      if (vipFilter !== 'ALL' && (c.vipTier || 'STANDARD') !== vipFilter) return false;
      if (utmFilter !== 'ALL' && c.utmSource !== utmFilter) return false;
      if (onlyWithCateringLeads && c.cateringLeadsCount === 0) return false;
      if (onlyWithWonBids && c.wonBidsCount === 0) return false;
      if (onlyWithFollowedTrucks && c.followedTrucksCount === 0) return false;

      if (truckRelationFilter !== 'ALL') {
        const wonMatch = c.winningTruckNames.some((n) => n === truckRelationFilter);
        const followMatch = c.followedTrucks.some((f) => f.truckName === truckRelationFilter);
        if (!wonMatch && !followMatch) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = c.name.toLowerCase().includes(q);
        const matchEmail = c.email.toLowerCase().includes(q);
        const matchPhone = (c.phone || '').toLowerCase().includes(q);
        const matchLocation = (c.location || '').toLowerCase().includes(q);
        const matchCompany = (c.companyOrTruckName || '').toLowerCase().includes(q);
        const matchWinningTruck = c.winningTruckNames.some((t) => t.toLowerCase().includes(q));
        const matchFollowedTruck = c.followedTrucks.some((ft) => ft.truckName.toLowerCase().includes(q));
        const matchTag = (c.tags || []).some((t) => t.toLowerCase().includes(q));
        if (
          !matchName &&
          !matchEmail &&
          !matchPhone &&
          !matchLocation &&
          !matchCompany &&
          !matchWinningTruck &&
          !matchFollowedTruck &&
          !matchTag
        ) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'WINNING_BID_VALUE') return (b.totalWinningBidValue || 0) - (a.totalWinningBidValue || 0);
      if (sortBy === 'CATERING_LEADS') return (b.cateringLeadsCount || 0) - (a.cateringLeadsCount || 0);
      if (sortBy === 'FOLLOWED_TRUCKS') return (b.followedTrucksCount || 0) - (a.followedTrucksCount || 0);
      if (sortBy === 'LIFETIME_SPEND') return (b.lifetimeSpend || 0) - (a.lifetimeSpend || 0);
      if (sortBy === 'NAME') return a.name.localeCompare(b.name);
      const scoreA = a.cateringLeadsCount * 1000 + a.followedTrucksCount * 200 + (a.lifetimeSpend || 0);
      const scoreB = b.cateringLeadsCount * 1000 + b.followedTrucksCount * 200 + (b.lifetimeSpend || 0);
      return scoreB - scoreA;
    });

    return list;
  }, [
    contacts,
    roleFilter,
    vipFilter,
    utmFilter,
    onlyWithCateringLeads,
    onlyWithWonBids,
    onlyWithFollowedTrucks,
    truckRelationFilter,
    searchQuery,
    sortBy
  ]);

  // Global Relational Summary Telemetry
  const relationalSummary = useMemo(() => {
    let totalLeadsSubmitted = 0;
    let totalAwardedBids = 0;
    let totalWinningBidDollars = 0;
    let totalFollowedSubscriptions = 0;
    let totalLifetimeValue = 0;

    contacts.forEach((c) => {
      totalLeadsSubmitted += c.cateringLeadsCount || 0;
      totalAwardedBids += c.wonBidsCount || 0;
      totalWinningBidDollars += c.totalWinningBidValue || 0;
      totalFollowedSubscriptions += c.followedTrucksCount || 0;
      totalLifetimeValue += c.lifetimeSpend || 0;
    });

    return {
      totalContacts: contacts.length,
      totalLeadsSubmitted,
      totalAwardedBids,
      totalWinningBidDollars,
      totalFollowedSubscriptions,
      totalLifetimeValue
    };
  }, [contacts]);

  // Active 360 Dossier Contact
  const activeDossierContact = useMemo(() => {
    if (!dossierContactEmail) return null;
    return contacts.find((c) => c.email.toLowerCase() === dossierContactEmail.toLowerCase()) || null;
  }, [contacts, dossierContactEmail]);

  const toggleSelectAll = () => {
    if (selectedContactIds.length === filteredContacts.length) {
      setSelectedContactIds([]);
    } else {
      setSelectedContactIds(filteredContacts.map((c) => c.id));
    }
  };

  const toggleSelectContact = (id: string) => {
    if (selectedContactIds.includes(id)) {
      setSelectedContactIds(selectedContactIds.filter((item) => item !== id));
    } else {
      setSelectedContactIds([...selectedContactIds, id]);
    }
  };

  // Inline Spreadsheet Cell Commit Handler
  const handleInlineCellUpdate = async (
    contact: CrmContact,
    field: keyof CrmContact | 'lifetimeSpendOverride',
    value: any
  ) => {
    // Optimistically update local state
    setContacts((prev) =>
      prev.map((item) => {
        if (item.id === contact.id) {
          if (field === 'lifetimeSpendOverride') {
            return { ...item, lifetimeSpend: Number(value) || 0 };
          }
          return { ...item, [field]: value };
        }
        return item;
      })
    );

    try {
      await updateCrmContactRecord(contact.id, contact.email, { [field]: value });
      showToast(`Saved ${field} for ${contact.name}`);
    } catch (err: any) {
      alert(`Failed to save inline edit: ${err?.message || err}`);
      loadAllData();
    }
  };

  // Create New Manual Contact
  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createManualCrmContact({
        name: newContactName,
        email: newContactEmail,
        phone: newContactPhone,
        role: newContactRole,
        vipTier: newContactVipTier,
        companyOrTruckName: newContactCompany,
        location: newContactLocation,
        adminNotes: newContactNotes
      });
      setIsAddContactOpen(false);
      setNewContactName('');
      setNewContactEmail('');
      setNewContactPhone('');
      setNewContactCompany('');
      setNewContactNotes('');
      await loadAllData();
      showToast('New contact added to Master CRM.');
    } catch (err: any) {
      alert(`Failed to create contact: ${err?.message || err}`);
    }
  };

  // Bulk Actions Execution
  const selectedContactObjects = useMemo(() => {
    const set = new Set(selectedContactIds);
    return contacts.filter((c) => set.has(c.id));
  }, [contacts, selectedContactIds]);

  const handleBulkAction = async (
    action:
      | { type: 'ADD_TAG'; tag: string }
      | { type: 'SET_ROLE'; role: CrmContact['role'] }
      | { type: 'SET_VIP_TIER'; vipTier: CrmVipTier }
      | { type: 'SET_DRIP'; dripSequence: string }
      | { type: 'SET_AUTOMATION'; enabled: boolean }
  ) => {
    if (selectedContactObjects.length === 0) return;
    setIsExecutingBulk(true);
    try {
      const count = await bulkUpdateCrmContacts(selectedContactObjects, action);
      await loadAllData();
      showToast(`Updated ${count} contacts.`);
    } catch (err: any) {
      alert(`Bulk update failed: ${err?.message || err}`);
    } finally {
      setIsExecutingBulk(false);
    }
  };

  const handleExecuteMergeContacts = async () => {
    if (selectedContactObjects.length < 2) return;
    const primary = selectedContactObjects.find((c) => c.id === primaryMergeContactId) || selectedContactObjects[0];
    const secondaries = selectedContactObjects.filter((c) => c.id !== primary.id);
    setIsExecutingBulk(true);
    try {
      await mergeCrmContacts(primary, secondaries);
      setIsMergeModalOpen(false);
      setSelectedContactIds([primary.id]);
      await loadAllData();
      showToast(`Merged ${secondaries.length} duplicate record(s) into ${primary.name}.`);
    } catch (err: any) {
      alert(`Merge failed: ${err?.message || err}`);
    } finally {
      setIsExecutingBulk(false);
    }
  };

  // Single Quick Email Modal (with Template Gallery + Custom Email + Native Mailto)
  const handleOpenQuickEmailModal = (contact: CrmContact) => {
    const defaultTpl = QUICK_EMAIL_TEMPLATES[0];
    setSelectedContact(contact);
    setQuickModalMode('TEMPLATES');
    setQuickSelectedTemplateId(defaultTpl.id);
    setQuickSelectedIsStudio(false);
    setQuickSubject(personalizeForContact(defaultTpl.subject, contact));
    setQuickBody(personalizeForContact(defaultTpl.body, contact));
    setQuickHtmlBody('');
    setQuickSuccess(false);
  };

  const handleSelectQuickTemplate = (tpl: QuickEmailTemplate) => {
    if (!selectedContact) return;
    setQuickSelectedTemplateId(tpl.id);
    setQuickSelectedIsStudio(false);
    setQuickSubject(personalizeForContact(tpl.subject, selectedContact));
    setQuickBody(personalizeForContact(tpl.body, selectedContact));
    setQuickHtmlBody('');
  };

  const handleSelectStudioTemplateForQuickEmail = (tpl: EmailTemplateDefinition) => {
    if (!selectedContact) return;
    setQuickSelectedTemplateId(tpl.id);
    setQuickSelectedIsStudio(true);
    const subj = personalizeForContact(tpl.defaultSubject, selectedContact);
    const html = personalizeForContact(tpl.htmlBody, selectedContact);
    setQuickSubject(subj);
    setQuickHtmlBody(html);
    setQuickBody(htmlToPlainText(html));
  };

  const handleSendQuickMessage = async () => {
    if (!selectedContact) return;
    setIsSendingQuick(true);
    try {
      const finalHtml =
        quickSelectedIsStudio && quickHtmlBody
          ? quickHtmlBody
          : `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.6;color:#1e293b;">${quickBody
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/\n/g, '<br/>')}</div>`;

      await dispatchBroadcastCampaign(
        {
          title: `Quick Email to ${selectedContact.name}`,
          targetRole: 'ALL',
          selectedContactIds: [selectedContact.id],
          channel: 'EMAIL',
          subject: quickSubject || `Message for ${selectedContact.name}`,
          emailHtml: finalHtml,
          smsMessage: quickBody,
          templateIdUsed: quickSelectedTemplateId || undefined
        },
        contacts
      );
      setQuickSuccess(true);
      setTimeout(() => {
        setSelectedContact(null);
        setQuickSuccess(false);
      }, 1600);
    } catch (err: any) {
      alert(`Failed to send quick email: ${err?.message || err}`);
    } finally {
      setIsSendingQuick(false);
    }
  };

  // Per-User Automation Controls
  const handleSaveUserAutomation = async () => {
    if (!automationContact) return;
    try {
      await updateContactAutomationSettings(automationContact.id, {
        automationEnabled: automationActive,
        assignedDripSequence: assignedDrip
      });
      await updateCrmContactRecord(automationContact.id, automationContact.email, {
        automationEnabled: automationActive,
        assignedDripSequence: assignedDrip
      });
      showToast(`Updated automation settings for ${automationContact.name}`);
      setAutomationContact(null);
      loadAllData();
    } catch (err: any) {
      alert(`Failed to update automation: ${err?.message || err}`);
    }
  };

  // Template CMS
  const handleSaveTemplateCMS = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    try {
      await saveMarketingTemplate(editingTemplate);
      setIsTemplateModalOpen(false);
      setEditingTemplate(null);
      showToast('Template saved to Firestore.');
      loadAllData();
    } catch (err: any) {
      alert(`Failed to save template: ${err?.message || err}`);
    }
  };

  const handleDeleteTemplateCMS = async (id: string) => {
    if (!confirm('Are you sure you want to delete this marketing template?')) return;
    try {
      await deleteMarketingTemplate(id);
      loadAllData();
    } catch (err: any) {
      alert(`Failed to delete template: ${err?.message || err}`);
    }
  };

  // UTM Triggers
  const handleSaveUtmTriggerRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrigger) return;
    try {
      await saveUtmTrigger(editingTrigger);
      setIsTriggerModalOpen(false);
      setEditingTrigger(null);
      showToast('UTM Trigger rule saved to Firestore.');
      loadAllData();
    } catch (err: any) {
      alert(`Failed to save trigger rule: ${err?.message || err}`);
    }
  };

  const handleDeleteUtmTriggerRule = async (id: string) => {
    if (!confirm('Delete this automated UTM trigger rule?')) return;
    try {
      await deleteUtmTrigger(id);
      loadAllData();
    } catch (err: any) {
      alert(`Failed to delete trigger rule: ${err?.message || err}`);
    }
  };

  // Broadcast Campaign
  const handleBroadcastDispatch = async () => {
    if (!subjectLine || !htmlContent) {
      alert('Subject line and Email body are required.');
      return;
    }

    setIsDispatching(true);
    setDispatchResult(null);
    try {
      const res = await dispatchBroadcastCampaign(
        {
          title: campaignTitle,
          targetRole,
          selectedContactIds: recipientMode === 'SELECTED' ? selectedContactIds : undefined,
          channel,
          subject: subjectLine,
          emailHtml: htmlContent,
          smsMessage: smsContent,
          templateIdUsed: selectedTemplate?.id
        },
        contacts
      );
      setDispatchResult(res);
      loadAllData();
    } catch (err: any) {
      alert(`Dispatch failed: ${err?.message || err}`);
    } finally {
      setIsDispatching(false);
    }
  };

  // Clear Analytics Confirmation Action
  const handleClearAnalyticsConfirm = async () => {
    if (clearConfirmText !== 'RESET ANALYTICS') {
      alert('Please type RESET ANALYTICS exactly as shown to confirm.');
      return;
    }

    setIsClearing(true);
    try {
      await clearAnalyticsData();
      setIsClearModalOpen(false);
      setClearConfirmText('');
      showToast('Analytics & campaign logs reset.');
      loadAllData();
    } catch (err: any) {
      alert(`Failed to clear analytics data: ${err?.message || err}`);
    } finally {
      setIsClearing(false);
    }
  };

  const handleRestoreSeedData = async () => {
    try {
      await restoreSeedAnalytics();
      showToast('Restored sample baseline metrics.');
      loadAllData();
    } catch (err: any) {
      alert(`Failed to restore sample metrics: ${err?.message || err}`);
    }
  };

  return (
    <div className="space-y-5 font-sans leading-relaxed">
      {/* Unified Light/Dark CRM & Marketing Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 rounded-xl shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              CRM &amp; Marketing Hub
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
              Manage contacts, catering leads, winning truck bids, and targeted email/SMS marketing campaigns for CommunityFoodTrucks.com.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAddContactOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Add Contact</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('campaigns');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>New Campaign</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-semibold text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsTestEmailModalOpen(true);
              setTestEmailFeedback(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Test Email</span>
          </button>

          <button
            type="button"
            onClick={loadAllData}
            disabled={isLoading}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition cursor-pointer"
            title="Refresh CRM Directory"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Live Toast Feedback */}
      {statusToast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{statusToast}</span>
          </div>
          <button onClick={() => setStatusToast(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Unified Light/Dark 5-Card KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Unified Contacts</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
            {relationalSummary.totalContacts}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {filteredContacts.length} in current filter
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Catering Leads</div>
          <div className="text-2xl font-extrabold text-orange-600 dark:text-orange-400 font-mono tabular-nums mt-0.5">
            {relationalSummary.totalLeadsSubmitted}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {contacts.filter((c) => c.cateringLeadsCount > 0).length} event hosts
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Awarded Bids</div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
            {relationalSummary.totalAwardedBids}
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400/90 font-mono tabular-nums mt-0.5">
            ${relationalSummary.totalWinningBidDollars.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} won
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Truck Followers</div>
          <div className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 font-mono tabular-nums mt-0.5">
            {relationalSummary.totalFollowedSubscriptions}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {contacts.filter((c) => c.followedTrucksCount > 0).length} subscribed diners
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Lifetime Value</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
            ${relationalSummary.totalLifetimeValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Contracts &amp; diner spend
          </div>
        </div>
      </div>

      {/* Clean Zero-Overflow Segmented Tab Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-1.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              activeTab === 'directory'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Contacts ({filteredContacts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('campaigns')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              activeTab === 'campaigns'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Campaign Builder</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              activeTab === 'templates'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Templates ({templates.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('triggers')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              activeTab === 'triggers'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>UTM Automations ({triggers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('/admin?tab=email-studio')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 hover:bg-orange-100 dark:hover:bg-orange-500/25 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30 text-xs font-bold transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Visual Email Studio</span>
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* TAB 1: 360° AUDIENCE & SPREADSHEET DIRECTORY                       */}
      {/* ------------------------------------------------------------------ */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Filter & Spreadsheet Mode Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between">
              {/* Search Input */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search contact name, email, phone, food truck, or tag..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All Roles ({contacts.length})</option>
                  <option value="GUEST_LEAD">Catering &amp; Guest Leads</option>
                  <option value="FOODIE">Foodies &amp; Diners</option>
                  <option value="FOOD_TRUCK">Food Truck Owners</option>
                  <option value="LOCATION_MANAGER">Location Managers</option>
                  <option value="ADMIN">Site Admins</option>
                </select>

                <select
                  value={vipFilter}
                  onChange={(e) => setVipFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All VIP Tiers</option>
                  <option value="CORPORATE_BUYER">Corporate Buyer</option>
                  <option value="VIP_DINER">VIP Diner</option>
                  <option value="HIGH_VALUE_HOST">High-Value Host</option>
                  <option value="FLEET_PARTNER">Fleet Partner</option>
                  <option value="STANDARD">Standard</option>
                </select>

                <select
                  value={truckRelationFilter}
                  onChange={(e) => setTruckRelationFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All Trucks</option>
                  {distinctRelationalTrucks.map((tName) => (
                    <option key={tName} value={tName}>
                      Truck: {tName}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="RELATIONAL_SCORE">Sort: Activity Score</option>
                  <option value="WINNING_BID_VALUE">Sort: Won Value ($)</option>
                  <option value="CATERING_LEADS">Sort: Most Leads</option>
                  <option value="FOLLOWED_TRUCKS">Sort: Followed Trucks</option>
                  <option value="LIFETIME_SPEND">Sort: Lifetime Spend</option>
                  <option value="NAME">Sort: Name (A–Z)</option>
                </select>
              </div>
            </div>

            {/* Segment Quick Pills & Spreadsheet Mode */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Segments:</span>
                <button
                  type="button"
                  onClick={() => setOnlyWithCateringLeads(!onlyWithCateringLeads)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    onlyWithCateringLeads
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Catering Leads ({contacts.filter((c) => c.cateringLeadsCount > 0).length})
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyWithWonBids(!onlyWithWonBids)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    onlyWithWonBids
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Won Buyers ({contacts.filter((c) => c.wonBidsCount > 0).length})
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyWithFollowedTrucks(!onlyWithFollowedTrucks)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    onlyWithFollowedTrucks
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Truck Followers ({contacts.filter((c) => c.followedTrucksCount > 0).length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsSpreadsheetMode(!isSpreadsheetMode)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                  isSpreadsheetMode
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>{isSpreadsheetMode ? 'Exit Spreadsheet Mode' : 'Inline Spreadsheet Mode'}</span>
              </button>
            </div>
          </div>

          {/* Bulk Manipulation & Campaign Bar */}
          {selectedContactIds.length > 0 && (
            <div className="bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-300 dark:border-indigo-700/60 rounded-2xl p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono font-bold text-xs">
                  {selectedContactIds.length} Selected
                </span>
                <span className="text-xs font-medium text-indigo-900 dark:text-indigo-200">
                  Launch a targeted campaign, add tags, merge duplicates, or export:
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="Add tag..."
                    className="bg-transparent px-2.5 py-1.5 text-xs text-slate-900 dark:text-white w-24 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isExecutingBulk || !bulkTagInput.trim()}
                    onClick={() => {
                      handleBulkAction({ type: 'ADD_TAG', tag: bulkTagInput });
                      setBulkTagInput('');
                    }}
                    className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    + Tag
                  </button>
                </div>

                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkAction({ type: 'SET_ROLE', role: e.target.value as any });
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="" disabled>Set Role...</option>
                  <option value="GUEST_LEAD">GUEST LEAD</option>
                  <option value="FOODIE">FOODIE</option>
                  <option value="FOOD_TRUCK">FOOD TRUCK</option>
                  <option value="LOCATION_MANAGER">LOCATION MANAGER</option>
                </select>

                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkAction({ type: 'SET_VIP_TIER', vipTier: e.target.value as CrmVipTier });
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="" disabled>Set VIP Tier...</option>
                  <option value="CORPORATE_BUYER">Corporate Buyer</option>
                  <option value="VIP_DINER">VIP Diner</option>
                  <option value="HIGH_VALUE_HOST">High-Value Host</option>
                  <option value="STANDARD">Standard</option>
                </select>

                {selectedContactIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryMergeContactId(selectedContactIds[0]);
                      setIsMergeModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>Merge ({selectedContactIds.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(true)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRecipientMode('SELECTED');
                    setActiveTab('campaigns');
                  }}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Email Selected</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedContactIds([])}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Clean Light/Dark Audience Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50/90 dark:bg-slate-950/70 text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <button onClick={toggleSelectAll} className="text-slate-400 hover:text-indigo-600 cursor-pointer">
                        {selectedContactIds.length === filteredContacts.length && filteredContacts.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Role &amp; Tier</th>
                    <th className="px-4 py-3">Catering Activity</th>
                    <th className="px-4 py-3">Following</th>
                    <th className="px-4 py-3 text-right">Lifetime Value</th>
                    {isSpreadsheetMode && <th className="px-4 py-3">Location &amp; Notes</th>}
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredContacts.map((contact) => {
                    const isSelected = selectedContactIds.includes(contact.id);
                    const latestLead = contact.cateringLeads[0];
                    const initials = (contact.name || contact.email || '?')
                      .split(/\s+/)
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();

                    return (
                      <tr
                        key={contact.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition ${
                          isSelected ? 'bg-indigo-50/50 dark:bg-indigo-500/10' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <button
                            onClick={() => toggleSelectContact(contact.id)}
                            className="text-slate-400 hover:text-indigo-600 cursor-pointer mt-1"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        {/* Contact */}
                        <td className="px-4 py-3.5 align-top">
                          {isSpreadsheetMode ? (
                            <div className="space-y-1.5 min-w-[200px]">
                              <input
                                type="text"
                                defaultValue={contact.name}
                                onBlur={(e) => {
                                  if (e.target.value !== contact.name) {
                                    handleInlineCellUpdate(contact, 'name', e.target.value);
                                  }
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                              />
                              <div className="text-[11px] font-mono text-slate-500">{contact.email}</div>
                              <input
                                type="text"
                                defaultValue={contact.phone || ''}
                                placeholder="Phone..."
                                onBlur={(e) => {
                                  if (e.target.value !== (contact.phone || '')) {
                                    handleInlineCellUpdate(contact, 'phone', e.target.value);
                                  }
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-700 dark:text-slate-300 focus:border-indigo-500 focus:outline-none"
                              />
                              <input
                                type="text"
                                defaultValue={contact.companyOrTruckName || ''}
                                placeholder="Company / Truck..."
                                onBlur={(e) => {
                                  if (e.target.value !== (contact.companyOrTruckName || '')) {
                                    handleInlineCellUpdate(contact, 'companyOrTruckName', e.target.value);
                                  }
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-indigo-700 dark:text-indigo-300 focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                          ) : (
                            <div className="flex items-start gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setDossierContactEmail(contact.email)}
                                  className="font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition text-left cursor-pointer text-sm leading-tight"
                                >
                                  {contact.name}
                                </button>
                                {contact.companyOrTruckName && (
                                  <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                                    {contact.companyOrTruckName}
                                  </div>
                                )}
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{contact.email}</div>
                                {contact.phone && (
                                  <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">{contact.phone}</div>
                                )}
                              </div>
                            </div>
                          )}
                        </td>

                        {/* Role & Tier */}
                        <td className="px-4 py-3.5 align-top">
                          {isSpreadsheetMode ? (
                            <div className="space-y-1.5 min-w-[140px]">
                              <select
                                value={contact.role}
                                onChange={(e) => handleInlineCellUpdate(contact, 'role', e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white"
                              >
                                <option value="GUEST_LEAD">GUEST LEAD</option>
                                <option value="FOODIE">FOODIE</option>
                                <option value="FOOD_TRUCK">FOOD TRUCK</option>
                                <option value="LOCATION_MANAGER">LOCATION MANAGER</option>
                                <option value="ADMIN">ADMIN</option>
                              </select>
                              <select
                                value={contact.vipTier || 'STANDARD'}
                                onChange={(e) => handleInlineCellUpdate(contact, 'vipTier', e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-emerald-700 dark:text-emerald-400"
                              >
                                <option value="STANDARD">Standard</option>
                                <option value="VIP_DINER">VIP Diner</option>
                                <option value="CORPORATE_BUYER">Corporate Buyer</option>
                                <option value="HIGH_VALUE_HOST">High-Value Host</option>
                                <option value="FLEET_PARTNER">Fleet Partner</option>
                              </select>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold uppercase tracking-wider">
                                {contact.role.replace('_', ' ')}
                              </span>
                              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {(contact.vipTier || 'STANDARD').replace('_', ' ')}
                              </div>
                              {contact.tags && contact.tags.length > 0 && (
                                <div className="text-[10px] text-slate-400 line-clamp-1">
                                  {contact.tags.slice(0, 2).join(' · ')}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Catering Activity */}
                        <td className="px-4 py-3.5 align-top">
                          {contact.cateringLeadsCount > 0 ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                  {contact.cateringLeadsCount} Lead{contact.cateringLeadsCount === 1 ? '' : 's'}
                                </span>
                                <span className="text-slate-300 dark:text-slate-600">·</span>
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {contact.wonBidsCount} Won
                                </span>
                              </div>
                              {contact.winningTruckNames.length > 0 ? (
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  Won by <strong className="text-emerald-700 dark:text-emerald-400">{contact.winningTruckNames.join(', ')}</strong>
                                </div>
                              ) : (
                                <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                  Open RFP ({latestLead?.competingBidsCount || 0} bids)
                                </div>
                              )}
                              {latestLead && (
                                <button
                                  type="button"
                                  onClick={() => setDossierContactEmail(contact.email)}
                                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline text-left block cursor-pointer truncate max-w-[220px]"
                                >
                                  {latestLead.eventTitle} ({latestLead.eventDate}) →
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No catering leads</span>
                          )}
                        </td>

                        {/* Following */}
                        <td className="px-4 py-3.5 align-top">
                          {contact.followedTrucksCount > 0 ? (
                            <div className="space-y-0.5 max-w-[160px]">
                              <div className="text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                                {contact.followedTrucksCount} Truck{contact.followedTrucksCount === 1 ? '' : 's'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                {contact.followedTrucks.map((ft) => ft.truckName).join(', ')}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        {/* Lifetime Value */}
                        <td className="px-4 py-3.5 align-top text-right font-mono tabular-nums">
                          {isSpreadsheetMode ? (
                            <input
                              type="number"
                              defaultValue={contact.lifetimeSpend || 0}
                              onBlur={(e) =>
                                handleInlineCellUpdate(contact, 'lifetimeSpendOverride', Number(e.target.value))
                              }
                              className="w-24 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-right font-bold text-emerald-700 dark:text-emerald-400"
                            />
                          ) : (
                            <div>
                              <div className="font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                                ${(contact.lifetimeSpend || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                              {contact.realizedPaidSpend ? (
                                <div className="text-[10px] text-slate-400">
                                  Paid: ${contact.realizedPaidSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>

                        {/* Inline Spreadsheet Extra Column */}
                        {isSpreadsheetMode && (
                          <td className="px-4 py-3.5 align-top min-w-[200px]">
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                defaultValue={contact.location || ''}
                                placeholder="City, State..."
                                onBlur={(e) => {
                                  if (e.target.value !== (contact.location || '')) {
                                    handleInlineCellUpdate(contact, 'location', e.target.value);
                                  }
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
                              />
                              <input
                                type="text"
                                defaultValue={contact.adminNotes || ''}
                                placeholder="CRM Notes..."
                                onBlur={(e) => {
                                  if (e.target.value !== (contact.adminNotes || '')) {
                                    handleInlineCellUpdate(contact, 'adminNotes', e.target.value);
                                  }
                                }}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-700 dark:text-slate-300"
                              />
                            </div>
                          </td>
                        )}

                        {/* Actions */}
                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setDossierContactEmail(contact.email)}
                              className="px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-200/80 dark:border-indigo-500/30 font-bold text-[11px] rounded-lg transition cursor-pointer whitespace-nowrap"
                              title="Open 360° Contact Dossier"
                            >
                              Profile
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenQuickEmailModal(contact)}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-600 dark:text-slate-300 rounded-lg transition cursor-pointer"
                              title="Send Quick Email (Template Gallery or Custom)"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={buildNativeMailtoUrl({
                                to: contact.email,
                                subject: `CommunityFoodTrucks.com — Quick Note for ${contact.name}`,
                                body: `Hi ${contact.name},\n\n`
                              })}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-600 dark:text-slate-300 rounded-lg transition cursor-pointer inline-flex items-center justify-center"
                              title="Open in Native Email App (Phone / PC)"
                            >
                              <MailOpen className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setAutomationContact(contact);
                                setAssignedDrip(contact.assignedDripSequence || 'CATERING_NURTURE');
                                setAutomationActive(contact.automationEnabled !== false);
                              }}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition cursor-pointer"
                              title="Configure Automation"
                            >
                              <Settings className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TAB 2: MULTI-CHANNEL CAMPAIGN BUILDER                              */}
      {/* ------------------------------------------------------------------ */}
      {activeTab === 'campaigns' && (
        <div className="space-y-5">
          {/* Standard Campaign Blueprints (1-Click Campaign Templates) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Standard Campaign Blueprints (1-Click Start)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick a ready-made campaign to auto-fill audience targeting, subject line, and recommended templates — then customize below.
                </p>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                {STANDARD_CAMPAIGN_BLUEPRINTS.length} Ready Blueprints
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {STANDARD_CAMPAIGN_BLUEPRINTS.map((bp) => {
                const isActive = activeBlueprintId === bp.id;
                return (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => handleApplyCampaignBlueprint(bp)}
                    className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                      isActive
                        ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-400/40'
                        : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/50'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{bp.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 shrink-0">
                          {bp.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{bp.description}</p>
                    </div>
                    <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                      Target: {bp.targetRole === 'ALL' ? 'All Contacts' : bp.targetRole.replace(/_/g, ' ')} →
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Campaign Setup &amp; Templates</span>
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                  {campaignRecipients.length} Recipient{campaignRecipients.length === 1 ? '' : 's'}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Audience Mode</label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRecipientMode('ROLE')}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                      recipientMode === 'ROLE'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    By Role Segment
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecipientMode('SELECTED')}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                      recipientMode === 'SELECTED'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Selected ({selectedContactIds.length})
                  </button>
                </div>
              </div>

              {recipientMode === 'ROLE' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Target Audience Segment</label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ALL">All Platform Contacts ({contacts.length})</option>
                    <option value="GUEST_LEAD">Event Hosts &amp; Catering Leads ({contacts.filter((c) => c.role === 'GUEST_LEAD').length})</option>
                    <option value="FOODIE">Foodies &amp; Diners ({contacts.filter((c) => c.role === 'FOODIE').length})</option>
                    <option value="FOOD_TRUCK">Food Truck Owners ({contacts.filter((c) => c.role === 'FOOD_TRUCK').length})</option>
                    <option value="LOCATION_MANAGER">Location Managers ({contacts.filter((c) => c.role === 'LOCATION_MANAGER').length})</option>
                    <option value="ADMIN">Platform Admins ({contacts.filter((c) => c.role === 'ADMIN').length})</option>
                  </select>
                </div>
              )}

              {/* Multi-Template Inclusion Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Templates Included in Campaign ({includedTemplateIds.length})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => navigate('/admin?tab=email-studio')}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Visual Studio</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-2 space-y-1.5">
                  {templates.map((tpl) => {
                    const checked = includedTemplateIds.includes(tpl.id);
                    const isPreviewing = selectedTemplate?.id === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs transition ${
                          isPreviewing
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/50'
                            : checked
                            ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            : 'bg-transparent border-transparent hover:bg-white dark:hover:bg-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleCampaignTemplate(tpl.id)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{tpl.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">{tpl.defaultSubject}</div>
                          </div>
                        </button>
                        {checked && (
                          <button
                            type="button"
                            onClick={() => handleTemplateSelect(tpl.id)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 cursor-pointer ${
                              isPreviewing
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-100'
                            }`}
                          >
                            {isPreviewing ? 'Previewing' : 'Preview'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {includedTemplateIds.length > 1 && (
                  <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                    Multi-template sequence active ({includedTemplateIds.length} templates selected). Click any step tab on the right to preview.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Campaign Name (Internal)</label>
                <input
                  type="text"
                  value={campaignTitle}
                  onChange={(e) => setCampaignTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Delivery Channel</label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['EMAIL', 'SMS', 'BOTH'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        channel === ch
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Email Subject Line</label>
                <input
                  type="text"
                  value={subjectLine}
                  onChange={(e) => setSubjectLine(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {(channel === 'SMS' || channel === 'BOTH') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">SMS / Push Alert Copy</label>
                  <textarea
                    rows={3}
                    value={smsContent}
                    onChange={(e) => setSmsContent(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleBroadcastDispatch}
                  disabled={isDispatching}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isDispatching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>
                    {isDispatching
                      ? 'Sending Campaign...'
                      : `Launch Campaign to ${campaignRecipients.length} Contact${campaignRecipients.length === 1 ? '' : 's'}`}
                  </span>
                </button>

                <a
                  href={buildNativeMailtoUrl({
                    bcc: campaignRecipients.map((c) => c.email).filter(Boolean),
                    subject: applySamplePlaceholders(subjectLine || selectedTemplate?.defaultSubject || campaignTitle),
                    body: htmlToPlainText(applySamplePlaceholders(htmlContent))
                  })}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 text-slate-700 dark:text-slate-200 hover:text-white font-bold text-xs rounded-xl transition border border-slate-200 dark:border-slate-700"
                >
                  <MailOpen className="w-4 h-4" />
                  <span>Open in Native Email App (BCC {campaignRecipients.length})</span>
                </a>
              </div>

              {dispatchResult && (
                <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 p-3.5 rounded-xl text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Campaign Dispatched Successfully!</span>
                  </div>
                  <div className="opacity-90">
                    Recipients: {dispatchResult.targetCount} · Emails Sent: {dispatchResult.emailSentCount} · SMS Sent: {dispatchResult.smsSentCount}
                  </div>
                </div>
              )}
            </div>

            {/* Live Desktop / Mobile Sandboxed Email Preview */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Live Email Preview</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md mt-0.5">
                    Subj: {applySamplePlaceholders(subjectLine || selectedTemplate?.defaultSubject || '')}
                  </p>
                </div>
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setCampaignPreviewDevice('desktop')}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      campaignPreviewDevice === 'desktop'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                    title="Desktop Preview"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCampaignPreviewDevice('mobile')}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      campaignPreviewDevice === 'mobile'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                    title="Mobile Preview (375px)"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Included Sequence Tabs when 2+ templates are selected */}
              {includedTemplateIds.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {includedTemplateIds.map((tid, idx) => {
                    const tpl = templates.find((t) => t.id === tid);
                    if (!tpl) return null;
                    const active = selectedTemplate?.id === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => handleTemplateSelect(tid)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                        }`}
                      >
                        Email {idx + 1}: {tpl.name}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 flex justify-center overflow-auto">
                <iframe
                  title="Campaign Email Preview"
                  sandbox=""
                  srcDoc={applySamplePlaceholders(htmlContent)}
                  className="bg-white rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 transition-all"
                  style={{
                    width: campaignPreviewDevice === 'mobile' ? '375px' : '100%',
                    maxWidth: '640px',
                    minHeight: '540px',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TAB 3: TEMPLATE CMS                                                */}
      {/* ------------------------------------------------------------------ */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:px-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Marketing &amp; Transactional Email Templates ({templates.length})</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use the drag-and-drop Visual Email Studio for graphical editing, or quick-select any template for a campaign.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/admin?tab=email-studio')}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Visual Email Studio</span>
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTemplate({
                    id: `template_${Date.now()}`,
                    name: 'New Custom Marketing Template',
                    category: 'catering',
                    description: 'Custom marketing template for CommunityFoodTrucks.com',
                    placeholders: ['clientName', 'truckName', 'eventTitle', 'magicLink'],
                    defaultSubject: 'Update from CommunityFoodTrucks.com',
                    htmlBody: '<div style="padding:24px;font-family:sans-serif;"><h2>Hello {{clientName}}!</h2><p>Your content here...</p></div>',
                    smsBody: 'Hi {{clientName}}, check out local food trucks on CommunityFoodTrucks.com!'
                  });
                  setIsTemplateModalOpen(true);
                }}
                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Quick HTML</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 rounded-2xl p-4 space-y-3 flex flex-col justify-between shadow-xs transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold uppercase tracking-wider">
                      {tpl.category.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-slate-400 truncate max-w-[140px]">{tpl.id}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-sm leading-snug">{tpl.name}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{tpl.defaultSubject}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      handleTemplateSelect(tpl.id);
                      setActiveTab('campaigns');
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white text-xs font-bold transition cursor-pointer"
                  >
                    Use in Campaign
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplate(tpl);
                      setIsTemplateModalOpen(true);
                    }}
                    className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition cursor-pointer"
                    title="Quick Edit HTML"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplateCMS(tpl.id)}
                    className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 text-slate-600 dark:text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
                    title="Delete Template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TAB 4: AUTOMATED UTM TRIGGERS                                      */}
      {/* ------------------------------------------------------------------ */}
      {activeTab === 'triggers' && (
        <div className="space-y-5">
          {/* How UTM Automations Work + Live Link Builder */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">How UTM Automations Work (3-Step Flow)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  UTM parameters are simple tags added to the end of your website links (like <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 font-mono">?utm_source=linkedin&amp;utm_campaign=corporate</code>) that tell the CRM exactly where a visitor came from and trigger an automatic, tailored email.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="font-bold text-indigo-600 dark:text-indigo-400">1. Share a Tagged Link</div>
                <p className="text-slate-600 dark:text-slate-400">
                  Post a UTM-tagged link in your LinkedIn post, Google Ad, Instagram bio, email signature, or QR flyer.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="font-bold text-indigo-600 dark:text-indigo-400">2. Auto-Capture on Visit</div>
                <p className="text-slate-600 dark:text-slate-400">
                  When they click and submit a catering quote or sign up, the site automatically saves their <code className="font-mono">utm_source</code> &amp; <code className="font-mono">utm_campaign</code> on their CRM profile.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="font-bold text-indigo-600 dark:text-indigo-400">3. Instant Triggered Email</div>
                <p className="text-slate-600 dark:text-slate-400">
                  Any Active Rule below matching those tags fires automatically, sending the exact email template you assigned — and tracking revenue in Analytics.
                </p>
              </div>
            </div>

            {/* Interactive UTM Link Generator */}
            <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-slate-950 border border-indigo-200/70 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Quick UTM Link Builder</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={utmBasePath}
                  onChange={(e) => setUtmBasePath(e.target.value as any)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="/catering">Page: /catering</option>
                  <option value="/">Page: / (Home)</option>
                  <option value="/trucks">Page: /trucks</option>
                </select>
                <input
                  type="text"
                  value={utmGenSource}
                  onChange={(e) => setUtmGenSource(e.target.value)}
                  placeholder="utm_source (e.g. linkedin)"
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={utmGenMedium}
                  onChange={(e) => setUtmGenMedium(e.target.value)}
                  placeholder="utm_medium (e.g. social)"
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={utmGenCampaign}
                  onChange={(e) => setUtmGenCampaign(e.target.value)}
                  placeholder="utm_campaign (e.g. corporate)"
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-indigo-700 dark:text-indigo-300 truncate">
                  {`https://communityfoodtrucks.com${utmBasePath}?utm_source=${encodeURIComponent(utmGenSource || 'direct')}&utm_medium=${encodeURIComponent(utmGenMedium || 'link')}&utm_campaign=${encodeURIComponent(utmGenCampaign || 'general')}`}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const url = `https://communityfoodtrucks.com${utmBasePath}?utm_source=${encodeURIComponent(utmGenSource || 'direct')}&utm_medium=${encodeURIComponent(utmGenMedium || 'link')}&utm_campaign=${encodeURIComponent(utmGenCampaign || 'general')}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setUtmCopied(true);
                    setTimeout(() => setUtmCopied(false), 2500);
                  }}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  {utmCopied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{utmCopied ? 'Copied!' : 'Copy Tagged URL'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-5 shadow-xs">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Active UTM Automation Rules ({triggers.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Automatically detect incoming catering leads matching UTM campaign parameters and dispatch tailored proposal packets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTrigger({
                    id: `utm_rule_${Date.now()}`,
                    ruleName: 'New Campaign UTM Trigger Rule',
                    description: 'Fires when incoming lead matches specified UTM campaign.',
                    matchUtmSource: utmGenSource || 'google',
                    matchUtmCampaign: utmGenCampaign || 'special_event',
                    matchUtmMedium: utmGenMedium || 'cpc',
                    templateIdToDispatch: templates[0]?.id || 'welcome_foodie',
                    channel: 'EMAIL',
                    active: true,
                    categoryTag: 'Campaign',
                    triggerCount: 0,
                    createdAt: new Date().toISOString()
                  });
                  setIsTriggerModalOpen(true);
                }}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add UTM Trigger</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {triggers.map((rule) => (
                <div key={rule.id} className="bg-slate-50/80 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold">
                        {rule.categoryTag || 'Rule'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          rule.active
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {rule.active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">{rule.ruleName}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{rule.description}</p>
                    <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                      utm_campaign={rule.matchUtmCampaign || '*'} · utm_source={rule.matchUtmSource || '*'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Template: <strong className="text-slate-800 dark:text-slate-200 font-mono">{rule.templateIdToDispatch}</strong>
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                      Executions: {rule.triggerCount || 0}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTrigger(rule);
                        setIsTriggerModalOpen(true);
                      }}
                      className="p-1.5 bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg transition cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUtmTriggerRule(rule.id)}
                      className="p-1.5 bg-white dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TAB 5: LIVE CRM & MARKETING ANALYTICS                              */}
      {/* ------------------------------------------------------------------ */}
      {activeTab === 'analytics' && (
        <CrmLiveAnalyticsTab
          contacts={contacts}
          triggers={triggers}
          analytics={analytics}
          timeRange={timeRange}
          setTimeRange={setTimeRange}
          customStartDate={customStartDate}
          setCustomStartDate={setCustomStartDate}
          customEndDate={customEndDate}
          setCustomEndDate={setCustomEndDate}
          onOpenClearModal={() => setIsClearModalOpen(true)}
          onRestoreSeedData={handleRestoreSeedData}
        />
      )}

      {/* ================================================================== */}
      {/* SHARED 360° CONTACT DOSSIER MODAL                                  */}
      {/* ================================================================== */}
      {activeDossierContact && (
        <CrmContact360DossierModal
          contact={activeDossierContact}
          onClose={() => setDossierContactEmail(null)}
          onUpdated={loadAllData}
          availableTrucks={availableTrucks}
          scopeMode="master"
        />
      )}

      {/* ================================================================== */}
      {/* SHARED GOOGLE SHEETS & CUSTOM COLUMN EXPORT STUDIO                 */}
      {/* ================================================================== */}
      {isExportModalOpen && (
        <CrmSpreadsheetExportModal
          allContacts={contacts}
          filteredContacts={filteredContacts}
          selectedContactIds={selectedContactIds}
          onClose={() => setIsExportModalOpen(false)}
          titlePrefix="master_crm"
        />
      )}

      {/* ================================================================== */}
      {/* MODAL: ADD NEW CRM CONTACT                                         */}
      {/* ================================================================== */}
      {isAddContactOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateContact}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-lg">Add New Contact to Master CRM</h3>
              <button
                type="button"
                onClick={() => setIsAddContactOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder="Elena Rostova"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                  placeholder="elena@company.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(e.target.value)}
                  placeholder="(555) 555-0144"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company / Organization</label>
                <input
                  type="text"
                  value={newContactCompany}
                  onChange={(e) => setNewContactCompany(e.target.value)}
                  placeholder="Acme Tech Campus"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Role</label>
                <select
                  value={newContactRole}
                  onChange={(e) => setNewContactRole(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="GUEST_LEAD">GUEST LEAD</option>
                  <option value="FOODIE">FOODIE</option>
                  <option value="FOOD_TRUCK">FOOD TRUCK</option>
                  <option value="LOCATION_MANAGER">LOCATION MANAGER</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">VIP Tier</label>
                <select
                  value={newContactVipTier}
                  onChange={(e) => setNewContactVipTier(e.target.value as CrmVipTier)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="CORPORATE_BUYER">Corporate Buyer</option>
                  <option value="VIP_DINER">VIP Diner</option>
                  <option value="HIGH_VALUE_HOST">High-Value Host</option>
                  <option value="STANDARD">Standard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">City / Location</label>
                <input
                  type="text"
                  value={newContactLocation}
                  onChange={(e) => setNewContactLocation(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Initial CRM Notes</label>
              <textarea
                rows={3}
                value={newContactNotes}
                onChange={(e) => setNewContactNotes(e.target.value)}
                placeholder="Notes on catering needs, dietary requests, or account context..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddContactOpen(false)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm transition"
              >
                Create Contact
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: MERGE DUPLICATE CONTACTS                                    */}
      {/* ================================================================== */}
      {isMergeModalOpen && selectedContactObjects.length >= 2 && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <GitMerge className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-lg">Merge Duplicate CRM Contacts</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMergeModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Select the primary contact record below. All catering leads, winning bids, followed food trucks, tags, and CRM notes from the other selected contacts will be consolidated into the primary record.
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {selectedContactObjects.map((c) => (
                <label
                  key={c.id}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                    primaryMergeContactId === c.id
                      ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">{c.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {c.email} · {c.cateringLeadsCount} leads · {c.followedTrucksCount} trucks followed
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="primaryMerge"
                    checked={primaryMergeContactId === c.id}
                    onChange={() => setPrimaryMergeContactId(c.id)}
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsMergeModalOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExecutingBulk}
                onClick={handleExecuteMergeContacts}
                className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm transition"
              >
                {isExecutingBulk ? 'Merging...' : 'Confirm & Merge Contacts'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Clear Analytics Confirmation */}
      {isClearModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl">
            <div className="flex items-center space-x-3 text-rose-600 dark:text-rose-400 border-b border-slate-200 dark:border-slate-800 pb-3">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="font-bold text-slate-900 dark:text-white text-lg">Reset Campaign Analytics Data</h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This action will reset campaign logs and test metrics in Firestore while preserving active core customer accounts and catering requests.
            </p>

            <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl text-xs space-y-1 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">
                To confirm, type <strong className="text-rose-600 dark:text-amber-400">RESET ANALYTICS</strong> below:
              </span>
              <input
                type="text"
                value={clearConfirmText}
                onChange={(e) => setClearConfirmText(e.target.value)}
                placeholder="RESET ANALYTICS"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-500 mt-2 font-mono"
              />
            </div>

            <div className="flex items-center space-x-3 pt-2">
              <button
                onClick={() => setIsClearModalOpen(false)}
                className="w-1/2 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAnalyticsConfirm}
                disabled={clearConfirmText !== 'RESET ANALYTICS' || isClearing}
                className="w-1/2 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer text-xs flex items-center justify-center space-x-2"
              >
                {isClearing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>Reset Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Single Contact Quick Email (Template Gallery + Custom + Native Mailto) */}
      {selectedContact && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-5 bg-slate-50/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg flex items-center gap-2">
                  <Mail className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <span>Quick Email to {selectedContact.name}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                  To: {selectedContact.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="px-5 pt-4 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setQuickModalMode('TEMPLATES')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    quickModalMode === 'TEMPLATES'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Template Gallery ({QUICK_EMAIL_TEMPLATES.length + templates.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickModalMode('CUSTOM');
                    setQuickSelectedTemplateId(null);
                    setQuickSelectedIsStudio(false);
                    setQuickHtmlBody('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    quickModalMode === 'CUSTOM'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Write Custom Email
                </button>
              </div>

              <a
                href={buildNativeMailtoUrl({
                  to: selectedContact.email,
                  subject: quickSubject,
                  body: quickBody
                })}
                className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap"
                title="Open directly in your phone or PC default email client"
              >
                <MailOpen className="w-3.5 h-3.5" />
                <span>Open in Native Email App</span>
              </a>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {quickModalMode === 'TEMPLATES' && (
                <div className="space-y-4">
                  {/* Quick Personal Email Templates */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Quick Email Templates (1-Click Personal)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {QUICK_EMAIL_TEMPLATES.map((tpl) => {
                        const active = quickSelectedTemplateId === tpl.id && !quickSelectedIsStudio;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleSelectQuickTemplate(tpl)}
                            className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                              active
                                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500'
                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{tpl.name}</span>
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700 shrink-0">
                                {tpl.category}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                              {tpl.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Branded Studio Templates */}
                  {templates.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Branded HTML Studio Templates ({templates.length})
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {templates.map((tpl) => {
                          const active = quickSelectedTemplateId === tpl.id && quickSelectedIsStudio;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => handleSelectStudioTemplateForQuickEmail(tpl)}
                              className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer shrink-0 max-w-[200px] ${
                                active
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                              }`}
                            >
                              <div className="text-xs font-bold truncate">{tpl.name}</div>
                              <div className={`text-[10px] truncate ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                                {tpl.category.replace(/_/g, ' ')}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Subject & Message Editor / Preview */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Subject</label>
                  <input
                    type="text"
                    value={quickSubject}
                    onChange={(e) => setQuickSubject(e.target.value)}
                    placeholder="Enter subject line..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {quickSelectedIsStudio && quickHtmlBody ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Branded HTML Preview
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickSelectedIsStudio(false);
                          setQuickHtmlBody('');
                        }}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Switch to Plain Text Editor
                      </button>
                    </div>
                    <iframe
                      title="Quick Email Studio Preview"
                      sandbox=""
                      srcDoc={quickHtmlBody}
                      className="w-full bg-white rounded-xl border border-slate-200 dark:border-slate-800"
                      style={{ minHeight: '280px' }}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Message Body
                    </label>
                    <textarea
                      rows={6}
                      value={quickBody}
                      onChange={(e) => setQuickBody(e.target.value)}
                      placeholder="Write your message here..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 leading-relaxed"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Footer Send Actions */}
            <div className="p-4 sm:px-5 bg-slate-50/90 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800">
              {quickSuccess ? (
                <div className="bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 p-3 rounded-xl text-xs font-bold text-center">
                  Email Dispatched Successfully to {selectedContact.email}!
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <a
                    href={buildNativeMailtoUrl({
                      to: selectedContact.email,
                      subject: quickSubject,
                      body: quickBody
                    })}
                    className="px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-emerald-600 text-slate-700 dark:text-slate-200 hover:text-white border border-slate-200 dark:border-slate-700 font-bold text-xs rounded-xl transition inline-flex items-center justify-center gap-2"
                  >
                    <MailOpen className="w-4 h-4" />
                    <span>Send in Native Email Program</span>
                  </a>
                  <button
                    type="button"
                    disabled={isSendingQuick}
                    onClick={handleSendQuickMessage}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSendingQuick ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{isSendingQuick ? 'Sending...' : 'Send via Platform Email'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Per-User Automation Controls */}
      {automationContact && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-lg">User Automation Settings</h3>
              <button onClick={() => setAutomationContact(null)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                ✕
              </button>
            </div>

            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{automationContact.name}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{automationContact.email}</div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Automation Active State</label>
              <button
                type="button"
                onClick={() => setAutomationActive(!automationActive)}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                  automationActive
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/40'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <span>{automationActive ? 'Automations Enabled' : 'Automations Paused'}</span>
                {automationActive ? <ToggleRight className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /> : <ToggleLeft className="w-5 h-5 text-slate-400 dark:text-slate-500" />}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Assigned Drip Sequence</label>
              <select
                value={assignedDrip}
                onChange={(e) => setAssignedDrip(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="DINER_WELCOME">Diner Welcome Drip</option>
                <option value="CATERING_NURTURE">Catering Lead Nurture Drip</option>
                <option value="VIP_CORPORATE_CONCIERGE">VIP Corporate Concierge Drip</option>
                <option value="VENDOR_PERMITTING">Vendor Onboarding &amp; Permit Alert Drip</option>
                <option value="LOCATION_HOST_WELCOME">Property Host Onboarding Drip</option>
              </select>
            </div>

            <button
              onClick={handleSaveUserAutomation}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              Save Automation Settings
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Template CMS Editor */}
      {isTemplateModalOpen && editingTemplate && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveTemplateCMS} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-lg">Marketing Template Editor</h3>
              <button type="button" onClick={() => setIsTemplateModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Template Name</label>
                <input
                  type="text"
                  required
                  value={editingTemplate.name}
                  onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category Tag</label>
                <input
                  type="text"
                  required
                  value={editingTemplate.category}
                  onChange={(e) => setEditingTemplate({ ...editingTemplate, category: e.target.value as any })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Default Email Subject</label>
              <input
                type="text"
                required
                value={editingTemplate.defaultSubject}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, defaultSubject: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">HTML Body Content</label>
              <textarea
                rows={8}
                required
                value={editingTemplate.htmlBody}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, htmlBody: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">SMS Text Alert Body</label>
              <textarea
                rows={3}
                required
                value={editingTemplate.smsBody}
                onChange={(e) => setEditingTemplate({ ...editingTemplate, smsBody: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              Save Template to Firestore
            </button>
          </form>
        </div>
      )}

      {/* MODAL: UTM Trigger Editor */}
      {isTriggerModalOpen && editingTrigger && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveUtmTriggerRule} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-lg">Automated UTM Trigger Rule Editor</h3>
              <button type="button" onClick={() => setIsTriggerModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Rule Name</label>
              <input
                type="text"
                required
                value={editingTrigger.ruleName}
                onChange={(e) => setEditingTrigger({ ...editingTrigger, ruleName: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Match utm_source</label>
                <input
                  type="text"
                  value={editingTrigger.matchUtmSource || ''}
                  onChange={(e) => setEditingTrigger({ ...editingTrigger, matchUtmSource: e.target.value })}
                  placeholder="e.g. linkedin"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Match utm_campaign</label>
                <input
                  type="text"
                  value={editingTrigger.matchUtmCampaign || ''}
                  onChange={(e) => setEditingTrigger({ ...editingTrigger, matchUtmCampaign: e.target.value })}
                  placeholder="e.g. corporate"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Match utm_medium</label>
                <input
                  type="text"
                  value={editingTrigger.matchUtmMedium || ''}
                  onChange={(e) => setEditingTrigger({ ...editingTrigger, matchUtmMedium: e.target.value })}
                  placeholder="e.g. cpc"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Dispatched Marketing Template</label>
              <select
                value={editingTrigger.templateIdToDispatch}
                onChange={(e) => setEditingTrigger({ ...editingTrigger, templateIdToDispatch: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 rounded-xl">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Rule Active Status</span>
              <button
                type="button"
                onClick={() => setEditingTrigger({ ...editingTrigger, active: !editingTrigger.active })}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${editingTrigger.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}
              >
                {editingTrigger.active ? 'Active' : 'Inactive'}
              </button>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition cursor-pointer shadow-sm"
            >
              Save Trigger Rule to Firestore
            </button>
          </form>
        </div>
      )}

      {/* QUICK SEND TEST EMAIL MODAL */}
      {isTestEmailModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl relative text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-200 dark:border-emerald-500/30">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Send Test Email</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Verify live outbound messaging</p>
                </div>
              </div>
              <button
                onClick={() => setIsTestEmailModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Dispatches a live test email through your configured messaging gateway (Brevo, custom SMTP, Resend, or SendGrid) to verify delivery.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Recipient Email Address
                </label>
                <input
                  type="email"
                  value={testEmailRecipient}
                  onChange={(e) => setTestEmailRecipient(e.target.value)}
                  placeholder="your-email@example.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="button"
                onClick={handleExecuteSendTestEmail}
                disabled={isSendingTestEmail}
                className="w-full flex items-center justify-center space-x-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isSendingTestEmail ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Dispatching Test Email...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send Test Email Now</span>
                  </>
                )}
              </button>

              {testEmailFeedback && (
                <div
                  className={`p-3.5 rounded-xl text-xs flex items-start space-x-2.5 border ${
                    testEmailFeedback.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-200 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/80 border-rose-200 dark:border-rose-500/50 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {testEmailFeedback.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 flex-1">
                    <p className="font-semibold text-sm">{testEmailFeedback.message}</p>
                    {testEmailFeedback.provider && (
                      <p className="text-slate-600 dark:text-slate-400">
                        Provider: <span className="font-mono text-slate-900 dark:text-slate-200">{testEmailFeedback.provider}</span>
                      </p>
                    )}
                    {testEmailFeedback.messageId && (
                      <p className="text-slate-600 dark:text-slate-400">
                        Message ID: <span className="font-mono text-emerald-700 dark:text-emerald-300">{testEmailFeedback.messageId}</span>
                      </p>
                    )}
                    {testEmailFeedback.guidance && (
                      <p className="text-amber-700 dark:text-amber-300/95 mt-1 border-t border-slate-200 dark:border-slate-800 pt-1">
                        <strong>Action Needed:</strong> {testEmailFeedback.guidance}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
