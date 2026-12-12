import React, { useState, useEffect } from 'react';
import { 
  QrCode, RefreshCw, Sparkles, CheckCircle2, AlertCircle,
  Layers, Tag, Activity, Smartphone, ChevronRight
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck } from '../../types';
import { qrCodeService, SavedQrPoster } from '../../services/qrCodeService';
import { EmbeddedQrCodeStudio } from '../trucks/EmbeddedQrCodeStudio';
import { QrPosterGalleryView } from '../trucks/QrPosterGalleryView';
import { QrAnalyticsDashboard } from '../admin/QrAnalyticsDashboard';
import { qrAnalyticsService } from '../../services/qrAnalyticsService';

export interface OwnerQrStudioHubProps {
  truck: Truck;
  trucks?: Truck[];
  onNavigateToKitchenLabels?: () => void;
}

export const OwnerQrStudioHub: React.FC<OwnerQrStudioHubProps> = ({
  truck,
  trucks = [],
  onNavigateToKitchenLabels
}) => {
  const { currentUser } = useAuth();

  // Active truck selection
  const [selectedTruckId, setSelectedTruckId] = useState<string>(truck.id);
  const activeTruck = (trucks.length > 0 ? trucks.find(t => t.id === selectedTruckId) : null) || truck;

  // Hub Tabs: 'studio' | 'gallery' | 'analytics'
  const [hubTab, setHubTab] = useState<'studio' | 'gallery' | 'analytics'>('studio');
  const [posterToEdit, setPosterToEdit] = useState<SavedQrPoster | null>(null);
  const [savedPosterCount, setSavedPosterCount] = useState<number>(0);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [simulatingScan, setSimulatingScan] = useState(false);

  const ownerTruckIds = React.useMemo(
    () => (trucks.length > 0 ? trucks : [truck]).map(t => t.id),
    [truck, trucks]
  );

  // Subscribe to saved poster count across the owner's fleet
  useEffect(() => {
    const unsub = qrCodeService.subscribeToPosters(ownerTruckIds, (posters) => {
      setSavedPosterCount(posters.length);
    });
    return () => unsub();
  }, [ownerTruckIds]);

  // Simulate a live customer scan event to test real analytics tracking
  const handleSimulateScan = async () => {
    setSimulatingScan(true);
    try {
      await qrAnalyticsService.recordScan({
        truckId: activeTruck.id,
        truckName: activeTruck.name,
        presetType: 'menu',
        locationName: 'Service Window / Countertop',
        referrer: 'Camera QR Code Scanner'
      });
      setFeedback({ type: 'success', message: 'Test scan simulated! Live analytics updated in real time.' });
      setTimeout(() => setFeedback(null), 4000);
    } catch {
      setFeedback({ type: 'error', message: 'Failed to record test scan.' });
    } finally {
      setSimulatingScan(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Owner Hub Navigation Banner */}
      <div className="bg-gradient-to-r from-amber-50/90 via-white to-slate-50 dark:from-slate-900 dark:via-amber-950/40 dark:to-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl text-slate-900 dark:text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="p-3.5 bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 rounded-2xl shrink-0">
            <QrCode className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-2xl font-black tracking-tight">QR Codes & Printable Signage Studio</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                LOCKED TO {currentUser?.email || 'OWNER'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Create commercial window signs, table tents, counter cards, and save posters to your Poster Gallery as trackable QR assets.
            </p>
          </div>
        </div>

        {/* Multi-Truck Switcher if owner has multiple trucks */}
        {trucks.length > 1 && (
          <div className="flex items-center space-x-2 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shrink-0 shadow-xs">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 pl-2">Active Truck:</span>
            <select
              value={selectedTruckId}
              onChange={(e) => setSelectedTruckId(e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-bold text-xs rounded-xl px-3 py-1.5 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              {trucks.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Cross-Module Navigation Callout Banner */}
      <div className="bg-emerald-50/70 dark:bg-slate-950 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-lg">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <span className="font-extrabold text-slate-900 dark:text-white">Looking for Back-of-House Kitchen Labels?</span>
            <p className="text-slate-600 dark:text-slate-400 text-[11px]">
              Access food prep safety dates, automated shelf-life, and multi-sheet Avery templates in the dedicated Label Studio.
            </p>
          </div>
        </div>

        {onNavigateToKitchenLabels ? (
          <button
            type="button"
            onClick={onNavigateToKitchenLabels}
            className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition flex items-center space-x-1 cursor-pointer shrink-0 text-xs shadow-sm"
          >
            <span>Open Kitchen Label Studio</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <a
            href="/portal?tab=label_studio"
            className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition flex items-center space-x-1 cursor-pointer shrink-0 text-xs shadow-sm"
          >
            <span>Open Kitchen Label Studio</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Global Feedback Banner */}
      {feedback && (
        <div className={`p-4 rounded-2xl border flex items-center space-x-3 text-xs font-bold animate-in fade-in duration-150 ${
          feedback.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <AlertCircle className="w-5 h-5 text-rose-400" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* 3 Main Hub Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setHubTab('studio')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
              hubTab === 'studio' 
                ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400/40' 
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Interactive QR & Signage Studio</span>
          </button>
          
          <button
            type="button"
            onClick={() => setHubTab('gallery')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
              hubTab === 'gallery' 
                ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400/40' 
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Poster Gallery & Tracked QR Assets ({savedPosterCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setHubTab('analytics')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
              hubTab === 'analytics' 
                ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400/40' 
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Live Scan Analytics</span>
          </button>
        </div>

        {/* Live Test Scan Action */}
        <button
          type="button"
          onClick={handleSimulateScan}
          disabled={simulatingScan}
          className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-amber-800 dark:text-amber-400 border border-amber-300 dark:border-amber-500/30 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          title="Simulate a real-world smartphone camera scan to verify analytics increment"
        >
          {simulatingScan ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
          <span>⚡ Test Live Scan Event</span>
        </button>
      </div>

      {/* TAB 1: INTERACTIVE STUDIO */}
      {hubTab === 'studio' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
          <EmbeddedQrCodeStudio 
            truck={activeTruck}
            initialPosterToEdit={posterToEdit}
            embeddedInHub={true}
            onConfigSaved={() => {
              setFeedback({ type: 'success', message: `Marketing poster for ${activeTruck.name} saved to your gallery!` });
              setTimeout(() => setFeedback(null), 4000);
            }}
            onNavigateToKitchenLabels={onNavigateToKitchenLabels}
          />
        </div>
      )}

      {/* TAB 2: DEDICATED QR POSTER GALLERY & TRACKED ASSETS */}
      {hubTab === 'gallery' && (
        <QrPosterGalleryView
          truckIds={ownerTruckIds}
          activeTruckId={activeTruck.id}
          activeTruckName={activeTruck.name}
          onLoadPosterIntoStudio={(poster) => {
            if (poster.truckId !== selectedTruckId) {
              setSelectedTruckId(poster.truckId);
            }
            setPosterToEdit(poster);
            setHubTab('studio');
          }}
          onCreateNewInStudio={() => {
            setPosterToEdit(null);
            setHubTab('studio');
          }}
        />
      )}

      {/* TAB 3: SCAN ANALYTICS */}
      {hubTab === 'analytics' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
          <QrAnalyticsDashboard truckId={activeTruck.id} trucks={trucks} />
        </div>
      )}

    </div>
  );
};
