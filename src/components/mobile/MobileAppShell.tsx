import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  UtensilsCrossed,
  Truck,
  ShieldCheck,
  ArrowLeft,
  Smartphone,
  Monitor,
  Sliders,
  Sparkles,
  Wifi,
  Battery,
  Signal,
  Hand,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import {
  MOBILE_DEVICE_SPECS,
  MobileDevicePresetId,
  mobileBuilderService,
} from '../../services/mobileBuilderService';
import { useAuth } from '../../firebase';

const ICON_LOOKUP = {
  Home,
  Compass,
  UtensilsCrossed,
  Truck,
  ShieldCheck,
};

interface MobileAppShellProps {
  children: React.ReactNode;
  pageTitle?: string;
  showBackButton?: boolean;
  embeddedInStudio?: boolean;
  onOpenBuilderStudio?: () => void;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  children,
  pageTitle,
  showBackButton = false,
  embeddedInStudio = false,
  onOpenBuilderStudio,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const {
    config,
    activeDeviceId,
    setActiveDeviceId,
    showThumbZoneOverlay,
    setShowThumbZoneOverlay,
    showTouchTargetInspector,
    setShowTouchTargetInspector,
    stickyBudgetPercent,
  } = useMobileLayout();

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 820 : false
  );
  const [forceUnframedOnDesktop, setForceUnframedOnDesktop] = useState(false);
  const [currentTime, setCurrentTime] = useState('09:41');

  useEffect(() => {
    const onResize = () => {
      setIsDesktopViewport(window.innerWidth >= 820);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    };
    updateClock();
    const id = setInterval(updateClock, 15000);
    return () => clearInterval(id);
  }, []);

  const device = MOBILE_DEVICE_SPECS[activeDeviceId] || MOBILE_DEVICE_SPECS.iphone_16_pro;
  const physics = config.globalPhysics;

  const visibleTabs = (config.bottomNavTabs || []).filter((t) => t.enabled);

  // Switch back to desktop route equivalent
  const handleSwitchToDesktopSite = () => {
    mobileBuilderService.setDesktopPreference(true);
    const p = location.pathname;
    if (p === '/m' || p === '/m/') {
      navigate('/');
    } else if (p.startsWith('/m/explore')) {
      navigate('/explore' + location.search);
    } else if (p.startsWith('/m/catering')) {
      navigate('/catering' + location.search);
    } else if (p.startsWith('/m/trucks/')) {
      navigate(p.replace('/m/trucks/', '/trucks/') + location.search);
    } else if (p.startsWith('/m/trucks')) {
      navigate('/trucks' + location.search);
    } else if (p.startsWith('/m/portal')) {
      navigate('/portal' + location.search);
    } else {
      navigate('/');
    }
  };

  const renderPhoneInterior = () => (
    <div
      className="relative flex flex-col w-full h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none sm:select-auto overflow-hidden"
      style={
        {
          '--m-font-scale': physics.fontScale,
          '--m-card-radius': `${physics.cardRadiusPx}px`,
          '--m-block-gap': `${physics.blockGapPx}px`,
          '--m-screen-padding': `${physics.screenPaddingPx}px`,
          '--m-min-touch': `${physics.minTouchTargetPx}px`,
          fontSize: `${Math.round(physics.fontScale * 100)}%`,
        } as React.CSSProperties
      }
    >
      {/* Simulated Hardware Status Bar when inside Phone Frame */}
      {(embeddedInStudio || (isDesktopViewport && config.showDesktopPhoneFrame && !forceUnframedOnDesktop)) && (
        <div className="h-7 px-5 bg-slate-950 text-white flex items-center justify-between text-[11px] font-mono tabular-nums shrink-0 z-40">
          <span className="font-bold tracking-tight">{currentTime}</span>
          {device.notchStyle === 'dynamic_island' && (
            <div className="w-20 h-4 bg-black rounded-full border border-slate-800/80" />
          )}
          {device.notchStyle === 'punch_hole' && (
            <div className="w-3 h-3 bg-black rounded-full border border-slate-800" />
          )}
          <div className="flex items-center gap-1.5 text-slate-300">
            <Signal className="w-3 h-3 text-emerald-400" />
            <Wifi className="w-3 h-3" />
            <Battery className="w-3.5 h-3.5 text-emerald-400" />
          </div>
        </div>
      )}

      {/* Compact Sticky Top App Bar (Contract: Left Brand/Back | Center Title | Right Action) */}
      <header
        style={{ height: `${physics.topBarHeightPx}px` }}
        className="sticky top-0 z-30 w-full max-w-full overflow-x-hidden bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-3 flex items-center justify-between gap-2 shrink-0"
      >
        {/* Zone 1: Back or Brand */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {showBackButton || location.pathname !== '/m' ? (
            <button
              type="button"
              onClick={() => navigate('/m')}
              style={{ minWidth: `${physics.minTouchTargetPx}px`, minHeight: `${physics.minTouchTargetPx}px` }}
              className="flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer -ml-1.5 shrink-0"
              title="Back to Mobile Gateway"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : null}

          <Link
            to="/m"
            className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white min-w-0 flex items-center gap-1.5"
          >
            <span className="w-6 h-6 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs shrink-0">
              B
            </span>
            <span className="truncate">{pageTitle || 'Bellevue Trucks'}</span>
          </Link>
        </div>

        {/* Zone 3: Single Primary Action CTA or Admin Studio Trigger */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isSuperAdmin && !embeddedInStudio && (
            <Link
              to="/admin?tab=mobile-builder"
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1"
              title="Open Drag & Drop Mobile Builder"
            >
              <Sliders className="w-3 h-3" />
              <span>Builder</span>
            </Link>
          )}
          <Link
            to="/m/catering"
            style={{ minHeight: '36px' }}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs whitespace-nowrap shrink-0 flex items-center justify-center shadow-xs transition-transform active:scale-95"
          >
            Get Quote
          </Link>
        </div>
      </header>

      {/* Main Scrollable Phone Viewport Canvas */}
      <div
        id="mobile-app-scroll-canvas"
        className="flex-1 overflow-y-auto overflow-x-hidden relative"
        style={{
          paddingLeft: `${physics.screenPaddingPx}px`,
          paddingRight: `${physics.screenPaddingPx}px`,
          paddingTop: `${physics.screenPaddingPx}px`,
          paddingBottom: `${physics.bottomNavHeightPx + 28}px`,
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div
          className="flex flex-col"
          style={{
            gap: `${physics.blockGapPx}px`,
          }}
        >
          {children}

          {/* Subtle Mobile Footer with Desktop Escape Hatch */}
          <footer className="pt-6 pb-4 border-t border-slate-200/70 dark:border-slate-800/70 text-center space-y-2">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Bellevue Food Trucks · Mobile Edition · 100% Free Quotes
            </div>
            <div className="flex items-center justify-center gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={handleSwitchToDesktopSite}
                className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Switch to Full Desktop Site</span>
              </button>
              {isSuperAdmin && !embeddedInStudio && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <Link
                    to="/admin?tab=mobile-builder"
                    className="text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Customize Layout</span>
                  </Link>
                </>
              )}
            </div>
          </footer>
        </div>

        {/* Ergonomic Thumb-Zone Physics Heatmap Overlay */}
        {showThumbZoneOverlay && (
          <div className="pointer-events-none absolute inset-0 z-40 flex flex-col font-mono text-[10px] font-bold uppercase tracking-wider">
            <div className="h-[30%] bg-rose-500/20 border-b border-dashed border-rose-400/70 p-2.5 flex items-start justify-between text-rose-900 dark:text-rose-200 backdrop-blur-[1px]">
              <span>Hard Reach Zone (Top 30%)</span>
              <span>Static Info & Headers</span>
            </div>
            <div className="h-[30%] bg-amber-500/20 border-b border-dashed border-amber-400/70 p-2.5 flex items-start justify-between text-amber-900 dark:text-amber-200 backdrop-blur-[1px]">
              <span>Stretch Thumb Zone (Mid 30%)</span>
              <span>Scrollable Feed & Cards</span>
            </div>
            <div className="h-[40%] bg-emerald-500/20 p-2.5 flex items-start justify-between text-emerald-900 dark:text-emerald-200 backdrop-blur-[1px]">
              <span>Natural One-Hand Thumb Zone (Bottom 40%)</span>
              <span>Primary CTAs, Sliders & Nav</span>
            </div>
          </div>
        )}
      </div>

      {/* Fixed Bottom Navigation Dock in Natural Thumb Zone */}
      <nav
        style={{ height: `${physics.bottomNavHeightPx}px` }}
        className="sticky bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 flex items-center justify-around shrink-0"
      >
        {visibleTabs.map((tab) => {
          const IconComp = ICON_LOOKUP[tab.icon] || Compass;
          const isActive =
            tab.route === '/m'
              ? location.pathname === '/m' || location.pathname === '/m/'
              : location.pathname.startsWith(tab.route);

          return (
            <Link
              key={tab.id}
              to={tab.route}
              style={{
                minWidth: `${physics.minTouchTargetPx}px`,
                minHeight: `${physics.minTouchTargetPx}px`,
              }}
              className={`flex flex-col items-center justify-center px-2 py-1 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                 showTouchTargetInspector ? 'ring-1 ring-dashed ring-amber-400' : ''
              } ${
                isActive
                  ? 'text-amber-600 dark:text-amber-400 font-extrabold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
              }`}
            >
              <IconComp className={`w-5 h-5 ${isActive ? 'stroke-[2.5px]' : 'stroke-[1.75px]'}`} />
              <span className="text-[10px] tracking-tight mt-0.5">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );

  // If rendered inside the Admin Builder Studio, return the bare phone interior (the Studio wraps it in the hardware chassis)
  if (embeddedInStudio) {
    return renderPhoneInterior();
  }

  // If viewed on a desktop screen and showDesktopPhoneFrame is enabled, render the interactive Phone Previewer Studio Frame
  if (isDesktopViewport && config.showDesktopPhoneFrame && !forceUnframedOnDesktop) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-between py-6 px-4">
        {/* Top Desktop Simulator Toolbar */}
        <div className="w-full max-w-5xl bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-white flex items-center gap-2">
                <span>Interactive Mobile Site Previewer (`/m`)</span>
                <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                  {device.width}×{device.height}px · Sticky {stickyBudgetPercent}%
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Testing live phone physics, thumb-zone ergonomics, and mobile conversion flows
              </p>
            </div>
          </div>

          {/* Device Selector & Physics Overlays */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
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
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {spec.name.split(' ')[0]} {spec.width}w
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowThumbZoneOverlay(!showThumbZoneOverlay)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                showThumbZoneOverlay
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Thumb Zone</span>
            </button>

            <button
              type="button"
              onClick={() => setForceUnframedOnDesktop(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
              title="Expand to full browser window"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Window</span>
            </button>

            {isSuperAdmin && (
              <Link
                to="/admin?tab=mobile-builder"
                className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-sm"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Open Drag & Drop Builder</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleSwitchToDesktopSite}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5 text-amber-400" />
              <span>Desktop Site</span>
            </button>
          </div>
        </div>

        {/* Center Hardware Smartphone Bezel */}
        <div className="my-6 flex items-center justify-center">
          <div
            style={{
              width: `${device.width + 24}px`,
              height: `${device.height + 24}px`,
            }}
            className="rounded-[48px] p-3 bg-slate-900 border-[3px] border-slate-700/90 shadow-2xl relative flex flex-col overflow-hidden transition-all duration-200"
          >
            <div className="w-full h-full rounded-[36px] overflow-hidden border border-slate-800 bg-slate-950 flex flex-col">
              {renderPhoneInterior()}
            </div>
          </div>
        </div>

        {/* Bottom Helper Bar */}
        <div className="text-xs text-slate-500 flex items-center gap-4">
          <span>Active Preset: <strong className="text-slate-300">{config.activePresetId}</strong></span>
          <span>·</span>
          <span>Min Touch Target: <strong className="text-emerald-400 font-mono">{physics.minTouchTargetPx}px</strong></span>
          <span>·</span>
          <span>Sticky Surface Cap: <strong className="text-amber-400 font-mono">{stickyBudgetPercent}% / 15% Max</strong></span>
        </div>
      </div>
    );
  }

  // Native Smartphone Viewport (or Full-Window Mode)
  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50 dark:bg-slate-950">
      {isDesktopViewport && forceUnframedOnDesktop && (
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs">
          <span>Viewing `/m` mobile layout in full-width browser mode</span>
          <button
            type="button"
            onClick={() => setForceUnframedOnDesktop(false)}
            className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Restore Phone Frame</span>
          </button>
        </div>
      )}
      <div className="flex-1 flex flex-col max-w-xl mx-auto w-full shadow-sm">
        {renderPhoneInterior()}
      </div>
    </div>
  );
};
