import React, { useState, useEffect } from 'react';
import {
  QrCode, Download, Printer, Copy, Check, ExternalLink, Trash2,
  Edit3, BarChart2, Layers, Activity, ToggleLeft, ToggleRight,
  Search, Sparkles, FileText, RefreshCw, CheckCircle2, AlertCircle, Plus, Zap, Compass, MapPin
} from 'lucide-react';
import { qrCodeService, SavedQrPoster, QrGeoAttributionMode } from '../../services/qrCodeService';
import { qrAnalyticsService } from '../../services/qrAnalyticsService';
import { locationService } from '../../services/locationService';
import { Location } from '../../types';
import { qrExportService } from '../../services/qrExportService';
import { QrAnalyticsDashboard } from '../admin/QrAnalyticsDashboard';

export interface QrPosterGalleryViewProps {
  truckIds?: string[];
  activeTruckId?: string;
  activeTruckName?: string;
  onLoadPosterIntoStudio?: (poster: SavedQrPoster) => void;
  onCreateNewInStudio?: () => void;
}

const TEMPLATE_LABELS: Record<string, string> = {
  window_decal: 'Window Decal (6"x6")',
  table_tent: 'Table Tent (4"x6")',
  flyer_poster: 'Full Poster (8.5"x11")',
  mini_card: 'Mini Card (3.5"x2")'
};

const PRESET_LABELS: Record<string, { label: string; badgeClass: string }> = {
  menu: { label: 'Live Menu', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  review: { label: 'Leave Review', badgeClass: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30' },
  catering: { label: 'Book Catering', badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30' },
  custom: { label: 'Custom Link', badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30' }
};

export const QrPosterGalleryView: React.FC<QrPosterGalleryViewProps> = ({
  truckIds,
  activeTruckId,
  onLoadPosterIntoStudio,
  onCreateNewInStudio
}) => {
  const [posters, setPosters] = useState<SavedQrPoster[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [assetFilter, setAssetFilter] = useState<'all' | 'tracked' | 'untracked'>('all');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [updatingGeoId, setUpdatingGeoId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Slide-Over Analytics Drawer State (opens full unified QrAnalyticsDashboard)
  const [drawerPoster, setDrawerPoster] = useState<SavedQrPoster | null>(null);

  const effectiveTruckIds = React.useMemo(() => {
    if (truckIds && truckIds.length > 0) return truckIds;
    if (activeTruckId) return [activeTruckId];
    return undefined;
  }, [truckIds, activeTruckId]);

  useEffect(() => {
    setLoading(true);
    const unsub = qrCodeService.subscribeToPosters(effectiveTruckIds, (items) => {
      setPosters(items);
      setLoading(false);
    });
    locationService.getAllLocations().then((locs) => {
      setLocations(locs.filter((l) => !l.isArchived));
    }).catch(() => {});
    return () => unsub();
  }, [effectiveTruckIds]);

  // Keep drawerPoster synced with real-time updates
  useEffect(() => {
    if (!drawerPoster) return;
    const latest = posters.find((p) => p.id === drawerPoster.id);
    if (latest) {
      setDrawerPoster(latest);
    }
  }, [posters, drawerPoster?.id]);

  // Auto-reset two-step delete confirmation after 6s
  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 6000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleCopyUrl = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleTracking = async (poster: SavedQrPoster) => {
    setTogglingId(poster.id);
    try {
      const nextState = !poster.isTrackingAsset;
      const updated = await qrCodeService.togglePosterTrackingAsset(poster, nextState);
      if (drawerPoster && drawerPoster.id === poster.id) {
        setDrawerPoster(updated);
      }
      showToast(
        'success',
        nextState
          ? `"${poster.posterTitle}" is now an active Tracked QR Asset with its own unique scan link!`
          : `Scan tracking disabled for "${poster.posterTitle}".`
      );
    } catch (e) {
      console.error(e);
      showToast('error', 'Could not update tracking status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSimulatePosterScan = async (poster: SavedQrPoster) => {
    setSimulatingId(poster.id);
    try {
      const mode = poster.geoMode || 'auto_all';
      let browserLat: number | undefined;
      let browserLng: number | undefined;

      if ((mode === 'device_gps' || mode === 'auto_all') && typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition | null>((resolve) => {
            const t = setTimeout(() => resolve(null), 900);
            navigator.geolocation.getCurrentPosition(
              (p) => { clearTimeout(t); resolve(p); },
              () => { clearTimeout(t); resolve(null); },
              { timeout: 800, maximumAge: 60000 }
            );
          });
          if (pos) {
            browserLat = pos.coords.latitude;
            browserLng = pos.coords.longitude;
          }
        } catch {}
      }

      await qrAnalyticsService.recordScan({
        truckId: poster.truckId,
        truckName: poster.truckName,
        posterId: poster.id,
        posterTitle: poster.posterTitle,
        presetType: poster.presetType,
        geoMode: mode,
        locationId: poster.locationId && poster.locationId !== 'unassigned' ? poster.locationId : undefined,
        locationName: poster.locationName,
        latitude: browserLat ?? poster.latitude,
        longitude: browserLng ?? poster.longitude,
        geoSource: browserLat !== undefined ? 'device_gps' : poster.latitude ? 'assigned_location' : undefined,
        referrer: 'Smartphone Camera QR Scan'
      });
      showToast('success', `Recorded live scan for "${poster.posterTitle}"! Heat map & counters updated.`);
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to record test scan.');
    } finally {
      setSimulatingId(null);
    }
  };

  const handleUpdatePosterGeo = async (
    poster: SavedQrPoster,
    nextGeoMode: QrGeoAttributionMode,
    nextLocationId?: string
  ) => {
    setUpdatingGeoId(poster.id);
    try {
      const targetLocId = nextLocationId !== undefined ? nextLocationId : (poster.locationId || 'unassigned');
      const foundLoc = locations.find((l) => l.id === targetLocId);

      const updated = await qrCodeService.updatePosterGeoConfig(poster, {
        geoMode: nextGeoMode,
        locationId: foundLoc ? foundLoc.id : 'unassigned',
        locationName: foundLoc
          ? foundLoc.name
          : nextGeoMode === 'active_shift'
          ? 'Auto Active Truck Shift'
          : nextGeoMode === 'device_gps'
          ? 'Customer Live GPS Scan'
          : 'Auto Hybrid (GPS / Shift / Venue)',
        latitude: foundLoc?.latitude,
        longitude: foundLoc?.longitude
      });

      if (drawerPoster?.id === poster.id) {
        setDrawerPoster(updated);
      }
      showToast('success', `Updated GPS attribution mode for "${poster.posterTitle}".`);
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to update poster GPS configuration.');
    } finally {
      setUpdatingGeoId(null);
    }
  };

  const handleDuplicate = async (poster: SavedQrPoster) => {
    setDuplicatingId(poster.id);
    try {
      const copy = await qrCodeService.duplicatePoster(poster);
      showToast('success', `Duplicated "${poster.posterTitle}" as "${copy.posterTitle}" with a new tracking ID.`);
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to duplicate poster.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDelete = async (posterId: string) => {
    setDeletingId(posterId);
    try {
      await qrCodeService.deletePoster(posterId);
      setConfirmDeleteId(null);
      if (drawerPoster?.id === posterId) {
        setDrawerPoster(null);
      }
      showToast('success', 'Marketing poster removed from gallery.');
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to delete poster.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadPng = (poster: SavedQrPoster) => {
    const dataUri = poster.previewDataUrl || poster.qrDataUrl;
    if (!dataUri) return;
    const safeName = `${poster.truckName}_${poster.posterTitle}`.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    qrExportService.downloadDataUri(dataUri, `${safeName}.png`);
    showToast('success', `Downloaded high-res PNG for "${poster.posterTitle}".`);
  };

  const handleDownloadPdf = (poster: SavedQrPoster) => {
    const safeName = `${poster.truckName}_${poster.posterTitle}`.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    qrExportService.exportPosterDataUrlToPdf({
      filename: safeName,
      truckName: poster.truckName,
      posterTitle: poster.posterTitle,
      titleText: poster.titleText,
      subtitleText: poster.subtitleText,
      previewDataUrl: poster.previewDataUrl,
      qrDataUrl: poster.qrDataUrl,
      signTemplate: poster.signTemplate
    });
    showToast('success', `Exported print-ready PDF for "${poster.posterTitle}".`);
  };

  const handlePrintPoster = (poster: SavedQrPoster) => {
    const dataUri = poster.previewDataUrl || poster.qrDataUrl;
    if (!dataUri) return;
    qrExportService.printPosterDataUrl(
      dataUri,
      `${poster.truckName} - ${poster.posterTitle}`,
      poster.signTemplate
    );
  };

  const filteredPosters = posters.filter((p) => {
    if (assetFilter === 'tracked' && !p.isTrackingAsset) return false;
    if (assetFilter === 'untracked' && p.isTrackingAsset) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.posterTitle.toLowerCase().includes(q) ||
      p.truckName.toLowerCase().includes(q) ||
      p.titleText.toLowerCase().includes(q) ||
      p.signTemplate.toLowerCase().includes(q) ||
      p.presetType.toLowerCase().includes(q)
    );
  });

  const trackedCount = posters.filter((p) => p.isTrackingAsset).length;

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl text-white space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-amber-500/15 text-amber-400 rounded-2xl border border-amber-500/30">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-black tracking-tight text-white">
                  QR Studio Marketing Poster Gallery
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {posters.length} Saved {posters.length === 1 ? 'Poster' : 'Posters'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                  <Activity className="w-3 h-3 text-emerald-400" />
                  <span>{trackedCount} Active Tracked Assets</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any poster&apos;s Scan Analytics button to open the full unified Scan Analytics slide-over drawer.
              </p>
            </div>
          </div>

          {onCreateNewInStudio && (
            <button
              type="button"
              onClick={onCreateNewInStudio}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl text-xs transition cursor-pointer flex items-center space-x-1.5 shrink-0 shadow-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Design New Poster in Studio</span>
            </button>
          )}
        </div>

        {/* Search & Tracking Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex items-center space-x-1.5 bg-slate-950 border border-slate-800 rounded-2xl p-1">
            {[
              { id: 'all', label: `All Saved (${posters.length})` },
              { id: 'tracked', label: `Tracked QR Assets (${trackedCount})` },
              { id: 'untracked', label: `Static Posters (${posters.length - trackedCount})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAssetFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  assetFilter === tab.id
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campaign title, format, truck..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Inline Feedback Toast */}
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

      {/* Gallery Grid */}
      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center text-slate-400 space-y-3">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto text-amber-500" />
          <p className="text-xs font-bold">Loading saved marketing posters...</p>
        </div>
      ) : filteredPosters.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <QrCode className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h4 className="text-base font-black text-white">No Saved Marketing Posters Yet</h4>
            <p className="text-xs text-slate-400">
              Design a window decal, foldable table tent, full-page poster, or counter mini-card in the Printable Signage Studio and click <strong className="text-amber-400">&ldquo;Save Poster to Gallery&rdquo;</strong> to store it here and track scans.
            </p>
          </div>
          {onCreateNewInStudio && (
            <button
              type="button"
              onClick={onCreateNewInStudio}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer inline-flex items-center space-x-1.5 shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              <span>Open Printable Signage Studio</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredPosters.map((poster) => {
            const presetMeta = PRESET_LABELS[poster.presetType] || PRESET_LABELS.menu;
            return (
              <div
                key={poster.id}
                className="bg-slate-900 border border-slate-800 hover:border-amber-500/40 rounded-3xl overflow-hidden shadow-xl flex flex-col justify-between transition group"
              >
                {/* Top Card Section: Visual Poster Preview + Format Badges */}
                <div>
                  <div
                    onClick={() => setDrawerPoster(poster)}
                    className="relative bg-slate-950 p-4 border-b border-slate-800 flex items-center justify-center h-64 overflow-hidden cursor-pointer"
                    title="Click to open Scan Analytics Drawer for this poster"
                  >
                    {poster.previewDataUrl ? (
                      <img
                        src={poster.previewDataUrl}
                        alt={poster.posterTitle}
                        className="max-h-full max-w-full object-contain rounded-xl shadow-lg bg-white group-hover:scale-102 transition"
                      />
                    ) : poster.qrDataUrl ? (
                      <div className="bg-white p-4 rounded-2xl text-center space-y-2 max-w-[200px] shadow-lg">
                        <div className="text-[10px] font-black uppercase text-slate-900 truncate">
                          {poster.titleText}
                        </div>
                        <img
                          src={poster.qrDataUrl}
                          alt={poster.posterTitle}
                          className="w-32 h-32 mx-auto object-contain"
                        />
                      </div>
                    ) : null}

                    {/* Top-Left Format Pill */}
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/90 backdrop-blur-xs border border-slate-700 text-[10px] font-black uppercase text-slate-200">
                      {TEMPLATE_LABELS[poster.signTemplate] || poster.signTemplate}
                    </span>

                    {/* Top-Right Preset Pill */}
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase backdrop-blur-xs ${presetMeta.badgeClass}`}
                    >
                      {presetMeta.label}
                    </span>

                    {/* Bottom-Right Live Scan Counter Badge */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerPoster(poster);
                      }}
                      className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-amber-500/40 text-amber-400 text-xs font-black flex items-center space-x-1.5 shadow-lg cursor-pointer transition"
                      title="Open Unified Scan Analytics Slide-Over Drawer"
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                      <span>{poster.totalScans || 0} Scans</span>
                    </button>
                  </div>

                  {/* Poster Campaign Title & Metadata */}
                  <div className="p-5 space-y-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-black text-base text-white leading-snug truncate">
                          {poster.posterTitle}
                        </h4>
                      </div>
                      <p className="text-xs text-amber-400 font-bold truncate mt-0.5">
                        {poster.truckName} • <span className="text-slate-400 font-normal">{poster.titleText}</span>
                      </p>
                    </div>

                    {/* Tracked QR Asset Toggle Box */}
                    <div
                      className={`p-3 rounded-2xl border transition ${
                        poster.isTrackingAsset
                          ? 'bg-emerald-950/25 border-emerald-500/30'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              poster.isTrackingAsset ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                            }`}
                          />
                          <div>
                            <span className="text-xs font-black text-white block">
                              {poster.isTrackingAsset ? 'Tracked QR Asset Active' : 'Static Poster (Untracked)'}
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              {poster.isTrackingAsset
                                ? 'Unique scan URL logs per-poster analytics'
                                : 'Toggle ON to assign a tracked scan URL'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleTracking(poster)}
                          disabled={togglingId === poster.id}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer flex items-center space-x-1 shrink-0 ${
                            poster.isTrackingAsset
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {togglingId === poster.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : poster.isTrackingAsset ? (
                            <ToggleRight className="w-4 h-4" />
                          ) : (
                            <ToggleLeft className="w-4 h-4" />
                          )}
                          <span>{poster.isTrackingAsset ? 'Tracked' : 'Track QR'}</span>
                        </button>
                      </div>

                      {/* GPS Attribution Mode & Assigned Location Selector */}
                      <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center space-x-1">
                            <Compass className="w-3 h-3" />
                            <span>GPS Source:</span>
                          </span>
                          <select
                            value={poster.geoMode || 'auto_all'}
                            disabled={updatingGeoId === poster.id}
                            onChange={(e) =>
                              handleUpdatePosterGeo(poster, e.target.value as QrGeoAttributionMode, poster.locationId)
                            }
                            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-bold text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                          >
                            <option value="auto_all">🌐 Smart Hybrid (All Modes)</option>
                            <option value="device_gps">📡 Ask Device for GPS</option>
                            <option value="saved_foodie_gps">🧑‍🍳 Saved Foodie / Search GPS</option>
                            <option value="active_shift">🚚 Active Truck Shift</option>
                            <option value="assigned_location">📌 Assigned Venue</option>
                          </select>
                        </div>

                        {((poster.geoMode || 'auto_all') === 'assigned_location' ||
                          (poster.geoMode || 'auto_all') === 'auto_all') && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-400 flex items-center space-x-1 shrink-0">
                              <MapPin className="w-3 h-3 text-emerald-400" />
                              <span>Venue:</span>
                            </span>
                            <select
                              value={poster.locationId || 'unassigned'}
                              disabled={updatingGeoId === poster.id}
                              onChange={(e) =>
                                handleUpdatePosterGeo(poster, poster.geoMode || 'auto_all', e.target.value)
                              }
                              className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer truncate"
                            >
                              <option value="unassigned">🚚 Auto Active Shift Spot</option>
                              {locations.map((loc) => (
                                <option key={loc.id} value={loc.id}>
                                  📍 {loc.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Unique Scan URL Row */}
                      <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="truncate text-slate-300 flex-1" title={poster.scanUrl}>
                          {poster.scanUrl}
                        </span>
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSimulatePosterScan(poster)}
                            disabled={simulatingId === poster.id}
                            className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-black transition cursor-pointer flex items-center space-x-1"
                            title="Log an instant test scan via /api/qr/scan"
                          >
                            {simulatingId === poster.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Zap className="w-3 h-3" />
                            )}
                            <span>+1 Scan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(poster.scanUrl, poster.id)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition cursor-pointer"
                            title="Copy QR scan URL"
                          >
                            {copiedId === poster.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={poster.scanUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-lg transition"
                            title="Open & test QR scan redirect in new tab"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Management Actions Bar */}
                <div className="px-5 pb-5 pt-2 space-y-2">
                  {/* Primary Action Row: Reload into Studio & Open Unified Scan Analytics Drawer */}
                  <div className="grid grid-cols-2 gap-2">
                    {onLoadPosterIntoStudio && (
                      <button
                        type="button"
                        onClick={() => onLoadPosterIntoStudio(poster)}
                        className="py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer flex items-center justify-center space-x-1.5 shadow-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit in Studio</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDrawerPoster(poster)}
                      className={`py-2 px-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center space-x-1.5 ${
                        !onLoadPosterIntoStudio ? 'col-span-2' : ''
                      }`}
                    >
                      <BarChart2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Scan Analytics ({poster.totalScans || 0})</span>
                    </button>
                  </div>

                  {/* Secondary Action Row: Download PNG, PDF, Print, Duplicate, Delete */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadPng(poster)}
                        className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-200 transition cursor-pointer flex items-center space-x-1"
                        title="Download High-Res PNG"
                      >
                        <Download className="w-3 h-3 text-emerald-400" />
                        <span>PNG</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(poster)}
                        className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-200 transition cursor-pointer flex items-center space-x-1"
                        title="Download Print-Ready PDF"
                      >
                        <FileText className="w-3 h-3 text-rose-400" />
                        <span>PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePrintPoster(poster)}
                        className="p-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 hover:text-white transition cursor-pointer"
                        title="Print Poster"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-400" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(poster)}
                        disabled={duplicatingId === poster.id}
                        className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white transition cursor-pointer flex items-center space-x-1"
                        title="Duplicate poster to create a new campaign variant"
                      >
                        {duplicatingId === poster.id ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Copy className="w-3 h-3 text-sky-400" />
                        )}
                        <span>Duplicate</span>
                      </button>

                      {confirmDeleteId === poster.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(poster.id)}
                          disabled={deletingId === poster.id}
                          className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-[10px] transition cursor-pointer"
                        >
                          {deletingId === poster.id ? '...' : 'Confirm?'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(poster.id)}
                          className="p-1.5 bg-slate-950 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-400 rounded-xl transition cursor-pointer"
                          title="Delete Poster"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SLIDE-OVER FULL SCAN ANALYTICS DRAWER */}
      {drawerPoster && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="fixed inset-0"
            onClick={() => setDrawerPoster(null)}
          />
          <div className="relative z-10 w-full max-w-5xl bg-slate-950 border-l border-slate-800 h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <QrAnalyticsDashboard
              truckId={drawerPoster.truckId}
              truckName={drawerPoster.truckName}
              initialPoster={drawerPoster}
              isDrawer={true}
              onCloseDrawer={() => setDrawerPoster(null)}
              onEditPosterInStudio={
                onLoadPosterIntoStudio
                  ? (poster) => {
                      setDrawerPoster(null);
                      onLoadPosterIntoStudio(poster);
                    }
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
