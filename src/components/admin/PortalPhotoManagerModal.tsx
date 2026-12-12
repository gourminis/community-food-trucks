import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Image as ImageIcon, 
  Sparkles, 
  RotateCcw, 
  Check, 
  UploadCloud, 
  Link as LinkIcon, 
  Compass, 
  PartyPopper, 
  Ticket, 
  Building2, 
  Truck,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { siteCopyService } from '../../services/siteCopyService';
import { useSiteCopy } from '../../hooks/useSiteCopy';
import { useDebouncedCallback } from '../../hooks/useDebounce';
import { PORTAL_ARTWORK_CONFIGS, PortalArtworkConfig, PortalPresetImage } from '../../data/portalArtworkData';
import { ImageUpload } from '../ImageUpload';
import { UnsplashPhotoPicker } from '../common/UnsplashPhotoPicker';
import { UnsplashPhotoResult } from '../../services/unsplashService';
import { CartoonFoodTrucksMapGraphic } from '../common/CartoonFoodTrucksMapGraphic';

interface PortalPhotoManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCardId?: string;
}

export function PortalPhotoManagerModal({ 
  isOpen, 
  onClose,
  initialCardId = 'find-trucks'
}: PortalPhotoManagerModalProps) {
  // Top-level hooks per React Hook Rules
  const allConfigs: PortalArtworkConfig[] = useMemo(() => [
    PORTAL_ARTWORK_CONFIGS.top,
    ...PORTAL_ARTWORK_CONFIGS.services
  ], []);

  const [selectedId, setSelectedId] = useState<string>(initialCardId);
  const [activeTab, setActiveTab] = useState<'unsplash' | 'presets' | 'upload' | 'url'>('unsplash');
  const [urlInputValue, setUrlInputValue] = useState<string>('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [activeImages, setActiveImages] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Sync initial card selection when opened
  useEffect(() => {
    if (isOpen && initialCardId) {
      setSelectedId(initialCardId);
    }
  }, [isOpen, initialCardId]);

  // Subscribe to all copy blocks to reflect live image updates
  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = siteCopyService.subscribeToAllCopyBlocks((blocks) => {
      const map: Record<string, string> = {};
      allConfigs.forEach((cfg) => {
        map[cfg.id] = blocks[cfg.copyKeyImage]?.content || cfg.defaultImage;
      });
      setActiveImages(map);
    });
    return () => unsubscribe();
  }, [isOpen, allConfigs]);

  const currentConfig = useMemo(() => {
    return allConfigs.find(c => c.id === selectedId) || allConfigs[0];
  }, [allConfigs, selectedId]);

  const currentImage = useMemo(() => {
    const raw = activeImages[currentConfig.id];
    if (currentConfig.id === 'find-trucks' && (!raw || raw.includes('unsplash.com'))) {
      return currentConfig.defaultImage;
    }
    if (currentConfig.id === 'public-event' && (!raw || raw.includes('photo-1533777857889-4be7c70b33f7') || raw.includes('photo-1565120130276-dfbd9a7a3ad7'))) {
      return currentConfig.defaultImage;
    }
    if (currentConfig.id === 'host-property' && (!raw || raw.includes('photo-1486406146926-c627a92ad1ab') || raw.includes('photo-1577495508048-b635879837f1') || raw.includes('photo-1497366216548-37526070297c'))) {
      return currentConfig.defaultImage;
    }
    if (currentConfig.id === 'register-truck' && (!raw || raw.includes('photo-1577219491135-ce391730fb2c') || raw.includes('photo-1556910103-1c02745aae4d'))) {
      return currentConfig.defaultImage;
    }
    return raw || currentConfig.defaultImage;
  }, [activeImages, currentConfig]);

  // Contextual default search query for the selected card
  const cardDefaultQuery = useMemo(() => {
    switch (selectedId) {
      case 'find-trucks': return 'food truck festival street food';
      case 'private-party': return 'private party catering buffet';
      case 'public-event': return 'street food festival crowd park';
      case 'host-property': return 'modern office plaza food truck';
      case 'register-truck': return 'chef cooking food truck kitchen';
      default: return 'food truck';
    }
  }, [selectedId]);

  // Sync url input with current image
  useEffect(() => {
    setUrlInputValue(currentImage);
  }, [currentConfig.id, currentImage]);

  // Debounced URL input save (300ms per rule 1)
  const { run: debouncedSaveUrl } = useDebouncedCallback(
    async (newUrl: string, config: PortalArtworkConfig) => {
      if (!newUrl || !newUrl.trim() || newUrl === currentImage) return;
      try {
        setIsSaving(true);
        await siteCopyService.updateCopyBlock(config.copyKeyImage, newUrl.trim(), {
          section: 'home',
          label: `${config.defaultTitle} Banner Photo`
        });
        setSaveSuccessMsg('Photo updated on front page');
        setTimeout(() => setSaveSuccessMsg(''), 3000);
      } catch (err) {
        console.error('Failed to save photo URL:', err);
      } finally {
        setIsSaving(false);
      }
    },
    300
  );

  const handleUrlChange = (val: string) => {
    setUrlInputValue(val);
    debouncedSaveUrl(val, currentConfig);
  };

  const handleInstantApplyUrl = async () => {
    if (!urlInputValue.trim()) return;
    try {
      setIsSaving(true);
      await siteCopyService.updateCopyBlock(currentConfig.copyKeyImage, urlInputValue.trim(), {
        section: 'home',
        label: `${currentConfig.defaultTitle} Banner Photo`
      });
      setSaveSuccessMsg('Photo updated on front page');
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    } catch (err) {
      console.error('Failed to apply image URL:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectPreset = async (preset: PortalPresetImage) => {
    try {
      setIsSaving(true);
      setUrlInputValue(preset.url);
      await siteCopyService.updateCopyBlock(currentConfig.copyKeyImage, preset.url, {
        section: 'home',
        label: `${currentConfig.defaultTitle} Banner Photo`
      });
      setSaveSuccessMsg(`Switched to "${preset.title}"`);
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    } catch (err) {
      console.error('Failed to apply preset image:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectUnsplashPhoto = async (photo: UnsplashPhotoResult, optimizedUrl: string) => {
    try {
      setIsSaving(true);
      setUrlInputValue(optimizedUrl);
      await siteCopyService.updateCopyBlock(currentConfig.copyKeyImage, optimizedUrl, {
        section: 'home',
        label: `${currentConfig.defaultTitle} Banner Photo`
      });
      setSaveSuccessMsg(`Photo by ${photo.user.name} applied from Unsplash`);
      setTimeout(() => setSaveSuccessMsg(''), 3500);
    } catch (err) {
      console.error('Failed to apply Unsplash photo:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadComplete = async (base64OrUrl: string) => {
    if (!base64OrUrl) return;
    try {
      setIsSaving(true);
      setUrlInputValue(base64OrUrl);
      await siteCopyService.updateCopyBlock(currentConfig.copyKeyImage, base64OrUrl, {
        section: 'home',
        label: `${currentConfig.defaultTitle} Banner Photo`
      });
      setSaveSuccessMsg('Custom upload saved to front page');
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    } catch (err) {
      console.error('Failed to save uploaded photo:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    try {
      setIsSaving(true);
      await siteCopyService.resetCopyBlock(currentConfig.copyKeyImage);
      setUrlInputValue(currentConfig.defaultImage);
      setConfirmResetId(null);
      setSaveSuccessMsg('Reverted to original photo');
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    } catch (err) {
      console.error('Failed to reset photo:', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>Front Page Photo Studio</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  Live CMS
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize photos across all 5 home page destinations. Updates sync instantly in real time.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Destination Card Selector Pills */}
        <div className="p-4 sm:px-6 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-max">
            {allConfigs.map((cfg) => {
              const isSelected = cfg.id === selectedId;
              const Icon = cfg.id === 'find-trucks' ? Compass :
                           cfg.id === 'private-party' ? PartyPopper :
                           cfg.id === 'public-event' ? Ticket :
                           cfg.id === 'host-property' ? Building2 : Truck;

              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => setSelectedId(cfg.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-300 dark:ring-amber-400/50'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{cfg.defaultTitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          
          {/* Active Preview Strip */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="md:col-span-5 relative rounded-xl overflow-hidden aspect-[16/9] bg-slate-800 shadow-md">
              {currentConfig.id === 'find-trucks' && (currentImage.includes('cartoon') || currentImage === currentConfig.defaultImage || currentImage.includes('unsplash.com')) ? (
                <CartoonFoodTrucksMapGraphic className="w-full h-full object-cover" />
              ) : (
                <img
                  src={currentImage}
                  alt={currentConfig.imageAlt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-black/70 text-white backdrop-blur-xs">
                {currentConfig.id === 'find-trucks' && (currentImage.includes('cartoon') || currentImage === currentConfig.defaultImage) ? 'Cartoon Map Graphic' : 'Active Photo'}
              </div>
            </div>

            <div className="md:col-span-7 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                  Target Destination:
                </span>
                {saveSuccessMsg && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-500/30 animate-in fade-in">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {saveSuccessMsg}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {currentConfig.defaultTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentConfig.defaultSubtext}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                {/* 2-Step Safe Reset (Rule 5: Visual confirmation, no window.confirm) */}
                {confirmResetId === currentConfig.id ? (
                  <div className="flex items-center gap-2 animate-in fade-in">
                    <button
                      type="button"
                      onClick={handleResetToDefault}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer shadow-xs"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetId(null)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetId(currentConfig.id)}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Default Photo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Method Tabs: Unsplash / Presets / Upload / URL */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('unsplash')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'unsplash'
                    ? 'bg-amber-500 text-slate-950 shadow-xs ring-1 ring-amber-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-slate-950" />
                <span>Search Unsplash</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('presets')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'presets'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Curated Presets ({currentConfig.presets.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'upload'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5 text-amber-500" />
                <span>Upload File</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('url')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'url'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5 text-amber-500" />
                <span>Custom URL</span>
              </button>
            </div>

            {/* TAB 0: SEARCH UNSPLASH (RECOMMENDED) */}
            {activeTab === 'unsplash' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Search millions of professional food, food truck, and event photos. Click any photo to apply it immediately:
                </p>
                <UnsplashPhotoPicker
                  key={`${currentConfig.id}-${cardDefaultQuery}`}
                  initialQuery={cardDefaultQuery}
                  selectedUrl={currentImage}
                  onSelectPhoto={handleSelectUnsplashPhoto}
                />
              </div>
            )}

            {/* TAB 1: CURATED PHOTO PRESETS */}
            {activeTab === 'presets' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any photo below to instantly set it as the front page banner for this card:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {currentConfig.presets.map((preset) => {
                    const isSelected = currentImage === preset.url;

                    return (
                      <div
                        key={preset.id}
                        onClick={() => handleSelectPreset(preset)}
                        className={`group relative text-left rounded-2xl overflow-hidden border p-3 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-500 shadow-md ring-2 ring-amber-400/50'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-400/60 shadow-xs hover:shadow-md'
                        }`}
                      >
                        <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-800 mb-2.5">
                          {preset.id === 'ft-cartoon-map' ? (
                            <CartoonFoodTrucksMapGraphic className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                          ) : (
                            <img
                              src={preset.url}
                              alt={preset.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          )}
                          {isSelected && (
                            <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold shadow-md">
                              <Check className="w-4 h-4 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                            {preset.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                            {preset.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: UPLOAD IMAGE */}
            {activeTab === 'upload' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Upload from Device
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload any JPEG, PNG, or WebP photo. You can crop it to the ideal 16:9 widescreen banner format.
                  </p>
                </div>

                <ImageUpload
                  value={currentImage}
                  onChange={handleUploadComplete}
                  onClear={() => handleResetToDefault()}
                  label={`Upload ${currentConfig.defaultTitle} Photo`}
                  aspectRatio={16 / 9}
                  enableCrop={true}
                  maxWidth={1600}
                  maxHeight={900}
                />
              </div>
            )}

            {/* TAB 3: PASTE IMAGE URL */}
            {activeTab === 'url' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Direct Image URL
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Paste any direct high-resolution image link (Unsplash, Cloudinary, AWS S3, etc.).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <input
                      type="url"
                      value={urlInputValue}
                      onChange={(e) => handleUrlChange(e.target.value)}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleInstantApplyUrl}
                    disabled={isSaving}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSaving ? 'Applying...' : 'Apply Photo'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>All selections save to live Firestore and apply immediately</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 transition-colors cursor-pointer shadow-xs"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
}
