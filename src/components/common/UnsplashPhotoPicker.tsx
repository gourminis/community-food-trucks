import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Search, 
  Sparkles, 
  Key, 
  ExternalLink, 
  Check, 
  RotateCcw, 
  AlertCircle, 
  CheckCircle2, 
  X, 
  Sliders,
  ChevronLeft,
  ChevronRight,
  Info
} from 'lucide-react';
import { unsplashService, UnsplashPhotoResult, UnsplashSearchResponse, UnsplashSettingsResponse } from '../../services/unsplashService';
import { useDebouncedCallback } from '../../hooks/useDebounce';

interface UnsplashPhotoPickerProps {
  initialQuery?: string;
  onSelectPhoto: (photo: UnsplashPhotoResult, optimizedUrl: string) => void;
  selectedUrl?: string;
  className?: string;
  categoryPresets?: Array<{ label: string; query: string }>;
}

const DEFAULT_PRESET_CHIPS = [
  { label: 'Food Trucks', query: 'gourmet food truck' },
  { label: 'Street Tacos', query: 'artisan street tacos' },
  { label: 'Burgers & BBQ', query: 'smash burger food truck' },
  { label: 'Asian Street Food', query: 'asian street food noodles' },
  { label: 'Catering Buffet', query: 'outdoor party catering buffet' },
  { label: 'Sunny Festival', query: 'food truck festival park crowd' },
  { label: 'Plaza Courtyard', query: 'modern office plaza food truck' },
  { label: 'Chef at Grill', query: 'chef cooking food truck kitchen' },
  { label: 'Desserts & Sweets', query: 'artisan ice cream waffle food truck' },
  { label: 'Espresso Cart', query: 'specialty coffee espresso cart' },
];

export function UnsplashPhotoPicker({
  initialQuery = 'food truck',
  onSelectPhoto,
  selectedUrl,
  className = '',
  categoryPresets = DEFAULT_PRESET_CHIPS
}: UnsplashPhotoPickerProps) {
  // 1. Hooks defined at top per React Hook Rules
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [currentPage, setCurrentPage] = useState(1);
  const [photos, setPhotos] = useState<UnsplashPhotoResult[]>([]);
  const [totalPhotos, setTotalPhotos] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Unsplash Settings Sub-modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settings, setSettings] = useState<UnsplashSettingsResponse>({ configured: false, source: 'none', maskedKey: null });
  const [inputKey, setInputKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keySuccessMsg, setKeySuccessMsg] = useState('');
  const [confirmClearKey, setConfirmClearKey] = useState(false);

  // Execute Search Function
  const executeSearch = useCallback(async (queryToSearch: string, pageNum: number) => {
    if (!queryToSearch.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const data: UnsplashSearchResponse = await unsplashService.searchPhotos({
        query: queryToSearch.trim(),
        page: pageNum,
        perPage: 12,
        orientation: 'landscape'
      });
      setPhotos(data.results || []);
      setTotalPhotos(data.total || 0);
      setTotalPages(data.total_pages || 1);
      setCurrentPage(pageNum);

      if (data.message) {
        setInfoNotice(data.message);
      } else {
        setInfoNotice(null);
      }
    } catch (err: any) {
      console.error('[UnsplashPhotoPicker] Search error:', err);
      setErrorMsg('Failed to load photos. Please try another search term.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search trigger (300ms delay per rule 1)
  const { run: debouncedSearch, flush: flushSearch } = useDebouncedCallback(
    (q: string) => {
      executeSearch(q, 1);
    },
    300
  );

  // Sync initial query prop changes
  useEffect(() => {
    if (initialQuery && initialQuery !== searchQuery) {
      setSearchQuery(initialQuery);
      executeSearch(initialQuery, 1);
    }
  }, [initialQuery, executeSearch]);

  // Initial mount load
  useEffect(() => {
    executeSearch(initialQuery, 1);
    unsplashService.getSettings().then(setSettings).catch(console.warn);
  }, [executeSearch, initialQuery]);

  // Search input change handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);
    debouncedSearch(val);
  };

  // Immediate search on Enter key or clicking Search button
  const handleImmediateSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    flushSearch();
    executeSearch(searchQuery, 1);
  };

  // Preset chip click
  const handlePresetClick = (query: string) => {
    setSearchQuery(query);
    executeSearch(query, 1);
  };

  // Photo selection handler
  const handleSelect = (photo: UnsplashPhotoResult) => {
    // 1. Trigger Unsplash API download telemetry
    if (photo.links?.download_location) {
      unsplashService.trackDownload(photo.links.download_location);
    }
    // 2. Pass high-resolution optimized URL with attribution
    onSelectPhoto(photo, photo.urls.regular);
  };

  // Save Access Key from in-UI setting
  const handleSaveAccessKey = async () => {
    if (!inputKey.trim() && !confirmClearKey) return;
    setSavingKey(true);
    setKeySuccessMsg('');
    try {
      const res = await unsplashService.saveSettings(inputKey.trim());
      setKeySuccessMsg(res.message || 'Key saved successfully');
      const updated = await unsplashService.getSettings();
      setSettings(updated);
      setInputKey('');
      setConfirmClearKey(false);
      // Re-trigger search with active key
      executeSearch(searchQuery, 1);
      setTimeout(() => {
        setKeySuccessMsg('');
        setShowSettingsModal(false);
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save Unsplash key');
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      
      {/* Top Search Controls Bar */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" />
              <span>Unsplash Image Search</span>
            </span>
            {settings.configured ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                <Check className="w-3 h-3" />
                Live API Active
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                Curated Catalog Mode
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Configure Unsplash API Key"
          >
            <Key className="w-3.5 h-3.5 text-amber-500" />
            <span>API Settings</span>
          </button>
        </div>

        {/* Freeform Search Bar with Immediate Submit Button */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleImmediateSearch();
                }
              }}
              placeholder="Search food truck, tacos, BBQ, catering..."
              className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  executeSearch('food truck', 1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleImmediateSearch()}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {/* Quick Category Suggestion Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {categoryPresets.map((chip) => {
            const isActive = searchQuery.toLowerCase().includes(chip.query.toLowerCase());
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => handlePresetClick(chip.query)}
                className={`text-xs px-3 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer font-medium ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Info Notice (If in catalog fallback mode or custom message) */}
      {infoNotice && !settings.configured && (
        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-800/60 flex items-start justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span>{infoNotice}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="shrink-0 font-bold underline underline-offset-2 hover:text-amber-700 dark:hover:text-white cursor-pointer"
          >
            Enter Key
          </button>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Photo Grid Section */}
      <div className="space-y-3">
        {loading ? (
          // Shimmer Skeleton Grid
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[16/9] rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <div className="text-center py-10 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
            <Search className="w-8 h-8 mx-auto text-slate-400" />
            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">No photos found</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Try broader keywords like "food truck", "catering", "tacos", or "outdoor festival".
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo) => {
              const isSelected = selectedUrl === photo.urls.regular;

              return (
                <div
                  key={photo.id}
                  onClick={() => handleSelect(photo)}
                  className={`group relative rounded-2xl overflow-hidden bg-slate-900 border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'border-amber-500 ring-4 ring-amber-400/40 shadow-lg'
                      : 'border-slate-200 dark:border-slate-800 hover:border-amber-400 shadow-xs hover:shadow-md'
                  }`}
                >
                  {/* Photo Container */}
                  <div className="relative aspect-[16/9] overflow-hidden bg-slate-800">
                    <img
                      src={photo.urls.small || photo.urls.regular}
                      alt={photo.alt_description || photo.description || 'Food truck photography on Unsplash'}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />

                    {/* Gradient Overlay for Readable Text & Buttons */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-3" />

                    {/* Active Selected Check Badge */}
                    {isSelected && (
                      <div className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}

                    {/* Hover Select Button */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <span className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 shadow-lg transform scale-95 group-hover:scale-100 transition-transform">
                        {isSelected ? 'Currently Selected' : 'Choose Photo'}
                      </span>
                    </div>

                    {/* Photographer Attribution in compliant unboxed style */}
                    <div className="absolute bottom-2 left-2 right-2 z-10 opacity-90 group-hover:opacity-100 transition-opacity">
                      <p className="text-[11px] text-white/90 drop-shadow-sm font-medium line-clamp-1">
                        By{' '}
                        <a
                          href={photo.user.links.html}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold underline hover:text-amber-300"
                        >
                          {photo.user.name}
                        </a>{' '}
                        on{' '}
                        <a
                          href="https://unsplash.com?utm_source=bellevue_food_trucks&utm_medium=referral"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold underline hover:text-amber-300"
                        >
                          Unsplash
                        </a>
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Page {currentPage} of {totalPages} ({totalPhotos} photos)
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => executeSearch(searchQuery, Math.max(1, currentPage - 1))}
                disabled={currentPage <= 1 || loading}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={() => executeSearch(searchQuery, Math.min(totalPages, currentPage + 1))}
                disabled={currentPage >= totalPages || loading}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Unsplash Settings Dialogue */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-full max-w-md space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Unsplash API Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>
                Configure your Unsplash Developer Access Key for unlimited live image queries directly within the platform.
              </p>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700/80 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Current Status:</span>
                  {settings.configured ? (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Configured ({settings.source})
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      Not Configured (Using Catalog)
                    </span>
                  )}
                </div>
                {settings.maskedKey && (
                  <div className="text-[11px] text-slate-400 font-mono">
                    Key: {settings.maskedKey}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold block mb-1 text-slate-700 dark:text-slate-200">
                  Unsplash Access Key
                </label>
                <input
                  type="password"
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="Paste your Access Key..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Obtain a free key at{' '}
                  <a
                    href="https://unsplash.com/developers"
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5"
                  >
                    unsplash.com/developers <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </p>
              </div>

              {keySuccessMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{keySuccessMsg}</span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              {settings.configured && !confirmClearKey ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearKey(true)}
                  className="text-xs text-rose-600 hover:text-rose-700 dark:hover:text-rose-400 font-semibold cursor-pointer"
                >
                  Clear Key
                </button>
              ) : confirmClearKey ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInputKey('');
                      handleSaveAccessKey();
                    }}
                    className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearKey(false)}
                    className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : <div />}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAccessKey}
                  disabled={savingKey || !inputKey.trim()}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                >
                  {savingKey ? 'Saving...' : 'Save Key'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
