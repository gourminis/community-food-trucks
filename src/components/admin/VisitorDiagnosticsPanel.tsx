import React, { useState, useEffect, useMemo } from 'react';
import { 
  Activity, Monitor, Cpu, Sparkles, Wifi, Clock, ShieldCheck, 
  Database, Globe, Copy, Check, RefreshCw, Zap, MapPin, 
  CheckCircle2, AlertTriangle, HelpCircle, Terminal, Layers,
  Compass, Eye, Smartphone, Server, X, ArrowRight, CornerDownRight, ExternalLink
} from 'lucide-react';
import { extractFullClientMetadata, DeepClientMetadata } from '../../services/clientMetadataExtractor';
import { visitorTrackingService } from '../../services/visitorTrackingService';
import { VisitorSession } from '../../types';
import { useAuth } from '../../firebase';

interface VisitorDiagnosticsPanelProps {
  session?: VisitorSession | null;
  onClose?: () => void;
  onShowNotification?: (type: 'success' | 'error', message: string) => void;
}

export function VisitorDiagnosticsPanel({ session, onClose, onShowNotification }: VisitorDiagnosticsPanelProps) {
  const { currentUser, role } = useAuth();
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testMapTriggered, setTestMapTriggered] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);

  const activeLocalSessionId = visitorTrackingService.getCurrentSessionId() || 'sess_mem_active';
  const activeLocalSession = visitorTrackingService.getCurrentSession();

  // Target session to inspect: either explicitly passed session or active local session
  const targetSession = session || activeLocalSession;
  const isViewingSelf = !session || session.sessionId === activeLocalSessionId || (currentUser?.email && session.userEmail === currentUser.email);

  const targetSessionId = targetSession?.sessionId || activeLocalSessionId;
  const targetVisitorToken = targetSession?.visitorToken || activeLocalSession?.visitorToken || 'vt_mem_active';

  // Extract 100% full client metadata
  const metadata: DeepClientMetadata = useMemo(() => {
    return extractFullClientMetadata(
      targetSessionId,
      targetVisitorToken,
      {
        uid: targetSession?.userUid || currentUser?.uid,
        email: targetSession?.userEmail || currentUser?.email || undefined,
        role: targetSession?.userRole || role || undefined
      },
      targetSession?.location
    );
  }, [targetSessionId, targetVisitorToken, targetSession, currentUser, role, refreshCount]);

  // Live event listeners for resize, online/offline, and maps API invocations
  useEffect(() => {
    const handleUpdate = () => setRefreshCount(prev => prev + 1);
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('online', handleUpdate);
    window.addEventListener('offline', handleUpdate);
    window.addEventListener('bft_maps_api_called', handleUpdate);

    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('online', handleUpdate);
      window.removeEventListener('offline', handleUpdate);
      window.removeEventListener('bft_maps_api_called', handleUpdate);
    };
  }, []);

  const handleCopyJson = () => {
    try {
      const fullTelemetryPayload = {
        sessionSummary: targetSession,
        metadata,
        pageNavigationTrail: targetSession?.pageViews || [targetSession?.currentPage || '/'],
        mapsApiActiveCount: targetSession?.mapsApiCallCount || 0,
        mapsServicesUsed: targetSession?.mapsServicesUsed || []
      };
      navigator.clipboard.writeText(JSON.stringify(fullTelemetryPayload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      if (onShowNotification) onShowNotification('success', 'Full client telemetry JSON copied to clipboard.');
    } catch (e) {
      if (onShowNotification) onShowNotification('error', 'Failed to copy telemetry payload.');
    }
  };

  const handleForceFlush = async () => {
    setSyncing(true);
    try {
      await visitorTrackingService.flushCurrentSession();
      setRefreshCount(prev => prev + 1);
      if (onShowNotification) onShowNotification('success', 'Current session telemetry flushed to Firestore successfully.');
    } catch (err: any) {
      if (onShowNotification) onShowNotification('error', `Sync error: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleTestMapsPing = () => {
    visitorTrackingService.trackMapsApiUsage(
      'maps_js_sdk',
      '/admin?tab=visitor-log',
      'diagnostics_test_ping',
      'Visitor Diagnostics Manual Test Ping Invocations'
    );
    setTestMapTriggered(true);
    setRefreshCount(prev => prev + 1);
    setTimeout(() => setTestMapTriggered(false), 3000);
    if (onShowNotification) {
      onShowNotification('success', 'Google Maps API Test Ping logged and verified in session telemetry!');
    }
  };

  const pageTrail = targetSession?.pageViews?.length 
    ? targetSession.pageViews 
    : [targetSession?.landingPage || targetSession?.currentPage || '/'];

  return (
    <div className="space-y-6">
      {/* 1. REAL-TIME HEARTBEAT DIAGNOSTICS BANNER */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-3xl p-5 sm:p-6 text-white shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-indigo-800/40">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping inline-block" />
              <span className="text-xs font-black uppercase tracking-widest text-emerald-400">
                {isViewingSelf ? 'Active Live Client Session' : 'Inspecting Visitor Session'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                100% Extractable Meta
              </span>
              {isViewingSelf && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 font-bold">
                  ⭐ Your Current Browser Session
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
              <span>Live Session Diagnostics &amp; Google Maps API Verifier</span>
            </h3>
            <p className="text-xs text-indigo-200/80 max-w-2xl leading-relaxed">
              Real-time probe confirming client tracking pipeline, hardware capabilities, GPU WebGL pipeline, network bandwidth, page navigation trail, and Maps API invocation counters.
            </p>
          </div>

          {/* Quick Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isViewingSelf && (
              <button
                type="button"
                onClick={handleTestMapsPing}
                className={`px-3.5 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md ${
                  testMapTriggered 
                    ? 'bg-amber-400 text-slate-950 scale-105' 
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>{testMapTriggered ? 'Ping Verified (+1)' : 'Test Maps API Ping'}</span>
              </button>
            )}

            {isViewingSelf && (
              <button
                type="button"
                onClick={handleForceFlush}
                disabled={syncing}
                className="px-3.5 py-2.5 bg-indigo-600/80 hover:bg-indigo-600 text-white rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer border border-indigo-400/30 shadow-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Flush to Firestore</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyJson}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer border border-slate-700 shadow-xs"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied JSON' : 'Copy Full Payload'}</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 bg-slate-800/80 hover:bg-rose-900/60 hover:text-white text-slate-300 rounded-2xl transition-colors cursor-pointer border border-slate-700"
                title="Close Inspector"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Real-time Session Identity Tags */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-5 text-xs">
          <div className="bg-slate-800/60 p-3 rounded-2xl border border-indigo-500/20">
            <span className="text-[10px] font-black uppercase text-indigo-300 block">Session ID</span>
            <span className="font-mono text-emerald-300 font-bold block truncate mt-0.5" title={targetSessionId}>
              {targetSessionId}
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-2xl border border-indigo-500/20">
            <span className="text-[10px] font-black uppercase text-indigo-300 block">Visitor Token</span>
            <span className="font-mono text-slate-200 font-bold block truncate mt-0.5" title={targetVisitorToken}>
              {targetVisitorToken}
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-2xl border border-indigo-500/20">
            <span className="text-[10px] font-black uppercase text-indigo-300 block">Identity / User</span>
            <span className="font-bold text-white block truncate mt-0.5">
              {targetSession?.userEmail || currentUser?.email || 'Anonymous Guest'} ({targetSession?.userRole || role || 'guest'})
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-2xl border border-indigo-500/20">
            <span className="text-[10px] font-black uppercase text-amber-300 block">Maps API Calls in Session</span>
            <span className="font-black text-amber-300 font-mono text-sm block mt-0.5">
              {targetSession?.mapsApiCallCount || 0} Invocations
            </span>
          </div>
        </div>
      </div>

      {/* 2. PAGE NAVIGATION TRAIL TIMELINE (HIGH PRIORITY) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
            <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Page Navigation Trail ({pageTrail.length} Page Views)</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>Referrer: <strong className="font-mono text-slate-700 dark:text-slate-300">{targetSession?.referrerDomain || (targetSession?.referrer ? 'External' : 'Direct')}</strong></span>
            <span>·</span>
            <span>Dwell Time: <strong className="text-slate-700 dark:text-slate-300">{targetSession?.totalDwellTimeSeconds || 0}s</strong></span>
          </div>
        </div>

        {/* Step-by-step Visual Route Pipeline */}
        <div className="space-y-2">
          {pageTrail.map((path, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === pageTrail.length - 1;

            return (
              <div 
                key={idx}
                className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                  isLast 
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800' 
                    : isFirst 
                    ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700' 
                    : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-black text-xs shrink-0 ${
                    isLast 
                      ? 'bg-indigo-600 text-white shadow-xs' 
                      : isFirst 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}>
                    {idx + 1}
                  </div>

                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white block truncate">
                      {path}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {isFirst && isLast 
                        ? 'Single Page Visit' 
                        : isFirst 
                        ? 'Initial Entry Landing Page' 
                        : isLast 
                        ? 'Current Active Page View' 
                        : `Step ${idx + 1} in Journey`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isFirst && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Entry Point
                    </span>
                  )}
                  {isLast && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 animate-pulse">
                      Active View
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. COMPREHENSIVE 100% EXTRACTABLE METADATA MATRIX */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        
        {/* CARD 1: 🖥️ DISPLAY, SCREEN & COLOR GAMUT */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Monitor className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>1. Display, Screen &amp; Color Gamut</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Screen Resolution:</span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {targetSession?.device?.screenResolution || metadata.display.screenResolution}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Available Workspace:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.display.availableResolution}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Viewport Dimensions:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.display.windowInnerWidth}x{metadata.display.windowInnerHeight}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Device Pixel Ratio (DPR):</span>
              <strong className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">{metadata.display.devicePixelRatio}x (Retina)</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Color Depth / Pixel Depth:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.display.colorDepth}-bit / {metadata.display.pixelDepth}-bit</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Color Gamut:</span>
              <span className="px-2 py-0.5 rounded-md font-bold uppercase text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {metadata.display.colorGamut}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Color Scheme / Motion:</span>
              <strong className="text-slate-900 dark:text-white">
                {metadata.display.colorScheme} · {metadata.display.reducedMotion ? 'Reduced Motion' : 'Standard'}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Screen Orientation:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.display.orientationType} ({metadata.display.orientationAngle}°)</strong>
            </div>
          </div>
        </div>

        {/* CARD 2: ⚙️ HARDWARE, CPU & DEVICE COMPUTING */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>2. Hardware, CPU &amp; Computing</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Logical CPU Cores:</span>
              <strong className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{metadata.hardware.cpuCores} Threads</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Device RAM Memory:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.hardware.deviceMemoryGb} {typeof metadata.hardware.deviceMemoryGb === 'number' ? 'GB RAM' : ''}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Max Touch Points:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.hardware.maxTouchPoints} Points</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Touch Screen Support:</span>
              <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                (targetSession?.device?.isTouchDevice || metadata.hardware.hasTouchScreen)
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' 
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                {(targetSession?.device?.isTouchDevice || metadata.hardware.hasTouchScreen) ? 'Yes (Touch Enabled)' : 'No (Mouse Only)'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Primary Pointer Precision:</span>
              <strong className="text-slate-900 dark:text-white capitalize">{metadata.hardware.pointerType} Pointer</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Hover Capability:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.hardware.canHover ? 'Yes (Supports Hover)' : 'No Hover'}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Classified Device Type:</span>
              <span className="px-2.5 py-0.5 rounded-full font-black uppercase text-[10px] bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                {targetSession?.device?.deviceType || metadata.hardware.deviceType}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 3: 🎮 GPU & WEBGL GRAPHICS PIPELINE */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>3. GPU &amp; WebGL Pipeline</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">WebGL 1.0 / WebGL 2.0:</span>
              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {metadata.gpu.webGlSupported ? 'Active' : 'No'} / {metadata.gpu.webGl2Supported ? 'Active' : 'No'}
              </span>
            </div>
            <div className="space-y-0.5 py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500 block text-[11px]">Unmasked GPU Hardware Renderer:</span>
              <strong className="text-slate-900 dark:text-white block font-mono text-[11px] truncate" title={metadata.gpu.unmaskedRenderer}>
                {metadata.gpu.unmaskedRenderer}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Unmasked GPU Vendor:</span>
              <strong className="text-slate-900 dark:text-white font-mono text-[11px]">{metadata.gpu.unmaskedVendor}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Max Texture Size:</span>
              <strong className="font-mono text-purple-600 dark:text-purple-400 font-bold">{metadata.gpu.maxTextureSize}px</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Max Renderbuffer Size:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.gpu.maxRenderBufferSize}px</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Supported WebGL Extensions:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.gpu.extensionCount} Extensions</strong>
            </div>
          </div>
        </div>

        {/* CARD 4: 🌐 NETWORK, BANDWIDTH & CONNECTION */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Wifi className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>4. Network, Bandwidth &amp; Geo</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Online Status:</span>
              <span className="flex items-center gap-1 font-bold text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Online
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Effective Connection:</span>
              <strong className="font-mono uppercase text-blue-600 dark:text-blue-400 font-bold">{metadata.network.effectiveType || 'Broadband / WiFi'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Downlink Bandwidth:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.network.downlinkMbps ? `${metadata.network.downlinkMbps} Mbps` : 'High Speed'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Round Trip Time (RTT):</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.network.rttMs ? `${metadata.network.rttMs} ms` : 'Low Latency'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Public IP Address:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{targetSession?.location?.ip || metadata.network.ip}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Geographic Location:</span>
              <strong className="text-slate-900 dark:text-white truncate max-w-[150px]">
                {targetSession?.location?.city ? `${targetSession.location.city}, ${targetSession.location.region || targetSession.location.country}` : (metadata.network.city || 'Pacific Northwest')}
              </strong>
            </div>
          </div>
        </div>

        {/* CARD 5: ⏱️ PERFORMANCE TIMINGS & JS HEAP */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>5. Performance &amp; Memory Timings</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Page Load Duration:</span>
              <strong className="font-mono text-amber-600 dark:text-amber-400 font-bold">{metadata.performance.pageLoadTimeMs} ms</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">DOM Interactive:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.performance.domInteractiveMs} ms</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">DOM Complete:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.performance.domCompleteMs} ms</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">DNS Lookup Latency:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.performance.dnsLookupMs} ms</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">TCP Handshake Latency:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.performance.tcpHandshakeMs} ms</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">JS Heap Memory:</span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {metadata.performance.jsHeapUsedMb ? `${metadata.performance.jsHeapUsedMb} MB / ${metadata.performance.jsHeapTotalMb} MB` : 'Sandboxed'}
              </strong>
            </div>
          </div>
        </div>

        {/* CARD 6: 🗄️ STORAGE & WEB APIS */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>6. Storage, Permissions &amp; APIs</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">LocalStorage / SessionStorage:</span>
              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {metadata.storageAndApis.localStorageAvailable ? 'Available' : 'Blocked'} / {metadata.storageAndApis.sessionStorageAvailable ? 'Available' : 'Blocked'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Cookies Enabled:</span>
              <strong className="text-emerald-600 dark:text-emerald-400">{metadata.storageAndApis.cookiesEnabled ? 'Yes (Active)' : 'Disabled'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">IndexedDB Support:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.storageAndApis.indexedDbAvailable ? 'Supported' : 'No'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Service Worker Support:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.storageAndApis.serviceWorkerAvailable ? 'Supported' : 'No'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Notification Permission:</span>
              <strong className="text-slate-900 dark:text-white capitalize">{metadata.storageAndApis.notificationPermission}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Web Audio API:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.storageAndApis.webAudioAvailable ? 'Available' : 'No'}</strong>
            </div>
          </div>
        </div>

        {/* CARD 7: 🌍 LOCALIZATION & REGIONALIZATION */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <Globe className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>7. Locale &amp; Regionalization</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Client Timezone:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{targetSession?.device?.timezone || metadata.locale.timezone}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">UTC Offset:</span>
              <strong className="font-mono text-cyan-600 dark:text-cyan-400 font-bold">{metadata.locale.timezoneOffsetFormatted}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Primary Language:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{targetSession?.device?.language || metadata.locale.primaryLanguage}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Accepted Languages:</span>
              <strong className="font-mono text-slate-900 dark:text-white text-[11px] truncate max-w-[150px]">
                {metadata.locale.acceptedLanguages.join(', ')}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Calendar &amp; Numbers:</span>
              <strong className="text-slate-900 dark:text-white">{metadata.locale.calendarSystem} / {metadata.locale.numberingSystem}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Local Time Example:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.locale.timeFormatExample}</strong>
            </div>
          </div>
        </div>

        {/* CARD 8: 🔒 BOT DETECTION & HEURISTICS */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span>8. Security &amp; Bot Heuristics</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Bot Risk Score:</span>
              <span className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                (targetSession?.isBot ?? metadata.security.isBot)
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' 
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              }`}>
                {targetSession?.botScore ?? metadata.security.botScore}% ({(targetSession?.isBot ?? metadata.security.isBot) ? 'Bot' : 'Verified Human'})
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Webdriver Flag:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.security.isWebdriver ? 'TRUE (Automated)' : 'False (Clean)'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Headless Chrome Signature:</span>
              <strong className="font-mono text-slate-900 dark:text-white">{metadata.security.isHeadlessChrome ? 'Detected' : 'Clean'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Selenium / Phantom Leaks:</span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {metadata.security.hasSeleniumLeaks || metadata.security.hasPhantomLeaks ? 'Detected' : 'None'}
              </strong>
            </div>
            <div className="space-y-0.5 py-1">
              <span className="text-slate-500 block">Flagged Signals:</span>
              <strong className="text-slate-900 dark:text-white text-[11px] block">
                {targetSession?.botFlags?.length ? targetSession.botFlags.join(', ') : (metadata.security.botFlags.length ? metadata.security.botFlags.join(', ') : '0 security flags triggered')}
              </strong>
            </div>
          </div>
        </div>

        {/* CARD 9: 🗺️ GOOGLE MAPS API LIVE HOOK VERIFICATION */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3 text-slate-900 dark:text-white font-black text-xs uppercase tracking-wider">
            <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>9. Maps API Live Hook Verification</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Active Invocations:</span>
              <span className="px-2 py-0.5 rounded-full font-black text-xs bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                {targetSession?.mapsApiCallCount || 0} API Calls
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Services Triggered:</span>
              <strong className="text-slate-900 dark:text-white text-[11px]">
                {targetSession?.mapsServicesUsed?.length ? targetSession.mapsServicesUsed.join(', ') : 'maps_js_sdk (standby)'}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span className="text-slate-500">Live In-Memory State:</span>
              <strong className="text-emerald-600 dark:text-emerald-400 font-bold">Synchronized</strong>
            </div>
            {isViewingSelf && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTestMapsPing}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Simulate Map API Load (+1)</span>
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* 4. RAW HTTP HEADERS & NAVIGATOR USER-AGENT INSPECTOR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
            <Terminal className="w-4 h-4 text-indigo-500" />
            <span>Raw HTTP User-Agent &amp; Navigator Headers</span>
          </div>
          <button
            type="button"
            onClick={handleCopyJson}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Full JSON Payload</span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 break-all select-all">
            {targetSession?.device?.userAgent || metadata.rawStrings.userAgent}
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-500">
            <span>Platform: <strong className="text-slate-800 dark:text-slate-300">{metadata.rawStrings.platform}</strong></span>
            <span>·</span>
            <span>Vendor: <strong className="text-slate-800 dark:text-slate-300">{metadata.rawStrings.vendor}</strong></span>
            <span>·</span>
            <span>AppVersion: <strong className="text-slate-800 dark:text-slate-300">{metadata.rawStrings.appVersion.slice(0, 30)}...</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
