import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  Sparkles,
  Mail,
  Send,
  Award,
  Star,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  RefreshCw,
  Utensils,
  Heart,
  Gift,
  MapPin,
  Flame,
  Eye,
  CheckSquare,
  Square,
  ArrowUpRight,
  Save,
  Layers,
  FileSpreadsheet,
  Trophy,
  Table2,
  Edit3,
  UserPlus,
  Database,
  QrCode,
  GripVertical,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sliders,
  Wand2
} from 'lucide-react';
import {
  Truck,
  Location,
  FoodieFollowerDetail,
  MarketingCampaign
} from '../../types';
import { followerCrmService } from '../../services/followerCrmService';
import { locationService } from '../../services/locationService';
import {
  CrmContact,
  CrmVipTier,
  TruckCrmSettings,
  TruckCustomVipTier,
  TruckDripSequence,
  DripVisualBlock,
  fetchTruckScopedCrmDirectory,
  updateTruckScopedCrmContactRecord,
  bulkUpdateTruckScopedCrmContacts,
  createManualCrmContact,
  toggleContactTruckSubscription,
  seedRichRelationalCrmDemoData,
  getTruckCrmSettings,
  saveTruckCrmSettings
} from '../../services/masterCrmService';
import { qrCodeService, SavedQrPoster } from '../../services/qrCodeService';
import { CrmContact360DossierModal } from '../admin/CrmContact360DossierModal';
import { CrmSpreadsheetExportModal } from '../admin/CrmSpreadsheetExportModal';
import { PhoneInputMask } from '../common/PhoneInputMask';
import { formatPhoneNumber } from '../../utils/phoneFormatter';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';

interface FollowersCrmPortalProps {
  truck: Truck;
  locations?: Location[];
  ownerEmail?: string | null;
  onNavigateToTab?: (tab: string, params?: Record<string, string>) => void;
}

type TabMode = 'followers_directory' | 'drip_vip_settings' | 'marketing_studio' | 'campaign_history';
type ViewMode = 'table' | 'spreadsheet' | 'cards';
type TierFilter = 'all' | CrmVipTier;
type RelationScopeFilter =
  | 'all'
  | 'followers_only'
  | 'catering_leads'
  | 'won_by_our_truck'
  | 'user_edited';

export function FollowersCrmPortal({
  truck,
  locations = [],
  onNavigateToTab
}: FollowersCrmPortalProps) {
  // Navigation & Subtab State
  const [activeTab, setActiveTab] = useState<TabMode>('followers_directory');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  // Relational CRM Contacts + Legacy Follower Data
  const [crmContacts, setCrmContacts] = useState<CrmContact[]>([]);
  const [followers, setFollowers] = useState<FoodieFollowerDetail[]>([]);
  const [allPlatformTrucks, setAllPlatformTrucks] = useState<
    Array<{ id: string; name: string; cuisine?: string }>
  >([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState<boolean>(false);
  const [localLocations, setLocalLocations] = useState<Location[]>(locations);

  // Per-Truck Custom VIP Tiers, Visual Drip Builder & Default Message Settings
  const [truckSettings, setTruckSettings] = useState<TruckCrmSettings | null>(null);
  const [savedQrPosters, setSavedQrPosters] = useState<SavedQrPoster[]>([]);
  const [selectedSequenceId, setSelectedSequenceId] = useState<string>('DINER_WELCOME');
  const [newTierLabel, setNewTierLabel] = useState<string>('');
  const [newTierColor, setNewTierColor] = useState<TruckCustomVipTier['color']>('amber');
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [isGeneratingQrBlockId, setIsGeneratingQrBlockId] = useState<string | null>(null);
  const [draggedBlockIndex, setDraggedBlockIndex] = useState<number | null>(null);

  // Search & Relational Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedTier, setSelectedTier] = useState<TierFilter>('all');
  const [relationScope, setRelationScope] = useState<RelationScopeFilter>('all');
  const [filterCateringOnly, setFilterCateringOnly] = useState<boolean>(false);
  const [filterReviewsOnly, setFilterReviewsOnly] = useState<boolean>(false);
  const [selectedDietaryTag, setSelectedDietaryTag] = useState<string>('all');

  // Multi-Selection State for Bulk CRM Actions & Direct Marketing
  const [selectedFollowerIds, setSelectedFollowerIds] = useState<Set<string>>(new Set());

  // Shared Contact Profile Modal & CSV Export Studio
  const [dossierContact, setDossierContact] = useState<CrmContact | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);

  // Inline Spreadsheet Editing State
  const [dirtyEdits, setDirtyEdits] = useState<Record<string, Partial<CrmContact>>>({});
  const [isSavingInline, setIsSavingInline] = useState<boolean>(false);

  // Bulk Action Inputs
  const [bulkTagInput, setBulkTagInput] = useState<string>('');
  const [bulkTierSelect, setBulkTierSelect] = useState<CrmVipTier | ''>('');
  const [bulkDripSelect, setBulkDripSelect] = useState<string>('');
  const [isBulkRunning, setIsBulkRunning] = useState<boolean>(false);

  // Add Contact Modal State
  const [isAddContactOpen, setIsAddContactOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [newCompany, setNewCompany] = useState<string>('');
  const [newVipTier, setNewVipTier] = useState<CrmVipTier>('VIP_DINER');
  const [newNotes, setNewNotes] = useState<string>('');
  const [isAddingContact, setIsAddingContact] = useState<boolean>(false);

  // Marketing Campaign Composer State
  const [isComposerOpen, setIsComposerOpen] = useState<boolean>(false);
  const [campaignAudienceType, setCampaignAudienceType] = useState<
    'all_followers' | 'selected_foodies' | 'vip_diners' | 'catering_leads' | 'single_foodie'
  >('selected_foodies');
  const [singleTargetFoodie, setSingleTargetFoodie] = useState<FoodieFollowerDetail | null>(null);

  const [campaignType, setCampaignType] = useState<
    'exclusive_discount' | 'special_event' | 'loyalty_vip' | 'custom_message'
  >('exclusive_discount');
  const [campaignSubject, setCampaignSubject] = useState<string>(
    '★ Exclusive VIP Perk: Save on Your Next Order!'
  );
  const [campaignHeadline, setCampaignHeadline] = useState<string>(
    'A Special Treat for Our Loyal Bellevue Foodies'
  );
  const [campaignBody, setCampaignBody] = useState<string>(
    'Hi {foodie_name}!\n\nAs a valued follower of {truck_name}, we wanted to give you an exclusive reward. Stop by our truck this week and enjoy special savings on our chef specialties!'
  );
  const [promoCode, setPromoCode] = useState<string>('VIPFOODIE20');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(20);
  const [promoExpiry, setPromoExpiry] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [targetLocationId, setTargetLocationId] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [dispatchSuccessMsg, setDispatchSuccessMsg] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSeedingDemo, setIsSeedingDemo] = useState<boolean>(false);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedbackToast({ type, message });
    setTimeout(() => setFeedbackToast(null), 4000);
  };

  // Load Locations if not passed in
  useEffect(() => {
    if (locations && locations.length > 0) {
      setLocalLocations(locations);
      if (!targetLocationId && locations[0]?.id) {
        setTargetLocationId(locations[0].id);
      }
      return;
    }
    const fetchLocs = async () => {
      try {
        const fetched = await locationService.getAllLocations();
        setLocalLocations(fetched);
        if (fetched.length > 0 && !targetLocationId) {
          setTargetLocationId(fetched[0].id);
        }
      } catch (e) {
        console.warn('Could not load locations for FollowersCrmPortal:', e);
      }
    };
    fetchLocs();
  }, [locations, targetLocationId]);

  // Load Truck CRM Settings & Saved QR Studio Posters
  const loadTruckSettingsAndPosters = useCallback(async () => {
    if (!truck?.id) return;
    try {
      const [settings, posters] = await Promise.all([
        getTruckCrmSettings(truck.id, truck.name),
        qrCodeService.getPostersByTruck(truck.id)
      ]);
      setTruckSettings(settings);
      setSavedQrPosters(Array.isArray(posters) ? posters : []);
      if (settings.dripSequences.length > 0 && !settings.dripSequences.some((s) => s.id === selectedSequenceId)) {
        setSelectedSequenceId(settings.dripSequences[0].id);
      }
    } catch (e) {
      console.warn('Error loading truck CRM settings or QR posters:', e);
    }
  }, [truck?.id, truck?.name, selectedSequenceId]);

  // Load Scoped Relational CRM Directory + Legacy Follower list
  const loadFollowers = useCallback(async () => {
    if (!truck?.id) return;
    setLoading(true);
    try {
      const [scopedContacts, followerData, trucksSnap] = await Promise.all([
        fetchTruckScopedCrmDirectory(truck.id, truck.name),
        followerCrmService.getFollowersForTruck(truck.id),
        getDocs(collection(db, 'trucks')).catch(() => null)
      ]);

      const safeContacts = Array.isArray(scopedContacts) ? scopedContacts : [];
      setCrmContacts(safeContacts);
      setFollowers(Array.isArray(followerData) ? followerData : []);

      if (trucksSnap) {
        const truckList: Array<{ id: string; name: string; cuisine?: string }> = [];
        trucksSnap.forEach((d) => {
          const data = d.data();
          if (data?.name) {
            truckList.push({ id: d.id, name: data.name, cuisine: data.cuisine });
          }
        });
        if (!truckList.some((t) => t.id === truck.id)) {
          truckList.unshift({ id: truck.id, name: truck.name, cuisine: truck.cuisine });
        }
        setAllPlatformTrucks(truckList);
      } else {
        setAllPlatformTrucks([{ id: truck.id, name: truck.name, cuisine: truck.cuisine }]);
      }

      if (dossierContact) {
        const refreshed = safeContacts.find((c) => c.id === dossierContact.id || c.email === dossierContact.email);
        if (refreshed) setDossierContact(refreshed);
      }
    } catch (error) {
      console.error('Error loading truck CRM contacts:', error);
    } finally {
      setLoading(false);
    }
  }, [truck?.id, truck?.name, truck?.cuisine, dossierContact?.id, dossierContact?.email]);

  const loadCampaigns = useCallback(async () => {
    if (!truck?.id) return;
    setCampaignsLoading(true);
    try {
      const history = await followerCrmService.getMarketingCampaigns(truck.id);
      setCampaigns(Array.isArray(history) ? history : []);
    } catch (error) {
      console.error('Error loading campaign history:', error);
    } finally {
      setCampaignsLoading(false);
    }
  }, [truck?.id]);

  useEffect(() => {
    loadFollowers();
    loadCampaigns();
    loadTruckSettingsAndPosters();
  }, [truck?.id]);

  const handleSaveTruckCrmSettingsUpdate = async (updates: Partial<TruckCrmSettings>) => {
    if (!truck?.id) return;
    setIsSavingSettings(true);
    try {
      const updated = await saveTruckCrmSettings(truck.id, {
        ...truckSettings,
        ...updates,
        truckName: truck.name
      });
      setTruckSettings(updated);
      showToast('success', `Saved ${truck.name} CRM settings & templates.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save CRM settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSeedRelationalDemo = async () => {
    setIsSeedingDemo(true);
    try {
      await seedRichRelationalCrmDemoData();
      await followerCrmService.seedSampleFollowersForTruck(truck);
      await loadFollowers();
      showToast(
        'success',
        `Populated followers, dispatched catering bids & winning quotes for ${truck.name}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to seed relational demo data.');
    } finally {
      setIsSeedingDemo(false);
    }
  };

  // Convert CrmContact to FoodieFollowerDetail for Marketing Studio compatibility
  const mapContactToFollowerDetail = useCallback(
    (contact: CrmContact): FoodieFollowerDetail => {
      const existing = followers.find(
        (f) =>
          f.id === contact.id ||
          (f.email || '').toLowerCase() === (contact.email || '').toLowerCase()
      );
      if (existing) return existing;

      return {
        id: contact.id,
        email: contact.email,
        userId: contact.uid || contact.id,
        displayName: contact.name,
        phone: formatPhoneNumber(contact.phone || ''),
        subscribedAt: contact.lastActive || new Date().toISOString(),
        notifyOnLocationUpdate: contact.automationEnabled !== false,
        active: true,
        isFavorite: true,
        reviewsCount: contact.reviewsCount || 0,
        averageRatingGiven: contact.averageRatingGiven || 5,
        cateringOrdersCount: contact.cateringLeadsCount || 0,
        lifetimeSpendAmount:
          contact.totalWinningBidValue || contact.lifetimeSpend || 0,
        engagementTier:
          contact.vipTier === 'VIP_DINER' || contact.vipTier === 'CORPORATE_BUYER'
            ? 'vip_diner'
            : 'loyal_follower',
        dietaryPreferences: contact.dietaryPreferences || [],
        privateOwnerNotes: contact.adminNotes,
        vipCustomTag: (contact.tags && contact.tags[0]) || 'VIP Subscriber',
        lastInteractionDate: contact.lastActive
      };
    },
    [followers]
  );

  // Compute Telemetry & Relational KPIs for this Food Truck
  const telemetry = useMemo(() => {
    const safeList = Array.isArray(crmContacts) ? crmContacts : [];
    const totalContacts = safeList.length;
    const directFollowers = safeList.filter((c) => c.isFollowingThisTruck).length;
    const vips = safeList.filter((c) => c.vipTier && c.vipTier !== 'STANDARD').length;

    let totalCateringLeads = 0;
    let wonByOurTruckCount = 0;
    let wonRevenueForOurTruck = 0;

    safeList.forEach((c) => {
      totalCateringLeads += c.cateringLeadsCount || 0;
      (c.cateringLeads || []).forEach((lead) => {
        const wonByUs =
          lead.winningTruckId === truck.id ||
          (lead.winningTruckName &&
            lead.winningTruckName.toLowerCase().includes((truck.name || '').toLowerCase()));
        if (wonByUs) {
          wonByOurTruckCount += 1;
          wonRevenueForOurTruck +=
            lead.winningBidAmount ||
            lead.invoiceTotalAmount ||
            lead.budgetAmount ||
            0;
        }
      });
    });

    const userEditedCount = safeList.filter((c) => c.hasTruckLocalEdits).length;

    return {
      total: totalContacts,
      directFollowers,
      vips,
      cateringLeads: totalCateringLeads,
      wonByOurTruckCount,
      totalSpend: wonRevenueForOurTruck,
      userEditedCount
    };
  }, [crmContacts, truck.id, truck.name]);

  // Filtered Contacts
  const filteredContacts = useMemo(() => {
    const safeList = Array.isArray(crmContacts) ? crmContacts : [];
    return safeList.filter((c) => {
      if (searchTerm.trim() !== '') {
        const q = searchTerm.toLowerCase();
        const matchName = (c.name || '').toLowerCase().includes(q);
        const matchEmail = (c.email || '').toLowerCase().includes(q);
        const matchPhone = (c.phone || '').toLowerCase().includes(q);
        const matchCompany = (c.companyOrTruckName || '').toLowerCase().includes(q);
        const matchNote = (c.adminNotes || '').toLowerCase().includes(q);
        const matchLead = (c.cateringLeads || []).some(
          (l) =>
            (l.eventTitle || '').toLowerCase().includes(q) ||
            (l.winningTruckName || '').toLowerCase().includes(q)
        );
        if (
          !matchName &&
          !matchEmail &&
          !matchPhone &&
          !matchCompany &&
          !matchNote &&
          !matchLead
        ) {
          return false;
        }
      }

      if (selectedTier !== 'all' && c.vipTier !== selectedTier) {
        return false;
      }

      if (relationScope === 'followers_only') {
        if (!c.isFollowingThisTruck) return false;
      } else if (relationScope === 'catering_leads') {
        if ((c.cateringLeadsCount || 0) === 0) return false;
      } else if (relationScope === 'won_by_our_truck') {
        const wonByUs = (c.cateringLeads || []).some(
          (l) =>
            l.winningTruckId === truck.id ||
            (l.winningTruckName &&
              l.winningTruckName.toLowerCase().includes((truck.name || '').toLowerCase()))
        );
        if (!wonByUs) return false;
      } else if (relationScope === 'user_edited') {
        if (!c.hasTruckLocalEdits) return false;
      }

      if (filterCateringOnly && (c.cateringLeadsCount || 0) === 0) return false;
      if (filterReviewsOnly && (c.reviewsCount || 0) === 0) return false;
      if (
        selectedDietaryTag !== 'all' &&
        !(c.dietaryPreferences || []).includes(selectedDietaryTag)
      ) {
        return false;
      }

      return true;
    });
  }, [
    crmContacts,
    searchTerm,
    selectedTier,
    relationScope,
    filterCateringOnly,
    filterReviewsOnly,
    selectedDietaryTag,
    truck.id,
    truck.name
  ]);

  // Selection Handlers
  const toggleSelectFollower = (id: string) => {
    setSelectedFollowerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (
      selectedFollowerIds.size === filteredContacts.length &&
      filteredContacts.length > 0
    ) {
      setSelectedFollowerIds(new Set());
    } else {
      setSelectedFollowerIds(new Set(filteredContacts.map((f) => f.id)));
    }
  };

  // Inline Spreadsheet Editing Handlers (Saves strictly to truck_crm_contacts)
  const handleInlineFieldChange = (
    contactId: string,
    field: keyof CrmContact,
    value: any
  ) => {
    setDirtyEdits((prev) => ({
      ...prev,
      [contactId]: {
        ...(prev[contactId] || {}),
        [field]: value
      }
    }));
  };

  const saveAllDirtyInlineEdits = async () => {
    const contactIds = Object.keys(dirtyEdits);
    if (contactIds.length === 0) return;

    setIsSavingInline(true);
    try {
      for (const id of contactIds) {
        const contact = crmContacts.find((c) => c.id === id);
        if (!contact) continue;
        await updateTruckScopedCrmContactRecord(
          truck.id,
          contact.id,
          contact.email,
          dirtyEdits[id]
        );
      }
      setDirtyEdits({});
      await loadFollowers();
      showToast(
        'success',
        `Saved truck-scoped edits across ${contactIds.length} contact(s) (marked User Edited).`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save inline edits.');
    } finally {
      setIsSavingInline(false);
    }
  };

  // Bulk Manipulation Handler (Saves strictly to truck_crm_contacts)
  const handleRunBulkUpdate = async () => {
    if (selectedFollowerIds.size === 0) return;
    const targets = crmContacts.filter((c) => selectedFollowerIds.has(c.id));
    setIsBulkRunning(true);
    try {
      if (bulkTagInput.trim()) {
        await bulkUpdateTruckScopedCrmContacts(truck.id, targets, {
          type: 'ADD_TAG',
          tag: bulkTagInput.trim()
        });
      }
      if (bulkTierSelect) {
        await bulkUpdateTruckScopedCrmContacts(truck.id, targets, {
          type: 'SET_VIP_TIER',
          vipTier: bulkTierSelect
        });
      }
      if (bulkDripSelect) {
        await bulkUpdateTruckScopedCrmContacts(truck.id, targets, {
          type: 'SET_DRIP_SEQUENCE',
          sequence: bulkDripSelect,
          automationEnabled: true
        });
      }
      setBulkTagInput('');
      setBulkTierSelect('');
      setBulkDripSelect('');
      await loadFollowers();
      showToast('success', `Updated ${targets.length} selected contact(s) in ${truck.name} CRM.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to run bulk action.');
    } finally {
      setIsBulkRunning(false);
    }
  };

  // Manual Add Contact Handler
  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      showToast('error', 'Name and email are required.');
      return;
    }
    setIsAddingContact(true);
    try {
      const formattedPhone = formatPhoneNumber(newPhone.trim());
      await createManualCrmContact({
        name: newName.trim(),
        email: newEmail.trim(),
        phone: formattedPhone,
        companyOrTruckName: newCompany.trim(),
        role: 'FOODIE',
        vipTier: newVipTier
      });
      await toggleContactTruckSubscription(
        newEmail.trim(),
        truck.id,
        truck.name,
        true
      );
      await updateTruckScopedCrmContactRecord(
        truck.id,
        newEmail.trim(),
        newEmail.trim(),
        {
          name: newName.trim(),
          phone: formattedPhone,
          companyOrTruckName: newCompany.trim(),
          vipTier: newVipTier,
          adminNotes: newNotes.trim()
        }
      );
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewCompany('');
      setNewNotes('');
      setIsAddContactOpen(false);
      await loadFollowers();
      showToast('success', `Added ${newName.trim()} to ${truck.name} CRM.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to add contact.');
    } finally {
      setIsAddingContact(false);
    }
  };

  // Custom VIP Tier Handlers
  const availableVipTiers: TruckCustomVipTier[] = useMemo(() => {
    if (truckSettings?.customVipTiers && truckSettings.customVipTiers.length > 0) {
      return truckSettings.customVipTiers;
    }
    return [
      { id: 'VIP_DINER', label: 'VIP Diner', color: 'amber' },
      { id: 'CORPORATE_BUYER', label: 'Corporate Buyer', color: 'purple' },
      { id: 'HIGH_VALUE_HOST', label: 'High-Value Host', color: 'emerald' },
      { id: 'STANDARD', label: 'Standard Follower', color: 'sky' }
    ];
  }, [truckSettings]);

  const handleAddCustomVipTier = async () => {
    if (!newTierLabel.trim()) return;
    const id = newTierLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_');
    if (availableVipTiers.some((t) => t.id === id)) {
      showToast('error', 'A VIP tier with that name already exists.');
      return;
    }
    const nextTiers: TruckCustomVipTier[] = [
      ...availableVipTiers,
      { id, label: newTierLabel.trim(), color: newTierColor }
    ];
    setNewTierLabel('');
    await handleSaveTruckCrmSettingsUpdate({ customVipTiers: nextTiers });
  };

  const handleDeleteCustomVipTier = async (tierId: string) => {
    if (tierId === 'STANDARD') {
      showToast('error', 'Standard tier cannot be removed.');
      return;
    }
    const nextTiers = availableVipTiers.filter((t) => t.id !== tierId);
    await handleSaveTruckCrmSettingsUpdate({ customVipTiers: nextTiers });
  };

  // Visual Drag-and-Drop Drip Sequence Helpers
  const activeSequence: TruckDripSequence | undefined = useMemo(() => {
    if (!truckSettings?.dripSequences) return undefined;
    return (
      truckSettings.dripSequences.find((s) => s.id === selectedSequenceId) ||
      truckSettings.dripSequences[0]
    );
  }, [truckSettings, selectedSequenceId]);

  const updateActiveSequence = (updater: (seq: TruckDripSequence) => TruckDripSequence) => {
    if (!truckSettings || !activeSequence) return;
    const nextSequences = truckSettings.dripSequences.map((s) =>
      s.id === activeSequence.id ? updater(s) : s
    );
    setTruckSettings({ ...truckSettings, dripSequences: nextSequences });
  };

  const handleAddNewSequence = () => {
    if (!truckSettings) return;
    const newId = `DRIP_${Date.now()}`;
    const newSeq: TruckDripSequence = {
      id: newId,
      name: 'New Custom Follower Campaign',
      triggerLabel: 'Assigned in CRM',
      delayDays: 1,
      active: true,
      subject: `Special Perk from ${truck.name}!`,
      blocks: [
        {
          id: `blk_${Date.now()}_1`,
          type: 'hero_banner',
          title: `Fresh Off the Grill at ${truck.name}!`,
          subtitle: 'Exclusive Offer for Our Bellevue Community'
        },
        {
          id: `blk_${Date.now()}_2`,
          type: 'friendly_text',
          bodyText: `Hi {{clientName}}, thanks for connecting with ${truck.name}! Flash this email or scan the QR code below on your next visit.`
        },
        {
          id: `blk_${Date.now()}_3`,
          type: 'promo_coupon',
          couponCode: 'TRUCKVIP15',
          discountText: '15% OFF Your Order'
        }
      ]
    };
    const nextSequences = [...truckSettings.dripSequences, newSeq];
    setTruckSettings({ ...truckSettings, dripSequences: nextSequences });
    setSelectedSequenceId(newId);
  };

  const handleAddVisualBlock = (type: DripVisualBlock['type']) => {
    if (!activeSequence) return;
    const id = `blk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    let newBlock: DripVisualBlock = { id, type };
    if (type === 'hero_banner') {
      newBlock = {
        id,
        type,
        title: `${truck.name} VIP Exclusive`,
        subtitle: 'Freshly Prepared Gourmet Street Food'
      };
    } else if (type === 'friendly_text') {
      newBlock = {
        id,
        type,
        bodyText: `Hi {{clientName}}, we can't wait to serve you this week! Check out our special offer below.`
      };
    } else if (type === 'promo_coupon') {
      newBlock = {
        id,
        type,
        couponCode: 'VIPPERK20',
        discountText: '20% OFF Window or Catering Order'
      };
    } else if (type === 'qr_code') {
      const existingPoster = savedQrPosters[0];
      newBlock = {
        id,
        type,
        qrPosterId: existingPoster?.id,
        qrPosterTitle: existingPoster?.posterTitle || `${truck.name} Drip Campaign QR`,
        qrPresetType: existingPoster?.presetType || 'menu',
        qrDataUrl: existingPoster?.qrDataUrl,
        qrScanUrl: existingPoster?.scanUrl
      };
    } else if (type === 'cta_button') {
      newBlock = {
        id,
        type,
        buttonLabel: 'View Live Truck Schedule & Menu',
        buttonUrl: 'https://bellevuefoodtrucks.com'
      };
    }

    updateActiveSequence((seq) => ({
      ...seq,
      blocks: [...seq.blocks, newBlock]
    }));
  };

  const handleMoveBlock = (index: number, direction: -1 | 1) => {
    if (!activeSequence) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= activeSequence.blocks.length) return;
    const nextBlocks = [...activeSequence.blocks];
    const [moved] = nextBlocks.splice(index, 1);
    nextBlocks.splice(targetIndex, 0, moved);
    updateActiveSequence((seq) => ({ ...seq, blocks: nextBlocks }));
  };

  const handleDropBlock = (targetIndex: number) => {
    if (draggedBlockIndex === null || draggedBlockIndex === targetIndex || !activeSequence) {
      setDraggedBlockIndex(null);
      return;
    }
    const nextBlocks = [...activeSequence.blocks];
    const [moved] = nextBlocks.splice(draggedBlockIndex, 1);
    nextBlocks.splice(targetIndex, 0, moved);
    updateActiveSequence((seq) => ({ ...seq, blocks: nextBlocks }));
    setDraggedBlockIndex(null);
  };

  const handleUpdateBlock = (blockId: string, patch: Partial<DripVisualBlock>) => {
    updateActiveSequence((seq) => ({
      ...seq,
      blocks: seq.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
    }));
  };

  const handleRemoveBlock = (blockId: string) => {
    updateActiveSequence((seq) => ({
      ...seq,
      blocks: seq.blocks.filter((b) => b.id !== blockId)
    }));
  };

  // Generate a new QR Code & automatically save it to the QR Studio Tracking Gallery (`truck_qr_posters`)
  const handleGenerateAndTrackQrForBlock = async (block: DripVisualBlock) => {
    if (!truck?.id) return;
    setIsGeneratingQrBlockId(block.id);
    try {
      const posterTitle =
        block.qrPosterTitle?.trim() ||
        `${truck.name} — ${activeSequence?.name || 'Drip'} QR`;
      const savedPoster = await qrCodeService.savePosterToGallery({
        truckId: truck.id,
        truckName: truck.name,
        posterTitle,
        presetType: block.qrPresetType || 'menu',
        signTemplate: 'flyer_poster',
        titleText: posterTitle,
        subtitleText: `Tracked QR from ${truck.name} CRM Drip Campaign`,
        promoBadgeText: '⚡ DRIP CAMPAIGN TRACKED QR',
        isTrackingAsset: true
      });

      setSavedQrPosters((prev) => [savedPoster, ...prev.filter((p) => p.id !== savedPoster.id)]);
      handleUpdateBlock(block.id, {
        qrPosterId: savedPoster.id,
        qrPosterTitle: savedPoster.posterTitle,
        qrPresetType: savedPoster.presetType,
        qrDataUrl: savedPoster.qrDataUrl,
        qrScanUrl: savedPoster.scanUrl
      });
      showToast(
        'success',
        `Created "${savedPoster.posterTitle}" and added it to your QR Code Tracking Gallery!`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to generate tracked QR code.');
    } finally {
      setIsGeneratingQrBlockId(null);
    }
  };

  // Open Campaign Composer Presets
  const openComposerWithPreset = (
    preset: 'exclusive_discount' | 'special_event' | 'loyalty_vip' | 'custom_message',
    audience:
      | 'all_followers'
      | 'selected_foodies'
      | 'vip_diners'
      | 'catering_leads'
      | 'single_foodie',
    singleFoodie?: FoodieFollowerDetail
  ) => {
    setCampaignType(preset);
    setCampaignAudienceType(audience);
    if (singleFoodie) {
      setSingleTargetFoodie(singleFoodie);
    } else {
      setSingleTargetFoodie(null);
    }

    if (preset === 'exclusive_discount') {
      setCampaignSubject(`🔥 Exclusive 20% OFF at ${truck.name} This Week!`);
      setCampaignHeadline('Show This VIP Pass at Our Window & Save 20%');
      setCampaignBody(
        `Hi {foodie_name}!\n\nThank you for following ${truck.name}! Whether you're craving a quick weekday lunch or bringing friends, flash your personal promo code below at the window for 20% off your entire order.`
      );
      setPromoCode('BELLEVUEVIP20');
      setDiscountType('percent');
      setDiscountValue(20);
    } else if (preset === 'special_event') {
      const locName =
        localLocations.find((l) => l.id === targetLocationId)?.name ||
        'Downtown Bellevue';
      setCampaignSubject(`📍 Catch ${truck.name} Live at ${locName} + Free Bonus Item!`);
      setCampaignHeadline(`We're Pulling Into ${locName} — Pre-Order or Skip the Line!`);
      setCampaignBody(
        `Hi {foodie_name}!\n\nWe're firing up the grill at ${locName} and bringing a limited-batch secret menu item exclusively for our followers. Stop by and mention code SECRETBITE for $5 off!`
      );
      setPromoCode('SECRETBITE5');
      setDiscountType('fixed');
      setDiscountValue(5);
    } else if (preset === 'loyalty_vip') {
      setCampaignSubject(`👑 VIP Inner Circle Reward from ${truck.name}`);
      setCampaignHeadline('You Are One of Our Top Bellevue Supporters!');
      setCampaignBody(
        `Hi {foodie_name}!\n\nBecause you're part of our VIP Diner tier, we're unlocking a complimentary chef's appetizer or 25% off your next catering or window order with ${truck.name}.`
      );
      setPromoCode('VIPGOLD25');
      setDiscountType('percent');
      setDiscountValue(25);
    } else {
      setCampaignSubject(`Special Update from ${truck.name}`);
      setCampaignHeadline(`Fresh Off the Grill at ${truck.name}`);
      setCampaignBody(
        `Hi {foodie_name}!\n\nWe have exciting news for our Bellevue food truck followers this week. Check out our live schedule and stop by!`
      );
      setPromoCode('FOODIE10');
      setDiscountType('percent');
      setDiscountValue(10);
    }

    setDispatchSuccessMsg(null);
    setIsComposerOpen(true);
  };

  // Dispatch Campaign Execution
  const handleDispatchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDispatching(true);
    setDispatchSuccessMsg(null);

    try {
      let targetRecipients: CrmContact[] = [];
      if (campaignAudienceType === 'single_foodie' && singleTargetFoodie) {
        const matched = crmContacts.find(
          (c) =>
            c.id === singleTargetFoodie.id || c.email === singleTargetFoodie.email
        );
        if (matched) targetRecipients = [matched];
      } else if (campaignAudienceType === 'selected_foodies') {
        targetRecipients = crmContacts.filter((f) =>
          selectedFollowerIds.has(f.id)
        );
      } else if (campaignAudienceType === 'vip_diners') {
        targetRecipients = crmContacts.filter(
          (f) => f.vipTier && f.vipTier !== 'STANDARD'
        );
      } else if (campaignAudienceType === 'catering_leads') {
        targetRecipients = crmContacts.filter((f) => (f.cateringLeadsCount || 0) > 0);
      } else {
        targetRecipients = crmContacts;
      }

      const recipientsList =
        targetRecipients.length > 0
          ? targetRecipients.map((r) => ({
              email: r.email,
              name: r.name,
              userId: r.uid || r.id
            }))
          : [
              {
                email: singleTargetFoodie?.email || 'foodie@bellevue.com',
                name: singleTargetFoodie?.displayName || 'Bellevue Foodie'
              }
            ];

      const selectedLoc = localLocations.find((l) => l.id === targetLocationId);

      const { campaign: newCampaign, sentCount } =
        await followerCrmService.dispatchDirectMarketingCampaign({
          truck,
          recipients: recipientsList,
          campaignType,
          subject: campaignSubject,
          headline: campaignHeadline,
          messageBody: campaignBody,
          promoCode: promoCode.trim().toUpperCase(),
          discountPercentage: discountType === 'percent' ? discountValue : undefined,
          discountAmount: discountType === 'fixed' ? discountValue : undefined,
          targetAudience:
            campaignAudienceType === 'single_foodie'
              ? 'selected_foodies'
              : campaignAudienceType,
          expiresAt: promoExpiry,
          targetLocation: selectedLoc
        });

      setCampaigns((prev) => [newCampaign, ...prev]);
      setDispatchSuccessMsg(
        `Campaign "${campaignSubject}" dispatched to ${sentCount} recipient(s)!`
      );

      setTimeout(() => {
        setIsComposerOpen(false);
        setDispatchSuccessMsg(null);
      }, 1800);
    } catch (error) {
      console.error('Error dispatching campaign:', error);
    } finally {
      setIsDispatching(false);
    }
  };

  // Dynamic Tier Badge Renderer supporting Custom VIP Tiers
  const renderTierBadge = (tierId?: string) => {
    const customMatch = availableVipTiers.find((t) => t.id === tierId);
    const label = customMatch?.label || (tierId ? tierId.replace(/_/g, ' ') : 'Standard Follower');
    const color = customMatch?.color || (tierId === 'VIP_DINER' ? 'amber' : tierId === 'CORPORATE_BUYER' ? 'purple' : tierId === 'HIGH_VALUE_HOST' ? 'emerald' : 'sky');

    const colorMap: Record<string, string> = {
      amber: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
      purple: 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-700/60',
      emerald: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
      sky: 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-700/60',
      rose: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
      indigo: 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/60'
    };

    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
          colorMap[color] || colorMap.sky
        }`}
      >
        <Award className="w-3 h-3 shrink-0" />
        <span>{label}</span>
      </span>
    );
  };

  const allDietaryTags = useMemo(() => {
    const tags = new Set<string>();
    (crmContacts || []).forEach((f) => {
      (f.dietaryPreferences || []).forEach((t) => tags.add(t));
    });
    return Array.from(tags);
  }, [crmContacts]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {feedbackToast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/95 border-rose-500/40 text-rose-200'
          }`}
        >
          {feedbackToast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedbackToast.message}</span>
        </div>
      )}

      {/* Top Executive Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-purple-950 to-indigo-950 text-white p-6 sm:p-8 shadow-xl border border-purple-500/20">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-purple-300" />
              <span>Food Truck CRM, Dispatched Bids &amp; Drip Studio</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {truck.name} — Follower CRM &amp; Bid Intelligence
            </h2>
            <p className="text-sm text-purple-200/80 leading-relaxed">
              Manage your followers and catering leads dispatched or awarded to {truck.name}. Edits you make are safely stored in your truck&apos;s private CRM without altering global user profiles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsAddContactOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs border border-white/15 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-emerald-300" />
              <span>Add Contact</span>
            </button>

            <button
              onClick={() => setIsExportModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-950/50 transition-all flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>CSV &amp; TSV Export</span>
            </button>

            <button
              onClick={() =>
                openComposerWithPreset(
                  'exclusive_discount',
                  selectedFollowerIds.size > 0 ? 'selected_foodies' : 'all_followers'
                )
              }
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-slate-950 font-black text-xs shadow-lg shadow-orange-500/25 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {selectedFollowerIds.size > 0
                  ? `Message Selected (${selectedFollowerIds.size})`
                  : 'Launch Promo Blast'}
              </span>
            </button>

            <button
              onClick={handleSeedRelationalDemo}
              disabled={isSeedingDemo}
              className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-purple-200 font-bold text-xs border border-white/15 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Populate sample followers and dispatched catering leads for this truck"
            >
              {isSeedingDemo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Database className="w-3.5 h-3.5" />
              )}
              <span>Seed Demo</span>
            </button>
          </div>
        </div>

        {/* Relational KPI Summary Strip (5 Scoped Metrics — No Cross-Truck Spying) */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3.5 border border-white/10">
            <span className="text-[11px] font-semibold text-purple-200/70 uppercase tracking-wider block">
              Truck CRM Contacts
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-white tabular-nums">
                {telemetry.total}
              </span>
              <span className="text-[11px] text-emerald-400 font-bold">
                {telemetry.directFollowers} following
              </span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3.5 border border-white/10">
            <span className="text-[11px] font-semibold text-purple-200/70 uppercase tracking-wider block">
              VIP &amp; Custom Tiers
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-amber-300 tabular-nums">
                {telemetry.vips}
              </span>
              <span className="text-[11px] text-amber-200/80 font-medium">Loyalty members</span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3.5 border border-white/10">
            <span className="text-[11px] font-semibold text-purple-200/70 uppercase tracking-wider block">
              Dispatched Catering Leads
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-pink-300 tabular-nums">
                {telemetry.cateringLeads}
              </span>
              <span className="text-[11px] text-pink-200/80 font-medium">Sent to our truck</span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3.5 border border-white/10">
            <span className="text-[11px] font-semibold text-purple-200/70 uppercase tracking-wider block">
              Bids Won By Us
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-emerald-300 tabular-nums">
                {telemetry.wonByOurTruckCount}
              </span>
              <span className="text-[11px] text-emerald-200/80 font-medium">Awarded</span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3.5 border border-white/10 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-purple-200/70 uppercase tracking-wider block">
              Won Bid Revenue
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-emerald-400 tabular-nums">
                ${telemetry.totalSpend.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab('followers_directory')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'followers_directory'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Contacts, Dispatched Bids &amp; Followers</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                activeTab === 'followers_directory'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {crmContacts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('drip_vip_settings')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'drip_vip_settings'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Wand2 className="w-4 h-4" />
            <span>VIP Tiers, Visual Drip Builder &amp; QR Studio</span>
          </button>

          <button
            onClick={() => setActiveTab('marketing_studio')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'marketing_studio'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Direct Marketing Studio</span>
          </button>

          <button
            onClick={() => setActiveTab('campaign_history')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'campaign_history'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Sent Campaigns ({campaigns.length})</span>
          </button>
        </div>

        {activeTab === 'followers_directory' && (
          <div className="flex items-center gap-2 pr-2">
            {Object.keys(dirtyEdits).length > 0 && (
              <button
                onClick={saveAllDirtyInlineEdits}
                disabled={isSavingInline}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {isSavingInline ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save {Object.keys(dirtyEdits).length} Edits</span>
              </button>
            )}

            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                onClick={() => setViewMode('spreadsheet')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  viewMode === 'spreadsheet'
                    ? 'bg-amber-500 text-slate-950 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Inline Spreadsheet</span>
              </button>
              <button
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
            </div>

            <button
              onClick={loadFollowers}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Refresh Directory"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: TRUCK-SCOPED CONTACTS & DISPATCHED CATERING BIDS DIRECTORY     */}
      {/* ===================================================================== */}
      {activeTab === 'followers_directory' && (
        <div className="space-y-5">
          {/* Search & Relational Filter Control Deck */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search Bar */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name, email, phone, catering event, private notes..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Relational Scope Selector */}
              <div className="md:col-span-4">
                <select
                  value={relationScope}
                  onChange={(e) =>
                    setRelationScope(e.target.value as RelationScopeFilter)
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">
                    All {truck.name} Contacts ({crmContacts.length})
                  </option>
                  <option value="followers_only">
                    Direct Followers of {truck.name} ({telemetry.directFollowers})
                  </option>
                  <option value="catering_leads">
                    Dispatched Catering Leads (
                    {crmContacts.filter((c) => (c.cateringLeadsCount || 0) > 0).length})
                  </option>
                  <option value="won_by_our_truck">
                    Catering Bids Won By {truck.name} ({telemetry.wonByOurTruckCount})
                  </option>
                  <option value="user_edited">
                    User Edited in Truck CRM ({telemetry.userEditedCount})
                  </option>
                </select>
              </div>

              {/* Dynamic Custom VIP Tier Filter */}
              <div className="md:col-span-3">
                <select
                  value={selectedTier}
                  onChange={(e) => setSelectedTier(e.target.value as TierFilter)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">All Loyalty / VIP Tiers</option>
                  {availableVipTiers.map((tier) => (
                    <option key={tier.id} value={tier.id}>
                      {tier.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Segment Toggles & Bulk Selection Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setFilterCateringOnly(!filterCateringOnly)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    filterCateringOnly
                      ? 'bg-pink-600 text-white border-pink-600 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>Dispatched Catering Leads</span>
                </button>

                <button
                  onClick={() =>
                    setRelationScope(
                      relationScope === 'won_by_our_truck' ? 'all' : 'won_by_our_truck'
                    )
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    relationScope === 'won_by_our_truck'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Won By {truck.name}</span>
                </button>

                <button
                  onClick={() => setFilterReviewsOnly(!filterReviewsOnly)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    filterReviewsOnly
                      ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>Verified Reviewers</span>
                </button>

                {allDietaryTags.length > 0 && (
                  <select
                    value={selectedDietaryTag}
                    onChange={(e) => setSelectedDietaryTag(e.target.value)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="all">Dietary: All</option>
                    {allDietaryTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={toggleSelectAllFiltered}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {selectedFollowerIds.size === filteredContacts.length &&
                  filteredContacts.length > 0 ? (
                    <CheckSquare className="w-3.5 h-3.5 text-purple-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {selectedFollowerIds.size > 0
                      ? `Selected (${selectedFollowerIds.size})`
                      : 'Select All Filtered'}
                  </span>
                </button>
              </div>
            </div>

            {/* Bulk Manipulation Toolbar when rows are selected */}
            {selectedFollowerIds.size > 0 && (
              <div className="p-3 rounded-xl bg-purple-950/90 border border-purple-500/40 text-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <CheckSquare className="w-4 h-4 text-purple-300" />
                  <span>{selectedFollowerIds.size} contact(s) selected</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="+ Add tag (e.g. Corporate Lunch)"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-purple-500/40 text-xs text-white placeholder:text-slate-400"
                  />
                  <select
                    value={bulkTierSelect}
                    onChange={(e) =>
                      setBulkTierSelect(e.target.value as CrmVipTier | '')
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-purple-500/40 text-xs text-white"
                  >
                    <option value="">Set VIP Tier...</option>
                    {availableVipTiers.map((tier) => (
                      <option key={tier.id} value={tier.id}>
                        {tier.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bulkDripSelect}
                    onChange={(e) => setBulkDripSelect(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-purple-500/40 text-xs text-white"
                  >
                    <option value="">Assign Drip Sequence...</option>
                    {(truckSettings?.dripSequences || []).map((seq) => (
                      <option key={seq.id} value={seq.id}>
                        {seq.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleRunBulkUpdate}
                    disabled={isBulkRunning}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isBulkRunning ? 'Applying...' : 'Apply Bulk Update'}
                  </button>
                  <button
                    onClick={() =>
                      openComposerWithPreset('exclusive_discount', 'selected_foodies')
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Promo to Selected</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Loading / Empty / Directory Views */}
          {loading ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 text-purple-600 animate-spin mb-3" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Synchronizing Follower Profiles &amp; Dispatched Catering Bids...
              </p>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <Users className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-black text-slate-800 dark:text-white">
                No Matching Contacts Found
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Adjust your search or filters, or click &ldquo;Seed Demo&rdquo; above to populate sample followers and dispatched catering bids for {truck.name}.
              </p>
            </div>
          ) : viewMode === 'table' || viewMode === 'spreadsheet' ? (
            /* TABLE & INLINE SPREADSHEET VIEW (No Cross-Truck Followed Trucks or Favorite Dish) */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="p-3.5 w-9">
                        <input
                          type="checkbox"
                          checked={
                            selectedFollowerIds.size === filteredContacts.length &&
                            filteredContacts.length > 0
                          }
                          onChange={toggleSelectAllFiltered}
                          className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                        />
                      </th>
                      <th className="p-3.5">Contact &amp; Organization</th>
                      <th className="p-3.5">Loyalty Tier</th>
                      <th className="p-3.5 text-right">Dispatched Leads</th>
                      <th className="p-3.5">Winning Truck &amp; Bid Amount</th>
                      <th className="p-3.5">Private Truck Notes &amp; Drip</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredContacts.map((contact) => {
                      const isSelected = selectedFollowerIds.has(contact.id);
                      const rowDirty = dirtyEdits[contact.id] || {};
                      const displayName =
                        rowDirty.name !== undefined ? rowDirty.name : contact.name;
                      const displayPhone =
                        rowDirty.phone !== undefined
                          ? rowDirty.phone
                          : formatPhoneNumber(contact.phone || '');
                      const displayCompany =
                        rowDirty.companyOrTruckName !== undefined
                          ? rowDirty.companyOrTruckName
                          : contact.companyOrTruckName || '';
                      const displayTier =
                        rowDirty.vipTier !== undefined
                          ? rowDirty.vipTier
                          : contact.vipTier || 'STANDARD';
                      const displayNotes =
                        rowDirty.adminNotes !== undefined
                          ? rowDirty.adminNotes
                          : contact.adminNotes || '';

                      const leads = contact.cateringLeads || [];
                      const wonLeads = leads.filter(
                        (l) => l.winningTruckName || l.winningBidAmount
                      );
                      const latestLead = wonLeads[0] || leads[0];

                      return (
                        <tr
                          key={contact.id}
                          className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-purple-50/50 dark:bg-purple-950/20' : ''
                          }`}
                        >
                          <td className="p-3.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectFollower(contact.id)}
                              className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                            />
                          </td>

                          {/* Contact & Company + Small Red "User Edited" Notification */}
                          <td className="p-3.5 min-w-[230px]">
                            {viewMode === 'spreadsheet' ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={displayName}
                                    onChange={(e) =>
                                      handleInlineFieldChange(
                                        contact.id,
                                        'name',
                                        e.target.value
                                      )
                                    }
                                    className="w-full px-2 py-1 rounded bg-amber-50/70 dark:bg-slate-800 border border-amber-300 dark:border-amber-600/50 text-xs font-bold text-slate-900 dark:text-white"
                                  />
                                  {contact.hasTruckLocalEdits && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[9px] font-bold text-rose-500 uppercase whitespace-nowrap">
                                      User Edited
                                    </span>
                                  )}
                                </div>
                                <div className="flex gap-1">
                                  <PhoneInputMask
                                    value={displayPhone}
                                    placeholder="(425) 555-0100"
                                    onChange={(formatted) =>
                                      handleInlineFieldChange(
                                        contact.id,
                                        'phone',
                                        formatted
                                      )
                                    }
                                    className="w-1/2 px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono"
                                  />
                                  <input
                                    type="text"
                                    value={displayCompany}
                                    placeholder="Company"
                                    onChange={(e) =>
                                      handleInlineFieldChange(
                                        contact.id,
                                        'companyOrTruckName',
                                        e.target.value
                                      )
                                    }
                                    className="w-1/2 px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px]"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    onClick={() => setDossierContact(contact)}
                                    className="font-bold text-slate-900 dark:text-white hover:text-purple-600 dark:hover:text-purple-400 text-left cursor-pointer"
                                  >
                                    {contact.name}
                                  </button>
                                  {contact.hasTruckLocalEdits && (
                                    <span
                                      className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[9px] font-extrabold text-rose-600 dark:text-rose-400 uppercase tracking-wider"
                                      title="Edited in your truck CRM (global user profile unchanged)"
                                    >
                                      User Edited
                                    </span>
                                  )}
                                  {contact.isFollowingThisTruck && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                                      Follower
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {contact.email}
                                  {contact.phone ? ` · ${formatPhoneNumber(contact.phone)}` : ''}
                                  {contact.companyOrTruckName
                                    ? ` · ${contact.companyOrTruckName}`
                                    : ''}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Loyalty Tier */}
                          <td className="p-3.5">
                            {viewMode === 'spreadsheet' ? (
                              <select
                                value={displayTier}
                                onChange={(e) =>
                                  handleInlineFieldChange(
                                    contact.id,
                                    'vipTier',
                                    e.target.value as CrmVipTier
                                  )
                                }
                                className="px-2 py-1 rounded bg-amber-50/70 dark:bg-slate-800 border border-amber-300 dark:border-amber-600/50 text-xs font-bold"
                              >
                                {availableVipTiers.map((tier) => (
                                  <option key={tier.id} value={tier.id}>
                                    {tier.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              renderTierBadge(contact.vipTier)
                            )}
                          </td>

                          {/* Dispatched Catering Leads Count */}
                          <td className="p-3.5 text-right tabular-nums">
                            {(contact.cateringLeadsCount || 0) > 0 ? (
                              <button
                                onClick={() => setDossierContact(contact)}
                                className="inline-flex items-center gap-1.5 font-black text-slate-900 dark:text-white hover:text-purple-600 cursor-pointer"
                              >
                                <span>{contact.cateringLeadsCount}</span>
                                <span className="text-[10px] font-semibold text-slate-400">
                                  ({contact.wonBidsCount || 0} won)
                                </span>
                              </button>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>

                          {/* Winning Truck & Winning Bid Amount */}
                          <td className="p-3.5 min-w-[220px]">
                            {latestLead ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span className="font-bold text-slate-900 dark:text-white truncate max-w-[150px]">
                                    {latestLead.winningTruckName || 'Dispatched — Open'}
                                  </span>
                                  {(latestLead.winningBidAmount ||
                                    latestLead.budgetAmount) && (
                                    <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                      $
                                      {(
                                        latestLead.winningBidAmount ||
                                        latestLead.invoiceTotalAmount ||
                                        latestLead.budgetAmount ||
                                        0
                                      ).toLocaleString()}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate max-w-[210px]">
                                  {latestLead.eventTitle} · {latestLead.headcount} guests
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                No catering leads dispatched yet
                              </span>
                            )}
                          </td>

                          {/* Private Truck Notes & Drip Sequence */}
                          <td className="p-3.5 min-w-[200px]">
                            {viewMode === 'spreadsheet' ? (
                              <input
                                type="text"
                                value={displayNotes}
                                placeholder="Private truck notes..."
                                onChange={(e) =>
                                  handleInlineFieldChange(
                                    contact.id,
                                    'adminNotes',
                                    e.target.value
                                  )
                                }
                                className="w-full px-2 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px]"
                              />
                            ) : (
                              <div className="space-y-0.5">
                                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                                  {contact.adminNotes || '—'}
                                </div>
                                {contact.assignedDripSequence && (
                                  <div className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">
                                    Drip:{' '}
                                    {truckSettings?.dripSequences.find(
                                      (s) => s.id === contact.assignedDripSequence
                                    )?.name || contact.assignedDripSequence}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="p-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setDossierContact(contact)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-purple-600 hover:text-white text-slate-700 dark:text-slate-200 font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Open Profile</span>
                              </button>
                              <button
                                onClick={() =>
                                  openComposerWithPreset(
                                    'exclusive_discount',
                                    'single_foodie',
                                    mapContactToFollowerDetail(contact)
                                  )
                                }
                                className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-950/60 hover:bg-purple-600 text-purple-700 dark:text-purple-300 hover:text-white transition-colors cursor-pointer"
                                title="Send Direct Promo"
                              >
                                <Send className="w-3.5 h-3.5" />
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
          ) : (
            /* CARDS VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredContacts.map((contact) => {
                const isSelected = selectedFollowerIds.has(contact.id);
                const latestLead = (contact.cateringLeads || [])[0];
                return (
                  <div
                    key={contact.id}
                    className={`group relative rounded-2xl bg-white dark:bg-slate-900 border transition-all p-5 flex flex-col justify-between ${
                      isSelected
                        ? 'border-purple-500 ring-2 ring-purple-500/20 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-purple-400/60 shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <button
                            onClick={() => toggleSelectFollower(contact.id)}
                            className="mt-1 text-slate-400 hover:text-purple-600 cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-purple-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>

                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4
                                onClick={() => setDossierContact(contact)}
                                className="text-sm font-black text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors cursor-pointer"
                              >
                                {contact.name}
                              </h4>
                              {contact.hasTruckLocalEdits && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[9px] font-extrabold text-rose-600 dark:text-rose-400 uppercase">
                                  User Edited
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {contact.email}
                              {contact.phone ? ` · ${formatPhoneNumber(contact.phone)}` : ''}
                            </p>
                          </div>
                        </div>

                        {renderTierBadge(contact.vipTier)}
                      </div>

                      {/* Scoped Metrics Strip */}
                      <div className="grid grid-cols-3 gap-2 my-4 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-center">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                            Dispatched RFPs
                          </span>
                          <span className="text-xs font-black text-slate-800 dark:text-slate-200 tabular-nums">
                            {contact.cateringLeadsCount || 0} ({contact.wonBidsCount || 0} won)
                          </span>
                        </div>
                        <div className="border-x border-slate-200 dark:border-slate-700">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                            Won Spend
                          </span>
                          <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                            $
                            {(
                              contact.totalWinningBidValue ||
                              contact.lifetimeSpend ||
                              0
                            ).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                            Status
                          </span>
                          <span className="text-xs font-black text-purple-600 dark:text-purple-400">
                            {contact.isFollowingThisTruck ? 'Follower' : 'Event Lead'}
                          </span>
                        </div>
                      </div>

                      {/* Latest Dispatched Catering Bid Callout */}
                      {latestLead && (
                        <div className="mb-3 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-xs">
                          <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-200">
                            <span className="truncate">{latestLead.eventTitle}</span>
                            <span className="tabular-nums font-black text-emerald-700 dark:text-emerald-300">
                              $
                              {(
                                latestLead.winningBidAmount ||
                                latestLead.invoiceTotalAmount ||
                                latestLead.budgetAmount ||
                                0
                              ).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-700 dark:text-amber-300/80 mt-0.5">
                            Status:{' '}
                            <strong>
                              {latestLead.winningTruckName || 'Dispatched — Open'}
                            </strong>{' '}
                            · {latestLead.headcount} guests
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setDossierContact(contact)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Open Profile</span>
                      </button>

                      <button
                        onClick={() =>
                          openComposerWithPreset(
                            'exclusive_discount',
                            'single_foodie',
                            mapContactToFollowerDetail(contact)
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Promo</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CUSTOM VIP TIERS, VISUAL DRAG-AND-DROP DRIP BUILDER & QR STUDIO */}
      {/* ===================================================================== */}
      {activeTab === 'drip_vip_settings' && truckSettings && (
        <div className="space-y-6">
          {/* Section A: Custom VIP Tiers Manager */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  <span>Custom VIP &amp; Loyalty Tiers for {truck.name}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Create custom loyalty tiers that appear in your Contact Profiles, Inline Spreadsheet, and Marketing Filters.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {availableVipTiers.map((tier) => (
                <div
                  key={tier.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {renderTierBadge(tier.id)}
                  {tier.id !== 'STANDARD' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomVipTier(tier.id)}
                      className="text-slate-400 hover:text-rose-500 text-xs font-bold cursor-pointer"
                      title="Delete custom tier"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={newTierLabel}
                onChange={(e) => setNewTierLabel(e.target.value)}
                placeholder="New VIP Tier Name (e.g. Taco Tuesday Club)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white w-64"
              />
              <select
                value={newTierColor}
                onChange={(e) => setNewTierColor(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="amber">Gold / Amber</option>
                <option value="purple">Royal Purple</option>
                <option value="emerald">Emerald Green</option>
                <option value="rose">Crimson Rose</option>
                <option value="indigo">Indigo Blue</option>
                <option value="sky">Sky Blue</option>
              </select>
              <button
                type="button"
                onClick={handleAddCustomVipTier}
                disabled={isSavingSettings || !newTierLabel.trim()}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Tier</span>
              </button>
            </div>
          </div>

          {/* Section B: Child-Friendly Drag-and-Drop Visual Drip Campaign Builder + QR Studio Link */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Easy Drag-and-Drop Email &amp; QR Builder</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  Automated Drip Sequences &amp; Trackable QR Studio
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any block below to add it, drag to reorder, and embed live QR codes that automatically sync with your QR Code Tracking Gallery.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddNewSequence}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Drip Sequence</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingSettings}
                  onClick={() =>
                    handleSaveTruckCrmSettingsUpdate({
                      dripSequences: truckSettings.dripSequences,
                      defaultDirectEmailSubject: truckSettings.defaultDirectEmailSubject,
                      defaultDirectMessageBody: truckSettings.defaultDirectMessageBody
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSavingSettings ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save Drip Campaigns</span>
                </button>
              </div>
            </div>

            {/* Sequence Selector Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {truckSettings.dripSequences.map((seq) => (
                <button
                  key={seq.id}
                  type="button"
                  onClick={() => setSelectedSequenceId(seq.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                    activeSequence?.id === seq.id
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span>{seq.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-mono">
                    {seq.delayDays === 0 ? 'Instant' : `Day +${seq.delayDays}`}
                  </span>
                </button>
              ))}
            </div>

            {activeSequence && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Child-Friendly Block Builder */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                        Sequence Name
                      </label>
                      <input
                        type="text"
                        value={activeSequence.name}
                        onChange={(e) =>
                          updateActiveSequence((s) => ({ ...s, name: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                        Send Timing (Days Delay)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={activeSequence.delayDays}
                        onChange={(e) =>
                          updateActiveSequence((s) => ({
                            ...s,
                            delayDays: Math.max(0, Number(e.target.value))
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                        Email Subject Line
                      </label>
                      <input
                        type="text"
                        value={activeSequence.subject}
                        onChange={(e) =>
                          updateActiveSequence((s) => ({ ...s, subject: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* 1-Click Add Visual Block Palette */}
                  <div className="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50 space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-purple-800 dark:text-purple-300">
                      + Click to Add a Building Block (Drag or Use Arrows to Reorder)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddVisualBlock('hero_banner')}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-purple-600 hover:text-white transition cursor-pointer"
                      >
                        🎨 + Header Banner
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddVisualBlock('friendly_text')}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-purple-600 hover:text-white transition cursor-pointer"
                      >
                        💬 + Friendly Message
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddVisualBlock('promo_coupon')}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-purple-600 hover:text-white transition cursor-pointer"
                      >
                        🎟️ + Coupon Box
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddVisualBlock('qr_code')}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-500 text-xs font-black transition flex items-center gap-1 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>+ Trackable QR Code</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddVisualBlock('cta_button')}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-purple-600 hover:text-white transition cursor-pointer"
                      >
                        🔗 + Action Button
                      </button>
                    </div>
                  </div>

                  {/* Draggable Visual Blocks Stack */}
                  <div className="space-y-3">
                    {activeSequence.blocks.map((block, idx) => (
                      <div
                        key={block.id}
                        draggable
                        onDragStart={() => setDraggedBlockIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropBlock(idx)}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border-2 border-slate-200 dark:border-slate-700 hover:border-purple-400 transition space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-200">
                            <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
                            <span className="uppercase tracking-wider text-[11px] text-purple-600 dark:text-purple-400">
                              Block #{idx + 1} · {block.type.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveBlock(idx, -1)}
                              className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeSequence.blocks.length - 1}
                              onClick={() => handleMoveBlock(idx, 1)}
                              className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBlock(block.id)}
                              className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-500 hover:text-white cursor-pointer"
                              title="Remove Block"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {block.type === 'hero_banner' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={block.title || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, { title: e.target.value })
                              }
                              placeholder="Big Banner Headline..."
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                            />
                            <input
                              type="text"
                              value={block.subtitle || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, { subtitle: e.target.value })
                              }
                              placeholder="Subheadline..."
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </div>
                        )}

                        {block.type === 'friendly_text' && (
                          <textarea
                            rows={3}
                            value={block.bodyText || ''}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, { bodyText: e.target.value })
                            }
                            placeholder="Write your friendly message... (Supports {{clientName}})"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        )}

                        {block.type === 'promo_coupon' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={block.couponCode || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, {
                                  couponCode: e.target.value.toUpperCase()
                                })
                              }
                              placeholder="COUPON CODE (e.g. WELCOME15)"
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold uppercase"
                            />
                            <input
                              type="text"
                              value={block.discountText || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, { discountText: e.target.value })
                              }
                              placeholder="Reward description (e.g. 15% OFF Next Order)"
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </div>
                        )}

                        {block.type === 'qr_code' && (
                          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/50 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                                <QrCode className="w-4 h-4 text-amber-600" />
                                <span>QR Studio Tracking Gallery Integration</span>
                              </div>
                              {onNavigateToTab && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateToTab('qr_studio')}
                                  className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                                >
                                  Open Full QR Studio Gallery →
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Pick Existing Gallery QR Poster
                                </label>
                                <select
                                  value={block.qrPosterId || ''}
                                  onChange={(e) => {
                                    const found = savedQrPosters.find(
                                      (p) => p.id === e.target.value
                                    );
                                    if (found) {
                                      handleUpdateBlock(block.id, {
                                        qrPosterId: found.id,
                                        qrPosterTitle: found.posterTitle,
                                        qrPresetType: found.presetType,
                                        qrDataUrl: found.qrDataUrl,
                                        qrScanUrl: found.scanUrl
                                      });
                                    }
                                  }}
                                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                                >
                                  <option value="">-- Or Create New Below --</option>
                                  {savedQrPosters.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.posterTitle} ({p.totalScans || 0} scans)
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  QR Destination Type
                                </label>
                                <select
                                  value={block.qrPresetType || 'menu'}
                                  onChange={(e) =>
                                    handleUpdateBlock(block.id, {
                                      qrPresetType: e.target.value as any
                                    })
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                                >
                                  <option value="menu">Live Truck Menu &amp; Schedule</option>
                                  <option value="catering">Direct Truck Catering Inquiry Form</option>
                                  <option value="review">Leave a 5-Star Diner Review</option>
                                </select>
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={block.qrPosterTitle || ''}
                                onChange={(e) =>
                                  handleUpdateBlock(block.id, {
                                    qrPosterTitle: e.target.value
                                  })
                                }
                                placeholder="Tracking Name in QR Gallery (e.g. Welcome Drip QR)"
                                className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                              />
                              <button
                                type="button"
                                disabled={isGeneratingQrBlockId === block.id}
                                onClick={() => handleGenerateAndTrackQrForBlock(block)}
                                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                              >
                                {isGeneratingQrBlockId === block.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <QrCode className="w-3.5 h-3.5" />
                                )}
                                <span>Generate &amp; Add to QR Tracking Gallery</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {block.type === 'cta_button' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={block.buttonLabel || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, { buttonLabel: e.target.value })
                              }
                              placeholder="Button Text (e.g. View Live Menu)"
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                            />
                            <input
                              type="text"
                              value={block.buttonUrl || ''}
                              onChange={(e) =>
                                handleUpdateBlock(block.id, { buttonUrl: e.target.value })
                              }
                              placeholder="Destination Link..."
                              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Column: Live Child-Friendly Mobile Drip Email Preview */}
                <div className="lg:col-span-5 flex flex-col items-center">
                  <div className="w-full max-w-sm sticky top-6">
                    <div className="flex items-center justify-between mb-2 text-xs font-bold text-slate-500">
                      <span>Live Drip Email Preview</span>
                      <span className="text-[10px] font-mono bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded-full">
                        {activeSequence.blocks.length} Visual Blocks
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 rounded-3xl border-4 border-slate-300 dark:border-slate-700 shadow-xl overflow-hidden text-slate-900 dark:text-white p-4 space-y-3">
                      <div className="text-[11px] text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <div>
                          <strong>Subject:</strong> {activeSequence.subject}
                        </div>
                      </div>

                      {activeSequence.blocks.map((block) => {
                        if (block.type === 'hero_banner') {
                          return (
                            <div
                              key={block.id}
                              className="rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-900 text-white p-5 text-center space-y-1"
                            >
                              <div className="text-sm font-black">{block.title}</div>
                              {block.subtitle && (
                                <div className="text-[11px] text-purple-200">
                                  {block.subtitle}
                                </div>
                              )}
                            </div>
                          );
                        }
                        if (block.type === 'friendly_text') {
                          return (
                            <p
                              key={block.id}
                              className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line px-1"
                            >
                              {(block.bodyText || '').replace(
                                /\{\{clientName\}\}/g,
                                'Elena'
                              )}
                            </p>
                          );
                        }
                        if (block.type === 'promo_coupon') {
                          return (
                            <div
                              key={block.id}
                              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-dashed border-amber-400 text-center space-y-1"
                            >
                              <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                                Exclusive Promo Code
                              </div>
                              <div className="text-base font-mono font-black text-slate-900 dark:text-white">
                                {block.couponCode || 'VIPPERK'}
                              </div>
                              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                {block.discountText}
                              </div>
                            </div>
                          );
                        }
                        if (block.type === 'qr_code') {
                          return (
                            <div
                              key={block.id}
                              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center space-y-2"
                            >
                              <div className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
                                {block.qrPosterTitle || `${truck.name} Trackable QR`}
                              </div>
                              {block.qrDataUrl ? (
                                <img
                                  src={block.qrDataUrl}
                                  alt="Campaign QR Code"
                                  className="w-36 h-36 mx-auto rounded-xl border border-slate-200 bg-white p-1.5"
                                />
                              ) : (
                                <div className="w-32 h-32 mx-auto rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center p-2 text-center">
                                  <QrCode className="w-10 h-10 text-slate-400 mb-1" />
                                  <span className="text-[9px] text-slate-400">
                                    Click &ldquo;Generate &amp; Add to QR Tracking Gallery&rdquo;
                                  </span>
                                </div>
                              )}
                              <div className="text-[10px] text-slate-500">
                                Scans are automatically logged in your QR Studio Gallery
                              </div>
                            </div>
                          );
                        }
                        if (block.type === 'cta_button') {
                          return (
                            <div key={block.id} className="pt-1 text-center">
                              <span className="inline-block w-full py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs">
                                {block.buttonLabel || 'View Live Schedule'}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section C: Default 1-on-1 Direct Message Template */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-purple-500" />
                  <span>Default 1-on-1 Direct Message Template</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pre-fills the message box inside any contact&apos;s Profile under the &ldquo;Reviews &amp; Direct Message&rdquo; tab.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingSettings}
                onClick={() =>
                  handleSaveTruckCrmSettingsUpdate({
                    defaultDirectEmailSubject: truckSettings.defaultDirectEmailSubject,
                    defaultDirectMessageBody: truckSettings.defaultDirectMessageBody
                  })
                }
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Save Default Message
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Default Subject Line
                </label>
                <input
                  type="text"
                  value={truckSettings.defaultDirectEmailSubject}
                  onChange={(e) =>
                    setTruckSettings({
                      ...truckSettings,
                      defaultDirectEmailSubject: e.target.value
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Default Message Body (Supports {'{{clientName}}'})
                </label>
                <textarea
                  rows={3}
                  value={truckSettings.defaultDirectMessageBody}
                  onChange={(e) =>
                    setTruckSettings({
                      ...truckSettings,
                      defaultDirectMessageBody: e.target.value
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DIRECT MARKETING STUDIO */}
      {activeTab === 'marketing_studio' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between shadow-xs hover:border-purple-400 transition-all">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Gift className="w-5 h-5" />
                </div>
                <span className="inline-block text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Highest Conversion Rate
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Flash Window Coupon Blast
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Send an instant 15%–25% promo code to all followers or catering leads to drive foot traffic during lunch or dinner shifts.
                </p>
              </div>
              <button
                onClick={() =>
                  openComposerWithPreset('exclusive_discount', 'all_followers')
                }
                className="mt-6 w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Customize Flash Coupon</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between shadow-xs hover:border-purple-400 transition-all">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <span className="inline-block text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  Location Spotlight
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  &ldquo;We&apos;re In Your Neighborhood&rdquo; Alert
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Announce your upcoming shift at a Bellevue hub along with a secret menu item or line-skipping perk for subscribers.
                </p>
              </div>
              <button
                onClick={() =>
                  openComposerWithPreset('special_event', 'all_followers')
                }
                className="mt-6 w-full py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-500 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Create Location Drop Blast</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between shadow-xs hover:border-purple-400 transition-all">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <span className="inline-block text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  VIP &amp; Corporate Catering
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  VIP Inner Circle &amp; Catering Perks
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reward your highest-value VIP diners and corporate catering contacts ({telemetry.vips} foodies) with a private chef specialty offer.
                </p>
              </div>
              <button
                onClick={() => openComposerWithPreset('loyalty_vip', 'vip_diners')}
                className="mt-6 w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-500 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Reward VIP Segment</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CAMPAIGN HISTORY */}
      {activeTab === 'campaign_history' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Dispatched Marketing Campaigns
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete audit log of promotional blasts, coupons, and audience engagement for {truck.name}.
              </p>
            </div>
            <button
              onClick={() =>
                openComposerWithPreset('exclusive_discount', 'all_followers')
              }
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>New Campaign</span>
            </button>
          </div>

          {campaignsLoading ? (
            <div className="py-12 text-center">
              <Loader2 className="w-6 h-6 text-purple-600 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-500">Loading campaign history...</p>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Mail className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No Campaigns Sent Yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Launch your first follower promo or location alert to start tracking redemptions.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {camp.status}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        {camp.createdAt?.toDate
                          ? camp.createdAt.toDate().toLocaleString()
                          : camp.createdAt
                          ? new Date(camp.createdAt).toLocaleString()
                          : 'Recently Dispatched'}
                      </span>
                    </div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      {camp.subject}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {camp.headline} — Audience:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {camp.recipientCount} Foodies
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-center">
                    {camp.promoCode && (
                      <div className="px-3 py-1.5 rounded-xl bg-purple-100 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-800 text-center">
                        <span className="text-[9px] font-bold text-purple-600 dark:text-purple-400 uppercase block">
                          Promo Code
                        </span>
                        <span className="text-xs font-mono font-black text-purple-900 dark:text-purple-200">
                          {camp.promoCode}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SHARED CONTACT PROFILE MODAL (Scoped to Truck Owner) */}
      {dossierContact && (
        <CrmContact360DossierModal
          contact={dossierContact}
          onClose={() => setDossierContact(null)}
          onUpdated={loadFollowers}
          availableTrucks={allPlatformTrucks}
          scopeMode="truck_owner"
          scopedTruckId={truck.id}
          scopedTruckName={truck.name}
          truckCrmSettings={truckSettings}
          onSaveTruckCrmSettings={handleSaveTruckCrmSettingsUpdate}
          onOpenManualLeadsTab={
            onNavigateToTab ? () => onNavigateToTab('catering') : undefined
          }
          onOpenDripBuilderTab={() => setActiveTab('drip_vip_settings')}
        />
      )}

      {/* CSV & TSV EXPORT STUDIO */}
      {isExportModalOpen && (
        <CrmSpreadsheetExportModal
          onClose={() => setIsExportModalOpen(false)}
          allContacts={crmContacts}
          filteredContacts={filteredContacts}
          selectedContactIds={Array.from(selectedFollowerIds)}
          titlePrefix={`${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_crm`}
        />
      )}

      {/* ADD NEW CONTACT MODAL */}
      {isAddContactOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Add Contact to {truck.name} CRM
                </h3>
              </div>
              <button
                onClick={() => setIsAddContactOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContact} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Elena Rostova"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="elena@company.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Phone
                  </label>
                  <PhoneInputMask
                    value={newPhone}
                    onChange={(formatted) => setNewPhone(formatted)}
                    placeholder="(425) 555-0192"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Company / Event Org
                  </label>
                  <input
                    type="text"
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="Bellevue Tech Summit"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Loyalty Tier
                  </label>
                  <select
                    value={newVipTier}
                    onChange={(e) => setNewVipTier(e.target.value as CrmVipTier)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
                  >
                    {availableVipTiers.map((tier) => (
                      <option key={tier.id} value={tier.id}>
                        {tier.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Private Truck CRM Notes
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Booked Q3 office catering, prefers vegetarian options..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddContactOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingContact}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isAddingContact && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Save Contact</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INTERACTIVE CAMPAIGN COMPOSER MODAL */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl my-8">
            <div className="bg-slate-900 text-white p-5 sm:p-6 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-600 flex items-center justify-center">
                  <Send className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-400 block">
                    {truck.name} Marketing Dispatch
                  </span>
                  <h3 className="text-lg font-black">
                    Compose Direct Foodie Promo &amp; Notification
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setIsComposerOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {dispatchSuccessMsg && (
              <div className="bg-emerald-600 text-white px-6 py-3 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{dispatchSuccessMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-7 p-6 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Target Recipient Segment
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setCampaignAudienceType('all_followers')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border text-center cursor-pointer transition-all ${
                        campaignAudienceType === 'all_followers'
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All Contacts ({crmContacts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCampaignAudienceType('vip_diners')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border text-center cursor-pointer transition-all ${
                        campaignAudienceType === 'vip_diners'
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      VIP Tiers ({telemetry.vips})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCampaignAudienceType('catering_leads')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border text-center cursor-pointer transition-all ${
                        campaignAudienceType === 'catering_leads'
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Catering Leads
                    </button>
                    <button
                      type="button"
                      onClick={() => setCampaignAudienceType('selected_foodies')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border text-center cursor-pointer transition-all ${
                        campaignAudienceType === 'selected_foodies'
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Selected ({selectedFollowerIds.size})
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Email Subject Line
                    </label>
                    <input
                      type="text"
                      value={campaignSubject}
                      onChange={(e) => setCampaignSubject(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Headline Banner
                    </label>
                    <input
                      type="text"
                      value={campaignHeadline}
                      onChange={(e) => setCampaignHeadline(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Message Body
                      </label>
                      <span className="text-[10px] text-slate-400">
                        Merge tokens: &#123;foodie_name&#125;, &#123;truck_name&#125;
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      value={campaignBody}
                      onChange={(e) => setCampaignBody(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      🎟️ Promo Code &amp; Incentive
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Code
                        </label>
                        <input
                          type="text"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-xs uppercase"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Discount
                        </label>
                        <div className="flex">
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={discountValue}
                            onChange={(e) => setDiscountValue(Number(e.target.value))}
                            className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-l-lg text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDiscountType(
                                discountType === 'percent' ? 'fixed' : 'percent'
                              )
                            }
                            className="px-2 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-r-lg"
                          >
                            {discountType === 'percent' ? '%' : '$'}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                          Expires On
                        </label>
                        <input
                          type="date"
                          value={promoExpiry}
                          onChange={(e) => setPromoExpiry(e.target.value)}
                          className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
                        />
                      </div>
                    </div>
                  </div>

                  {localLocations.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Featured Bellevue Spot / Hub
                      </label>
                      <select
                        value={targetLocationId}
                        onChange={(e) => setTargetLocationId(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white"
                      >
                        {localLocations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name} ({loc.address || 'Bellevue Hub'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    onClick={handleDispatchCampaign}
                    disabled={isDispatching}
                    className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isDispatching ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Dispatching Marketing Blast...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>
                          Dispatch Campaign to{' '}
                          {campaignAudienceType === 'single_foodie'
                            ? singleTargetFoodie?.displayName || 'Recipient'
                            : campaignAudienceType === 'selected_foodies'
                            ? `${selectedFollowerIds.size} Selected Contacts`
                            : campaignAudienceType === 'vip_diners'
                            ? `${telemetry.vips} VIP Members`
                            : 'All Truck Contacts'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 p-6 bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center">
                <div className="w-full max-w-sm">
                  <div className="flex items-center justify-between mb-3 text-xs font-bold text-slate-500">
                    <span>Live Recipient Email Preview</span>
                    <span className="text-[10px] bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full font-mono">
                      Mobile View
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 rounded-3xl border-4 border-slate-300 dark:border-slate-700 shadow-xl overflow-hidden text-slate-900 dark:text-white">
                    <div className="bg-gradient-to-br from-purple-700 to-indigo-800 p-5 text-center text-white">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[9px] font-black uppercase tracking-wider mb-2">
                        ★ Follower Exclusive
                      </span>
                      <h4 className="font-black text-base leading-tight">{truck.name}</h4>
                      <p className="text-[11px] text-purple-200">
                        {truck.cuisine || 'Gourmet Street Food'}
                      </p>
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      <h5 className="font-black text-sm text-slate-900 dark:text-white leading-tight">
                        {campaignHeadline}
                      </h5>
                      <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed whitespace-pre-line">
                        {campaignBody
                          .replace(
                            /\{foodie_name\}/g,
                            singleTargetFoodie?.displayName || 'Elena'
                          )
                          .replace(/\{truck_name\}/g, truck.name)}
                      </p>

                      {promoCode && (
                        <div className="bg-purple-50 dark:bg-purple-950/60 border-2 border-dashed border-purple-300 dark:border-purple-700 rounded-xl p-3 text-center space-y-1">
                          <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase block">
                            Your Exclusive Coupon Code:
                          </span>
                          <div className="font-mono font-black text-base text-purple-900 dark:text-purple-200 bg-white dark:bg-slate-800 py-1 px-3 rounded-lg inline-block border border-purple-200 dark:border-purple-700">
                            {promoCode}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            {discountType === 'percent'
                              ? `${discountValue}% OFF Total Order`
                              : `$${discountValue} OFF Order`}
                          </div>
                          {promoExpiry && (
                            <div className="text-[9px] text-slate-400">
                              Valid through: {promoExpiry}
                            </div>
                          )}
                        </div>
                      )}

                      {targetLocationId && (
                        <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px]">
                          <span className="font-bold text-slate-500 uppercase text-[9px] block">
                            Find Us At:
                          </span>
                          <strong className="text-slate-900 dark:text-white block">
                            {localLocations.find((l) => l.id === targetLocationId)
                              ?.name || 'Downtown Bellevue'}
                          </strong>
                        </div>
                      )}

                      <div className="text-center pt-1">
                        <span className="inline-block w-full py-2 bg-purple-600 text-white font-bold text-xs rounded-xl shadow-xs">
                          View Live Schedule &amp; Menu →
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default FollowersCrmPortal;
