import React, { useState, useEffect } from 'react';
import { 
  BarChart2, MapPin, Smartphone, Clock, RefreshCw, Zap, 
  UtensilsCrossed, Star, Calendar, Link2, CheckCircle2, TrendingUp,
  AlertCircle, Activity, Layers, Trash2, Copy, Check, ExternalLink,
  ToggleLeft, ToggleRight, Edit3, X
} from 'lucide-react';
import { qrAnalyticsService, QrAnalyticsSummary } from '../../services/qrAnalyticsService';
import { qrCodeService, SavedQrPoster } from '../../services/qrCodeService';
import { foodieGpsCacheService } from '../../services/foodieGpsCacheService';
import { locationService } from '../../services/locationService';
import { Location, Truck } from '../../types';
import { QrScanGeospatialMap } from './QrScanGeospatialMap';

export interface QrAnalyticsDashboardProps {
  truckId?: string;
  truckName?: string;
  trucks?: Truck[];
  initialPoster?: SavedQrPoster | null;
  isDrawer?: boolean;
  onEditPosterInStudio?: (poster: SavedQrPoster) => void;
  onCloseDrawer?: () => void;
}

export const QrAnalyticsDashboard: React.FC<QrAnalyticsDashboardProps> = ({
  truckId,
  truckName,
  trucks = [],
  initialPoster = null,
  isDrawer = false,
  onEditPosterInStudio,
  onCloseDrawer
}) => {
  const [summary, setSummary] = useState<QrAnalyticsSummary | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [savedPosters, setSavedPosters] = useState<SavedQrPoster[]>([]);
  const [selectedPosterId, setSelectedPosterId] = useState<string>(initialPoster?.id || '');

  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [togglingTracking, setTogglingTracking] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [selectedSimLocation, setSelectedSimLocation] = useState<string>('__auto_shift__');
  const [selectedSimPreset, setSelectedSimPreset] = useState<'menu' | 'review' | 'catering' | 'custom'>(
    initialPoster?.presetType || 'menu'
  );

  // Sync selectedPosterId if initialPoster changes
  useEffect(() => {
    if (initialPoster?.id) {
      setSelectedPosterId(initialPoster.id);
      setSelectedSimPreset(initialPoster.presetType || 'menu');
    }
  }, [initialPoster]);

  // Subscribe to saved posters for this truck / fleet
  useEffect(() => {
    const allowedTruckIds = truckId
      ? [truckId]
      : trucks.length > 0
      ? trucks.map((t) => t.id)
      : undefined;

    const unsub = qrCodeService.subscribeToPosters(allowedTruckIds, (posters) => {
      setSavedPosters(posters);
    });
    return () => unsub();
  }, [truckId, trucks]);

  const activePoster = React.useMemo(() => {
    if (!selectedPosterId) return null;
    return savedPosters.find((p) => p.id === selectedPosterId) || (initialPoster?.id === selectedPosterId ? initialPoster : null);
  }, [selectedPosterId, savedPosters, initialPoster]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const effectiveTruckId = activePoster?.truckId || truckId;
      const [sum, locs] = await Promise.all([
        qrAnalyticsService.getAnalyticsSummary(effectiveTruckId, selectedPosterId || undefined),
        locationService.getAllLocations()
      ]);
      setSummary(sum);
      setLocations(locs);
      if (locs.length > 0 && !selectedSimLocation) {
        setSelectedSimLocation(locs[0].id);
      }
    } catch (e) {
      console.warn('Error loading QR analytics:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);

    locationService.getAllLocations().then((locs) => {
      setLocations(locs);
      if (locs.length > 0 && !selectedSimLocation) {
        setSelectedSimLocation(locs[0].id);
      }
    }).catch(err => console.warn('Error loading locations:', err));

    const effectiveTruckId = activePoster?.truckId || truckId;

    // Fetch backend summary immediately and subscribe to real-time updates
    qrAnalyticsService
      .getAnalyticsSummary(effectiveTruckId, selectedPosterId || undefined)
      .then((backendSummary) => {
        setSummary(backendSummary);
        setLoading(false);
      })
      .catch(() => {});

    const unsubscribe = qrAnalyticsService.subscribeToScans(
      effectiveTruckId,
      (newSummary) => {
        setSummary(newSummary);
        setLoading(false);
      },
      selectedPosterId || undefined
    );

    return () => unsubscribe();
  }, [truckId, selectedPosterId, activePoster?.truckId]);

  // Auto-clear two-step reset confirmation after 6s
  useEffect(() => {
    if (!confirmReset) return;
    const timer = setTimeout(() => setConfirmReset(false), 6000);
    return () => clearTimeout(timer);
  }, [confirmReset]);

  // Simulate a test scan via backend /api/qr/scan supporting all 3 GPS resolution modes
  const handleSimulateScan = async () => {
    setSimulating(true);
    try {
      const targetTruckId = activePoster?.truckId || truckId || trucks[0]?.id || 'demo-truck';
      const targetTruckName =
        activePoster?.truckName ||
        truckName ||
        trucks.find(t => t.id === targetTruckId)?.name ||
        'Food Truck';

      let simGeoMode = activePoster?.geoMode || 'auto_all';
      let simLocationId: string | undefined;
      let simLocationName: string | undefined;
      let simLat: number | undefined;
      let simLng: number | undefined;
      let simGeoSource: 'device_gps' | 'saved_foodie_gps' | 'active_shift' | 'assigned_location' | 'ip_geolocation' | undefined;

      if (selectedSimLocation === '__device_gps__') {
        simGeoMode = 'device_gps';
        simGeoSource = 'device_gps';
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          const pos = await new Promise<GeolocationPosition | null>((resolve) => {
            const t = setTimeout(() => resolve(null), 2500);
            navigator.geolocation.getCurrentPosition(
              (p) => { clearTimeout(t); resolve(p); },
              () => { clearTimeout(t); resolve(null); },
              { enableHighAccuracy: true, timeout: 2200, maximumAge: 60000 }
            );
          });
          if (pos) {
            simLat = pos.coords.latitude;
            simLng = pos.coords.longitude;
            simLocationName = `Live Customer Device GPS (${simLat.toFixed(4)}, ${simLng.toFixed(4)})`;
            await foodieGpsCacheService.saveUserGpsSearchLocation({
              lat: simLat,
              lng: simLng,
              label: simLocationName,
              source: 'qr_device_gps'
            });
          }
        }
        if (simLat === undefined || simLng === undefined) {
          // Fallback to saved Foodie / GPS search coordinate or Bellevue hub if browser GPS permission was blocked in iframe
          const cached = foodieGpsCacheService.getSavedFoodieOrSearchGps();
          simLat = cached?.lat ?? (47.6101 + (Math.random() - 0.5) * 0.015);
          simLng = cached?.lng ?? (-122.2015 + (Math.random() - 0.5) * 0.015);
          simLocationName = `Customer Smartphone GPS (${simLat.toFixed(4)}, ${simLng.toFixed(4)})`;
        }
      } else if (selectedSimLocation === '__saved_foodie_gps__') {
        simGeoMode = 'saved_foodie_gps';
        simGeoSource = 'saved_foodie_gps';
        const cached = foodieGpsCacheService.getSavedFoodieOrSearchGps();
        if (cached) {
          simLat = cached.lat;
          simLng = cached.lng;
          simLocationName = cached.label || `Saved Foodie / GPS Search (${simLat.toFixed(4)}, ${simLng.toFixed(4)})`;
        } else {
          simLat = 47.6101;
          simLng = -122.2015;
          simLocationName = 'Saved Foodie Hub: Downtown Bellevue';
        }
      } else if (selectedSimLocation === '__auto_shift__') {
        simGeoMode = 'active_shift';
        simGeoSource = 'active_shift';
      } else if (selectedSimLocation === '__poster_venue__' && activePoster) {
        simGeoMode = 'assigned_location';
        simGeoSource = 'assigned_location';
        simLocationId = activePoster.locationId;
        simLocationName = activePoster.locationName;
        simLat = activePoster.latitude;
        simLng = activePoster.longitude;
      } else {
        const locObj = locations.find(l => l.id === selectedSimLocation);
        simGeoMode = 'assigned_location';
        simGeoSource = 'assigned_location';
        simLocationId = locObj?.id || selectedSimLocation || 'loc-bellevue';
        simLocationName = locObj?.name || 'Service Counter Window Sign';
        simLat = locObj?.latitude;
        simLng = locObj?.longitude;
      }

      await qrAnalyticsService.recordScan({
        truckId: targetTruckId,
        truckName: targetTruckName,
        posterId: activePoster?.id || (selectedPosterId || undefined),
        posterTitle: activePoster?.posterTitle || undefined,
        presetType: activePoster?.presetType || selectedSimPreset,
        geoMode: simGeoMode,
        locationId: simLocationId,
        locationName: simLocationName,
        latitude: simLat,
        longitude: simLng,
        geoSource: simGeoSource,
        referrer: 'Smartphone Camera QR Scan'
      });

      await loadData();
      showToast(
        'success',
        activePoster
          ? `Recorded live scan for "${activePoster.posterTitle}"! Heat map & counters updated.`
          : 'Recorded live QR scan! Heat map & analytics updated.'
      );
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to log test scan.');
    } finally {
      setSimulating(false);
    }
  };

  // Reset / Clear test scan counters
  const handleResetScans = async () => {
    setResetting(true);
    try {
      const effectiveTruckId = activePoster?.truckId || truckId || trucks[0]?.id;
      const res = await qrAnalyticsService.resetScans({
        truckId: effectiveTruckId,
        posterId: selectedPosterId || undefined
      });
      setConfirmReset(false);
      await loadData();
      showToast(
        'success',
        selectedPosterId
          ? `Cleared ${res.deletedCount} scan logs and reset counter for "${activePoster?.posterTitle || 'poster'}".`
          : `Cleared ${res.deletedCount} scan logs and reset truck scan counters.`
      );
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to reset scan counters.');
    } finally {
      setResetting(false);
    }
  };

  const handleTogglePosterTracking = async () => {
    if (!activePoster) return;
    setTogglingTracking(true);
    try {
      const nextState = !activePoster.isTrackingAsset;
      await qrCodeService.togglePosterTrackingAsset(activePoster, nextState);
      showToast(
        'success',
        nextState
          ? `"${activePoster.posterTitle}" is now an active Tracked QR Asset.`
          : `Tracking paused for "${activePoster.posterTitle}".`
      );
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to toggle poster tracking state.');
    } finally {
      setTogglingTracking(false);
    }
  };

  const handleCopyScanUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (loading && !summary) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-amber-500" />
        <p className="text-sm font-semibold">Loading Unified QR Scan Analytics & Metrics...</p>
      </div>
    );
  }

  const presetLabels = {
    menu: { label: 'Live Menu', color: 'bg-amber-500', text: 'text-amber-400', icon: <UtensilsCrossed className="w-3.5 h-3.5" /> },
    review: { label: 'Leave Review', color: 'bg-yellow-500', text: 'text-yellow-400', icon: <Star className="w-3.5 h-3.5" /> },
    catering: { label: 'Book Catering', color: 'bg-purple-500', text: 'text-purple-400', icon: <Calendar className="w-3.5 h-3.5" /> },
    custom: { label: 'Custom URL', color: 'bg-sky-500', text: 'text-sky-400', icon: <Link2 className="w-3.5 h-3.5" /> },
  };

  const displayedTotalScans = activePoster
    ? Math.max(summary?.totalScans || 0, activePoster.totalScans || 0)
    : summary?.totalScans || 0;

  return (
    <div className="space-y-6">
      {/* Analytics Header, Poster Scope Switcher & Test Scanner Simulator */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
              <BarChart2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-black text-white tracking-tight">
                  {activePoster
                    ? `Poster Analytics: ${activePoster.posterTitle}`
                    : 'Unified QR Scan Analytics & Metrics'}
                </h2>
                <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-bold flex items-center space-x-1">
                  <Activity className="w-3 h-3 text-emerald-400 animate-pulse" />
                  <span>Live Backend Telemetry</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {activePoster
                  ? `Real-time scan metrics, device breakdown, and physical location conversions for "${activePoster.posterTitle}"`
                  : 'Track physical parking locations, saved marketing posters, and customer scan conversions in real time'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Poster / Campaign Scope Filter Dropdown */}
            <div className="flex items-center space-x-2 bg-slate-950 border border-slate-800 rounded-2xl px-3 py-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={selectedPosterId}
                onChange={(e) => setSelectedPosterId(e.target.value)}
                className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer max-w-[230px]"
              >
                <option value="" className="bg-slate-900 text-white">
                  All QR Scans (Truck Summary)
                </option>
                {savedPosters.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    📌 {p.posterTitle} ({p.totalScans || 0} scans)
                  </option>
                ))}
              </select>
            </div>

            {/* Reset Test Scans Two-Step Button */}
            {confirmReset ? (
              <button
                type="button"
                onClick={handleResetScans}
                disabled={resetting}
                className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-2xl text-xs transition cursor-pointer flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{resetting ? 'Resetting...' : 'Confirm Reset Scans?'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3 py-2 bg-slate-950 hover:bg-rose-950/50 border border-slate-800 text-slate-300 hover:text-rose-300 rounded-2xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5"
                title="Clear test scan counters"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset Scans</span>
              </button>
            )}

            <button
              type="button"
              onClick={loadData}
              className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-2xl transition cursor-pointer"
              title="Refresh statistics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            </button>

            {isDrawer && onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-2xl transition cursor-pointer"
                title="Close Analytics Drawer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Inline Toast Feedback */}
        {feedback && (
          <div
            className={`p-3.5 rounded-2xl border flex items-center space-x-2.5 text-xs font-bold ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Selected Poster Context Banner (when viewing a specific poster's analytics) */}
        {activePoster && (
          <div className="p-4 bg-slate-950 border border-amber-500/30 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5 min-w-0">
              {(activePoster.previewDataUrl || activePoster.qrDataUrl) && (
                <img
                  src={activePoster.previewDataUrl || activePoster.qrDataUrl}
                  alt={activePoster.posterTitle}
                  className="w-14 h-14 rounded-xl bg-white p-1 object-contain border border-slate-700 shrink-0"
                />
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-sm text-white truncate">{activePoster.posterTitle}</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-black uppercase">
                    {activePoster.signTemplate.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-bold uppercase">
                    Preset: {activePoster.presetType}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-[11px] font-mono text-amber-400">
                  <span className="truncate max-w-md">{activePoster.scanUrl}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyScanUrl(activePoster.scanUrl)}
                    className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition cursor-pointer shrink-0"
                    title="Copy tracking URL"
                  >
                    {copiedUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                  <a
                    href={activePoster.scanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-md transition shrink-0"
                    title="Test scan redirect in new tab"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTogglePosterTracking}
                disabled={togglingTracking}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
                  activePoster.isTrackingAsset
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                {activePoster.isTrackingAsset ? (
                  <ToggleRight className="w-4 h-4" />
                ) : (
                  <ToggleLeft className="w-4 h-4" />
                )}
                <span>{activePoster.isTrackingAsset ? 'Tracking ON' : 'Tracking OFF'}</span>
              </button>

              {onEditPosterInStudio && (
                <button
                  type="button"
                  onClick={() => onEditPosterInStudio(activePoster)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit in Studio</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scan Simulator Tool Bar */}
        <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-amber-400 uppercase tracking-wide flex items-center space-x-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {activePoster
                  ? `Simulate Physical QR Scan on "${activePoster.posterTitle}"`
                  : 'Simulate Physical QR Location Scan'}
              </span>
            </span>
            <span className="text-[10px] text-slate-400 font-mono">Verifies /api/qr/scan & live counters</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* GPS Resolution Mode / Venue Selector */}
            <div className="flex-1 w-full">
              <select
                value={selectedSimLocation}
                onChange={(e) => setSelectedSimLocation(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-amber-500"
              >
                <optgroup label="Automatic GPS Attribution Modes">
                  <option value="__auto_shift__">
                    🚚 Option 1: Auto-Detect Truck&apos;s Active Shift Schedule (schedules)
                  </option>
                  {activePoster && (
                    <option value="__poster_venue__">
                      📌 Option 2: Poster&apos;s Assigned Venue ({activePoster.locationName || 'Pinned Venue'})
                    </option>
                  )}
                  <option value="__device_gps__">
                    📡 Option 3: Ask Customer Device for Live GPS Coordinates
                  </option>
                  <option value="__saved_foodie_gps__">
                    🧑‍🍳 Option 4: Use Saved Foodie Profile / Locations GPS Search Info
                  </option>
                </optgroup>
                <optgroup label="Or Pin Test Scan to a Specific Physical Venue">
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      📍 {loc.name} ({loc.address || 'Physical Hub'})
                    </option>
                  ))}
                  <option value="loc-counter">🏪 Service Counter Window Sign</option>
                </optgroup>
              </select>
            </div>

            {/* Action Preset Selector (when not locked to a specific poster) */}
            {!activePoster && (
              <div className="w-full sm:w-44">
                <select
                  value={selectedSimPreset}
                  onChange={(e) => setSelectedSimPreset(e.target.value as any)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-medium focus:outline-none focus:border-amber-500"
                >
                  <option value="menu">🍔 Live Menu</option>
                  <option value="review">⭐ Leave Review</option>
                  <option value="catering">🍱 Book Catering</option>
                  <option value="custom">🔗 Custom Link</option>
                </select>
              </div>
            )}

            {/* Trigger Button */}
            <button
              type="button"
              onClick={handleSimulateScan}
              disabled={simulating}
              className="w-full sm:w-auto px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl text-xs transition cursor-pointer shadow-lg shrink-0 flex items-center justify-center space-x-1.5"
            >
              {simulating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Smartphone className="w-3.5 h-3.5" />}
              <span>{activePoster ? 'Log Poster Test Scan' : 'Log Test Scan'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top Key Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Scans */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
            <span>{activePoster ? 'Total Poster Scans' : 'Total QR Scans'}</span>
            <QrCodeIcon className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-white">{displayedTotalScans}</div>
          <p className="text-[11px] text-slate-400 font-medium">
            {activePoster ? `All-time scans for "${activePoster.posterTitle}"` : 'All-time customer scans recorded'}
          </p>
        </div>

        {/* Card 2: Today Scans */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
            <span>Scans Today (24h)</span>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-emerald-400">{summary?.todayScans || 0}</div>
          <p className="text-[11px] text-slate-400 font-medium">Customer scans in last 24 hours</p>
        </div>

        {/* Card 3: 7-Day Velocity */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
            <span>7-Day Scan Velocity</span>
            <TrendingUp className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-3xl font-black text-sky-400">{summary?.weekScans || 0}</div>
          <p className="text-[11px] text-slate-400 font-medium">Scans recorded over the last 7 days</p>
        </div>
      </div>

      {/* Geospatial Physical Scan Heatmap Component */}
      <QrScanGeospatialMap
        scans={summary?.recentScans || []}
        locations={locations}
        topLocations={summary?.topLocations || []}
        totalScans={displayedTotalScans}
        activePosterTitle={activePoster?.posterTitle}
      />

      {/* Main Analysis Section: Top Physical Locations & Preset Conversion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Top Locations Ranking Chart (col-span-7) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <MapPin className="w-5 h-5 text-amber-400" />
              <h3 className="font-extrabold text-base text-white">Top Engagement Physical Locations</h3>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">Ranked by scan count</span>
          </div>

          {!summary?.topLocations || summary.topLocations.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs font-medium space-y-2">
              <MapPin className="w-8 h-8 mx-auto text-slate-600" />
              <p>No location scan data recorded yet. Use the scan simulator above to log test scans!</p>
            </div>
          ) : (
            <div className="space-y-3.5 pt-2">
              {summary.topLocations.map((loc, idx) => (
                <div key={loc.locationId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-2 font-bold text-white min-w-0">
                      <span className="w-5 h-5 rounded-full bg-slate-800 text-amber-400 text-[10px] flex items-center justify-center font-black shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="truncate">{loc.locationName}</span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-extrabold text-amber-400">{loc.count} scans</span>
                      <span className="text-slate-400 text-[10px] ml-1.5 font-mono">({loc.percentage}%)</span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800/80">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(5, loc.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Preset, Poster Attribution & Device Breakdown (col-span-5) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Top Performing Marketing Posters (Click any poster to filter analytics) */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <QrCodeIcon className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-base text-white">Tracked Poster Performance</h3>
              </div>
              {selectedPosterId && (
                <button
                  type="button"
                  onClick={() => setSelectedPosterId('')}
                  className="text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
                >
                  Show All Posters
                </button>
              )}
            </div>

            {savedPosters.length === 0 && (!summary?.topPosters || summary.topPosters.length === 0) ? (
              <p className="text-xs text-slate-400 py-2">
                No saved posters yet. Save a poster to the Poster Gallery with tracking enabled to compare campaign performance!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {savedPosters.map((poster) => {
                  const scanStat = summary?.topPosters?.find((tp) => tp.posterId === poster.id);
                  const count = scanStat ? Math.max(scanStat.count, poster.totalScans || 0) : poster.totalScans || 0;
                  const isSelected = selectedPosterId === poster.id;
                  return (
                    <button
                      key={poster.id}
                      type="button"
                      onClick={() => setSelectedPosterId(isSelected ? '' : poster.id)}
                      className={`w-full text-left flex items-center justify-between p-2.5 rounded-2xl border text-xs transition cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-500 text-white'
                          : 'bg-slate-950 border-slate-800/80 hover:border-slate-700 text-slate-200'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-black text-white block truncate">{poster.posterTitle}</span>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">
                          {poster.signTemplate.replace('_', ' ')} • {poster.presetType}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-black text-amber-400">{count} scans</span>
                        <span className="text-[10px] text-slate-400 font-mono block">
                          {poster.isTrackingAsset ? 'Tracked' : 'Static'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Preset Conversion Breakdown */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-800">
              <UtensilsCrossed className="w-5 h-5 text-amber-400" />
              <h3 className="font-extrabold text-base text-white">Preset Conversion Type</h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {Object.entries(presetLabels).map(([key, info]) => {
                const count = summary?.presetBreakdown[key] || 0;
                const total = summary?.totalScans || 1;
                const pct = summary?.totalScans ? Math.round((count / total) * 100) : 0;

                return (
                  <div key={key} className="p-3 bg-slate-950 border border-slate-800 rounded-2xl space-y-1">
                    <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-300">
                      {info.icon}
                      <span>{info.label}</span>
                    </div>
                    <div className="text-xl font-black text-white">{count} <span className="text-xs text-slate-400 font-normal">({pct}%)</span></div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Device Type Breakdown */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-3 text-white">
            <div className="flex items-center space-x-2 pb-2 border-b border-slate-800">
              <Smartphone className="w-5 h-5 text-amber-400" />
              <h3 className="font-extrabold text-base text-white">Device Breakdown</h3>
            </div>

            <div className="space-y-2 text-xs">
              {Object.keys(summary?.deviceBreakdown || {}).length === 0 ? (
                <p className="text-xs text-slate-500 py-1">No device scans recorded yet.</p>
              ) : (
                Object.entries(summary?.deviceBreakdown || {}).map(([dev, count]) => (
                  <div key={dev} className="flex items-center justify-between p-2 bg-slate-950 rounded-xl border border-slate-800/80">
                    <span className="font-bold text-slate-300">{dev}</span>
                    <span className="font-mono text-amber-400 font-bold">{count} scans</span>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Real-time Recent Scans Activity Log Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden text-white">
        <div className="p-6 pb-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Clock className="w-5 h-5 text-amber-400" />
            <h3 className="font-extrabold text-base text-white">Recent Real-Time Scan Logs</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">Showing last 20 scans</span>
        </div>

        {!summary?.recentScans || summary.recentScans.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs font-medium">
            No scan events recorded yet. Click &ldquo;Log Test Scan&rdquo; above or scan a QR code to test live telemetry!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-mono font-bold tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">Timestamp</th>
                  <th className="px-6 py-3.5">Poster / Campaign Asset</th>
                  <th className="px-6 py-3.5">Physical Location</th>
                  <th className="px-6 py-3.5">Target Action</th>
                  <th className="px-6 py-3.5">Device & Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {summary.recentScans.map((scan) => (
                  <tr key={scan.id || scan.timestamp} className="hover:bg-slate-800/40 transition">
                    <td className="px-6 py-3.5 font-mono text-slate-400">
                      {new Date(scan.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' })}
                    </td>
                    <td className="px-6 py-3.5">
                      {scan.posterTitle ? (
                        <button
                          type="button"
                          onClick={() => scan.posterId && setSelectedPosterId(scan.posterId)}
                          className="font-extrabold text-amber-400 hover:underline cursor-pointer text-left"
                        >
                          {scan.posterTitle}
                        </button>
                      ) : (
                        <span className="text-slate-400">Default Truck QR</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-1.5 font-bold text-white">
                          <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate max-w-xs">{scan.locationName || 'Service Window'}</span>
                        </div>
                        <div className="flex items-center space-x-2 text-[10px] font-mono text-slate-400">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-sans font-bold">
                            {scan.geoSource === 'device_gps'
                              ? '📡 Device GPS'
                              : scan.geoSource === 'saved_foodie_gps'
                              ? '🧑‍🍳 Saved Foodie / Search GPS'
                              : scan.geoSource === 'active_shift'
                              ? '🚚 Active Shift'
                              : scan.geoSource === 'assigned_location'
                              ? '📌 Assigned Venue'
                              : '🌐 IP Geo'}
                          </span>
                          {typeof scan.latitude === 'number' && typeof scan.longitude === 'number' && (
                            <span>
                              [{scan.latitude.toFixed(4)}, {scan.longitude.toFixed(4)}]
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-full text-[10px] font-extrabold uppercase">
                        {scan.presetType}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-[11px] text-slate-400">
                      {scan.deviceType || 'Mobile'} ({scan.browser || 'Browser'})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

function QrCodeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect width="5" height="5" x="3" y="3" rx="1" />
      <rect width="5" height="5" x="16" y="3" rx="1" />
      <rect width="5" height="5" x="3" y="16" rx="1" />
      <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
      <path d="M21 21v.01" />
      <path d="M12 7v3a2 2 0 0 1-2 2H7" />
      <path d="M3 12h.01" />
      <path d="M12 3h.01" />
      <path d="M12 16v.01" />
      <path d="M16 12h1" />
      <path d="M21 12v.01" />
      <path d="M12 21v-1" />
    </svg>
  );
}
