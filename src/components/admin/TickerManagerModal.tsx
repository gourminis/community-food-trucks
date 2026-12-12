import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Pin, Sparkles, AlertCircle, CheckCircle2, Megaphone, Loader2 } from 'lucide-react';
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, useAuth } from '../../firebase';
import { TickerAnnouncement, Location, Truck } from '../../types';
import { siteCopyService, DEFAULT_SITE_COPY_BLOCKS } from '../../services/siteCopyService';

interface TickerManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  trucks?: Record<string, Truck>;
  locations?: Record<string, Location>;
}

export function TickerManagerModal({
  isOpen,
  onClose,
  trucks = {},
  locations = {}
}: TickerManagerModalProps) {
  const { currentUser } = useAuth();
  const [announcements, setAnnouncements] = useState<TickerAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);

  // New announcement form state
  const [newText, setNewText] = useState('');
  const [newBadge, setNewBadge] = useState('ANNOUNCEMENT');
  const [selectedTruckId, setSelectedTruckId] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Default fallback ticker message (when no locations or active shifts exist)
  const [defaultTickerBadge, setDefaultTickerBadge] = useState(
    DEFAULT_SITE_COPY_BLOCKS['locations.ticker_default_badge']?.content || 'BELLEVUE HUB'
  );
  const [defaultTickerText, setDefaultTickerText] = useState(
    DEFAULT_SITE_COPY_BLOCKS['locations.ticker_default_text']?.content ||
      '🚚 Welcome to Bellevue Food Truck Directory! Browse active spots, live maps & monthly schedules.'
  );
  const [isSavingDefaultTicker, setIsSavingDefaultTicker] = useState(false);

  // Ticker Settings & Controls State
  const [tickerSpeed, setTickerSpeed] = useState<'fast' | 'normal' | 'slow' | 'ultra_slow'>(() => {
    try {
      const saved = localStorage.getItem('bellevue_ticker_config');
      if (saved) return JSON.parse(saved).speed || 'slow';
    } catch (e) {}
    return 'slow';
  });

  const [shiftScope, setShiftScope] = useState<'today' | '3days' | 'week' | '14days' | 'all'>(() => {
    try {
      const saved = localStorage.getItem('bellevue_ticker_config');
      if (saved) return JSON.parse(saved).shiftScope || 'today';
    } catch (e) {}
    return 'today';
  });

  const [tickerLocationFilter, setTickerLocationFilter] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('bellevue_ticker_config');
      if (saved) return JSON.parse(saved).locationFilter || 'ALL';
    } catch (e) {}
    return 'ALL';
  });

  const [maxShiftsCount, setMaxShiftsCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('bellevue_ticker_config');
      if (saved) return JSON.parse(saved).maxShiftsCount || 10;
    } catch (e) {}
    return 10;
  });

  const updateTickerConfig = (
    speed: 'fast' | 'normal' | 'slow' | 'ultra_slow',
    scope: 'today' | '3days' | 'week' | '14days' | 'all',
    locFilter: string,
    maxCount: number
  ) => {
    setTickerSpeed(speed);
    setShiftScope(scope);
    setTickerLocationFilter(locFilter);
    setMaxShiftsCount(maxCount);

    const config = {
      speed,
      shiftScope: scope,
      locationFilter: locFilter,
      maxShiftsCount: maxCount,
      updatedAt: new Date().toISOString()
    };

    localStorage.setItem('bellevue_ticker_config', JSON.stringify(config));
    window.dispatchEvent(new Event('ticker_config_updated'));
    setSuccessMsg('Ticker speed & shift scope settings saved!');
    setTimeout(() => setSuccessMsg(null), 2500);
  };

  // Subscribe to ticker_announcements in Firestore
  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    const q = query(collection(db, 'ticker_announcements'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })) as TickerAnnouncement[];
      setAnnouncements(docs);
      setLoading(false);
    }, (err) => {
      console.error('Ticker announcements snapshot error:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isOpen]);

  // Subscribe to default fallback ticker message in Firestore site_copy_cms
  useEffect(() => {
    if (!isOpen) return;
    const unsubBadge = siteCopyService.subscribeToCopyBlock('locations.ticker_default_badge', (block) => {
      if (block?.content) setDefaultTickerBadge(block.content);
    });
    const unsubText = siteCopyService.subscribeToCopyBlock('locations.ticker_default_text', (block) => {
      if (block?.content) setDefaultTickerText(block.content);
    });
    return () => {
      unsubBadge();
      unsubText();
    };
  }, [isOpen]);

  const handleSaveDefaultTickerMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defaultTickerText.trim()) return;
    setIsSavingDefaultTicker(true);
    try {
      await Promise.all([
        siteCopyService.updateCopyBlock(
          'locations.ticker_default_badge',
          defaultTickerBadge.trim().toUpperCase() || 'BELLEVUE HUB'
        ),
        siteCopyService.updateCopyBlock('locations.ticker_default_text', defaultTickerText.trim())
      ]);
      setSuccessMsg('Default fallback ticker message saved to Firestore!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Failed to update default ticker message:', err);
    } finally {
      setIsSavingDefaultTicker(false);
    }
  };

  const handleAddAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'ticker_announcements'), {
        text: newText.trim(),
        badge: newBadge.toUpperCase().trim() || 'ANNOUNCEMENT',
        truckId: selectedTruckId || null,
        locationId: selectedLocationId || null,
        isPinned: isPinned,
        priority: isPinned ? 10 : 1,
        authorEmail: currentUser?.email || 'admin@bellevuefoodtrucks.com',
        createdAt: serverTimestamp(),
      });

      setNewText('');
      setNewBadge('ANNOUNCEMENT');
      setSelectedTruckId('');
      setSelectedLocationId('');
      setIsPinned(false);
      setSuccessMsg('Ticker announcement published successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Failed to add ticker announcement:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'ticker_announcements', id));
    } catch (err) {
      console.error('Failed to delete ticker item:', err);
    }
  };

  const handleTogglePin = async (item: TickerAnnouncement) => {
    try {
      await updateDoc(doc(db, 'ticker_announcements', item.id), {
        isPinned: !item.isPinned,
        priority: !item.isPinned ? 10 : 1,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Failed to update pin state:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-2xl shadow-xs">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Manage Live Street Food Ticker
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Post custom announcements, promos, or weather updates to the scrolling marquee.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          
          {/* Success Banner */}
          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-2xl flex items-center gap-2 font-bold animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Ticker Speed & Live Shift Stream Filter Controls */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3.5 border border-slate-800 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-400">
                  Ticker Speed & Auto-Shift Stream Settings
                </h3>
              </div>
              <span className="text-[10px] bg-amber-500/20 text-amber-300 font-extrabold px-2 py-0.5 rounded-full border border-amber-500/30">
                Live Configuration
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Ticker Speed Selector */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  ⚡ Ticker Scroll Speed
                </label>
                <select
                  value={tickerSpeed}
                  onChange={(e) => updateTickerConfig(
                    e.target.value as any,
                    shiftScope,
                    tickerLocationFilter,
                    maxShiftsCount
                  )}
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <option value="fast">Fast Speed (15s Marquee)</option>
                  <option value="normal">Normal Speed (25s Marquee)</option>
                  <option value="slow">Slow -50% (50s Marquee - Recommended)</option>
                  <option value="ultra_slow">Ultra Slow (85s Marquee)</option>
                </select>
              </div>

              {/* Shift Scope Filter */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  📅 Upcoming Shifts Scope
                </label>
                <select
                  value={shiftScope}
                  onChange={(e) => updateTickerConfig(
                    tickerSpeed,
                    e.target.value as any,
                    tickerLocationFilter,
                    maxShiftsCount
                  )}
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <option value="today">Today's Shifts Only</option>
                  <option value="3days">Next 3 Days</option>
                  <option value="week">This Week's Shifts</option>
                  <option value="14days">Next 14 Days</option>
                  <option value="all">All Upcoming Shifts</option>
                </select>
              </div>

              {/* Location Filter */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  📍 Filter Shifts by Location
                </label>
                <select
                  value={tickerLocationFilter}
                  onChange={(e) => updateTickerConfig(
                    tickerSpeed,
                    shiftScope,
                    e.target.value,
                    maxShiftsCount
                  )}
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <option value="ALL">All Food Truck Hubs & Spots</option>
                  {Object.values(locations).map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>

              {/* Max Shifts Count */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  🔢 Max Shifts in Ticker Stream
                </label>
                <select
                  value={maxShiftsCount}
                  onChange={(e) => updateTickerConfig(
                    tickerSpeed,
                    shiftScope,
                    tickerLocationFilter,
                    parseInt(e.target.value, 10)
                  )}
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <option value={5}>Top 5 Shifts</option>
                  <option value={10}>Top 10 Shifts</option>
                  <option value={15}>Top 15 Shifts</option>
                  <option value={20}>Top 20 Shifts</option>
                  <option value={30}>Top 30 Shifts</option>
                </select>
              </div>
            </div>
          </div>

          {/* Default Ticker Fallback Message Editor (When No Locations or Shifts Are Active) */}
          <form
            onSubmit={handleSaveDefaultTickerMessage}
            className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Default Ticker Message (When No Locations / Shifts Active)
              </h3>
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                Also editable inline via CMS Edit Mode
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Fallback Badge
                </label>
                <input
                  type="text"
                  value={defaultTickerBadge}
                  onChange={(e) => setDefaultTickerBadge(e.target.value)}
                  placeholder="BELLEVUE HUB"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Default Ticker Fallback Message
                </label>
                <input
                  type="text"
                  value={defaultTickerText}
                  onChange={(e) => setDefaultTickerText(e.target.value)}
                  required
                  placeholder="🚚 Welcome to Bellevue Food Truck Directory!..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSavingDefaultTicker || !defaultTickerText.trim()}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                {isSavingDefaultTicker ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Default Message</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* New Announcement Form */}
          <form onSubmit={handleAddAnnouncement} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-500" />
                Post New Ticker Message
              </h3>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">Live Admin Broadcast</span>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                Ticker Message Content *
              </label>
              <textarea
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                required
                rows={2}
                placeholder="e.g. 🌮 Taco Tuesday Special! $3 Carnitas tacos at Bellevue Downtown Park today until 3 PM!"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Badge Label
                </label>
                <input
                  type="text"
                  value={newBadge}
                  onChange={(e) => setNewBadge(e.target.value)}
                  placeholder="e.g. PROMO, ALERT, SPECIAL"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Tag Featured Truck (Optional)
                </label>
                <select
                  value={selectedTruckId}
                  onChange={(e) => setSelectedTruckId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">None / General</option>
                  {Object.values(trucks).map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.cuisine})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-400 w-4 h-4"
                />
                <Pin className="w-3.5 h-3.5 text-amber-500" />
                <span>Pin to Front of Ticker</span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting || !newText.trim()}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-xl text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Publish Ticker Item</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Active Ticker List */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Active Custom Ticker Announcements ({announcements.length})</span>
              <span className="text-[10px] text-slate-500">Auto-merges with live shifts</span>
            </h3>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
                <span>Loading announcements...</span>
              </div>
            ) : announcements.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                No custom announcements posted yet. Live schedules are currently streaming automatically!
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {announcements.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between gap-3 text-xs shadow-2xs hover:border-amber-400 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 truncate">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 ${
                        item.isPinned ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {item.badge || 'PROMO'}
                      </span>
                      <div className="truncate">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{item.text}</p>
                        {item.truckId && trucks[item.truckId] && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                            Tagged: {trucks[item.truckId].name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(item)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          item.isPinned ? 'text-amber-500 bg-amber-500/10' : 'text-slate-400 hover:text-slate-600'
                        }`}
                        title={item.isPinned ? 'Unpin message' : 'Pin to start of ticker'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        title="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Ticker updates stream live to all active foodie browser windows.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 dark:bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            Close Manager
          </button>
        </div>
      </div>
    </div>
  );
}
