import React, { useState } from 'react';
import { 
  X, Upload, Image as ImageIcon, Trash2, Check, Tag, Sparkles,
  Camera, Utensils, Award, Info, Plus, ChevronRight, Eye
} from 'lucide-react';
import { Truck, TruckMediaAsset, TruckMediaCategory } from '../../types';
import { truckService } from '../../services/truckService';
import { UnsplashPhotoPicker } from '../common/UnsplashPhotoPicker';
import { UnsplashPhotoResult } from '../../services/unsplashService';
import { addCacheBuster } from '../../utils/imageUtils';

interface TruckMediaVaultModalProps {
  truck: Truck;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updatedTruck: Truck) => void;
}

const CATEGORY_META: Record<TruckMediaCategory, { label: string; icon: React.FC<any>; desc: string; color: string }> = {
  food_closeup: {
    label: 'Food Close-up',
    icon: Utensils,
    desc: 'Macro dishes, garnishes, and plating textures',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  truck_exterior: {
    label: 'Truck Graphics & Setup',
    icon: Camera,
    desc: 'Exterior vehicle wrap, window service awning, night lights',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  catering_setup: {
    label: 'Catering Buffet & Station',
    icon: Award,
    desc: 'Live corporate event setup, wedding lines, buffet displays',
    color: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  menu_dish: {
    label: 'Signature Menu Dish',
    icon: Sparkles,
    desc: 'Hero combos, side dishes, signature beverage pairings',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

const PRESET_SHOWCASE_ASSETS: Array<Omit<TruckMediaAsset, 'id' | 'uploadedAt'>> = [
  {
    url: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
    title: 'Artisan Birria Street Tacos',
    category: 'food_closeup',
    caption: 'Slow-braised beef birria with fresh cilantro, pickled red onions, and lime wedge consommé.',
    isCover: true,
  },
  {
    url: 'https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?auto=format&fit=crop&w=800&q=80',
    title: 'Custom Food Truck Exterior & Awning',
    category: 'truck_exterior',
    caption: 'Custom stainless steel double service window ready for fast corporate event queues.',
    isCover: false,
  },
  {
    url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    title: 'Executive Corporate Catering Station',
    category: 'catering_setup',
    caption: 'Full corporate buffet layout with warm chafing dishes, compostable eco-ware, and drink bar.',
    isCover: false,
  },
  {
    url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
    title: 'Signature Smash Burger & Truffle Fries',
    category: 'menu_dish',
    caption: 'Brioche bun, secret garlic aioli, double sharp cheddar, served with rosemary parmesan fries.',
    isCover: false,
  },
];

export const TruckMediaVaultModal: React.FC<TruckMediaVaultModalProps> = ({
  truck,
  isOpen,
  onClose,
  onSaved,
}) => {
  const [mediaList, setMediaList] = useState<TruckMediaAsset[]>(() => {
    if (truck.mediaVault && truck.mediaVault.length > 0) {
      return truck.mediaVault;
    }
    // Auto-seed from preset showcase for great immediate UX if empty
    return PRESET_SHOWCASE_ASSETS.map((p, idx) => ({
      ...p,
      id: `asset-${Date.now()}-${idx}`,
      uploadedAt: new Date(Date.now() - idx * 3600000 * 24).toISOString(),
    }));
  });

  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [isUploading, setIsUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<TruckMediaAsset | null>(null);

  // New asset form state
  const [newAssetUrl, setNewAssetUrl] = useState('');
  const [newAssetTitle, setNewAssetTitle] = useState('');
  const [newAssetCategory, setNewAssetCategory] = useState<TruckMediaCategory>('food_closeup');
  const [newAssetCaption, setNewAssetCaption] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showUnsplashPicker, setShowUnsplashPicker] = useState(false);

  if (!isOpen) return null;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', message: 'Please upload an image file (PNG, JPG, WEBP).' });
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setNewAssetUrl(dataUrl);
      if (!newAssetTitle) {
        setNewAssetTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      }
      setIsUploading(false);
    };
    reader.onerror = () => {
      setIsUploading(false);
      setFeedback({ type: 'error', message: 'Failed to read image buffer.' });
    };
    reader.readAsDataURL(file);
  };

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssetUrl.trim()) {
      setFeedback({ type: 'error', message: 'Please provide an image URL or upload a file.' });
      return;
    }

    const created: TruckMediaAsset = {
      id: `asset-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      url: newAssetUrl.trim(),
      title: newAssetTitle.trim() || 'Food Truck Culinary Showcase',
      category: newAssetCategory,
      caption: newAssetCaption.trim(),
      uploadedAt: new Date().toISOString(),
      isCover: mediaList.length === 0,
    };

    setMediaList(prev => [created, ...prev]);
    setNewAssetUrl('');
    setNewAssetTitle('');
    setNewAssetCaption('');
    setFeedback({ type: 'success', message: 'Photo asset added to your vault!' });
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleSelectUnsplashPhoto = (photo: UnsplashPhotoResult, optimizedUrl: string) => {
    const title = photo.alt_description || photo.description || `${truck.name} Culinary Showcase`;
    const created: TruckMediaAsset = {
      id: `asset-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      url: optimizedUrl,
      title: title.slice(0, 60),
      category: newAssetCategory,
      caption: `Photo by ${photo.user.name} on Unsplash`,
      uploadedAt: new Date().toISOString(),
      isCover: mediaList.length === 0,
    };

    setMediaList(prev => [created, ...prev]);
    setFeedback({
      type: 'success',
      message: `Added "${created.title}" from Unsplash! Remember to click "Save & Sync Vault" to save.`
    });
  };

  const handleDeleteAsset = (assetId: string) => {
    setMediaList(prev => prev.filter(a => a.id !== assetId));
  };

  const handleSetCover = (assetId: string) => {
    setMediaList(prev =>
      prev.map(a => ({
        ...a,
        isCover: a.id === assetId,
      }))
    );
  };

  const handleSaveToTruck = async () => {
    setSaving(true);
    try {
      // Find cover image if any and apply cache-busting timestamp
      const cover = mediaList.find(a => a.isCover);
      const busterKey = Date.now();
      const updatedMediaList = mediaList.map(a => ({
        ...a,
        url: addCacheBuster(a.url, busterKey)
      }));

      const updatePayload: Partial<Truck> = {
        mediaVault: updatedMediaList,
        foodPhotos: updatedMediaList.map(a => a.url).slice(0, 10),
      };

      if (cover) {
        updatePayload.truckPhoto = addCacheBuster(cover.url, busterKey);
      }

      await truckService.updateTruck(truck.id, updatePayload);

      const updatedTruck: Truck = {
        ...truck,
        ...updatePayload,
      };

      onSaved(updatedTruck);
      setFeedback({ type: 'success', message: 'Media vault successfully saved and synced to public bio profile!' });
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: any) {
      console.error('Error saving media vault:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to save media vault.' });
    } finally {
      setSaving(false);
    }
  };

  const filteredMedia = activeCategoryFilter === 'all'
    ? mediaList
    : mediaList.filter(m => m.category === activeCategoryFilter);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-xs">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-900">Food Truck Media Vault</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                  {mediaList.length} {mediaList.length === 1 ? 'Asset' : 'Assets'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage high-res culinary close-ups, truck graphics, and catering portfolio for <strong className="text-slate-700">{truck.name}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Feedback */}
        {feedback && (
          <div className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between transition-all ${
            feedback.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200' : 'bg-rose-50 text-rose-800 border-b border-rose-200'
          }`}>
            <span>{feedback.message}</span>
            <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">✕</button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Action Bar: Upload vs Unsplash Search Toggle */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Add Photography to Vault
              </h3>
              <p className="text-xs text-slate-500">
                Search high-res Unsplash food photography or upload your own truck photos
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowUnsplashPicker(!showUnsplashPicker)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                showUnsplashPicker
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showUnsplashPicker ? 'Hide Unsplash Search' : 'Search Unsplash Photos'}</span>
            </button>
          </div>

          {/* Unsplash Search Section (When Opened) */}
          {showUnsplashPicker && (
            <div className="p-5 rounded-2xl bg-amber-50/40 dark:bg-slate-900 border border-amber-300/60 dark:border-amber-800/60 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                  Select photo to add to {truck.name}'s vault:
                </span>
                <span className="text-xs text-slate-500">
                  Target category: <strong className="text-slate-800">{CATEGORY_META[newAssetCategory].label}</strong>
                </span>
              </div>
              <UnsplashPhotoPicker
                initialQuery={truck.cuisine ? `${truck.cuisine} street food` : 'food truck'}
                onSelectPhoto={handleSelectUnsplashPhoto}
              />
            </div>
          )}
          
          {/* Upload & Ingestion Zone */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Drag & Drop File Ingestion Buffer */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all flex flex-col items-center justify-center relative ${
                isDragOver
                  ? 'border-indigo-500 bg-indigo-50/60 scale-[1.01]'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
              }`}
            >
              <input
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="p-3 bg-white text-indigo-600 rounded-2xl shadow-2xs mb-3 border border-slate-200">
                <Upload className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">
                {isUploading ? 'Reading file buffer...' : 'Drag & Drop Media Buffer'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-[220px]">
                Drop high-res PNG, JPG or WebP images, or click to browse local files.
              </p>
              <span className="mt-3 px-3 py-1 bg-white text-indigo-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs">
                Select from Device
              </span>
            </div>

            {/* Asset Metadata Form */}
            <form onSubmit={handleAddAsset} className="lg:col-span-2 bg-slate-50/80 border border-slate-200/90 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Add Asset to Gallery Vault
                </h4>
                {newAssetUrl && (
                  <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                    <Check className="h-3 w-3" /> Image Buffered
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Image URL or Data Buffer *</label>
                  <input
                    type="text"
                    required
                    value={newAssetUrl}
                    onChange={e => setNewAssetUrl(e.target.value)}
                    placeholder="https://... or upload above"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Asset Title *</label>
                  <input
                    type="text"
                    required
                    value={newAssetTitle}
                    onChange={e => setNewAssetTitle(e.target.value)}
                    placeholder="e.g. Crispy Pork Belly Rice Bowl"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Visual Category *</label>
                  <select
                    value={newAssetCategory}
                    onChange={e => setNewAssetCategory(e.target.value as TruckMediaCategory)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Caption / Client Notes (Optional)</label>
                  <input
                    type="text"
                    value={newAssetCaption}
                    onChange={e => setNewAssetCaption(e.target.value)}
                    placeholder="e.g. Served hot with homemade dipping sauces at Microsoft corporate campus."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Insert into Media Vault</span>
                </button>
              </div>
            </form>
          </div>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  activeCategoryFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All Assets ({mediaList.length})
              </button>

              {(Object.keys(CATEGORY_META) as TruckMediaCategory[]).map(cat => {
                const count = mediaList.filter(m => m.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                      activeCategoryFilter === cat
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{CATEGORY_META[cat].label}</span>
                    <span className="opacity-75 text-[10px]">({count})</span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-400 font-medium">
              Starred asset serves as primary vehicle showcase banner.
            </p>
          </div>

          {/* Media Grid */}
          {filteredMedia.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-200 rounded-3xl space-y-2">
              <ImageIcon className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No media assets in this category</p>
              <p className="text-xs text-slate-400">Add or drag new images to build your vendor portfolio.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredMedia.map(asset => {
                const meta = CATEGORY_META[asset.category] || CATEGORY_META.food_closeup;
                return (
                  <div
                    key={asset.id}
                    className={`group bg-white rounded-2xl border transition-all overflow-hidden flex flex-col justify-between ${
                      asset.isCover
                        ? 'border-2 border-amber-500 shadow-md ring-2 ring-amber-100'
                        : 'border-slate-200 hover:border-indigo-300 hover:shadow-xs'
                    }`}
                  >
                    <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                      <img
                        src={asset.url}
                        alt={asset.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                      
                      {/* Top Badges */}
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${meta.color}`}>
                          {meta.label}
                        </span>

                        {asset.isCover && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500 text-slate-950 shadow-2xs flex items-center gap-1">
                            ★ Primary Cover
                          </span>
                        )}
                      </div>

                      {/* Hover Overlay with Preview */}
                      <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewAsset(asset)}
                          className="p-2 bg-white/90 hover:bg-white text-slate-900 rounded-xl text-xs font-bold shadow-xs transition-colors"
                          title="View Full Size"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
                          className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                          title="Remove Asset"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <h4 className="font-bold text-xs text-slate-900 line-clamp-1">{asset.title}</h4>
                        {asset.caption && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{asset.caption}</p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                        {!asset.isCover ? (
                          <button
                            type="button"
                            onClick={() => handleSetCover(asset.id)}
                            className="text-indigo-600 hover:text-indigo-800 font-bold"
                          >
                            Set as Cover
                          </button>
                        ) : (
                          <span className="text-amber-700 font-bold">Default Banner</span>
                        )}
                        <span className="text-slate-400">{new Date(asset.uploadedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              {mediaList.length} items will sync to marketplace
            </span>
            <button
              type="button"
              onClick={handleSaveToTruck}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-xs transition-all disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Syncing to Profile...' : 'Save Vault & Update Bio'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox Single Asset Preview */}
      {previewAsset && (
        <div 
          className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewAsset(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setPreviewAsset(null)}
              className="absolute -top-10 right-0 text-white hover:text-amber-400 p-2 text-sm font-bold flex items-center gap-1"
            >
              <X className="h-5 w-5" /> Close Preview
            </button>
            <img
              src={previewAsset.url}
              alt={previewAsset.title}
              className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl border border-white/20"
              referrerPolicy="no-referrer"
            />
            <div className="mt-4 text-center text-white space-y-1">
              <h3 className="text-lg font-bold">{previewAsset.title}</h3>
              {previewAsset.caption && <p className="text-xs text-slate-300 max-w-xl">{previewAsset.caption}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
