import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Layers,
  Sparkles,
  Trophy,
  Star,
  Plus,
  Edit3,
  Trash2,
  RefreshCw,
  Search,
  Gift,
  Settings,
  Users,
  Truck as TruckIcon,
  CheckCircle2,
  AlertTriangle,
  Download,
  Save,
  RotateCcw,
  X,
  Check,
  ShieldCheck,
  Zap,
  Sliders
} from 'lucide-react';
import { Truck, UserProfile } from '../../types';
import {
  tradingCardService,
  FoodieTradingCard,
  TradingCardRarity,
  TradingCardSystemConfig,
  TruckCardTemplateOverride,
  CustomSetDefinition,
  DEFAULT_RARITY_METADATA,
  DEFAULT_CUSTOM_SETS,
  getDefaultSystemConfig,
  formatCollectorSerial,
  getSignatureDishSuggestion
} from '../../services/tradingCardService';
import { TradingCard3DItem } from '../foodie/FoodTruckTradingCardVault';
import { getTruckLogoImage } from '../../utils/defaultImages';

export interface TradingCardManagementPortalProps {
  trucks: Truck[];
  users: UserProfile[];
  currentAdminEmail?: string;
}

type AdminCardTab =
  | 'ledger'
  | 'fleet-studio'
  | 'rarity-xp'
  | 'cuisine-sets'
  | 'bulk-tools';

export function TradingCardManagementPortal({
  trucks,
  users,
  currentAdminEmail = 'Gourminis@gmail.com'
}: TradingCardManagementPortalProps) {
  const [activeSubTab, setActiveSubTab] = useState<AdminCardTab>('ledger');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Core data states
  const [allCards, setAllCards] = useState<FoodieTradingCard[]>([]);
  const [systemConfig, setSystemConfig] = useState<TradingCardSystemConfig>(getDefaultSystemConfig());
  const [truckTemplates, setTruckTemplates] = useState<Record<string, TruckCardTemplateOverride>>({});

  // Tab 1: Ledger Filters & Grant/Edit Modal state
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerRarityFilter, setLedgerRarityFilter] = useState<'all' | TradingCardRarity>('all');
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [editingCard, setEditingCard] = useState<FoodieTradingCard | null>(null);

  // Grant / Edit Form fields
  const [formUserId, setFormUserId] = useState('');
  const [formTruckId, setFormTruckId] = useState('');
  const [formVisitCount, setFormVisitCount] = useState<number>(1);
  const [formRarityOverride, setFormRarityOverride] = useState<'auto' | TradingCardRarity>('auto');
  const [formSerialNumber, setFormSerialNumber] = useState('#001');
  const [formFavoriteDish, setFormFavoriteDish] = useState('');
  const [formAdminNote, setFormAdminNote] = useState('');

  // Tab 2: Fleet Card Studio state
  const [selectedStudioTruckId, setSelectedStudioTruckId] = useState<string>('');
  const [studioSerial, setStudioSerial] = useState('');
  const [studioDish, setStudioDish] = useState('');
  const [studioEditionBadge, setStudioEditionBadge] = useState('');
  const [studioCustomArtUrl, setStudioCustomArtUrl] = useState('');
  const [studioXpMultiplier, setStudioXpMultiplier] = useState<number>(1);
  const [studioMinRarity, setStudioMinRarity] = useState<TradingCardRarity>('bronze');
  const [studioIsCollectable, setStudioIsCollectable] = useState<boolean>(true);
  const [previewRarity, setPreviewRarity] = useState<TradingCardRarity>('gold');
  const [previewVisits, setPreviewVisits] = useState<number>(3);

  // Tab 4: Themed Cuisine Set Editor Modal state
  const [editingSet, setEditingSet] = useState<CustomSetDefinition | null>(null);
  const [isNewSetModal, setIsNewSetModal] = useState(false);
  const [confirmDeleteSetId, setConfirmDeleteSetId] = useState<string | null>(null);

  // Tab 5: Bulk Confirmations
  const [confirmResetDefaults, setConfirmResetDefaults] = useState(false);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAllPortalData = useCallback(async () => {
    setLoading(true);
    try {
      const [cardsList, sysCfg, tmplMap] = await Promise.all([
        tradingCardService.getAllCollectedCardsAdmin().catch(() => [] as FoodieTradingCard[]),
        tradingCardService.getSystemConfig(),
        tradingCardService.getTruckCardTemplates()
      ]);
      setAllCards(cardsList);
      setSystemConfig(sysCfg);
      setTruckTemplates(tmplMap);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to load Trading Card admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllPortalData();
  }, [loadAllPortalData]);

  // Default studio truck selection
  useEffect(() => {
    if (!selectedStudioTruckId && trucks.length > 0) {
      setSelectedStudioTruckId(trucks[0].id);
    }
  }, [trucks, selectedStudioTruckId]);

  // Sync studio form inputs when selected truck changes
  useEffect(() => {
    if (!selectedStudioTruckId) return;
    const truckIdx = trucks.findIndex((t) => t.id === selectedStudioTruckId);
    const truckObj = trucks[truckIdx];
    const tmpl = truckTemplates[selectedStudioTruckId];

    setStudioSerial(tmpl?.customSerialNumber || formatCollectorSerial(Math.max(0, truckIdx)));
    setStudioDish(
      tmpl?.signatureDishOverride || (truckObj ? getSignatureDishSuggestion(truckObj) : '')
    );
    setStudioEditionBadge(tmpl?.editionBadge || '1st Edition');
    setStudioCustomArtUrl(tmpl?.customCardArtUrl || '');
    setStudioXpMultiplier(tmpl?.xpMultiplier || 1);
    setStudioMinRarity(tmpl?.guaranteedMinRarity || 'bronze');
    setStudioIsCollectable(tmpl?.isCollectable !== false);
  }, [selectedStudioTruckId, truckTemplates, trucks]);

  // Users lookup map
  const usersMap = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  // Trucks lookup map
  const trucksMap = useMemo(() => {
    const map: Record<string, Truck> = {};
    trucks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [trucks]);

  // Summary Telemetry Metrics
  const telemetry = useMemo(() => {
    const totalCardsMinted = allCards.length;
    const totalCheckIns = allCards.reduce((sum, c) => sum + (c.visitCount || 1), 0);
    const uniqueCollectors = new Set(allCards.map((c) => c.userId)).size;
    const goldOrDiamondCount = allCards.filter(
      (c) => c.rarity === 'gold' || c.rarity === 'diamond'
    ).length;
    const totalXpAwarded = allCards.reduce((sum, c) => {
      const visits = Math.max(1, c.visitCount || 1);
      const repeats = Math.max(0, visits - 1);
      const mult = truckTemplates[c.truckId]?.xpMultiplier || 1;
      return (
        sum +
        Math.round(
          ((systemConfig.firstUnlockXP || 25) + repeats * (systemConfig.repeatVisitXP || 15)) * mult
        )
      );
    }, 0);

    return {
      totalCardsMinted,
      totalCheckIns,
      uniqueCollectors,
      goldOrDiamondCount,
      totalXpAwarded
    };
  }, [allCards, systemConfig, truckTemplates]);

  // Filtered Collector Ledger
  const filteredLedgerCards = useMemo(() => {
    const q = ledgerSearch.toLowerCase().trim();
    return allCards.filter((card) => {
      if (ledgerRarityFilter !== 'all' && card.rarity !== ledgerRarityFilter) {
        return false;
      }
      if (!q) return true;
      const userObj = usersMap[card.userId];
      const userHaystack = `${card.userId} ${card.userEmail || ''} ${card.userName || ''} ${
        userObj?.email || ''
      } ${userObj?.name || ''}`.toLowerCase();
      return (
        card.truckName.toLowerCase().includes(q) ||
        (card.cuisine && card.cuisine.toLowerCase().includes(q)) ||
        (card.serialNumber && card.serialNumber.toLowerCase().includes(q)) ||
        (card.favoriteDish && card.favoriteDish.toLowerCase().includes(q)) ||
        userHaystack.includes(q)
      );
    });
  }, [allCards, ledgerSearch, ledgerRarityFilter, usersMap]);

  // Open Grant Modal
  const handleOpenGrantModal = () => {
    setEditingCard(null);
    setFormUserId(users[0]?.uid || '');
    setFormTruckId(trucks[0]?.id || '');
    setFormVisitCount(1);
    setFormRarityOverride('auto');
    setFormSerialNumber('#001');
    setFormFavoriteDish(trucks[0] ? getSignatureDishSuggestion(trucks[0]) : '');
    setFormAdminNote('Granted via Super Admin Portal');
    setShowGrantModal(true);
  };

  // Open Edit Modal for existing user card
  const handleOpenEditCardModal = (card: FoodieTradingCard) => {
    setEditingCard(card);
    setFormUserId(card.userId);
    setFormTruckId(card.truckId);
    setFormVisitCount(card.visitCount || 1);
    setFormRarityOverride(card.rarity);
    setFormSerialNumber(card.serialNumber || '#001');
    setFormFavoriteDish(card.favoriteDish || '');
    setFormAdminNote('');
    setShowGrantModal(true);
  };

  // Save Grant / Edit Card
  const handleSaveUserCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTruck = trucksMap[formTruckId];
    if (!formUserId.trim() || !targetTruck) {
      showNotice('error', 'Please select both a target user and a food truck.');
      return;
    }

    setSaving(true);
    try {
      const targetUser = usersMap[formUserId.trim()];
      const saved = await tradingCardService.adminUpsertUserCard({
        userId: formUserId.trim(),
        userEmail: targetUser?.email,
        userName: targetUser?.name,
        truck: targetTruck,
        visitCount: formVisitCount,
        rarityOverride: formRarityOverride === 'auto' ? undefined : formRarityOverride,
        serialNumber: formSerialNumber,
        favoriteDish: formFavoriteDish,
        adminNote: formAdminNote,
        existingCard: editingCard || undefined
      });

      setAllCards((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        if (exists) {
          return prev.map((c) => (c.id === saved.id ? saved : c));
        }
        return [saved, ...prev];
      });

      setShowGrantModal(false);
      showNotice(
        'success',
        editingCard
          ? `Updated trading card for ${targetTruck.name} (${saved.rarity.toUpperCase()}).`
          : `Minted & granted ${targetTruck.name} trading card to user!`
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save user trading card.');
    } finally {
      setSaving(false);
    }
  };

  // Delete User Card
  const handleDeleteUserCard = async (card: FoodieTradingCard) => {
    setSaving(true);
    try {
      await tradingCardService.adminDeleteUserCard(card.id, card.userId, card.truckId);
      setAllCards((prev) => prev.filter((c) => c.id !== card.id));
      setConfirmDeleteCardId(null);
      showNotice('success', `Revoked ${card.truckName} card from ${card.userId}.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete card.');
    } finally {
      setSaving(false);
    }
  };

  // Save Fleet Truck Card Template
  const handleSaveTruckTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudioTruckId) return;
    setSaving(true);
    try {
      const saved = await tradingCardService.saveTruckCardTemplate(selectedStudioTruckId, {
        customSerialNumber: studioSerial.trim() || '#001',
        signatureDishOverride: studioDish.trim(),
        editionBadge: studioEditionBadge.trim(),
        customCardArtUrl: studioCustomArtUrl.trim() || undefined,
        xpMultiplier: Number(studioXpMultiplier) || 1,
        guaranteedMinRarity: studioMinRarity,
        isCollectable: studioIsCollectable
      });
      setTruckTemplates((prev) => ({
        ...prev,
        [selectedStudioTruckId]: saved
      }));
      const truckName = trucksMap[selectedStudioTruckId]?.name || 'Food Truck';
      showNotice('success', `Saved custom trading card template for ${truckName}!`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save truck card template.');
    } finally {
      setSaving(false);
    }
  };

  // Save System Config (Rarity Tiers, XP Economy, or Custom Sets)
  const handleSaveSystemConfig = async (nextConfig?: TradingCardSystemConfig, customSuccessMsg?: string) => {
    const targetConfig = nextConfig || systemConfig;
    setSaving(true);
    try {
      const saved = await tradingCardService.saveSystemConfig(targetConfig, currentAdminEmail);
      setSystemConfig(saved);
      showNotice('success', customSuccessMsg || 'Trading Card system settings saved to Firestore!');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save system configuration.');
    } finally {
      setSaving(false);
    }
  };

  // Save or Create Themed Cuisine Set
  const handleSaveSetModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSet) return;
    if (!editingSet.title.trim() || !editingSet.voucherCode.trim()) {
      showNotice('error', 'Set title and voucher code are required.');
      return;
    }

    const updatedSets = isNewSetModal
      ? [...(systemConfig.customSets || []), editingSet]
      : (systemConfig.customSets || []).map((s) => (s.id === editingSet.id ? editingSet : s));

    const nextCfg: TradingCardSystemConfig = {
      ...systemConfig,
      customSets: updatedSets
    };

    await handleSaveSystemConfig(
      nextCfg,
      isNewSetModal
        ? `Created new collector set "${editingSet.title}"!`
        : `Updated collector set "${editingSet.title}"!`
    );
    setEditingSet(null);
    setIsNewSetModal(false);
  };

  // Delete Themed Set
  const handleDeleteSet = async (setId: string) => {
    const updatedSets = (systemConfig.customSets || []).filter((s) => s.id !== setId);
    const nextCfg: TradingCardSystemConfig = {
      ...systemConfig,
      customSets: updatedSets
    };
    await handleSaveSystemConfig(nextCfg, 'Removed themed collector set.');
    setConfirmDeleteSetId(null);
  };

  // Export CSV
  const handleExportLedgerCsv = () => {
    const headers = [
      'Card ID',
      'User ID',
      'User Email',
      'Truck ID',
      'Truck Name',
      'Cuisine',
      'Serial Number',
      'Rarity Tier',
      'Visit Count',
      'Favorite Dish',
      'First Visited',
      'Last Visited'
    ];
    const rows = allCards.map((c) => {
      const u = usersMap[c.userId];
      return [
        c.id,
        c.userId,
        c.userEmail || u?.email || '',
        c.truckId,
        `"${(c.truckName || '').replace(/"/g, '""')}"`,
        `"${(c.cuisine || '').replace(/"/g, '""')}"`,
        c.serialNumber || '#001',
        c.rarity,
        c.visitCount || 1,
        `"${(c.favoriteDish || '').replace(/"/g, '""')}"`,
        c.firstVisitedAt || '',
        c.lastVisitedAt || ''
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `bellevue_trading_cards_ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice('success', `Exported ${allCards.length} trading card records to CSV.`);
  };

  const selectedStudioTruck = trucksMap[selectedStudioTruckId] || trucks[0];

  return (
    <div className="space-y-6">
      {/* =================================================================== */}
      {/* TOP PORTAL HEADER & TELEMETRY STRIP                                 */}
      {/* =================================================================== */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
              <Layers className="w-4 h-4" />
              <span>Super Admin Collector Control Center</span>
              <span aria-hidden="true">·</span>
              <span>
                {systemConfig.systemEnabled ? 'System Active' : 'System Paused'}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Food Truck Trading Card Management Portal
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Manage every aspect of the 3D Food Truck Trading Card ecosystem: mint or edit user cards, customize per-truck card artwork & serials, tune rarity thresholds & XP rewards, and configure themed cuisine voucher sets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenGrantModal}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Mint / Grant Card to User</span>
            </button>

            <button
              type="button"
              onClick={loadAllPortalData}
              disabled={loading}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 5-Column Telemetry KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-slate-800">
          <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
            <div className="text-[11px] font-semibold text-slate-400">Total Cards Minted</div>
            <div className="font-mono tabular-nums text-2xl font-black text-white mt-0.5">
              {telemetry.totalCardsMinted}
            </div>
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
            <div className="text-[11px] font-semibold text-slate-400">Logged Window Visits</div>
            <div className="font-mono tabular-nums text-2xl font-black text-amber-400 mt-0.5">
              {telemetry.totalCheckIns}
            </div>
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
            <div className="text-[11px] font-semibold text-slate-400">Active Collectors</div>
            <div className="font-mono tabular-nums text-2xl font-black text-emerald-400 mt-0.5">
              {telemetry.uniqueCollectors}
            </div>
          </div>

          <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
            <div className="text-[11px] font-semibold text-slate-400">Gold & Mythic Cards</div>
            <div className="font-mono tabular-nums text-2xl font-black text-cyan-300 mt-0.5">
              {telemetry.goldOrDiamondCount}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
            <div className="text-[11px] font-semibold text-slate-400">Total Card XP Issued</div>
            <div className="font-mono tabular-nums text-2xl font-black text-amber-300 mt-0.5">
              +{telemetry.totalXpAwarded} XP
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {toast && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-bold animate-in fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-NAVIGATION BAR                                                  */}
      {/* =================================================================== */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap gap-2">
        {[
          {
            id: 'ledger',
            label: 'Collector Card Ledger',
            badge: allCards.length,
            icon: Users
          },
          {
            id: 'fleet-studio',
            label: 'Fleet Card Studio & Art',
            badge: trucks.length,
            icon: TruckIcon
          },
          {
            id: 'rarity-xp',
            label: 'Rarity Tiers & XP Rules',
            badge: '4 Tiers',
            icon: Sliders
          },
          {
            id: 'cuisine-sets',
            label: 'Themed Sets & Vouchers',
            badge: (systemConfig.customSets || []).length,
            icon: Gift
          },
          {
            id: 'bulk-tools',
            label: 'Bulk Sync & Export',
            icon: Settings
          }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id as AdminCardTab)}
              className={`flex-1 min-w-[150px] py-2.5 px-3.5 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`font-mono tabular-nums px-2 py-0.5 rounded-md text-[10px] font-black ${
                    isActive ? 'bg-white/15 text-amber-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: COLLECTOR CARD LEDGER (USER CARDS CRUD)                      */}
      {/* =================================================================== */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {(['all', 'bronze', 'silver', 'gold', 'diamond'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setLedgerRarityFilter(r)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    ledgerRarityFilter === r
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {r === 'all' ? `All Cards (${allCards.length})` : `${r} Tier`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search user email, UID, truck, dish, or #serial..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>

              <button
                type="button"
                onClick={handleExportLedgerCsv}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <RefreshCw className="w-7 h-7 animate-spin text-amber-500 mx-auto" />
              <p className="text-xs font-bold text-slate-500">
                Loading platform-wide trading card ledger...
              </p>
            </div>
          ) : filteredLedgerCards.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                <Layers className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900">
                  No Collected Trading Cards Found
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  No user cards match your current filter, or no cards have been minted yet. Use the button below to grant a trading card to any user.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenGrantModal}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors cursor-pointer"
              >
                + Mint First Trading Card
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5">Collector / Foodie</th>
                      <th className="px-4 py-3.5">Food Truck & Serial</th>
                      <th className="px-4 py-3.5">Rarity Tier</th>
                      <th className="px-4 py-3.5 text-right">Visits</th>
                      <th className="px-4 py-3.5">Signature Dish Logged</th>
                      <th className="px-4 py-3.5">Last Check-In</th>
                      <th className="px-4 py-3.5 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredLedgerCards.map((card) => {
                      const ownerUser = usersMap[card.userId];
                      const rarityInfo =
                        systemConfig.rarityTiers[card.rarity] || DEFAULT_RARITY_METADATA[card.rarity];
                      const isDeleting = confirmDeleteCardId === card.id;

                      return (
                        <tr key={card.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900 truncate max-w-[180px]">
                              {card.userName || ownerUser?.name || 'Foodie Collector'}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate max-w-[180px]">
                              {card.userEmail || ownerUser?.email || card.userId}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono tabular-nums text-xs font-black text-slate-500">
                                {card.serialNumber || '#001'}
                              </span>
                              <span className="font-bold text-slate-900">{card.truckName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">{card.cuisine}</div>
                          </td>

                          <td className="px-4 py-3.5">
                            <span className="font-bold text-xs text-slate-900">
                              {rarityInfo?.label || card.rarity}
                            </span>
                            <span className="block text-[10px] text-slate-500 font-mono tabular-nums">
                              {rarityInfo?.perkDiscountPercent || 5}% Window Perk
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right font-mono tabular-nums font-black text-slate-900">
                            {card.visitCount || 1}
                          </td>

                          <td className="px-4 py-3.5 max-w-[200px] truncate text-xs text-slate-600">
                            {card.favoriteDish || '—'}
                          </td>

                          <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-slate-500">
                            {card.lastVisitedAt
                              ? new Date(card.lastVisitedAt).toLocaleDateString()
                              : '—'}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditCardModal(card)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>

                              {isDeleting ? (
                                <div className="inline-flex items-center gap-1 bg-rose-50 p-1 rounded-lg border border-rose-200">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleDeleteUserCard(card)}
                                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCardId(null)}
                                    className="px-1.5 py-0.5 text-[11px] text-slate-600 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCardId(card.id)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Revoke card"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: FLEET CARD STUDIO & CUSTOM TEMPLATES                         */}
      {/* =================================================================== */}
      {activeSubTab === 'fleet-studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Truck Selector & Custom Card Template Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-lg font-black text-slate-900">
                Fleet Card Template & Artwork Customizer
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize the collector serial number, signature dish move, edition badge, XP multiplier, and custom artwork for any food truck in the directory.
              </p>
            </div>

            <form onSubmit={handleSaveTruckTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Food Truck to Customize
                </label>
                <select
                  value={selectedStudioTruckId}
                  onChange={(e) => setSelectedStudioTruckId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {trucks.map((t, idx) => (
                    <option key={t.id} value={t.id}>
                      {formatCollectorSerial(idx, t.id)} — {t.name} ({t.cuisine})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Collector Serial Number
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={studioSerial}
                    onChange={(e) => setStudioSerial(e.target.value)}
                    placeholder="#001"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Edition Tag / Stamp
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={studioEditionBadge}
                    onChange={(e) => setStudioEditionBadge(e.target.value)}
                    placeholder="1st Edition / Founder"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Check-In XP Multiplier
                  </label>
                  <select
                    value={studioXpMultiplier}
                    onChange={(e) => setStudioXpMultiplier(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono font-bold text-slate-900"
                  >
                    <option value={1}>1x Standard XP</option>
                    <option value={1.5}>1.5x Featured Boost</option>
                    <option value={2}>2x Double XP Event</option>
                    <option value={3}>3x Legendary Bonus</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Signature Dish Move (Front of Card Stat)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={studioDish}
                  onChange={(e) => setStudioDish(e.target.value)}
                  placeholder="e.g., Birria Street Tacos & Consomé"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Custom Card Artwork Image URL (Leave blank to use Truck Profile Photo)
                </label>
                <input
                  type="url"
                  value={studioCustomArtUrl}
                  onChange={(e) => setStudioCustomArtUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Guaranteed Minimum Unlock Rarity
                  </label>
                  <select
                    value={studioMinRarity}
                    onChange={(e) => setStudioMinRarity(e.target.value as TradingCardRarity)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-bold text-slate-900"
                  >
                    <option value="bronze">Street Bronze (Default 1st Visit)</option>
                    <option value="silver">Chrome Silver Instant Unlock</option>
                    <option value="gold">Holographic Gold Instant Unlock</option>
                    <option value="diamond">Mythic Diamond Instant Unlock</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={studioIsCollectable}
                      onChange={(e) => setStudioIsCollectable(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 rounded"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Allow Foodies to Check In & Collect Card
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-black transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4 text-amber-400" />
                  <span>{saving ? 'Saving Template...' : 'Save Truck Card Template'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right 5 Columns: Live Interactive 3D Holographic Card Preview */}
          <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-amber-400">Live 3D Preview</span>
                <h4 className="text-base font-black text-white">
                  Interactive Holographic Inspector
                </h4>
              </div>

              {/* Preview Rarity Switcher */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {(['bronze', 'silver', 'gold', 'diamond'] as TradingCardRarity[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setPreviewRarity(r);
                      setPreviewVisits(
                        systemConfig.rarityTiers[r]?.minVisits ||
                          DEFAULT_RARITY_METADATA[r].minVisits
                      );
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold capitalize cursor-pointer ${
                      previewRarity === r
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {selectedStudioTruck ? (
              <div className="max-w-xs mx-auto">
                <TradingCard3DItem
                  truck={selectedStudioTruck}
                  serialNumber={studioSerial || '#001'}
                  templateOverride={{
                    truckId: selectedStudioTruck.id,
                    customSerialNumber: studioSerial || '#001',
                    signatureDishOverride: studioDish,
                    editionBadge: studioEditionBadge,
                    customCardArtUrl: studioCustomArtUrl || undefined,
                    xpMultiplier: studioXpMultiplier,
                    guaranteedMinRarity: studioMinRarity,
                    isCollectable: studioIsCollectable,
                    updatedAt: new Date().toISOString()
                  }}
                  collectedCard={{
                    id: 'preview_card',
                    userId: 'super_admin_preview',
                    truckId: selectedStudioTruck.id,
                    truckName: selectedStudioTruck.name,
                    cuisine: selectedStudioTruck.cuisine || 'Street Food',
                    visitCount: previewVisits,
                    rarity: previewRarity,
                    serialNumber: studioSerial || '#001',
                    favoriteDish: studioDish || getSignatureDishSuggestion(selectedStudioTruck),
                    firstVisitedAt: new Date().toISOString(),
                    lastVisitedAt: new Date().toISOString(),
                    visitHistory: [
                      {
                        date: new Date().toISOString(),
                        dishOrdered: studioDish || getSignatureDishSuggestion(selectedStudioTruck),
                        note: 'Live 3D Studio Preview'
                      }
                    ],
                    updatedAt: new Date().toISOString()
                  }}
                  onOpenCheckIn={() => {}}
                />
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                No food trucks available to preview.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: RARITY TIERS & XP ECONOMY RULES                              */}
      {/* =================================================================== */}
      {activeSubTab === 'rarity-xp' && (
        <div className="space-y-6">
          {/* Global XP & Cooldown Economy Settings */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Global XP Economy & Check-In Governance
                </h3>
                <p className="text-xs text-slate-500">
                  Control how much Foodie Loyalty XP is awarded per card unlock and repeat visit, plus check-in cooldown rules.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={systemConfig.systemEnabled}
                  onChange={(e) =>
                    setSystemConfig((prev) => ({ ...prev, systemEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span className="text-xs font-black text-slate-900">
                  Trading Card Vault Enabled
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  First Card Unlock XP Reward
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={systemConfig.firstUnlockXP}
                  onChange={(e) =>
                    setSystemConfig((prev) => ({
                      ...prev,
                      firstUnlockXP: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Repeat Visit Check-In XP Reward
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={systemConfig.repeatVisitXP}
                  onChange={(e) =>
                    setSystemConfig((prev) => ({
                      ...prev,
                      repeatVisitXP: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Repeat Check-In Cooldown (Hours)
                </label>
                <input
                  type="number"
                  min={0}
                  max={168}
                  value={systemConfig.checkInCooldownHours}
                  onChange={(e) =>
                    setSystemConfig((prev) => ({
                      ...prev,
                      checkInCooldownHours: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                />
                <span className="text-[11px] text-slate-400">
                  Set to 0 for instant repeat check-ins.
                </span>
              </div>
            </div>
          </div>

          {/* 4 Rarity Tiers Editor Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(['bronze', 'silver', 'gold', 'diamond'] as TradingCardRarity[]).map((tierKey) => {
              const tier = systemConfig.rarityTiers[tierKey] || DEFAULT_RARITY_METADATA[tierKey];

              const updateTierField = (field: keyof typeof tier, value: any) => {
                setSystemConfig((prev) => ({
                  ...prev,
                  rarityTiers: {
                    ...prev.rarityTiers,
                    [tierKey]: {
                      ...prev.rarityTiers[tierKey],
                      [field]: value
                    }
                  }
                }));
              };

              return (
                <div
                  key={tierKey}
                  className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Rarity Tier: {tierKey.toUpperCase()}
                      </span>
                      <h4 className="text-base font-black text-slate-900">{tier.label}</h4>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-black px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                      {tier.minVisits}+ Visits
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Tier Display Title
                      </label>
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) => updateTierField('label', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Min Visits Required
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={tier.minVisits}
                        onChange={(e) =>
                          updateTierField('minVisits', Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Window Discount %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={tier.perkDiscountPercent}
                        onChange={(e) =>
                          updateTierField(
                            'perkDiscountPercent',
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Voucher Code Prefix
                      </label>
                      <input
                        type="text"
                        maxLength={16}
                        value={tier.voucherPrefix}
                        onChange={(e) =>
                          updateTierField('voucherPrefix', e.target.value.toUpperCase())
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Cardholder Perk Description
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={tier.perkDescription}
                      onChange={(e) => updateTierField('perkDescription', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                handleSaveSystemConfig(
                  systemConfig,
                  'Rarity Tiers & XP Economy rules saved to Firestore!'
                )
              }
              className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-black shadow-md transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4 text-amber-400" />
              <span>{saving ? 'Saving Rules...' : 'Save All Rarity & XP Rules'}</span>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: THEMED CUISINE SETS & VOUCHER MANAGER                        */}
      {/* =================================================================== */}
      {activeSubTab === 'cuisine-sets' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-black text-slate-900">
                Themed Cuisine Collector Sets & Voucher Codes
              </h3>
              <p className="text-xs text-slate-500">
                Configure themed card sets and the discount voucher codes foodies unlock when they complete each set.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsNewSetModal(true);
                setEditingSet({
                  id: `custom_set_${Date.now()}`,
                  title: '',
                  subtitle: 'Bellevue Collector Set',
                  description: '',
                  keywords: [],
                  requiredCount: 3,
                  rewardDiscountPercent: 12,
                  voucherCode: 'COLLECTOR12',
                  rewardLabel: '12% Off Window Voucher',
                  isActive: true
                });
              }}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Collector Set</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(systemConfig.customSets || []).map((setItem) => {
              const isConfirmingDel = confirmDeleteSetId === setItem.id;
              return (
                <div
                  key={setItem.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-600">
                        {setItem.subtitle}
                      </span>
                      <span className="font-mono tabular-nums text-xs font-black px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {setItem.rewardDiscountPercent}% OFF · {setItem.voucherCode}
                      </span>
                    </div>

                    <h4 className="text-base font-black text-slate-900">{setItem.title}</h4>
                    <p className="text-xs text-slate-600">{setItem.description}</p>

                    <div className="text-[11px] text-slate-500 pt-1">
                      <strong>Target Requirement:</strong> {setItem.requiredCount} qualifying trucks ·{' '}
                      <strong>Keywords:</strong>{' '}
                      {setItem.keywords && setItem.keywords.length > 0
                        ? setItem.keywords.join(', ')
                        : 'Any Food Truck in Fleet'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span className="text-xs font-semibold text-slate-700">
                      Reward: {setItem.rewardLabel}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewSetModal(false);
                          setEditingSet({ ...setItem });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Set</span>
                      </button>

                      {isConfirmingDel ? (
                        <div className="flex items-center gap-1 bg-rose-50 p-1 rounded-lg border border-rose-200">
                          <button
                            type="button"
                            onClick={() => handleDeleteSet(setItem.id)}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSetId(null)}
                            className="px-1.5 py-0.5 text-[11px] text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSetId(setItem.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete Collector Set"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* =================================================================== */}
      {/* TAB 5: BULK MAINTENANCE & EXPORT TOOLS                              */}
      {/* =================================================================== */}
      {activeSubTab === 'bulk-tools' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Tool 1: Recalculate All Rarities */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <RefreshCw className="w-5 h-5" />
              </div>
              <h4 className="text-base font-black text-slate-900">
                Recalculate All Card Rarities
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Changed the visit thresholds for Silver, Gold, or Diamond? Run a batch recalculation across all {allCards.length} collected user cards in Firestore.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  const count = await tradingCardService.adminRecalculateAllRarities();
                  await loadAllPortalData();
                  showNotice(
                    'success',
                    `Recalculated all user cards — ${count} card(s) updated to new rarity tiers.`
                  );
                } catch (err: any) {
                  showNotice('error', err?.message || 'Batch recalculation failed.');
                } finally {
                  setSaving(false);
                }
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Run Rarity Recalculation
            </button>
          </div>

          {/* Tool 2: Export Full CSV Ledger */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Download className="w-5 h-5" />
              </div>
              <h4 className="text-base font-black text-slate-900">
                Export Collector Ledger (CSV)
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Download a complete spreadsheet of all collected food truck trading cards, visit counts, rarity tiers, and favorite dishes for marketing or loyalty audits.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportLedgerCsv}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Download CSV Report ({allCards.length} Rows)
            </button>
          </div>

          {/* Tool 3: Restore Default Rarity & Set Config */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <RotateCcw className="w-5 h-5" />
              </div>
              <h4 className="text-base font-black text-slate-900">
                Restore Default System Rules
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Reset XP values, rarity visit thresholds, and the 5 themed cuisine sets back to factory defaults without deleting any user's collected cards.
              </p>
            </div>
            {confirmResetDefaults ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const def = getDefaultSystemConfig();
                    await handleSaveSystemConfig(
                      def,
                      'Restored factory default Rarity Tiers, XP Rules, and Cuisine Sets!'
                    );
                    setConfirmResetDefaults(false);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetDefaults(false)}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetDefaults(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Reset Rules to Defaults
              </button>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: GRANT / EDIT USER TRADING CARD                             */}
      {/* =================================================================== */}
      {showGrantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200 shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowGrantModal(false)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-xs font-bold text-amber-600">
                Super Admin Card Override
              </span>
              <h3 className="text-xl font-black text-slate-900">
                {editingCard ? 'Edit Collected Trading Card' : 'Mint & Grant Trading Card to User'}
              </h3>
            </div>

            <form onSubmit={handleSaveUserCard} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Target Foodie Account (Select User or Enter UID)
                </label>
                <select
                  value={usersMap[formUserId] ? formUserId : ''}
                  onChange={(e) => {
                    if (e.target.value) setFormUserId(e.target.value);
                  }}
                  disabled={Boolean(editingCard)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 mb-2"
                >
                  <option value="">-- Select Registered User Account --</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name || 'User'} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={formUserId}
                  onChange={(e) => setFormUserId(e.target.value)}
                  disabled={Boolean(editingCard)}
                  placeholder="Or paste custom User UID / guest_explorer..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Food Truck
                </label>
                <select
                  value={formTruckId}
                  disabled={Boolean(editingCard)}
                  onChange={(e) => {
                    const tid = e.target.value;
                    setFormTruckId(tid);
                    const idx = trucks.findIndex((t) => t.id === tid);
                    const trk = trucks[idx];
                    if (trk) {
                      setFormSerialNumber(formatCollectorSerial(Math.max(0, idx), tid));
                      setFormFavoriteDish(getSignatureDishSuggestion(trk));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900"
                >
                  {trucks.map((t, idx) => (
                    <option key={t.id} value={t.id}>
                      {formatCollectorSerial(idx, t.id)} — {t.name} ({t.cuisine})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Visit Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={formVisitCount}
                    onChange={(e) => setFormVisitCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rarity Tier
                  </label>
                  <select
                    value={formRarityOverride}
                    onChange={(e) => setFormRarityOverride(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
                  >
                    <option value="auto">Auto from Visits</option>
                    <option value="bronze">Street Bronze</option>
                    <option value="silver">Chrome Silver</option>
                    <option value="gold">Holographic Gold</option>
                    <option value="diamond">Mythic Diamond</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Serial #
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={formSerialNumber}
                    onChange={(e) => setFormSerialNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-sm font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Signature Dish Ordered
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={formFavoriteDish}
                  onChange={(e) => setFormFavoriteDish(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Admin Audit Note (Added to Card Back Visit History)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={formAdminNote}
                  onChange={(e) => setFormAdminNote(e.target.value)}
                  placeholder="e.g., VIP Event Check-In Bonus"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-sm cursor-pointer"
                >
                  {saving ? 'Saving...' : editingCard ? 'Save Card Changes' : 'Mint & Grant Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: CREATE / EDIT THEMED CUISINE SET                           */}
      {/* =================================================================== */}
      {editingSet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200 shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditingSet(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-xs font-bold text-amber-600">
                Themed Set & Voucher Editor
              </span>
              <h3 className="text-xl font-black text-slate-900">
                {isNewSetModal ? 'Create New Collector Set' : `Edit ${editingSet.title}`}
              </h3>
            </div>

            <form onSubmit={handleSaveSetModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Set Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSet.title}
                    onChange={(e) =>
                      setEditingSet({ ...editingSet, title: e.target.value })
                    }
                    placeholder="e.g., Taco & Fiesta Trail"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Subtitle / Category
                  </label>
                  <input
                    type="text"
                    value={editingSet.subtitle}
                    onChange={(e) =>
                      setEditingSet({ ...editingSet, subtitle: e.target.value })
                    }
                    placeholder="e.g., Mexican & Latin Street Food"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingSet.description}
                  onChange={(e) =>
                    setEditingSet({ ...editingSet, description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Qualifying Cuisine Keywords (Comma-separated; leave empty for any truck)
                </label>
                <input
                  type="text"
                  value={(editingSet.keywords || []).join(', ')}
                  onChange={(e) =>
                    setEditingSet({
                      ...editingSet,
                      keywords: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    })
                  }
                  placeholder="taco, mexican, birria, latin"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cards Required
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editingSet.requiredCount}
                    onChange={(e) =>
                      setEditingSet({
                        ...editingSet,
                        requiredCount: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Discount %
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editingSet.rewardDiscountPercent}
                    onChange={(e) =>
                      setEditingSet({
                        ...editingSet,
                        rewardDiscountPercent: Math.max(1, Number(e.target.value) || 10)
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono tabular-nums text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Voucher Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSet.voucherCode}
                    onChange={(e) =>
                      setEditingSet({
                        ...editingSet,
                        voucherCode: e.target.value.toUpperCase()
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono text-sm font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reward Label Shown to Foodies
                </label>
                <input
                  type="text"
                  value={editingSet.rewardLabel}
                  onChange={(e) =>
                    setEditingSet({ ...editingSet, rewardLabel: e.target.value })
                  }
                  placeholder="12% Off Window Voucher + Free Drink"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingSet(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Collector Set'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
