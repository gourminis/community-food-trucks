import React, { useState, useEffect } from 'react';
import {
  X, Mail, MailOpen, MapPin, Award, Truck,
  Send, CheckCircle2, Save, RefreshCw, ChevronDown,
  ChevronUp, Briefcase, Lock, Unlock, ExternalLink, RotateCcw
} from 'lucide-react';
import { buildNativeMailtoUrl } from '../../data/crmCampaignPresets';
import {
  CrmContact,
  CrmVipTier,
  CrmCateringLeadSummary,
  TruckCrmSettings,
  updateCrmContactRecord,
  updateTruckScopedCrmContactRecord,
  resetTruckScopedCrmContactRecord,
  toggleContactTruckSubscription,
  dispatchBroadcastCampaign,
  generateCrmDelimitedExport,
  CRM_EXPORT_COLUMNS
} from '../../services/masterCrmService';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { ControlledAddressField } from '../common/ControlledAddressField';
import { PhoneInputMask } from '../common/PhoneInputMask';
import { formatPhoneNumber } from '../../utils/phoneFormatter';

interface CrmContact360DossierModalProps {
  contact: CrmContact;
  onClose: () => void;
  onUpdated: () => void;
  availableTrucks?: Array<{ id: string; name: string; cuisine?: string }>;
  scopeMode?: 'master' | 'truck_owner';
  scopedTruckId?: string;
  scopedTruckName?: string;
  truckCrmSettings?: TruckCrmSettings | null;
  onSaveTruckCrmSettings?: (updates: Partial<TruckCrmSettings>) => Promise<void>;
  onOpenManualLeadsTab?: () => void;
  onOpenDripBuilderTab?: () => void;
}

const fmtMoney = (n?: number | null) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CrmContact360DossierModal: React.FC<CrmContact360DossierModalProps> = ({
  contact,
  onClose,
  onUpdated,
  availableTrucks = [],
  scopeMode = 'master',
  scopedTruckId,
  scopedTruckName,
  truckCrmSettings,
  onSaveTruckCrmSettings,
  onOpenManualLeadsTab,
  onOpenDripBuilderTab
}) => {
  const isTruckOwner = scopeMode === 'truck_owner';

  const [activeTab, setActiveTab] = useState<'overview' | 'catering_bids' | 'followed_trucks' | 'reviews_comms'>('catering_bids');

  // Editable Profile State
  const [name, setName] = useState(contact.name);
  const [phone, setPhone] = useState(formatPhoneNumber(contact.phone || ''));
  const [role, setRole] = useState<CrmContact['role']>(contact.role);
  const [vipTier, setVipTier] = useState<CrmVipTier>(contact.vipTier || 'STANDARD');
  const [companyOrTruckName, setCompanyOrTruckName] = useState(contact.companyOrTruckName || '');
  const [location, setLocation] = useState(contact.location || '');
  const [isAddressUnlocked, setIsAddressUnlocked] = useState(false);
  const [assignedDripSequence, setAssignedDripSequence] = useState(
    contact.assignedDripSequence || (isTruckOwner ? 'DINER_WELCOME' : 'CATERING_NURTURE')
  );
  const [automationEnabled, setAutomationEnabled] = useState(contact.automationEnabled !== false);
  const [adminNotes, setAdminNotes] = useState(contact.adminNotes || '');
  const [tags, setTags] = useState<string[]>(contact.tags || []);
  const [newTagInput, setNewTagInput] = useState('');
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(contact.dietaryPreferences || []);
  const [hasLocalEdits, setHasLocalEdits] = useState<boolean>(Boolean(contact.hasTruckLocalEdits));

  const [isSaving, setIsSaving] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Expanded Catering RFP Cards
  const [expandedLeadIds, setExpandedLeadIds] = useState<string[]>(
    contact.cateringLeads.map((l) => l.requestId)
  );

  // Direct Message Composer State
  const buildInitialSubject = () => {
    if (truckCrmSettings?.defaultDirectEmailSubject) {
      return truckCrmSettings.defaultDirectEmailSubject
        .replace(/\{\{clientName\}\}/g, contact.name)
        .replace(/\{\{truckName\}\}/g, scopedTruckName || 'our food truck');
    }
    return isTruckOwner && scopedTruckName
      ? `Follow-up from ${scopedTruckName}`
      : `Follow-up regarding your Community Food Trucks catering event`;
  };

  const buildInitialBody = () => {
    if (truckCrmSettings?.defaultDirectMessageBody) {
      return truckCrmSettings.defaultDirectMessageBody
        .replace(/\{\{clientName\}\}/g, contact.name)
        .replace(/\{\{truckName\}\}/g, scopedTruckName || 'our food truck');
    }
    return `Hi ${contact.name},\n\nThank you for connecting with ${scopedTruckName || 'us'}! We wanted to follow up on your catering plans and share our upcoming schedule.`;
  };

  const [msgChannel, setMsgChannel] = useState<'EMAIL' | 'SMS'>('EMAIL');
  const [msgSubject, setMsgSubject] = useState(buildInitialSubject);
  const [msgBody, setMsgBody] = useState(buildInitialBody);
  const [isSendingMsg, setIsSendingMsg] = useState(false);
  const [isSavingDefaultTemplate, setIsSavingDefaultTemplate] = useState(false);

  // Subscription toggle loading
  const [togglingTruckId, setTogglingTruckId] = useState<string | null>(null);

  useEffect(() => {
    setName(contact.name);
    setPhone(formatPhoneNumber(contact.phone || ''));
    setRole(contact.role);
    setVipTier(contact.vipTier || 'STANDARD');
    setCompanyOrTruckName(contact.companyOrTruckName || '');
    setLocation(contact.location || '');
    setIsAddressUnlocked(false); // Always locked by default on load so address lookup never pops up automatically
    setAssignedDripSequence(
      contact.assignedDripSequence || (isTruckOwner ? 'DINER_WELCOME' : 'CATERING_NURTURE')
    );
    setAutomationEnabled(contact.automationEnabled !== false);
    setAdminNotes(contact.adminNotes || '');
    setTags(contact.tags || []);
    setDietaryPreferences(contact.dietaryPreferences || []);
    setHasLocalEdits(Boolean(contact.hasTruckLocalEdits));
    setExpandedLeadIds(contact.cateringLeads.map((l) => l.requestId));
    setMsgSubject(buildInitialSubject());
    setMsgBody(buildInitialBody());
  }, [contact, truckCrmSettings]);

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setFeedbackBanner(null);
    try {
      const formattedPhone = formatPhoneNumber(phone);
      setPhone(formattedPhone);

      if (isTruckOwner && scopedTruckId) {
        // Save strictly to truck-scoped CRM collection (`truck_crm_contacts`) without mutating global user profile
        await updateTruckScopedCrmContactRecord(scopedTruckId, contact.id, contact.email, {
          name,
          phone: formattedPhone,
          vipTier,
          companyOrTruckName,
          location,
          assignedDripSequence,
          automationEnabled,
          adminNotes,
          tags,
          dietaryPreferences
        });
        setHasLocalEdits(true);
        setFeedbackBanner({
          type: 'success',
          message: `Saved to ${scopedTruckName || 'Truck'} CRM (local truck copy — global user profile untouched).`
        });
      } else {
        // Super Admin saves to master CRM
        await updateCrmContactRecord(contact.id, contact.email, {
          name,
          phone: formattedPhone,
          role,
          vipTier,
          companyOrTruckName,
          location,
          assignedDripSequence,
          automationEnabled,
          adminNotes,
          tags,
          dietaryPreferences
        });
        setFeedbackBanner({ type: 'success', message: 'Contact profile saved to Master CRM.' });
      }
      setIsAddressUnlocked(false);
      onUpdated();
    } catch (err: any) {
      setFeedbackBanner({ type: 'error', message: err?.message || 'Failed to save contact changes.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetTruckLocalEdits = async () => {
    if (!isTruckOwner || !scopedTruckId) return;
    setIsSaving(true);
    setFeedbackBanner(null);
    try {
      await resetTruckScopedCrmContactRecord(scopedTruckId, contact.email, contact.id);
      setHasLocalEdits(false);
      setFeedbackBanner({
        type: 'success',
        message: 'Reverted truck-specific edits back to the original user profile.'
      });
      onUpdated();
    } catch (err: any) {
      setFeedbackBanner({ type: 'error', message: err?.message || 'Failed to reset local edits.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsDefaultMessageTemplate = async () => {
    if (!onSaveTruckCrmSettings) return;
    setIsSavingDefaultTemplate(true);
    setFeedbackBanner(null);
    try {
      // Convert contact's specific name back to {{clientName}} token so it works dynamically for all contacts
      const tokenizedSubject = msgSubject.replace(new RegExp(contact.name, 'gi'), '{{clientName}}');
      const tokenizedBody = msgBody.replace(new RegExp(contact.name, 'gi'), '{{clientName}}');
      await onSaveTruckCrmSettings({
        defaultDirectEmailSubject: tokenizedSubject,
        defaultDirectMessageBody: tokenizedBody
      });
      setFeedbackBanner({
        type: 'success',
        message: 'Default Direct Message template updated for all contacts.'
      });
    } catch (err: any) {
      setFeedbackBanner({
        type: 'error',
        message: err?.message || 'Failed to save default message template.'
      });
    } finally {
      setIsSavingDefaultTemplate(false);
    }
  };

  const handleAddTag = () => {
    const clean = newTagInput.trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags([...tags, clean]);
    }
    setNewTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const toggleDietary = (item: string) => {
    if (dietaryPreferences.includes(item)) {
      setDietaryPreferences(dietaryPreferences.filter((d) => d !== item));
    } else {
      setDietaryPreferences([...dietaryPreferences, item]);
    }
  };

  const toggleExpandLead = (id: string) => {
    if (expandedLeadIds.includes(id)) {
      setExpandedLeadIds(expandedLeadIds.filter((x) => x !== id));
    } else {
      setExpandedLeadIds([...expandedLeadIds, id]);
    }
  };

  const handleAwardExistingBid = async (
    lead: CrmCateringLeadSummary,
    bidId: string,
    truckId: string,
    truckName: string,
    amount: number
  ) => {
    if (isTruckOwner) return; // Strictly locked to Super Admin
    setIsSaving(true);
    setFeedbackBanner(null);
    try {
      await setDoc(
        doc(db, 'cateringRequests', lead.requestId),
        {
          status: 'AWARDED',
          awardedBidId: bidId,
          winningTruckId: truckId,
          winningTruckName: truckName,
          winningBidAmount: amount,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'catering_requests', lead.requestId),
        {
          status: 'AWARDED',
          awardedBidId: bidId,
          winningTruckId: truckId,
          winningTruckName: truckName,
          winningBidAmount: amount,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      ).catch(() => {});
      await setDoc(
        doc(db, 'cateringBids', bidId),
        {
          status: 'SELECTED',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      setFeedbackBanner({ type: 'success', message: `Awarded bid ($${amount.toLocaleString()}) to ${truckName}.` });
      onUpdated();
    } catch (err: any) {
      setFeedbackBanner({ type: 'error', message: err?.message || 'Failed to award bid.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleSubscription = async (truckId: string, truckName: string, currentlyFollowing: boolean) => {
    setTogglingTruckId(truckId);
    setFeedbackBanner(null);
    try {
      await toggleContactTruckSubscription(contact.email, truckId, truckName, !currentlyFollowing, contact.uid);
      setFeedbackBanner({
        type: 'success',
        message: !currentlyFollowing
          ? `${contact.name} is now following ${truckName}.`
          : `Unfollowed ${truckName} for ${contact.name}.`
      });
      onUpdated();
    } catch (err: any) {
      setFeedbackBanner({ type: 'error', message: err?.message || 'Failed to update truck subscription.' });
    } finally {
      setTogglingTruckId(null);
    }
  };

  const handleSendDirectMessage = async () => {
    setIsSendingMsg(true);
    setFeedbackBanner(null);
    try {
      const resolvedBody = msgBody
        .replace(/\{\{clientName\}\}/g, contact.name)
        .replace(/\{\{winningTruck\}\}/g, contact.winningTruckNames[0] || scopedTruckName || 'our food truck');
      await dispatchBroadcastCampaign(
        {
          title: `Direct Profile Message to ${contact.name}`,
          targetRole: 'ALL',
          selectedContactIds: [contact.id],
          channel: msgChannel,
          subject: msgSubject.replace(/\{\{clientName\}\}/g, contact.name),
          emailHtml: `<div style="font-family:sans-serif;line-height:1.6;">${resolvedBody.replace(/\n/g, '<br/>')}</div>`,
          smsMessage: resolvedBody
        },
        [contact]
      );
      setFeedbackBanner({ type: 'success', message: `${msgChannel} dispatched to ${contact.name}.` });
    } catch (err: any) {
      setFeedbackBanner({ type: 'error', message: err?.message || 'Failed to send message.' });
    } finally {
      setIsSendingMsg(false);
    }
  };

  const handleExportSingleContactCsv = () => {
    const allowedExportKeys = isTruckOwner
      ? CRM_EXPORT_COLUMNS.filter((c) => c.key !== 'followedTrucksList' && c.key !== 'followedTrucksCount' && c.key !== 'favoriteDish').map((c) => c.key)
      : CRM_EXPORT_COLUMNS.map((c) => c.key);
    const csv = generateCrmDelimitedExport(
      [contact],
      allowedExportKeys,
      { delimiter: ',', rawNumbersForFormulas: false, expandMode: 'ONE_ROW_PER_CATERING_LEAD' }
    );
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `profile_${contact.email.replace(/[^a-z0-9]/gi, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Resolve available VIP tiers (Custom per-truck tiers for truck owners, or standard platform tiers)
  const availableVipTiers =
    isTruckOwner && truckCrmSettings?.customVipTiers && truckCrmSettings.customVipTiers.length > 0
      ? truckCrmSettings.customVipTiers
      : [
          { id: 'STANDARD', label: 'Standard', color: 'sky' as const },
          { id: 'VIP_DINER', label: 'VIP Diner', color: 'amber' as const },
          { id: 'CORPORATE_BUYER', label: 'Corporate Buyer', color: 'purple' as const },
          { id: 'HIGH_VALUE_HOST', label: 'High-Value Property Host', color: 'emerald' as const },
          { id: 'FLEET_PARTNER', label: 'Fleet Partner', color: 'indigo' as const }
        ];

  const currentVipTierLabel =
    availableVipTiers.find((t) => t.id === vipTier)?.label || String(vipTier).replace(/_/g, ' ');

  // Resolve available Drip Sequences
  const availableDripSequences =
    isTruckOwner && truckCrmSettings?.dripSequences && truckCrmSettings.dripSequences.length > 0
      ? truckCrmSettings.dripSequences.map((seq) => ({
          id: seq.id,
          label: `${seq.name} (${seq.delayDays === 0 ? 'Instant' : `Day +${seq.delayDays}`})`
        }))
      : [
          { id: 'CATERING_NURTURE', label: 'Catering Lead Nurture Drip' },
          { id: 'DINER_WELCOME', label: 'Diner Welcome & Perks Drip' },
          { id: 'VIP_CORPORATE_CONCIERGE', label: 'VIP Corporate Concierge Drip' },
          { id: 'VENDOR_PERMITTING', label: 'Vendor Onboarding & Permit Drip' },
          { id: 'LOCATION_HOST_WELCOME', label: 'Property Host Onboarding Drip' }
        ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Top Profile Header */}
        <div className="p-5 sm:p-6 bg-slate-50/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-sm">
              {name ? name.charAt(0).toUpperCase() : 'C'}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">{name}</h2>
                {isTruckOwner && hasLocalEdits && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/50 text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase tracking-wider"
                    title="You have customized this contact in your truck CRM. The global user profile remains unchanged."
                  >
                    <span>User Edited</span>
                    <button
                      type="button"
                      onClick={handleResetTruckLocalEdits}
                      className="ml-1 text-rose-600 dark:text-rose-200 hover:text-rose-900 dark:hover:text-white underline cursor-pointer"
                      title="Revert to global user profile"
                    >
                      <RotateCcw className="w-2.5 h-2.5 inline" />
                    </button>
                  </span>
                )}
                {!isTruckOwner && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                    {role.replace(/_/g, ' ')}
                  </span>
                )}
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {currentVipTierLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                <span className="font-mono text-slate-700 dark:text-slate-300">{contact.email}</span>
                {phone && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono">{formatPhoneNumber(phone)}</span>
                  </>
                )}
                {location && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span>{location}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={buildNativeMailtoUrl({
                to: contact.email,
                subject: msgSubject,
                body: msgBody
              })}
              className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white text-xs font-semibold rounded-xl border border-emerald-200 dark:border-emerald-500/30 transition inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
              title="Open directly in your phone or PC email app"
            >
              <MailOpen className="w-3.5 h-3.5" />
              <span>Native Email App</span>
            </a>
            <button
              type="button"
              onClick={handleExportSingleContactCsv}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 transition cursor-pointer whitespace-nowrap shadow-xs"
            >
              Export Contact CSV
            </button>
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={isSaving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-sm"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
              aria-label="Close Profile"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Relational KPI Strip */}
        <div
          className={`grid grid-cols-2 ${
            isTruckOwner ? 'sm:grid-cols-4' : 'sm:grid-cols-5'
          } divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-left`}
        >
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isTruckOwner ? 'Dispatched / Direct Leads' : 'Catering Leads Submitted'}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {contact.cateringLeadsCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {contact.wonBidsCount} Awarded / Won
            </div>
          </div>

          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Winning Bid Volume</div>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
              ${fmtMoney(contact.totalWinningBidValue)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {contact.winningTruckNames.length > 0
                ? `Won by: ${contact.winningTruckNames.join(', ')}`
                : 'No awarded bids yet'}
            </div>
          </div>

          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Realized / Lifetime Value</div>
            <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400 font-mono tabular-nums mt-0.5">
              ${fmtMoney(contact.lifetimeSpend)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
              Paid: ${fmtMoney(contact.realizedPaidSpend)}
            </div>
          </div>

          {!isTruckOwner && (
            <div className="p-3.5 sm:p-4">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Followed Food Trucks</div>
              <div className="text-xl font-bold text-sky-600 dark:text-sky-400 font-mono tabular-nums mt-0.5">
                {contact.followedTrucksCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {contact.followedTrucks.length > 0
                  ? contact.followedTrucks.map((f) => f.truckName).join(', ')
                  : 'None subscribed'}
              </div>
            </div>
          )}

          <div className="p-3.5 sm:p-4 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Diner Reviews</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {contact.reviewsCount} {contact.averageRatingGiven ? `(${contact.averageRatingGiven}★)` : ''}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {isTruckOwner
                ? contact.isFollowingThisTruck
                  ? `Follows ${scopedTruckName || 'Your Truck'}`
                  : 'Catering / Event Contact'
                : `Source: ${contact.utmSource || 'direct'}`}
            </div>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedbackBanner && (
          <div
            className={`px-6 py-2.5 text-xs font-semibold flex items-center justify-between border-b ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
            }`}
          >
            <span>{feedbackBanner.message}</span>
            <button onClick={() => setFeedbackBanner(null)} className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer">
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 pt-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('catering_bids')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'catering_bids'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Catering Leads &amp; Winning Bids ({contact.cateringLeadsCount})
          </button>

          {!isTruckOwner && (
            <button
              type="button"
              onClick={() => setActiveTab('followed_trucks')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'followed_trucks'
                  ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Followed Food Trucks ({contact.followedTrucksCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Profile &amp; CRM Attributes
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reviews_comms')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'reviews_comms'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Reviews ({contact.reviewsCount}) &amp; Direct Message
          </button>
        </div>

        {/* Scrollable Tab Viewport */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/40 dark:bg-slate-900">
          {/* ================================================================= */}
          {/* TAB 1: CATERING LEADS, COMPETING BIDS & WINNING BID ATTRIBUTION   */}
          {/* ================================================================= */}
          {activeTab === 'catering_bids' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Catering Inquiries, Competing Proposals &amp; Winning Bids
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isTruckOwner
                      ? `Showing catering RFPs dispatched to or won by ${scopedTruckName || 'your food truck'} for ${contact.name}.`
                      : `Complete history of every catering RFP and direct lead submitted by ${contact.name}, which truck won the bid, and the exact contract amount.`}
                  </p>
                </div>

                {onOpenManualLeadsTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenManualLeadsTab();
                    }}
                    className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Manual Catering Leads Tab</span>
                  </button>
                )}
              </div>

              {contact.cateringLeads.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <Briefcase className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {isTruckOwner
                      ? `No Catering Leads Dispatched or Awarded to ${scopedTruckName || 'Your Truck'} Yet`
                      : 'No Catering Leads Submitted Yet'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {isTruckOwner
                      ? 'When a Super Admin dispatches a marketplace RFP to your truck or this client submits a direct QR catering inquiry to your truck, it will appear here.'
                      : 'This contact has not submitted any catering RFPs or direct event inquiries yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {contact.cateringLeads.map((lead) => {
                    const isExpanded = expandedLeadIds.includes(lead.requestId);
                    const hasWinner = Boolean(lead.winningTruckName);

                    return (
                      <div
                        key={lead.requestId}
                        className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
                      >
                        {/* Lead Summary Row */}
                        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono text-slate-500 dark:text-slate-400">{lead.eventDate}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  hasWinner
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                    : lead.status === 'CANCELLED'
                                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {hasWinner ? 'AWARDED / WON' : lead.status}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {lead.sourceType === 'RFP' ? 'Dispatched Marketplace RFP' : 'Direct Truck Lead'}
                              </span>
                              {lead.invoiceNumber && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  <span className="font-mono text-sky-600 dark:text-sky-400 font-medium">
                                    Invoice #{lead.invoiceNumber} ({lead.invoiceStatus})
                                  </span>
                                </>
                              )}
                            </div>

                            <h4 className="text-base font-bold text-slate-900 dark:text-white">{lead.eventTitle}</h4>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span>{lead.eventAddress}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">{lead.headcount} Guests</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-mono tabular-nums">
                                Client Budget: ${fmtMoney(lead.budgetAmount)}
                              </span>
                            </div>
                          </div>

                          {/* Winning Bid Highlight Box */}
                          <div className="flex flex-wrap items-center gap-2.5">
                            {hasWinner ? (
                              <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 text-left">
                                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Winning Food Truck &amp; Bid
                                </div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                  {lead.winningTruckName}
                                </div>
                                <div className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  ${fmtMoney(lead.winningBidAmount || lead.budgetAmount)}
                                  {lead.winningPerPersonRate ? (
                                    <span className="text-xs font-normal text-emerald-600 dark:text-emerald-300/80 ml-1.5">
                                      (${fmtMoney(lead.winningPerPersonRate)}/guest)
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            ) : (
                              <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left">
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">Winning Bid Status</div>
                                <div className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                                  Awaiting Award ({lead.competingBidsCount} Bid{lead.competingBidsCount === 1 ? '' : 's'})
                                </div>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => toggleExpandLead(lead.requestId)}
                              className="p-2 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer transition"
                              title="Toggle Proposals Breakdown"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {/* Expandable Bids Table */}
                        {isExpanded && (
                          <div className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                Submitted Food Truck Bids ({lead.allBids.length})
                              </span>
                              {lead.totalPaidAmount ? (
                                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                  Realized Invoice Payment: ${fmtMoney(lead.totalPaidAmount)}
                                </span>
                              ) : null}
                            </div>

                            {lead.allBids.length === 0 ? (
                              <div className="text-xs text-slate-500 py-2">
                                No individual bid documents recorded for this request yet.
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                      <th className="py-2 pr-4 font-semibold">Food Truck</th>
                                      <th className="py-2 px-4 text-right font-semibold">Bid Amount</th>
                                      <th className="py-2 px-4 text-right font-semibold">Per Guest</th>
                                      <th className="py-2 px-4 font-semibold">Status</th>
                                      <th className="py-2 px-4 font-semibold">Proposal Notes</th>
                                      {!isTruckOwner && <th className="py-2 pl-4 text-right font-semibold">Action</th>}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                                    {lead.allBids.map((bid) => {
                                      const isWinner =
                                        bid.isWinningBid ||
                                        bid.status === 'SELECTED' ||
                                        (lead.winningBidId && bid.bidId === lead.winningBidId);
                                      return (
                                        <tr
                                          key={bid.bidId}
                                          className={isWinner ? 'bg-emerald-50/80 dark:bg-emerald-500/10' : ''}
                                        >
                                          <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-white">
                                            {bid.truckName}
                                            {isWinner && (
                                              <span className="ml-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                                ★ WINNING BID
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                            ${fmtMoney(bid.totalBidAmount)}
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                            {bid.perPersonRate ? `$${fmtMoney(bid.perPersonRate)}/pp` : '—'}
                                          </td>
                                          <td className="py-2.5 px-4">
                                            <span
                                              className={`font-semibold ${
                                                isWinner
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : bid.status === 'REJECTED'
                                                  ? 'text-slate-400 dark:text-slate-500'
                                                  : 'text-amber-600 dark:text-amber-400'
                                              }`}
                                            >
                                              {isWinner ? 'WON / SELECTED' : bid.status}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                                            {bid.proposalNotes || '—'}
                                          </td>
                                          {!isTruckOwner && (
                                            <td className="py-2.5 pl-4 text-right">
                                              {!isWinner && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleAwardExistingBid(
                                                      lead,
                                                      bid.bidId,
                                                      bid.truckId,
                                                      bid.truckName,
                                                      bid.totalBidAmount
                                                    )
                                                  }
                                                  className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold rounded-lg transition cursor-pointer"
                                                >
                                                  Mark as Winner
                                                </button>
                                              )}
                                            </td>
                                          )}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: FOLLOWED FOOD TRUCKS (SUPER ADMIN ONLY)                    */}
          {/* ================================================================= */}
          {!isTruckOwner && activeTab === 'followed_trucks' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Food Trucks Followed by {contact.name} ({contact.followedTrucksCount})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  View every food truck this user follows for location and menu alerts, or toggle their subscriptions across the fleet.
                </p>
              </div>

              {contact.followedTrucks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <Truck className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto" />
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Not Following Any Food Trucks Yet</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use the fleet directory below to subscribe {contact.name} to food truck updates.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {contact.followedTrucks.map((ft) => (
                    <div
                      key={ft.subscriptionId || ft.truckId}
                      className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white text-sm">{ft.truckName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {ft.cuisine || 'Food Truck'} · Subscribed {ft.subscribedAt.split('T')[0]}
                        </div>
                        <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          {ft.notifyOnLocationUpdate ? 'Location Push Alerts On' : 'Email Digest Only'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={togglingTruckId === ft.truckId}
                        onClick={() => handleToggleSubscription(ft.truckId, ft.truckName, true)}
                        className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 text-slate-700 dark:text-slate-300 hover:text-white text-xs font-semibold rounded-lg transition cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Fleet Subscription Toggle Matrix */}
              {availableTrucks.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Manage Fleet Subscriptions for {contact.name}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {availableTrucks.map((t) => {
                      const isFollowing = contact.followedTrucks.some((ft) => ft.truckId === t.id);
                      return (
                        <div
                          key={t.id}
                          className="p-3 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="truncate">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{t.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">{t.cuisine || 'Local Food Truck'}</div>
                          </div>
                          <button
                            type="button"
                            disabled={togglingTruckId === t.id}
                            onClick={() => handleToggleSubscription(t.id, t.name, isFollowing)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                              isFollowing
                                ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 hover:bg-rose-600 hover:text-white hover:border-rose-600'
                                : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-slate-700 dark:text-slate-300 hover:text-white'
                            }`}
                          >
                            {togglingTruckId === t.id ? '...' : isFollowing ? 'Following ✓' : '+ Follow'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: PROFILE & CRM ATTRIBUTES EDITOR                            */}
          {/* ================================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {isTruckOwner && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-slate-950 border border-indigo-200/80 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                  <div className="text-slate-700 dark:text-slate-300">
                    <span className="font-bold text-indigo-700 dark:text-indigo-400">Truck-Scoped CRM Copy Protection: </span>
                    Any changes you save here are stored privately in{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">{scopedTruckName || 'your truck'}&apos;s CRM</span> and
                    never overwrite the user&apos;s global platform account.
                  </div>
                  {hasLocalEdits && (
                    <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/40 text-[10px] font-bold text-rose-700 dark:text-rose-300 shrink-0">
                      User Edited
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">(xxx) 123-4567</span>
                  </label>
                  <PhoneInputMask
                    value={phone}
                    onChange={(formatted) => setPhone(formatted)}
                    placeholder="(555) 555-0100"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company / Organization</label>
                  <input
                    type="text"
                    value={companyOrTruckName}
                    onChange={(e) => setCompanyOrTruckName(e.target.value)}
                    placeholder="e.g. Acme Corp"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className={`grid grid-cols-1 ${isTruckOwner ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
                {!isTruckOwner && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Primary Role (Super Admin Only)
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as any)}
                      className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="GUEST_LEAD">GUEST LEAD (Catering Client)</option>
                      <option value="FOODIE">FOODIE (Diner Subscriber)</option>
                      <option value="FOOD_TRUCK">FOOD TRUCK (Vendor)</option>
                      <option value="LOCATION_MANAGER">LOCATION MANAGER (Host)</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">VIP Tier</label>
                  <select
                    value={vipTier}
                    onChange={(e) => setVipTier(e.target.value as CrmVipTier)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {availableVipTiers.map((tier) => (
                      <option key={tier.id} value={tier.id}>
                        {tier.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Verified Address Field — Locked by default so it never pops up on page/modal load */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Verified City / Address
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsAddressUnlocked(!isAddressUnlocked)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                    >
                      {isAddressUnlocked ? (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Lock Address</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Unlock to Edit</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isAddressUnlocked ? (
                    <ControlledAddressField
                      value={location}
                      onChange={(payload) => {
                        setLocation(payload.formatted_address);
                      }}
                      placeholder="Type street address or city..."
                      inputClassName="w-full bg-white dark:bg-slate-950 border border-indigo-400 dark:border-indigo-500/60 rounded-xl py-2 text-sm text-slate-900 dark:text-white focus:outline-none"
                    />
                  ) : (
                    <div className="w-full bg-slate-100/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                      <span className="truncate">{location || 'Not set'}</span>
                      <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    </div>
                  )}
                </div>
              </div>

              {/* Automation & Drip Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Assigned Drip Sequence</label>
                    {isTruckOwner && onOpenDripBuilderTab && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDripBuilderTab();
                        }}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Customize Drip Campaigns &amp; QR Codes →
                      </button>
                    )}
                  </div>
                  <select
                    value={assignedDripSequence}
                    onChange={(e) => setAssignedDripSequence(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {availableDripSequences.map((seq) => (
                      <option key={seq.id} value={seq.id}>
                        {seq.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between pt-4 sm:pt-0">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Marketing Automation State</div>
                    <div className="text-[11px] text-slate-500">Controls automated drip emails &amp; QR perks</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutomationEnabled(!automationEnabled)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      automationEnabled
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/40'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {automationEnabled ? 'Automation Active' : 'Paused'}
                  </button>
                </div>
              </div>

              {/* Tags & Dietary Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">CRM Segment Tags</label>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                      >
                        <span>{t}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Add custom tag..."
                      className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg transition cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Dietary Preferences</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Gluten-Free', 'Vegetarian', 'Vegan', 'Halal', 'Dairy-Free', 'Nut-Free', 'Kosher'].map((item) => {
                      const active = dietaryPreferences.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleDietary(item)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white font-bold shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Isolated Internal Admin / Truck Owner CRM Notes */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTruckOwner
                      ? `Private ${scopedTruckName || 'Truck'} CRM Notes (Isolated to Your Truck)`
                      : 'Master Admin Executive CRM Notes (Super Admin Only)'}
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {isTruckOwner
                      ? 'Visible only to your food truck team'
                      : 'Global platform notes — hidden from food truck owners'}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Record negotiation notes, winning bid preferences, site logistics, or decision-maker context..."
                  className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: REVIEWS & DIRECT COMMUNICATIONS                            */}
          {/* ================================================================= */}
          {activeTab === 'reviews_comms' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Reviews Written */}
              <div className="lg:col-span-6 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Reviews Written by {contact.name} ({contact.reviewsCount})
                </h4>
                {contact.reviews.length === 0 ? (
                  <div className="p-6 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    No public reviews recorded for this contact yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {contact.reviews.map((rev) => (
                      <div key={rev.id} className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 shadow-xs">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">{rev.truckName}</span>
                          <span className="font-mono font-bold text-amber-500 dark:text-amber-400">{rev.rating} ★</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rev.comment}</p>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">{rev.createdAt.split('T')[0]}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Direct Email / SMS Composer with Editable Default Text */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Send Direct 1-on-1 Message</h4>
                  <div className="flex gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
                    {(['EMAIL', 'SMS'] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setMsgChannel(ch)}
                        className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                          msgChannel === ch
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>

                {msgChannel === 'EMAIL' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Subject Line</label>
                    <input
                      type="text"
                      value={msgSubject}
                      onChange={(e) => setMsgSubject(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Message Body (Supports {'{{clientName}}'}, {'{{winningTruck}}'})
                    </label>
                    {onSaveTruckCrmSettings && (
                      <button
                        type="button"
                        disabled={isSavingDefaultTemplate}
                        onClick={handleSaveAsDefaultMessageTemplate}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                        title="Save this text as the default pre-filled message for all contacts"
                      >
                        {isSavingDefaultTemplate ? 'Saving Default...' : 'Save as Default Template'}
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={5}
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSendDirectMessage}
                  disabled={isSendingMsg}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSendingMsg ? 'Dispatching...' : `Send ${msgChannel} to ${contact.name}`}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
