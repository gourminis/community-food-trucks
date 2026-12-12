import React, { useState, useEffect } from 'react';
import { 
  Truck, MapPin, Users, Activity, DollarSign, UtensilsCrossed, 
  MessageSquare, Server, Globe, ShieldAlert, Calculator, Shield, 
  FileText, Sparkles, Search, Compass, Zap, Smartphone, Layers,
  ChevronRight, ArrowUpRight, Signal, Wifi, Battery, Move, ArrowLeft,
  ArrowRight, Check, RotateCcw, Edit3, Save, CheckCircle2, RefreshCw, QrCode, Tag, Mail
} from 'lucide-react';
import { dashboardLayoutService } from '../../services/dashboardLayoutService';

export interface PlatformDashboardAppGridProps {
  onNavigateTab: (tabId: string) => void;
  userId?: string;
  trucksCount?: number;
  locationsCount?: number;
  usersCount?: number;
  rfpCount?: number;
}

export interface AppIconItem {
  id: string;
  name: string;
  subtitle: string;
  category: 'core' | 'operations' | 'telemetry' | 'system';
  icon: React.ReactNode;
  bgGradient: string;
  badge?: string | number;
  badgeColor?: string;
}

const DEFAULT_APP_LIST: AppIconItem[] = [
  {
    id: 'foodie-portal',
    name: 'Foodie Portal',
    subtitle: 'Feature & Beta Toggles',
    category: 'core',
    icon: <Sparkles className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-rose-500 via-pink-600 to-indigo-700',
    badge: 'Toggles',
    badgeColor: 'bg-rose-400 text-slate-950'
  },
  {
    id: 'classifieds',
    name: 'Classifieds',
    subtitle: 'Trucks & Gear For Sale',
    category: 'core',
    icon: <Tag className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-indigo-700',
    badge: 'Market',
    badgeColor: 'bg-emerald-400 text-slate-950'
  },
  {
    id: 'mobile-builder',
    name: 'Mobile Builder',
    subtitle: 'Drag & Drop /m Site',
    category: 'core',
    icon: <Smartphone className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-indigo-500 via-purple-600 to-amber-500',
    badge: 'Studio',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'trucks',
    name: 'Food Trucks',
    subtitle: 'Fleet Directory',
    category: 'core',
    icon: <Truck className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-amber-500 via-orange-500 to-red-600',
    badgeColor: 'bg-red-500 text-white'
  },
  {
    id: 'ghost-studio',
    name: 'Ghost Studio',
    subtitle: 'Ghost Trucks & Hubs',
    category: 'core',
    icon: <Compass className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-slate-700 via-indigo-700 to-amber-500',
    badge: 'New',
    badgeColor: 'bg-amber-500 text-slate-950'
  },
  {
    id: 'trading-cards',
    name: 'Trading Cards',
    subtitle: '3D Collector Vault',
    category: 'core',
    icon: <Layers className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-amber-400 via-orange-500 to-indigo-700',
    badge: 'Vault',
    badgeColor: 'bg-amber-400 text-slate-950'
  },
  {
    id: 'qr-studio',
    name: 'QR Sign Studio',
    subtitle: 'Window Signs & Links',
    category: 'operations',
    icon: <QrCode className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-amber-500 via-yellow-500 to-orange-600',
    badge: 'New',
    badgeColor: 'bg-amber-600 text-white'
  },
  {
    id: 'locations',
    name: 'City Hubs',
    subtitle: 'Locations & Maps',
    category: 'core',
    icon: <MapPin className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-emerald-400 via-teal-500 to-emerald-700',
    badgeColor: 'bg-emerald-800 text-white'
  },
  {
    id: 'catering',
    name: 'Catering RFP',
    subtitle: 'Event Bids & Orders',
    category: 'operations',
    icon: <UtensilsCrossed className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-rose-500 via-pink-600 to-purple-700',
    badgeColor: 'bg-rose-600 text-white'
  },
  {
    id: 'ledger',
    name: 'Ledger',
    subtitle: 'Payouts & Invoices',
    category: 'operations',
    icon: <DollarSign className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-green-500 via-emerald-600 to-teal-800',
  },
  {
    id: 'activity-stream',
    name: 'Activity Stream',
    subtitle: 'Live Audit Log',
    category: 'telemetry',
    icon: <Activity className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600',
    badge: 'Live',
    badgeColor: 'bg-amber-600 text-white'
  },
  {
    id: 'location-managers',
    name: 'Host Managers',
    subtitle: 'Venue Admin Accounts',
    category: 'core',
    icon: <Users className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-800',
  },
  {
    id: 'crm-marketing',
    name: 'Master CRM',
    subtitle: 'Audience & Campaigns',
    category: 'operations',
    icon: <Sparkles className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-purple-500 via-fuchsia-600 to-pink-700',
  },
  {
    id: 'email-studio',
    name: 'Email Studio',
    subtitle: 'Drag & Drop Templates',
    category: 'operations',
    icon: <Mail className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-indigo-500 via-violet-600 to-purple-700',
    badge: '13',
    badgeColor: 'bg-indigo-600 text-white'
  },
  {
    id: 'messaging-gateway',
    name: 'Messaging',
    subtitle: 'SMS & Email Proxies',
    category: 'operations',
    icon: <MessageSquare className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-700',
  },
  {
    id: 'tax-diagnostic',
    name: 'WA DOR Tax',
    subtitle: 'GIS Rate Verification',
    category: 'operations',
    icon: <Calculator className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-purple-600 via-violet-700 to-indigo-900',
  },
  {
    id: 'analytics',
    name: 'SEO Analytics',
    subtitle: 'Keywords & Traffic',
    category: 'telemetry',
    icon: <Globe className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-cyan-400 via-blue-500 to-teal-700',
  },
  {
    id: 'visitor-log',
    name: 'Visitor Radar',
    subtitle: 'Maps API & Sessions',
    category: 'telemetry',
    icon: <Zap className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800',
  },
  {
    id: 'bugs',
    name: 'Bug Telemetry',
    subtitle: 'Exception Audits',
    category: 'telemetry',
    icon: <ShieldAlert className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-red-500 via-rose-600 to-slate-900',
  },
  {
    id: 'users',
    name: 'User RBAC',
    subtitle: 'Roles & Security',
    category: 'system',
    icon: <Shield className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-slate-600 via-slate-700 to-slate-900',
    badgeColor: 'bg-slate-800 text-slate-200 border border-slate-600'
  },
  {
    id: 'cms-studio',
    name: 'Copy CMS',
    subtitle: 'Master Page Editor',
    category: 'system',
    icon: <FileText className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-teal-500 via-emerald-600 to-slate-800',
  },
  {
    id: 'seo-cms',
    name: 'SEO Metadata',
    subtitle: 'OpenGraph & Cards',
    category: 'system',
    icon: <Layers className="w-8 h-8 text-white drop-shadow-md" />,
    bgGradient: 'bg-gradient-to-br from-blue-600 via-indigo-700 to-purple-900',
  }
];

export const PlatformDashboardAppGrid: React.FC<PlatformDashboardAppGridProps> = ({
  onNavigateTab,
  userId = 'Gourminis@gmail.com',
  trucksCount = 14,
  locationsCount = 5,
  usersCount = 28,
  rfpCount = 3
}) => {
  const [apps, setApps] = useState<AppIconItem[]>(DEFAULT_APP_LIST);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState('');
  
  // Layout edit state
  const [isEditMode, setIsEditMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  // Load custom layout arrangement on mount
  useEffect(() => {
    const loadLayout = async () => {
      const savedOrder = await dashboardLayoutService.getUserAppOrder(userId);
      if (savedOrder && savedOrder.length > 0) {
        // Re-order DEFAULT_APP_LIST according to savedOrder
        const appMap = new Map(DEFAULT_APP_LIST.map((a) => [a.id, a]));
        const ordered: AppIconItem[] = [];

        savedOrder.forEach((id) => {
          if (appMap.has(id)) {
            ordered.push(appMap.get(id)!);
            appMap.delete(id);
          }
        });

        // Append any new apps not in savedOrder
        appMap.forEach((app) => ordered.push(app));
        setApps(ordered);
      }
    };

    loadLayout();
  }, [userId]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Update dynamic badges
  const appsWithBadges = apps.map((app) => {
    if (app.id === 'trucks') return { ...app, badge: trucksCount };
    if (app.id === 'locations') return { ...app, badge: locationsCount };
    if (app.id === 'users') return { ...app, badge: usersCount };
    if (app.id === 'catering' && rfpCount > 0) return { ...app, badge: `${rfpCount} New` };
    return app;
  });

  const filteredApps = appsWithBadges.filter((app) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return app.name.toLowerCase().includes(q) || app.subtitle.toLowerCase().includes(q);
  });

  // Reordering Logic
  const handleMoveApp = async (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= apps.length) return;

    const newApps = [...apps];
    const [movedApp] = newApps.splice(index, 1);
    newApps.splice(targetIndex, 0, movedApp);

    setApps(newApps);
    await persistLayout(newApps);
  };

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newApps = [...apps];
    const [draggedApp] = newApps.splice(draggedIndex, 1);
    newApps.splice(index, 0, draggedApp);

    setDraggedIndex(index);
    setApps(newApps);
  };

  const handleDragEnd = async () => {
    setDraggedIndex(null);
    await persistLayout(apps);
  };

  const persistLayout = async (currentApps: AppIconItem[]) => {
    setSavingLayout(true);
    const order = currentApps.map((a) => a.id);
    await dashboardLayoutService.saveUserAppOrder(userId, order);
    setSavingLayout(false);
    setSaveSuccessNotice(true);
    setTimeout(() => setSaveSuccessNotice(false), 2000);
  };

  const handleResetLayout = async () => {
    setSavingLayout(true);
    await dashboardLayoutService.resetUserAppOrder(userId);
    setApps(DEFAULT_APP_LIST);
    setSavingLayout(false);
    setIsEditMode(false);
  };

  return (
    <div className="space-y-6">
      {/* iOS Style Simulated Top Status & Search Bar */}
      <div className="bg-gradient-to-b from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden backdrop-blur-md">
        {/* Ambient Glow Effects */}
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* iPhone Status Header */}
        <div className="flex items-center justify-between text-xs text-slate-400 pb-4 border-b border-slate-800/80 mb-5 font-mono">
          <div className="flex items-center space-x-2">
            <span className="font-black text-amber-400 text-sm">{currentTime || '09:41'}</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-300 font-semibold hidden sm:inline">Profile: {userId}</span>
          </div>

          <div className="flex items-center space-x-3 text-slate-300">
            {saveSuccessNotice && (
              <span className="text-[10px] text-emerald-400 font-bold flex items-center space-x-1 animate-in fade-in">
                <CheckCircle2 className="w-3 h-3" />
                <span>Layout Saved to Profile</span>
              </span>
            )}
            <Signal className="w-3.5 h-3.5 text-emerald-400" />
            <Wifi className="w-3.5 h-3.5 text-sky-400" />
            <div className="flex items-center space-x-1">
              <span className="text-[10px] font-bold">100%</span>
              <Battery className="w-4 h-4 text-emerald-400 fill-emerald-400" />
            </div>
          </div>
        </div>

        {/* Header Title & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <Smartphone className="w-5 h-5 text-amber-400" />
              <h2 className="text-xl font-black text-white tracking-tight">Platform Launchpad</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEditMode
                ? 'iOS Edit Mode Active: Drag icons to rearrange or use arrow steps below'
                : 'Tap or click any icon to open module, or customize icon order'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative max-w-xs w-full sm:w-48">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search apps..."
                className="w-full bg-slate-950/90 border border-slate-800 focus:border-amber-500 rounded-2xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none font-medium shadow-inner"
              />
            </div>

            {/* Rearrange / Edit Mode Toggle Button */}
            {isEditMode ? (
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleResetLayout}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditMode(false)}
                  className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1 shadow-md"
                >
                  <Check className="w-4 h-4" />
                  <span>Done Editing</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditMode(true)}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-md shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Rearrange Icons</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* iPhone Icon Grid Container */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800/60">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {isEditMode ? 'iOS Edit Mode – Drag or shift icons' : `Installed Apps (${filteredApps.length})`}
            </span>
          </span>

          {isEditMode && (
            <span className="text-[10px] text-amber-400 font-mono flex items-center space-x-1 animate-pulse">
              <Move className="w-3 h-3" />
              <span>Drag & Drop Enabled</span>
            </span>
          )}
        </div>

        {/* Responsive Icon Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5 gap-6 sm:gap-8 justify-items-center">
          {filteredApps.map((app, index) => (
            <div
              key={app.id}
              draggable={isEditMode}
              onDragStart={(e) => isEditMode && handleDragStart(e, index)}
              onDragOver={(e) => isEditMode && handleDragOver(e, index)}
              onDragEnd={() => isEditMode && handleDragEnd()}
              className={`flex flex-col items-center group relative ${
                isEditMode ? 'cursor-grab active:cursor-grabbing animate-pulse' : ''
              }`}
            >
              {/* iPhone Squircle App Tile */}
              <button
                type="button"
                onClick={() => !isEditMode && onNavigateTab(app.id)}
                className="relative mb-2 focus:outline-none rounded-3xl"
              >
                <div
                  className={`w-16 h-16 sm:w-20 sm:h-20 ${app.bgGradient} rounded-2xl sm:rounded-3xl shadow-lg group-hover:shadow-2xl transition-all duration-200 flex items-center justify-center relative overflow-hidden border border-white/20 group-hover:border-white/40 ring-1 ring-black/20 ${
                    isEditMode ? 'ring-2 ring-amber-400 shadow-amber-500/20' : 'group-hover:-translate-y-1.5'
                  }`}
                >
                  {/* Glass Reflection Highlight */}
                  <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent pointer-events-none rounded-t-2xl sm:rounded-t-3xl" />

                  {/* Icon */}
                  <div className="transform group-hover:scale-110 transition duration-200">
                    {app.icon}
                  </div>
                </div>

                {/* Badge Overlay */}
                {app.badge !== undefined && !isEditMode && (
                  <span
                    className={`absolute -top-1.5 -right-1.5 ${app.badgeColor || 'bg-rose-500 text-white'} text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full border border-slate-900 shadow-md animate-in fade-in duration-150`}
                  >
                    {app.badge}
                  </span>
                )}
              </button>

              {/* Edit Mode Quick Arrow Controls */}
              {isEditMode && (
                <div className="flex items-center space-x-1 mb-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveApp(index, 'left')}
                    className="p-1 bg-slate-900 hover:bg-amber-500 text-slate-300 hover:text-slate-950 disabled:opacity-30 rounded-lg transition"
                    title="Move Left"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === filteredApps.length - 1}
                    onClick={() => handleMoveApp(index, 'right')}
                    className="p-1 bg-slate-900 hover:bg-amber-500 text-slate-300 hover:text-slate-950 disabled:opacity-30 rounded-lg transition"
                    title="Move Right"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* App Label */}
              <span className="text-xs font-bold text-slate-200 group-hover:text-amber-400 transition text-center line-clamp-1 max-w-[80px] sm:max-w-[100px]">
                {app.name}
              </span>
              <span className="text-[10px] text-slate-500 text-center line-clamp-1 max-w-[80px] sm:max-w-[100px] hidden sm:block">
                {app.subtitle}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
