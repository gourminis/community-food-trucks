import React, { useState, useEffect } from 'react';
import { 
  QrCode, Search, Download, Edit3, Trash2, Copy, Check, ExternalLink, 
  Plus, RefreshCw, Sparkles, Filter, LayoutGrid, List, UtensilsCrossed, 
  Star, Calendar, Link2, CheckCircle2, AlertCircle, BarChart2, Activity, MapPin, Archive, Layers
} from 'lucide-react';
import { Truck } from '../../types';
import { qrCodeService, TruckQrConfig } from '../../services/qrCodeService';
import { getPublicQrOrigin, rewriteEphemeralQrUrl } from '../../utils/qrUrlGuard';
import { QrAnalyticsDashboard } from './QrAnalyticsDashboard';
import { BulkQrGeneratorModal } from './BulkQrGeneratorModal';
import { QrPosterGalleryView } from '../trucks/QrPosterGalleryView';

export interface QrCodeManagementConsoleProps {
  trucks: Truck[];
  truckIdFilter?: string; // If provided, filters for a single vendor truck
  onEditQrConfig: (truck: Truck) => void;
  onCreateNewQr?: () => void;
}

interface QrItemWithData extends TruckQrConfig {
  qrDataUrl?: string;
  truck?: Truck;
}

export const QrCodeManagementConsole: React.FC<QrCodeManagementConsoleProps> = ({
  trucks,
  truckIdFilter,
  onEditQrConfig,
  onCreateNewQr
}) => {
  const [qrItems, setQrItems] = useState<QrItemWithData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [presetFilter, setPresetFilter] = useState<'all' | 'menu' | 'review' | 'catering' | 'custom'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Load all QR configs from Firestore
  const fetchQrConfigs = async () => {
    setLoading(true);
    const configs = await qrCodeService.getAllQrConfigs();
    const truckMap = new Map(trucks.map((t) => [t.id, t]));

    // Filter by truckId if provided (vendor portal view)
    let filteredConfigs = configs;
    if (truckIdFilter) {
      filteredConfigs = configs.filter((c) => c.truckId === truckIdFilter);
    }

    // If a vendor truck has no saved QR config yet, synthesize default entries
    if (truckIdFilter && filteredConfigs.length === 0) {
      const vendorTruck = truckMap.get(truckIdFilter);
      if (vendorTruck) {
        filteredConfigs = [{
          truckId: vendorTruck.id,
          truckName: vendorTruck.name,
          presetType: 'menu',
          targetUrl: `${window.location.origin}/trucks/${vendorTruck.id}`,
          customTitle: 'SCAN FOR LIVE MENU & DEALS!',
          customSubtitle: `Scan with your phone camera to order or review ${vendorTruck.name}`,
          fgColor: '#0f172a',
          bgColor: '#ffffff',
          updatedAt: new Date().toISOString()
        }];
      }
    }

    // Generate QR Data URLs for all items
    const itemsWithQr = await Promise.all(
      filteredConfigs.map(async (config) => {
        const truck = truckMap.get(config.truckId);
        try {
          const qrDataUrl = await qrCodeService.generateDataUrl(config.targetUrl || `${window.location.origin}/trucks/${config.truckId}`, {
            fgColor: config.fgColor || '#0f172a',
            bgColor: config.bgColor || '#ffffff',
            width: 400,
            centerLogoUrl: config.centerLogoUrl || truck?.logo || truck?.image || '',
            showCenterLogo: config.showCenterLogo !== false,
            logoShape: config.logoShape || 'circle'
          });
          return { ...config, qrDataUrl, truck };
        } catch {
          return { ...config, truck };
        }
      })
    );

    setQrItems(itemsWithQr);
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    const truckMap = new Map(trucks.map((t) => [t.id, t]));

    const unsubscribe = qrCodeService.subscribeToQrConfigs(async (configs) => {
      const savedConfigMap = new Map(configs.map((c) => [c.truckId, c]));

      // Determine list of trucks to display
      const targetTrucks = truckIdFilter 
        ? trucks.filter((t) => t.id === truckIdFilter)
        : trucks;

      // Merge saved configs with synthesized defaults for trucks without saved config
      const mergedConfigs: TruckQrConfig[] = targetTrucks.map((truck) => {
        const saved = savedConfigMap.get(truck.id);
        if (saved) return saved;

        return {
          truckId: truck.id,
          truckName: truck.name,
          presetType: 'menu',
          targetUrl: `${getPublicQrOrigin()}/qr/scan?truckId=${truck.id}&preset=menu`,
          customTitle: 'SCAN FOR LIVE MENU & DEALS!',
          customSubtitle: `Scan with your phone camera to order or review ${truck.name}`,
          fgColor: '#0f172a',
          bgColor: '#ffffff',
          centerLogoUrl: truck.logo || truck.image || '',
          showCenterLogo: true,
          logoShape: 'circle',
          updatedAt: new Date().toISOString()
        };
      });

      // Generate QR Data URLs for all items
      const itemsWithQr = await Promise.all(
        mergedConfigs.map(async (config) => {
          const truck = truckMap.get(config.truckId);
          try {
            const qrDataUrl = await qrCodeService.generateDataUrl(
              rewriteEphemeralQrUrl(
                config.targetUrl || `${getPublicQrOrigin()}/qr/scan?truckId=${config.truckId}`
              ),
              {
                fgColor: config.fgColor || '#0f172a',
                bgColor: config.bgColor || '#ffffff',
                width: 400,
                centerLogoUrl: config.centerLogoUrl || truck?.logo || truck?.image || '',
                showCenterLogo: config.showCenterLogo !== false,
                logoShape: config.logoShape || 'circle'
              }
            );
            return { ...config, qrDataUrl, truck };
          } catch {
            return { ...config, truck };
          }
        })
      );

      setQrItems(itemsWithQr);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [trucks, truckIdFilter]);

  // Copy target URL
  const handleCopyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  // Download high-res PNG for a specific QR item
  const handleDownloadPng = (item: QrItemWithData) => {
    if (!item.qrDataUrl) return;
    const link = document.createElement('a');
    link.download = `${item.truckName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_qr_code.png`;
    link.href = item.qrDataUrl;
    link.click();
  };

  // Delete QR Config
  const handleDeleteConfig = async (truckId: string) => {
    setDeletingId(truckId);
    await qrCodeService.deleteQrConfig(truckId);
    setQrItems((prev) => prev.filter((i) => i.truckId !== truckId));
    setDeletingId(null);
    setConfirmDeleteId(null);
  };

  // Filter items based on search & preset
  const filteredItems = qrItems.filter((item) => {
    if (presetFilter !== 'all' && item.presetType !== presetFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.truckName.toLowerCase().includes(q) ||
      item.targetUrl.toLowerCase().includes(q) ||
      (item.customTitle && item.customTitle.toLowerCase().includes(q))
    );
  });

  const getPresetBadge = (type: string) => {
    switch (type) {
      case 'menu':
        return (
          <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-full text-[10px] font-extrabold uppercase flex items-center space-x-1 shrink-0">
            <UtensilsCrossed className="w-3 h-3" />
            <span>Live Menu</span>
          </span>
        );
      case 'review':
        return (
          <span className="px-2.5 py-1 bg-yellow-500/10 text-yellow-400 border border-yellow-500/30 rounded-full text-[10px] font-extrabold uppercase flex items-center space-x-1 shrink-0">
            <Star className="w-3 h-3" />
            <span>Leave Review</span>
          </span>
        );
      case 'catering':
        return (
          <span className="px-2.5 py-1 bg-purple-500/10 text-purple-400 border border-purple-500/30 rounded-full text-[10px] font-extrabold uppercase flex items-center space-x-1 shrink-0">
            <Calendar className="w-3 h-3" />
            <span>Catering RFP</span>
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 bg-sky-500/10 text-sky-400 border border-sky-500/30 rounded-full text-[10px] font-extrabold uppercase flex items-center space-x-1 shrink-0">
            <Link2 className="w-3 h-3" />
            <span>Custom URL</span>
          </span>
        );
    }
  };

  const [activeConsoleTab, setActiveConsoleTab] = useState<'directory' | 'gallery' | 'analytics'>('directory');

  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Console Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
            <QrCode className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-black tracking-tight text-white">QR Code Studio & Scan Analytics</h2>
              <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-bold">
                {filteredItems.length} Active
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Manage QR codes, saved marketing posters, and view physical location scan engagement
            </p>
          </div>
        </div>

        {/* Console Mode Selector */}
        <div className="flex items-center bg-slate-950 border border-slate-800 rounded-2xl p-1">
          <button
            type="button"
            onClick={() => setActiveConsoleTab('directory')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
              activeConsoleTab === 'directory'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Directory</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveConsoleTab('gallery')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
              activeConsoleTab === 'gallery'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Poster Gallery</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveConsoleTab('analytics')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
              activeConsoleTab === 'analytics'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Location Analytics</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Refresh Button */}
          <button
            type="button"
            onClick={fetchQrConfigs}
            className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-2xl transition cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>

          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-2xl p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                viewMode === 'grid' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1 ${
                viewMode === 'table' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bulk Generator Button */}
          <button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-extrabold rounded-2xl text-xs transition cursor-pointer flex items-center space-x-1.5 border border-slate-700"
          >
            <Archive className="w-4 h-4 text-amber-400" />
            <span>Bulk Tool</span>
          </button>

          {/* Create New Button */}
          {onCreateNewQr && (
            <button
              type="button"
              onClick={onCreateNewQr}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-2xl text-xs transition cursor-pointer shadow-lg flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Generate New QR</span>
            </button>
          )}
        </div>
      </div>

      {activeConsoleTab === 'analytics' ? (
        <QrAnalyticsDashboard truckId={truckIdFilter} trucks={trucks} />
      ) : activeConsoleTab === 'gallery' ? (
        <QrPosterGalleryView
          truckIds={truckIdFilter ? [truckIdFilter] : trucks.map((t) => t.id)}
          activeTruckId={truckIdFilter}
          onLoadPosterIntoStudio={(poster) => {
            const target = trucks.find((t) => t.id === poster.truckId);
            if (target) onEditQrConfig(target);
          }}
        />
      ) : (
        <>
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by truck name, headline, or target URL..."
            className="w-full bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-2 text-xs text-white focus:outline-none font-medium"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400 font-bold hidden sm:inline">Target Preset:</span>
          <select
            value={presetFilter}
            onChange={(e) => setPresetFilter(e.target.value as any)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-amber-500 text-xs"
          >
            <option value="all">All Presets</option>
            <option value="menu">Live Menu</option>
            <option value="review">Leave Review</option>
            <option value="catering">Catering RFP</option>
            <option value="custom">Custom URL</option>
          </select>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center text-slate-400 space-y-3">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-amber-500" />
          <p className="text-sm font-semibold">Loading generated QR codes...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center text-slate-400 space-y-3">
          <QrCode className="w-12 h-12 mx-auto text-slate-600" />
          <p className="text-base font-extrabold text-white">No Generated QR Codes Found</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            No saved QR code configurations match your search or filter.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => {
            const targetTruck = item.truck || trucks.find((t) => t.id === item.truckId);

            return (
              <div
                key={item.truckId}
                className="bg-slate-900 border border-slate-800 hover:border-amber-500/40 rounded-3xl p-6 shadow-xl space-y-5 transition group flex flex-col justify-between"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-3 min-w-0">
                    {targetTruck?.logo && targetTruck.logo.trim() !== '' ? (
                      <img src={targetTruck.logo} alt={item.truckName} className="w-11 h-11 rounded-2xl object-cover border border-slate-800 shrink-0" />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-black text-base shrink-0">
                        {item.truckName.charAt(0)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-white text-base truncate group-hover:text-amber-400 transition">
                        {item.truckName}
                      </h3>
                      <span className="text-[11px] text-slate-400 block truncate font-mono">
                        ID: {item.truckId}
                      </span>
                    </div>
                  </div>

                  {getPresetBadge(item.presetType)}
                </div>

                {/* QR Image Preview */}
                <div className="bg-white p-4 rounded-2xl border border-slate-800 max-w-[180px] mx-auto shadow-inner">
                  {item.qrDataUrl && item.qrDataUrl.trim() !== '' ? (
                    <img src={item.qrDataUrl} alt="QR Code" className="w-full h-auto rounded-lg mx-auto" />
                  ) : (
                    <div className="w-32 h-32 flex items-center justify-center text-slate-400 text-xs">Generating...</div>
                  )}
                </div>

                {/* Headline & Subtitle */}
                <div className="space-y-1 text-center">
                  <div className="text-xs font-black uppercase text-amber-400 tracking-wide line-clamp-1">
                    {item.customTitle || 'SCAN FOR LIVE MENU & DEALS!'}
                  </div>
                  <div className="text-[11px] text-slate-400 line-clamp-2">
                    {item.customSubtitle || 'Scan with your phone camera'}
                  </div>
                </div>

                {/* Target URL Bar */}
                <div className="p-2.5 bg-slate-950 border border-slate-800/80 rounded-2xl flex items-center justify-between text-[11px] font-mono text-slate-300 gap-2">
                  <span className="truncate min-w-0 flex-1 text-slate-400">
                    URL: <strong className="text-slate-200">{item.targetUrl}</strong>
                  </span>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(item.targetUrl)}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition"
                      title="Copy URL"
                    >
                      {copiedUrl === item.targetUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <a
                      href={item.targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition"
                      title="Test link in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPng(item)}
                    className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center justify-center space-x-1.5 shadow-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => targetTruck && onEditQrConfig(targetTruck)}
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl transition cursor-pointer flex items-center space-x-1 text-xs font-semibold"
                    title="Customize QR sign"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Edit</span>
                  </button>

                  {/* Delete Two-step Button */}
                  {confirmDeleteId === item.truckId ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteConfig(item.truckId)}
                      disabled={deletingId === item.truckId}
                      className="px-2 py-2 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl text-[10px] transition cursor-pointer"
                    >
                      {deletingId === item.truckId ? '...' : 'Confirm Delete?'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.truckId)}
                      className="p-2 bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-400 rounded-xl transition cursor-pointer"
                      title="Delete QR configuration"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-mono font-bold tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-6 py-4">Food Truck</th>
                  <th className="px-6 py-4">QR Preview</th>
                  <th className="px-6 py-4">Target Preset & URL</th>
                  <th className="px-6 py-4">Headline Text</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredItems.map((item) => {
                  const targetTruck = item.truck || trucks.find((t) => t.id === item.truckId);

                  return (
                    <tr key={item.truckId} className="hover:bg-slate-800/40 transition">
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-3">
                          {targetTruck?.logo && targetTruck.logo.trim() !== '' ? (
                            <img src={targetTruck.logo} alt={item.truckName} className="w-10 h-10 rounded-xl object-cover border border-slate-800 shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-extrabold text-sm shrink-0">
                              {item.truckName.charAt(0)}
                            </div>
                          )}
                          <div>
                            <span className="font-extrabold text-white text-sm block">{item.truckName}</span>
                            <span className="text-[10px] text-slate-400 font-mono">ID: {item.truckId}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="bg-white p-2 rounded-xl border border-slate-700 w-12 h-12 flex items-center justify-center shadow-md">
                          {item.qrDataUrl && item.qrDataUrl.trim() !== '' ? (
                            <img src={item.qrDataUrl} alt="QR Code" className="w-full h-auto rounded" />
                          ) : null}
                        </div>
                      </td>

                      <td className="px-6 py-4 space-y-1">
                        <div>{getPresetBadge(item.presetType)}</div>
                        <div className="font-mono text-[11px] text-slate-400 truncate max-w-xs flex items-center space-x-1 pt-1">
                          <span className="truncate">{item.targetUrl}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(item.targetUrl)}
                            className="p-1 hover:text-white text-slate-400 transition"
                          >
                            {copiedUrl === item.targetUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span className="font-bold text-amber-400 uppercase text-xs block truncate max-w-xs">
                          {item.customTitle || 'SCAN FOR LIVE MENU & DEALS!'}
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate max-w-xs">
                          {item.customSubtitle}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadPng(item)}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => targetTruck && onEditQrConfig(targetTruck)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                            <span>Edit</span>
                          </button>

                          {confirmDeleteId === item.truckId ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteConfig(item.truckId)}
                              disabled={deletingId === item.truckId}
                              className="px-2.5 py-1.5 bg-rose-600 text-white font-extrabold rounded-xl text-[10px] transition cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.truckId)}
                              className="p-1.5 bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-400 rounded-xl transition cursor-pointer"
                              title="Delete QR configuration"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </>
      )}

      {/* Bulk QR Generator Modal */}
      <BulkQrGeneratorModal
        trucks={trucks}
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        onBatchSaved={() => fetchQrConfigs()}
      />
    </div>
  );
};
