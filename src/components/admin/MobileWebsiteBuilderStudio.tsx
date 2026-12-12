import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Smartphone,
  Sliders,
  Layers,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Save,
  RotateCcw,
  ExternalLink,
  CheckCircle2,
  Hand,
  Maximize2,
  Sparkles,
  Check,
  Navigation as NavIcon,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import {
  MOBILE_DEVICE_SPECS,
  MOBILE_TEMPLATE_PRESETS,
  MobileDevicePresetId,
  MobilePageKey,
  MobileLayoutVariant,
} from '../../services/mobileBuilderService';
import { MobileGatewayPage } from '../../pages/mobile/MobileGatewayPage';
import { MobileExplorePage } from '../../pages/mobile/MobileExplorePage';
import { MobileCateringPage } from '../../pages/mobile/MobileCateringPage';
import { MobileTruckDetailPage } from '../../pages/mobile/MobileTruckDetailPage';
import { MobileDriverPortalPage } from '../../pages/mobile/MobileDriverPortalPage';

const PAGE_TAB_OPTIONS: { id: MobilePageKey; label: string; route: string }[] = [
  { id: 'home', label: '1. Gateway (/m)', route: '/m' },
  { id: 'explore', label: '2. Live Map (/m/explore)', route: '/m/explore' },
  { id: 'catering', label: '3. Catering Funnel (/m/catering)', route: '/m/catering' },
  { id: 'truck_detail', label: '4. Truck & Menu (/m/trucks/:id)', route: '/m/trucks/truck-1' },
  { id: 'portal', label: '5. Driver Ops (/m/portal)', route: '/m/portal' },
];

export const MobileWebsiteBuilderStudio: React.FC = () => {
  const {
    config,
    activeDeviceId,
    setActiveDeviceId,
    showThumbZoneOverlay,
    setShowThumbZoneOverlay,
    showTouchTargetInspector,
    setShowTouchTargetInspector,
    selectedBlockId,
    setSelectedBlockId,
    updateConfigLive,
    reorderPageBlocks,
    updateBlock,
    applyTemplatePreset,
    toggleMobileTheme,
    saveToFirestore,
    resetToDefault,
    isSaving,
    lastSavedAt,
    stickyBudgetPercent,
  } = useMobileLayout();

  const [activePageKey, setActivePageKey] = useState<MobilePageKey>('home');
  const [leftTab, setLeftTab] = useState<'blocks' | 'templates' | 'navigation'>('blocks');
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const currentBlocks = useMemo(
    () => config.pages[activePageKey] || [],
    [config.pages, activePageKey]
  );

  const selectedBlock = useMemo(
    () => currentBlocks.find((b) => b.id === selectedBlockId) || currentBlocks[0] || null,
    [currentBlocks, selectedBlockId]
  );

  const device = MOBILE_DEVICE_SPECS[activeDeviceId] || MOBILE_DEVICE_SPECS.iphone_16_pro;
  const physics = config.globalPhysics;

  const baseRoutePath =
    PAGE_TAB_OPTIONS.find((p) => p.id === activePageKey)?.route || '/m';
  const activeRoutePath = config.mobileThemeEnabled ? baseRoutePath : `${baseRoutePath}?preview=1`;

  return (
    <div className="space-y-5">
      {/* Production Status Banner when Mobile Theme is Disabled */}
      {!config.mobileThemeEnabled && (
        <div className="bg-rose-950/90 border border-rose-500/40 rounded-2xl p-4 text-rose-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                Mobile Theme Disabled for Production
              </div>
              <p className="text-xs text-rose-200/90 mt-0.5">
                Public visitors are currently using the standard responsive site and are not routed to `/m`. You can safely edit and fix the mobile layout below before enabling it for production.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => toggleMobileTheme(true)}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-md"
          >
            Enable Mobile Theme Live
          </button>
        </div>
      )}

      {/* Top Studio Header & Global Publish Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 text-white shadow-xl flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-7 h-7 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black">
              <Smartphone className="w-4 h-4" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              Drag & Drop Mobile Website Builder Studio (`/m`)
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${
                config.mobileThemeEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              }`}
            >
              {config.mobileThemeEnabled ? 'Production: Enabled' : 'Production: Disabled'}
            </span>
            {lastSavedAt && (
              <span className="text-xs font-mono text-emerald-400 flex items-center gap-1 ml-2">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Saved {lastSavedAt}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Drag blocks directly inside the phone simulator or layer tree, adjust scale/physics sliders, and publish live to Firestore without touching desktop layouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Master Enable / Disable Mobile Theme Toggle Button */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => toggleMobileTheme(!config.mobileThemeEnabled)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              config.mobileThemeEnabled
                ? 'bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border-rose-500/40'
                : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
            }`}
            title="Immediately enable or disable the /m mobile theme across production"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                config.mobileThemeEnabled ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            <span>
              {config.mobileThemeEnabled ? 'Disable Mobile Theme' : 'Enable Mobile Theme'}
            </span>
          </button>

          {/* Auto-Redirect Mobile Visitors Toggle */}
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoRedirectMobileVisitors}
              onChange={(e) =>
                updateConfigLive((prev) => ({
                  ...prev,
                  autoRedirectMobileVisitors: e.target.checked,
                }))
              }
              className="accent-amber-500 rounded cursor-pointer"
            />
            <span>Auto-Route Phones to `/m`</span>
          </label>

          <Link
            to={activeRoutePath}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Preview `{baseRoutePath}`</span>
            <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
          </Link>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={saveToFirestore}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 shadow-lg shadow-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Publishing...' : 'Publish Mobile Layout'}</span>
          </button>
        </div>
      </div>

      {/* Screen Selector & Hardware Device Switcher Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        {/* Page Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
          {PAGE_TAB_OPTIONS.map((pageOpt) => {
            const active = activePageKey === pageOpt.id;
            return (
              <button
                key={pageOpt.id}
                type="button"
                onClick={() => {
                  setActivePageKey(pageOpt.id);
                  const first = config.pages[pageOpt.id]?.[0]?.id || null;
                  setSelectedBlockId(first);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {pageOpt.label}
              </button>
            );
          })}
        </div>

        {/* Hardware Frame & Physics Overlays */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {(Object.keys(MOBILE_DEVICE_SPECS) as MobileDevicePresetId[]).map((devId) => {
              const spec = MOBILE_DEVICE_SPECS[devId];
              const active = activeDeviceId === devId;
              return (
                <button
                  key={devId}
                  type="button"
                  onClick={() => setActiveDeviceId(devId)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {spec.name} ({spec.width}×{spec.height})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowThumbZoneOverlay(!showThumbZoneOverlay)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              showThumbZoneOverlay
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>Thumb-Zone Map</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTouchTargetInspector(!showTouchTargetInspector)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              showTouchTargetInspector
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>44px Hitboxes</span>
          </button>
        </div>
      </div>

      {/* Main 3-Pane Studio Workspace: Left Layer/Template Rail | Center Phone Simulator | Right Physics & Sliders Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* ===================================================================
            LEFT PANE (4 cols): DRAGGABLE LAYER TREE, TEMPLATES & BOTTOM NAV
           =================================================================== */}
        <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs">
          {/* Segmented Left Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setLeftTab('blocks')}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                leftTab === 'blocks'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Blocks ({currentBlocks.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('templates')}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                leftTab === 'templates'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('navigation')}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                leftTab === 'navigation'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Bottom Dock
            </button>
          </div>

          {/* TAB 1: DRAGGABLE BLOCK LAYER STACK */}
          {leftTab === 'blocks' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span className="font-semibold">Drag to reorder or click to inspect</span>
                <span className="font-mono text-[11px]">{activePageKey.toUpperCase()}</span>
              </div>

              <div className="space-y-2">
                {currentBlocks.map((blk, idx) => {
                  const isSelected = selectedBlock?.id === blk.id;
                  return (
                    <div
                      key={blk.id}
                      draggable
                      onDragStart={() => setDraggedIdx(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggedIdx !== null && draggedIdx !== idx) {
                          reorderPageBlocks(activePageKey, draggedIdx, idx);
                          setDraggedIdx(idx);
                        }
                      }}
                      onDragEnd={() => setDraggedIdx(null)}
                      onClick={() => setSelectedBlockId(blk.id)}
                      className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-500 ring-1 ring-indigo-500'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {idx + 1}. {blk.title}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {blk.layoutVariant} · scale {Math.round(blk.scaleMultiplier * 100)}% · pad {blk.paddingY}px
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderPageBlocks(activePageKey, idx, idx - 1);
                          }}
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === currentBlocks.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderPageBlocks(activePageKey, idx, idx + 1);
                          }}
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateBlock(activePageKey, blk.id, { enabled: !blk.enabled });
                          }}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            blk.enabled
                              ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                              : 'text-slate-400 bg-slate-200 dark:bg-slate-700'
                          }`}
                          title={blk.enabled ? 'Visible on Mobile' : 'Hidden on Mobile'}
                        >
                          {blk.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: ONE-CLICK MOBILE PHYSICS TEMPLATES */}
          {leftTab === 'templates' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Apply a pre-engineered mobile conversion template tuned for phone screen physics:
              </p>
              {MOBILE_TEMPLATE_PRESETS.map((preset) => {
                const isActive = config.activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyTemplatePreset(preset.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all space-y-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/10 border-amber-500 ring-1 ring-amber-500'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {preset.name}
                      </span>
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                        {preset.badge}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {preset.tagline}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 3: THUMB-ZONE BOTTOM NAVIGATION DOCK EDITOR */}
          {leftTab === 'navigation' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Customize the tabs inside the fixed bottom thumb-zone dock (`/m/*`):
              </p>
              <div className="space-y-2">
                {config.bottomNavTabs.map((tab, tIdx) => (
                  <div
                    key={tab.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={tab.enabled}
                        onChange={(e) => {
                          const nextTabs = config.bottomNavTabs.map((item, i) =>
                            i === tIdx ? { ...item, enabled: e.target.checked } : item
                          );
                          updateConfigLive((prev) => ({ ...prev, bottomNavTabs: nextTabs }));
                        }}
                        className="accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={tab.label}
                        onChange={(e) => {
                          const nextTabs = config.bottomNavTabs.map((item, i) =>
                            i === tIdx ? { ...item, label: e.target.value } : item
                          );
                          updateConfigLive((prev) => ({ ...prev, bottomNavTabs: nextTabs }));
                        }}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white w-28"
                      />
                      <span className="text-[11px] font-mono text-slate-400 truncate">
                        {tab.route}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={tIdx === 0}
                        onClick={() => {
                          const nextTabs = [...config.bottomNavTabs];
                          const [moved] = nextTabs.splice(tIdx, 1);
                          nextTabs.splice(tIdx - 1, 0, moved);
                          updateConfigLive((prev) => ({ ...prev, bottomNavTabs: nextTabs }));
                        }}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={tIdx === config.bottomNavTabs.length - 1}
                        onClick={() => {
                          const nextTabs = [...config.bottomNavTabs];
                          const [moved] = nextTabs.splice(tIdx, 1);
                          nextTabs.splice(tIdx + 1, 0, moved);
                          updateConfigLive((prev) => ({ ...prev, bottomNavTabs: nextTabs }));
                        }}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            CENTER PANE (4 cols): LIVE INTERACTIVE SMARTPHONE HARDWARE CANVAS
           =================================================================== */}
        <div className="xl:col-span-4 flex flex-col items-center justify-center bg-slate-950 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl">
          <div className="w-full flex items-center justify-between text-[11px] font-mono text-slate-400 mb-3 px-2">
            <span>
              {device.name} · {device.width}×{device.height}px
            </span>
            <span className="text-amber-400">Drag any block inside phone</span>
          </div>

          <div
            style={{
              width: `${Math.min(device.width + 20, 430)}px`,
              height: `${Math.min(device.height + 20, 860)}px`,
            }}
            className="rounded-[44px] p-2.5 bg-slate-900 border-[3px] border-slate-700 shadow-2xl flex flex-col overflow-hidden transition-all duration-200"
          >
            <div className="w-full h-full rounded-[34px] overflow-hidden border border-slate-800 bg-slate-950 flex flex-col">
              {activePageKey === 'home' && <MobileGatewayPage embeddedInStudio />}
              {activePageKey === 'explore' && <MobileExplorePage embeddedInStudio />}
              {activePageKey === 'catering' && <MobileCateringPage embeddedInStudio />}
              {activePageKey === 'truck_detail' && <MobileTruckDetailPage embeddedInStudio />}
              {activePageKey === 'portal' && <MobileDriverPortalPage embeddedInStudio />}
            </div>
          </div>
        </div>

        {/* ===================================================================
            RIGHT PANE (4 cols): SLIDERS, SCALING & PHONE PHYSICS INSPECTOR
           =================================================================== */}
        <div className="xl:col-span-4 space-y-4">
          {/* 1. Selected Block Inspector */}
          {selectedBlock && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-bold">
                    Selected Section Inspector
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {selectedBlock.title}
                  </h3>
                </div>
                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedBlock.enabled}
                    onChange={(e) =>
                      updateBlock(activePageKey, selectedBlock.id, {
                        enabled: e.target.checked,
                      })
                    }
                    className="accent-emerald-600 cursor-pointer"
                  />
                  <span>Visible</span>
                </label>
              </div>

              {/* Editable Title & Subtitle */}
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Section Heading Text
                  </label>
                  <input
                    type="text"
                    value={selectedBlock.title}
                    onChange={(e) =>
                      updateBlock(activePageKey, selectedBlock.id, { title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Section Subtitle / Helper Copy
                  </label>
                  <input
                    type="text"
                    value={selectedBlock.subtitle || ''}
                    onChange={(e) =>
                      updateBlock(activePageKey, selectedBlock.id, { subtitle: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Layout Variant Picker */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  Mobile Card Geometry / Density Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'stack', label: 'Full-Width Stack' },
                      { id: 'bento_2col', label: '2-Col Bento Grid' },
                      { id: 'carousel', label: 'Swipe Carousel' },
                      { id: 'compact_list', label: 'Compact Tap Rows' },
                    ] as { id: MobileLayoutVariant; label: string }[]
                  ).map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() =>
                        updateBlock(activePageKey, selectedBlock.id, {
                          layoutVariant: variant.id,
                        })
                      }
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        selectedBlock.layoutVariant === variant.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {variant.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Block Scale Multiplier Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Section Scale Multiplier
                  </span>
                  <span className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                    {Math.round(selectedBlock.scaleMultiplier * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.02}
                  value={selectedBlock.scaleMultiplier}
                  onChange={(e) =>
                    updateBlock(activePageKey, selectedBlock.id, {
                      scaleMultiplier: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>

              {/* Block Vertical Padding Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Vertical Breathing Room (Padding)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {selectedBlock.paddingY}px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={32}
                  step={2}
                  value={selectedBlock.paddingY}
                  onChange={(e) =>
                    updateBlock(activePageKey, selectedBlock.id, {
                      paddingY: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>

              {/* Banner Height Slider (for Hero / Map blocks) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Media / Banner Height
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {selectedBlock.bannerHeightPx}px
                  </span>
                </div>
                <input
                  type="range"
                  min={110}
                  max={280}
                  step={10}
                  value={selectedBlock.bannerHeightPx}
                  onChange={(e) =>
                    updateBlock(activePageKey, selectedBlock.id, {
                      bannerHeightPx: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 2. Global Phone Physics & Ergonomic Sliders */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-bold">
                  Global Phone Screen Physics
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Typography, Radius & Sticky Budget
                </h3>
              </div>
              <Sliders className="w-4 h-4 text-amber-500" />
            </div>

            {/* 15% Sticky Surface Cap Live Gauge */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Sticky Surface Budget (Cap ≤ 15%)
                </span>
                <span
                  className={`font-mono tabular-nums font-extrabold ${
                    stickyBudgetPercent <= 15 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {stickyBudgetPercent}% of screen
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (stickyBudgetPercent / 15) * 100)}%` }}
                  className={`h-full transition-all ${
                    stickyBudgetPercent <= 15 ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between font-mono">
                <span>Top Bar: {physics.topBarHeightPx}px</span>
                <span>Bottom Nav: {physics.bottomNavHeightPx}px</span>
                <span>Open Scroll: {(100 - stickyBudgetPercent).toFixed(1)}%</span>
              </div>
            </div>

            {/* Global Font Scale */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Global Mobile Typography Scale
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {Math.round(physics.fontScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.2}
                step={0.02}
                value={physics.fontScale}
                onChange={(e) =>
                  updateConfigLive((prev) => ({
                    ...prev,
                    globalPhysics: {
                      ...prev.globalPhysics,
                      fontScale: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-amber-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Card Corner Radius */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Card Surface Border Radius
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {physics.cardRadiusPx}px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={32}
                step={2}
                value={physics.cardRadiusPx}
                onChange={(e) =>
                  updateConfigLive((prev) => ({
                    ...prev,
                    globalPhysics: {
                      ...prev.globalPhysics,
                      cardRadiusPx: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-amber-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Inter-Block Gap */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Vertical Block Rhythm (Gap)
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {physics.blockGapPx}px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={28}
                step={2}
                value={physics.blockGapPx}
                onChange={(e) =>
                  updateConfigLive((prev) => ({
                    ...prev,
                    globalPhysics: {
                      ...prev.globalPhysics,
                      blockGapPx: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-amber-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Outer Screen Padding */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Screen Edge Safe Padding
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {physics.screenPaddingPx}px
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={24}
                step={2}
                value={physics.screenPaddingPx}
                onChange={(e) =>
                  updateConfigLive((prev) => ({
                    ...prev,
                    globalPhysics: {
                      ...prev.globalPhysics,
                      screenPaddingPx: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-amber-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Minimum Touch Hitbox Selector */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Minimum Touch Target Floor
              </span>
              <div className="flex items-center gap-1.5">
                {[44, 48].map((px) => (
                  <button
                    key={px}
                    type="button"
                    onClick={() =>
                      updateConfigLive((prev) => ({
                        ...prev,
                        globalPhysics: {
                          ...prev.globalPhysics,
                          minTouchTargetPx: px,
                        },
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg font-mono font-bold cursor-pointer ${
                      physics.minTouchTargetPx === px
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    {px}px
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Reset Mobile Builder to Factory Defaults?
                </h3>
                <p className="text-xs text-slate-500">
                  This restores all 5 `/m` pages, block orders, and physics sliders to their default settings.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await resetToDefault();
                  setConfirmResetOpen(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                Yes, Reset Mobile Layouts
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
