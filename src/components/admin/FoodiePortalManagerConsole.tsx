import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Tag,
  Layers,
  Heart,
  MessageSquare,
  UtensilsCrossed,
  Star,
  Trophy,
  Settings,
  Bell,
  MapPin,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Sliders,
  ShieldCheck,
  RefreshCw,
  Compass,
  Megaphone,
  Lock,
  Unlock,
  ChevronRight,
  Zap,
  Globe
} from 'lucide-react';
import {
  useFoodiePortalSettings,
  FoodiePortalFeatureConfig,
  DEFAULT_FOODIE_PORTAL_CONFIG,
} from '../../services/foodiePortalSettingsService';

export interface FoodiePortalManagerConsoleProps {
  currentAdminEmail?: string;
  onNavigateAdminTab?: (tabId: string) => void;
}

interface FeatureItemMeta {
  key: keyof FoodiePortalFeatureConfig;
  label: string;
  badge?: string;
  description: string;
  locationLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  category: 'beta' | 'core' | 'engagement';
}

const FEATURE_ITEMS: FeatureItemMeta[] = [
  {
    key: 'classifiedsPortalTabEnabled',
    label: 'Classified Ads (Foodie Hub Tab & Manager)',
    badge: 'BETA',
    description: 'Controls the "Classified Ads" seller dashboard tab and listing manager inside the Foodie Portal (/dashboard/foodie).',
    locationLabel: 'Foodie Sidebar & Dashboard',
    icon: Tag,
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
    category: 'beta',
  },
  {
    key: 'classifiedsTopNavLinkEnabled',
    label: 'Classifieds Link in Main Navigation Bar',
    badge: 'BETA',
    description: 'Controls whether the public "/classifieds" link is displayed in the site-wide top header and mobile bottom navigation bar.',
    locationLabel: 'Global Top & Mobile Nav',
    icon: Globe,
    accentColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    category: 'beta',
  },
  {
    key: 'tradingCardsPortalTabEnabled',
    label: '3D Collector Trading Cards Vault Tab',
    badge: 'BETA',
    description: 'Controls the "Trading Cards" 3D Collector Vault tab and summary metric counter inside the Foodie Portal.',
    locationLabel: 'Foodie Sidebar, Tabs & Hero Ribbon',
    icon: Layers,
    accentColor: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    category: 'beta',
  },
  {
    key: 'tradingCardsTruckCheckInEnabled',
    label: 'Truck Page "Collect Trading Card" Check-In Button',
    badge: 'BETA',
    description: 'Controls the "Collect Trading Card / Check In" action button on public Food Truck detail pages (/trucks/:id).',
    locationLabel: 'Public Food Truck Profiles',
    icon: Zap,
    accentColor: 'text-orange-500 bg-orange-500/10 border-orange-500/20',
    category: 'beta',
  },
  {
    key: 'favoritesTabEnabled',
    label: 'Saved Favorites Fleet',
    description: 'Allows foodies to view, search, and manage their bookmarked food trucks and today’s live serving status.',
    locationLabel: 'Foodie Portal Primary Tab',
    icon: Heart,
    accentColor: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
    category: 'core',
  },
  {
    key: 'messengerTabEnabled',
    label: 'Live Owner Messenger & Direct Chat',
    description: 'Real-time direct chat between foodies and food truck operators, including unread message toast alerts.',
    locationLabel: 'Foodie Sidebar & Mobile Header',
    icon: MessageSquare,
    accentColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    category: 'core',
  },
  {
    key: 'cateringTabEnabled',
    label: 'Catering & RFP Quote Tracker',
    description: 'Allows diners and event planners to track submitted catering inquiries, vendor bids, and saved RFP drafts.',
    locationLabel: 'Foodie Sidebar & Inner Tabs',
    icon: UtensilsCrossed,
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
    category: 'core',
  },
  {
    key: 'reviewsTabEnabled',
    label: 'Verified Window Reviews & Ratings',
    description: 'Enables foodies to view, edit, and manage their submitted star ratings and window order feedback.',
    locationLabel: 'Foodie Sidebar & Inner Tabs',
    icon: Star,
    accentColor: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    category: 'core',
  },
  {
    key: 'loyaltyTabEnabled',
    label: 'Foodie XP, Loyalty Tiers & Badges',
    description: 'Gamified Foodie Explorer XP progress bar, tier badges, and unlockable achievement perks.',
    locationLabel: 'Foodie Hero Banner & Loyalty Tab',
    icon: Trophy,
    accentColor: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20',
    category: 'engagement',
  },
  {
    key: 'neighborhoodPulseEnabled',
    label: 'Neighborhood Live Truck Pulse Radar',
    description: 'Interactive neighborhood chip in the Foodie Hub header showing live trucks serving in the diner’s primary zone.',
    locationLabel: 'Foodie Hero Banner',
    icon: MapPin,
    accentColor: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
    category: 'engagement',
  },
  {
    key: 'accountSettingsTabEnabled',
    label: 'Account Settings & Taste Preferences',
    description: 'Profile identity, dietary restriction tags, favorite cuisine selectors, and security settings.',
    locationLabel: 'Foodie Sidebar & Inner Tabs',
    icon: Settings,
    accentColor: 'text-slate-500 bg-slate-500/10 border-slate-500/20',
    category: 'core',
  },
  {
    key: 'alertsPerksTabEnabled',
    label: 'Arrival Alerts & Email Perks',
    description: 'Notification preferences for food truck arrival alerts, weekly schedule digests, and lunch pulses.',
    locationLabel: 'Foodie Sidebar & Inner Tabs',
    icon: Bell,
    accentColor: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
    category: 'engagement',
  },
];

export const FoodiePortalManagerConsole: React.FC<FoodiePortalManagerConsoleProps> = ({
  currentAdminEmail = 'Gourminis@gmail.com',
  onNavigateAdminTab,
}) => {
  const { config, saving, updateSettings } = useFoodiePortalSettings();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [bannerDraft, setBannerDraft] = useState(config.betaAnnouncementText || '');

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleToggleFeature = async (key: keyof FoodiePortalFeatureConfig, label: string) => {
    const currentValue = Boolean(config[key]);
    const nextValue = !currentValue;
    try {
      await updateSettings({ [key]: nextValue }, currentAdminEmail);
      showToast(
        'success',
        `${label} is now ${nextValue ? 'ENABLED (Live in Foodie Portal)' : 'DISABLED (Hidden from Foodie Portal)'}.`
      );
    } catch (err: any) {
      showToast('error', `Failed to update ${label}: ${err?.message || 'Permission error'}`);
    }
  };

  const handleToggleAllClassifieds = async () => {
    const bothOn = config.classifiedsPortalTabEnabled && config.classifiedsTopNavLinkEnabled;
    const nextState = !bothOn;
    try {
      await updateSettings(
        {
          classifiedsPortalTabEnabled: nextState,
          classifiedsTopNavLinkEnabled: nextState,
        },
        currentAdminEmail
      );
      showToast(
        'success',
        nextState
          ? 'Classified Ads (Portal Tab & Top Nav Link) are now ENABLED.'
          : 'Classified Ads (Portal Tab & Top Nav Link) are now HIDDEN while you beta test.'
      );
    } catch (err: any) {
      showToast('error', `Failed to update Classifieds toggle: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleToggleAllTradingCards = async () => {
    const bothOn = config.tradingCardsPortalTabEnabled && config.tradingCardsTruckCheckInEnabled;
    const nextState = !bothOn;
    try {
      await updateSettings(
        {
          tradingCardsPortalTabEnabled: nextState,
          tradingCardsTruckCheckInEnabled: nextState,
        },
        currentAdminEmail
      );
      showToast(
        'success',
        nextState
          ? 'Trading Cards (3D Vault & Truck Check-In) are now ENABLED.'
          : 'Trading Cards (3D Vault & Truck Check-In) are now HIDDEN while you beta test.'
      );
    } catch (err: any) {
      showToast('error', `Failed to update Trading Cards toggle: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleApplyPreset = async (preset: 'hide_beta' | 'enable_all' | 'core_only') => {
    try {
      if (preset === 'hide_beta') {
        await updateSettings(
          {
            classifiedsPortalTabEnabled: false,
            classifiedsTopNavLinkEnabled: false,
            tradingCardsPortalTabEnabled: false,
            tradingCardsTruckCheckInEnabled: false,
            favoritesTabEnabled: true,
            messengerTabEnabled: true,
            cateringTabEnabled: true,
            reviewsTabEnabled: true,
            loyaltyTabEnabled: true,
            accountSettingsTabEnabled: true,
            alertsPerksTabEnabled: true,
            neighborhoodPulseEnabled: true,
          },
          currentAdminEmail
        );
        showToast(
          'success',
          'Applied Beta Lockdown Preset: Classified Ads & Trading Cards are now turned OFF across the Foodie Portal.'
        );
      } else if (preset === 'enable_all') {
        await updateSettings(
          {
            ...DEFAULT_FOODIE_PORTAL_CONFIG,
            superAdminBypassDisabledFeatures: config.superAdminBypassDisabledFeatures,
            showBetaAnnouncementBanner: config.showBetaAnnouncementBanner,
            betaAnnouncementText: config.betaAnnouncementText,
          },
          currentAdminEmail
        );
        showToast('success', 'All Foodie Portal features and links are now ENABLED.');
      } else if (preset === 'core_only') {
        await updateSettings(
          {
            classifiedsPortalTabEnabled: false,
            classifiedsTopNavLinkEnabled: false,
            tradingCardsPortalTabEnabled: false,
            tradingCardsTruckCheckInEnabled: false,
            loyaltyTabEnabled: false,
            neighborhoodPulseEnabled: false,
            alertsPerksTabEnabled: false,
            favoritesTabEnabled: true,
            messengerTabEnabled: true,
            cateringTabEnabled: true,
            reviewsTabEnabled: true,
            accountSettingsTabEnabled: true,
          },
          currentAdminEmail
        );
        showToast('success', 'Applied Streamlined Core Preset: Only Favorites, Messenger, Catering, Reviews & Account Settings are active.');
      }
    } catch (err: any) {
      showToast('error', `Failed to apply preset: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleSaveBannerText = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings({ betaAnnouncementText: bannerDraft.trim() }, currentAdminEmail);
      showToast('success', 'Foodie Portal announcement banner text saved.');
    } catch (err: any) {
      showToast('error', `Failed to save banner text: ${err?.message || 'Unknown error'}`);
    }
  };

  const activeFeatureCount = FEATURE_ITEMS.filter((item) => Boolean(config[item.key])).length;
  const classifiedsFullyOn = config.classifiedsPortalTabEnabled && config.classifiedsTopNavLinkEnabled;
  const tradingCardsFullyOn = config.tradingCardsPortalTabEnabled && config.tradingCardsTruckCheckInEnabled;

  // Simulated preview of visible sidebar items in FoodieProfilePage
  const previewSidebarTabs = [
    { id: 'favorites', label: 'Saved Favorites', enabled: config.favoritesTabEnabled, badge: undefined },
    { id: 'classifieds', label: 'Classified Ads', enabled: config.classifiedsPortalTabEnabled, badge: 'SELL' },
    { id: 'cards', label: 'Trading Cards', enabled: config.tradingCardsPortalTabEnabled, badge: '3D VAULT' },
    { id: 'messenger', label: 'Live Messenger', enabled: config.messengerTabEnabled, badge: 'LIVE' },
    { id: 'catering', label: 'Catering & RFPs', enabled: config.cateringTabEnabled, badge: undefined },
    { id: 'reviews', label: 'My Reviews', enabled: config.reviewsTabEnabled, badge: undefined },
    { id: 'loyalty', label: 'Loyalty & Badges', enabled: config.loyaltyTabEnabled, badge: undefined },
    { id: 'account', label: 'Account Settings', enabled: config.accountSettingsTabEnabled, badge: undefined },
    { id: 'preferences', label: 'Alerts & Perks', enabled: config.alertsPerksTabEnabled, badge: undefined },
  ];

  return (
    <div className="space-y-6">
      {/* Top Hero Header */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-indigo-500/30 shadow-xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>Super Admin • Foodie Portal Feature Manager</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Foodie Portal Manager &amp; Beta Feature Toggles
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Instantly toggle Foodie Portal modules on and off in real time—including the{' '}
              <strong className="text-white">Classified Ads link</strong> and{' '}
              <strong className="text-white">3D Collector Trading Cards</strong>—while you beta test and work out the kinks. Changes sync immediately via Firestore across all connected sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/15 text-center">
              <div className="text-xl sm:text-2xl font-black text-amber-400 tabular-nums">
                {activeFeatureCount} / {FEATURE_ITEMS.length}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Features Live
              </div>
            </div>

            <Link
              to="/dashboard/foodie"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm transition-all shadow-lg cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Open Foodie Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Quick Preset Bar */}
        <div className="relative z-10 mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-bold text-slate-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>One-Click Rollout Presets:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleApplyPreset('hide_beta')}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <EyeOff className="w-3.5 h-3.5 text-rose-400" />
              <span>Hide Beta Features (Turn Off Classifieds &amp; Trading Cards)</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleApplyPreset('enable_all')}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              <span>Enable All Features</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleApplyPreset('core_only')}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-white/10 hover:bg-white/20 text-slate-200 border border-white/15 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-300" />
              <span>Core Essentials Only</span>
            </button>
          </div>
        </div>
      </div>

      {/* Action Feedback Toast */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-bold shadow-sm transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 1: FEATURED BETA CONTROLS (CLASSIFIED ADS & TRADING CARDS) */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card A: Classified Ads Master & Granular Controls */}
        <div
          className={`bg-white rounded-3xl p-6 border-2 shadow-xs transition-all space-y-5 ${
            classifiedsFullyOn
              ? 'border-indigo-200'
              : !config.classifiedsPortalTabEnabled && !config.classifiedsTopNavLinkEnabled
              ? 'border-rose-200 bg-rose-50/20'
              : 'border-amber-200'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-indigo-600 text-white shadow-sm shrink-0">
                <Tag className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black text-slate-900">Classified Ads Marketplace</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      classifiedsFullyOn
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : !config.classifiedsPortalTabEnabled && !config.classifiedsTopNavLinkEnabled
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {classifiedsFullyOn
                      ? 'LIVE IN PORTAL & NAV'
                      : !config.classifiedsPortalTabEnabled && !config.classifiedsTopNavLinkEnabled
                      ? 'OFF / HIDDEN FOR BETA'
                      : 'PARTIALLY ENABLED'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Control visibility of the Classified Ads link in the Foodie Portal sidebar and the global top navigation bar while beta testing.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleToggleAllClassifieds}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 shadow-2xs ${
                classifiedsFullyOn
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {classifiedsFullyOn ? 'Turn Off All Classifieds' : 'Turn On All Classifieds'}
            </button>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            {/* Sub-toggle 1: Foodie Portal Tab */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="pr-3">
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Foodie Portal "Classified Ads" Tab</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      config.classifiedsPortalTabEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {config.classifiedsPortalTabEnabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Shows or hides the Classified Ads item in the Foodie Hub left navigation sidebar (`/dashboard/foodie`).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.classifiedsPortalTabEnabled}
                onClick={() =>
                  handleToggleFeature('classifiedsPortalTabEnabled', 'Classified Ads Foodie Portal Tab')
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.classifiedsPortalTabEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.classifiedsPortalTabEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Sub-toggle 2: Top Navigation Link */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="pr-3">
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Main Header &amp; Mobile "Classifieds" Link</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      config.classifiedsTopNavLinkEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {config.classifiedsTopNavLinkEnabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Shows or hides the `/classifieds` link in the global top header bar and mobile bottom tab bar.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.classifiedsTopNavLinkEnabled}
                onClick={() =>
                  handleToggleFeature('classifiedsTopNavLinkEnabled', 'Global Classifieds Navigation Link')
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.classifiedsTopNavLinkEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.classifiedsTopNavLinkEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
            <Link
              to="/classifieds"
              className="font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
            >
              <span>Preview /classifieds Page</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {onNavigateAdminTab && (
              <button
                type="button"
                onClick={() => onNavigateAdminTab('classifieds')}
                className="font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Classifieds Admin Console</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Card B: Trading Cards Master & Granular Controls */}
        <div
          className={`bg-white rounded-3xl p-6 border-2 shadow-xs transition-all space-y-5 ${
            tradingCardsFullyOn
              ? 'border-amber-200'
              : !config.tradingCardsPortalTabEnabled && !config.tradingCardsTruckCheckInEnabled
              ? 'border-rose-200 bg-rose-50/20'
              : 'border-amber-200'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-amber-500 text-slate-950 shadow-sm shrink-0">
                <Layers className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black text-slate-900">3D Collector Trading Cards</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      tradingCardsFullyOn
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : !config.tradingCardsPortalTabEnabled && !config.tradingCardsTruckCheckInEnabled
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {tradingCardsFullyOn
                      ? 'LIVE IN PORTAL & TRUCKS'
                      : !config.tradingCardsPortalTabEnabled && !config.tradingCardsTruckCheckInEnabled
                      ? 'OFF / HIDDEN FOR BETA'
                      : 'PARTIALLY ENABLED'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Control visibility of the 3D Trading Card Vault in the Foodie Portal and the Check-In button on food truck profiles.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleToggleAllTradingCards}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 shadow-2xs ${
                tradingCardsFullyOn
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {tradingCardsFullyOn ? 'Turn Off All Trading Cards' : 'Turn On All Trading Cards'}
            </button>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            {/* Sub-toggle 1: Foodie Portal Vault Tab */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="pr-3">
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Foodie Portal "Trading Cards" Vault Tab</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      config.tradingCardsPortalTabEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {config.tradingCardsPortalTabEnabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Shows or hides the 3D Trading Cards tab, vault deck, and summary metric counter in `/dashboard/foodie`.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.tradingCardsPortalTabEnabled}
                onClick={() =>
                  handleToggleFeature('tradingCardsPortalTabEnabled', 'Trading Cards Vault Tab')
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.tradingCardsPortalTabEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.tradingCardsPortalTabEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Sub-toggle 2: Truck Profile Check-in Button */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="pr-3">
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Truck Page "Collect Trading Card" Button</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      config.tradingCardsTruckCheckInEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {config.tradingCardsTruckCheckInEnabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Shows or hides the "Collect Trading Card / Check In" button on public food truck pages (`/trucks/:id`).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.tradingCardsTruckCheckInEnabled}
                onClick={() =>
                  handleToggleFeature('tradingCardsTruckCheckInEnabled', 'Truck Profile Trading Card Check-In')
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.tradingCardsTruckCheckInEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.tradingCardsTruckCheckInEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
            <Link
              to="/dashboard/foodie?tab=cards"
              className="font-bold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1"
            >
              <span>Preview Trading Card Vault</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {onNavigateAdminTab && (
              <button
                type="button"
                onClick={() => onNavigateAdminTab('trading-cards')}
                className="font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Trading Card Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SECTION 2: SUPER ADMIN BETA BYPASS & ANNOUNCEMENT BANNER            */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Complete Foodie Portal Feature Matrix */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <Compass className="w-5 h-5 text-indigo-600" />
                <span>All Foodie Portal Modules &amp; Tabs</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle any individual section of the Foodie Hub (`/dashboard/foodie`) on or off.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {activeFeatureCount} Active
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {FEATURE_ITEMS.map((item) => {
              const Icon = item.icon;
              const isEnabled = Boolean(config[item.key]);

              return (
                <div
                  key={item.key}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`p-2.5 rounded-xl border shrink-0 mt-0.5 ${item.accentColor}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                            {item.badge}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            isEnabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {isEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                      <span className="inline-block text-[10px] font-semibold text-slate-400 mt-1">
                        Location: {item.locationLabel}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    onClick={() => handleToggleFeature(item.key, item.label)}
                    className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      isEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                    title={`Toggle ${item.label}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        isEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 5 Cols: Live Preview & Beta Testing Behavior Settings */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Sidebar Preview Card */}
          <div className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-amber-400" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                  Live Foodie Portal Sidebar Preview
                </h4>
              </div>
              <span className="text-[10px] font-mono text-emerald-400 font-bold">Real-Time Sync</span>
            </div>

            <p className="text-xs text-slate-400">
              This preview reflects what diners currently see inside <code className="text-amber-300">/dashboard/foodie</code>:
            </p>

            {/* Top Nav Classifieds Status Pill */}
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span>Main Header "Classifieds" Link:</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  config.classifiedsTopNavLinkEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}
              >
                {config.classifiedsTopNavLinkEnabled ? 'Visible' : 'Hidden'}
              </span>
            </div>

            {/* Simulated Foodie Navigation Hub */}
            <div className="bg-slate-950 rounded-2xl p-3 border border-slate-800 space-y-1.5">
              <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Foodie Navigation Hub</span>
                <span>{previewSidebarTabs.filter((t) => t.enabled).length} Tabs Visible</span>
              </div>

              {previewSidebarTabs.map((tab) => (
                <div
                  key={tab.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                    tab.enabled
                      ? 'bg-slate-900 text-white border border-slate-800'
                      : 'bg-slate-950/40 text-slate-600 line-through border border-dashed border-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        tab.enabled ? 'bg-emerald-400' : 'bg-rose-500/60'
                      }`}
                    />
                    <span>{tab.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {tab.badge && tab.enabled && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-500 text-slate-950">
                        {tab.badge}
                      </span>
                    )}
                    <span className="text-[10px] font-mono">
                      {tab.enabled ? 'LIVE' : 'HIDDEN'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Super Admin Beta Access Bypass Option */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {config.superAdminBypassDisabledFeatures ? (
                    <Unlock className="w-4 h-4 text-amber-600" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-600" />
                  )}
                  <h4 className="text-sm font-black text-slate-900">
                    Super Admin Beta Bypass Mode
                  </h4>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  When <strong className="text-slate-700">OFF</strong> (default), turning a feature off hides it for everyone—including you—so you can verify the exact clean Foodie Portal layout. When <strong className="text-slate-700">ON</strong>, disabled tabs remain visible only to Super Admins with a <span className="px-1.5 py-0.2 bg-amber-100 text-amber-900 rounded text-[10px] font-black">BETA OFF</span> tag so you can test them privately while regular foodies cannot see them.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={config.superAdminBypassDisabledFeatures}
                onClick={() =>
                  handleToggleFeature(
                    'superAdminBypassDisabledFeatures',
                    'Super Admin Beta Bypass Mode'
                  )
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.superAdminBypassDisabledFeatures ? 'bg-amber-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.superAdminBypassDisabledFeatures ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Optional Foodie Hub Announcement Banner */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-600" />
                <h4 className="text-sm font-black text-slate-900">
                  Foodie Portal Announcement Banner
                </h4>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.showBetaAnnouncementBanner}
                onClick={() =>
                  handleToggleFeature(
                    'showBetaAnnouncementBanner',
                    'Foodie Portal Announcement Banner'
                  )
                }
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.showBetaAnnouncementBanner ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.showBetaAnnouncementBanner ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <form onSubmit={handleSaveBannerText} className="space-y-2.5">
              <input
                type="text"
                value={bannerDraft}
                onChange={(e) => setBannerDraft(e.target.value)}
                placeholder="Enter custom notice banner for Foodie Hub..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  {config.showBetaAnnouncementBanner ? 'Banner is currently visible in Foodie Hub' : 'Banner is currently hidden'}
                </span>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Save Banner Copy
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
