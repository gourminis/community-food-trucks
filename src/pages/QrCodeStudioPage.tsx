import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { 
  QrCode, CheckCircle2, AlertCircle,
  ArrowLeft, Tag, ChevronRight
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase';
import { Truck } from '../types';
import { truckService } from '../services/truckService';
import { SavedQrPoster } from '../services/qrCodeService';
import { EmbeddedQrCodeStudio } from '../components/trucks/EmbeddedQrCodeStudio';
import { QrPosterGalleryView } from '../components/trucks/QrPosterGalleryView';

export function QrCodeStudioPage() {
  const { currentUser, isSuperAdmin } = useAuth();
  const navigate = useNavigate();

  // Data states
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [posterToEdit, setPosterToEdit] = useState<SavedQrPoster | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load trucks owned strictly by the logged-in user (or all trucks if super admin)
  useEffect(() => {
    async function loadOwnerTrucks() {
      if (!currentUser) return;
      try {
        let loadedTrucks: Truck[] = [];
        if (isSuperAdmin) {
          loadedTrucks = await truckService.getAllTrucks();
        } else {
          loadedTrucks = await truckService.getTrucksByOwner(currentUser.uid);
        }
        setTrucks(loadedTrucks);
        if (loadedTrucks.length > 0) {
          setSelectedTruckId(loadedTrucks[0].id);
        }
      } catch (err) {
        console.error('Failed to load owner trucks:', err);
      } finally {
        setLoading(false);
      }
    }

    loadOwnerTrucks();
  }, [currentUser, isSuperAdmin]);

  // Active food truck object
  const activeTruck = trucks.find(t => t.id === selectedTruckId) || trucks[0];
  const ownerTruckIds = React.useMemo(() => trucks.map(t => t.id), [trucks]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 px-4 sm:px-6 lg:px-8 pt-4">
      <Helmet>
        <title>QR Codes & Printable Signage Studio | Bellevue Food Trucks</title>
        <meta name="description" content="Generate high-resolution printable signage, window decals, table tents, save marketing posters to your gallery, and track camera scans in real time." />
      </Helmet>

      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl text-white">
        <div className="flex items-center space-x-4">
          <Link to="/portal" className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-2xl transition cursor-pointer">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="p-3.5 bg-amber-500/20 border border-amber-500/30 text-amber-400 rounded-2xl shrink-0">
            <QrCode className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl font-black tracking-tight">QR Codes & Printable Signage Studio</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                PRO SUITE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Professional window signs, foldable table tents, full-page posters, and a dedicated Poster Gallery with per-poster QR scan tracking.
            </p>
          </div>
        </div>

        {/* Global Action Selector: Truck Switcher & Jump to Kitchen Labels */}
        <div className="flex flex-wrap items-center gap-2">
          {trucks.length > 1 && (
            <div className="flex items-center space-x-2 bg-slate-950/80 border border-slate-800 rounded-2xl p-2">
              <span className="text-xs font-bold text-slate-400 pl-2">Active Truck:</span>
              <select
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="bg-slate-900 text-white font-bold text-xs rounded-xl px-3 py-1.5 border border-slate-700 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {trucks.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}

          <Link
            to="/owner/label-studio"
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 rounded-2xl text-xs font-bold transition flex items-center space-x-1.5"
          >
            <Tag className="w-4 h-4" />
            <span>Kitchen Label Studio →</span>
          </Link>
        </div>
      </div>

      {/* Cross-Module Banner */}
      <div className="bg-slate-950 border border-emerald-500/30 rounded-2xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <span className="font-extrabold text-white">Looking for Back-of-House Kitchen Labels?</span>
            <p className="text-slate-400 text-[11px]">
              Access food prep safety dates, automated shelf-life, and multi-sheet Avery templates in the dedicated Label Studio.
            </p>
          </div>
        </div>

        <Link
          to="/owner/label-studio"
          className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition flex items-center space-x-1 cursor-pointer shrink-0 text-xs shadow-sm"
        >
          <span>Open Kitchen Label Studio</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Global Feedback Banner */}
      {actionFeedback && (
        <div className={`p-4 rounded-2xl border flex items-center space-x-3 text-xs font-bold animate-in fade-in duration-150 ${
          actionFeedback.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {actionFeedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <AlertCircle className="w-5 h-5 text-rose-400" />}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* Signage Medium Format Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { title: 'Window Decals', dim: '6" x 6" Glass Decal', desc: 'High-contrast QR signs for truck service windows', badge: 'DECAL' },
          { title: 'Foldable Table Tents', dim: '4" x 6" Dual Stand', desc: 'Picnic table & counter stand ordering signs', badge: 'TABLE TENT' },
          { title: 'Full-Page Posters', dim: '8.5" x 11" US Letter', desc: 'Event lineup & line-busting ordering posters', badge: 'POSTER' },
          { title: 'Counter Mini Cards', dim: '3.5" x 2" Inserts', desc: 'Takeout box inserts and register handouts', badge: 'MINI CARD' },
        ].map((tmpl, idx) => (
          <div key={idx} className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl text-white space-y-1 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                {tmpl.badge}
              </span>
              <span className="text-[9px] font-mono text-slate-400">{tmpl.dim}</span>
            </div>
            <div className="font-extrabold text-xs text-white pt-1">{tmpl.title}</div>
            <p className="text-[10px] text-slate-400 leading-tight">{tmpl.desc}</p>
          </div>
        ))}
      </div>

      {/* Render the Dedicated EmbeddedQrCodeStudio */}
      {loading ? (
        <div className="p-16 text-center bg-slate-900 border border-slate-800 rounded-3xl text-white">
          <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-400">Loading QR Code Studio...</p>
        </div>
      ) : activeTruck ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
          <EmbeddedQrCodeStudio 
            truck={activeTruck}
            initialPosterToEdit={posterToEdit}
            onConfigSaved={() => {
              setActionFeedback({ type: 'success', message: `Marketing poster for ${activeTruck.name} saved to your Poster Gallery!` });
              setTimeout(() => setActionFeedback(null), 4000);
            }}
            onNavigateToKitchenLabels={() => navigate('/owner/label-studio')}
          />
        </div>
      ) : null}

      {/* Saved Marketing Poster Gallery & Tracked QR Assets Directory */}
      {!loading && ownerTruckIds.length > 0 && (
        <QrPosterGalleryView
          truckIds={ownerTruckIds}
          activeTruckId={activeTruck?.id}
          activeTruckName={activeTruck?.name}
          onLoadPosterIntoStudio={(poster) => {
            if (poster.truckId !== selectedTruckId) {
              setSelectedTruckId(poster.truckId);
            }
            setPosterToEdit(poster);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

    </div>
  );
}
