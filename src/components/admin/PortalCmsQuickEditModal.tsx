import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Save, 
  RotateCcw, 
  Check, 
  Sparkles, 
  FileText, 
  Layout, 
  Grid, 
  Info,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { siteCopyService, DEFAULT_SITE_COPY_BLOCKS, SiteCopyBlock } from '../../services/siteCopyService';
import { useDebouncedCallback } from '../../hooks/useDebounce';

interface PortalCmsQuickEditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PORTAL_COPY_KEYS = [
  // Hero
  'portal.eyebrow_badge',
  'portal.eyebrow_subtext',
  'portal.hero_badge',
  'portal.hero_headline',
  'portal.hero_subtext',
  // Card 1
  'portal.card1_badge',
  'portal.card1_title',
  'portal.card1_subtext',
  'portal.card1_button',
  'portal.card1_image',
  // Card 2
  'portal.card2_badge',
  'portal.card2_title',
  'portal.card2_subtext',
  'portal.card2_button',
  'portal.card2_image',
  // Card 3
  'portal.card3_badge',
  'portal.card3_title',
  'portal.card3_subtext',
  'portal.card3_button',
  'portal.card3_image',
  // Card 4
  'portal.card4_badge',
  'portal.card4_title',
  'portal.card4_subtext',
  'portal.card4_button',
  'portal.card4_image',
  // Card 5 (Register Truck)
  'portal.card5_badge',
  'portal.card5_title',
  'portal.card5_subtext',
  'portal.card5_button',
  'portal.card5_image',
  // Footer
  'portal.footer_login',
  'portal.footer_explore',
  'portal.footer_cities',
];

export function PortalCmsQuickEditModal({ isOpen, onClose }: PortalCmsQuickEditModalProps) {
  const [activeTab, setActiveTab] = useState<'hero' | 'portals' | 'footer'>('hero');
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [confirmReset, setConfirmReset] = useState<string | null>(null);

  // Subscribe to live Firestore site copy
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const unsubscribe = siteCopyService.subscribeToAllCopyBlocks((blocks) => {
      const initial: Record<string, string> = {};
      PORTAL_COPY_KEYS.forEach((key) => {
        initial[key] = blocks[key]?.content ?? DEFAULT_SITE_COPY_BLOCKS[key]?.content ?? '';
      });
      setFormData(initial);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [isOpen]);

  // Debounced auto-save (300ms delay per rule 1)
  const { run: debouncedSave, flush: flushSave } = useDebouncedCallback(
    async (updatedState: Record<string, string>) => {
      try {
        const promises = Object.entries(updatedState).map(([key, val]) =>
          siteCopyService.updateCopyBlock(key, val)
        );
        await Promise.all(promises);
      } catch (err) {
        console.error('Failed debounced save:', err);
      }
    },
    300
  );

  const handleFieldChange = (key: string, value: string) => {
    const next = { ...formData, [key]: value };
    setFormData(next);
    setSaveSuccess(false);
    debouncedSave(next);
  };

  const handleManualSave = async () => {
    setSaving(true);
    flushSave(formData);
    try {
      const promises = Object.entries(formData).map(([key, val]) =>
        siteCopyService.updateCopyBlock(key, val)
      );
      await Promise.all(promises);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed manual save:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleResetField = async (key: string) => {
    const defaultVal = DEFAULT_SITE_COPY_BLOCKS[key]?.content || '';
    setFormData((prev) => ({ ...prev, [key]: defaultVal }));
    await siteCopyService.resetCopyBlock(key);
    setConfirmReset(null);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div 
        className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-850/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Master Entry Portal CMS Studio</span>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                  Super Admin
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Modify headlines, card copy, badges, and footer links with instant real-time sync.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close CMS Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 bg-slate-100/50 dark:bg-slate-950/50 gap-2 pt-2">
          <button
            onClick={() => setActiveTab('hero')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'hero'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-t-xl'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Layout className="w-4 h-4" />
            <span>Hero & Welcome</span>
          </button>

          <button
            onClick={() => setActiveTab('portals')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'portals'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-t-xl'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Grid className="w-4 h-4" />
            <span>The 4 Action Portals</span>
          </button>

          <button
            onClick={() => setActiveTab('footer')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
              activeTab === 'footer'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-t-xl'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Footer & Legal</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              Loading current text configuration...
            </div>
          ) : (
            <>
              {/* TAB 1: HERO */}
              {activeTab === 'hero' && (
                <div className="space-y-5">
                  <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-2xl flex items-start gap-3 text-xs text-amber-900 dark:text-amber-300">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      These items set the first impression on the root page. Changes update in real-time for all connected visitors.
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Hero Kicker Badge
                        </label>
                        {confirmReset === 'portal.hero_badge' ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-rose-500 font-bold">Reset to default?</span>
                            <button
                              onClick={() => handleResetField('portal.hero_badge')}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500 text-white cursor-pointer"
                            >
                              Yes
                            </button>
                            <button
                              onClick={() => setConfirmReset(null)}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmReset('portal.hero_badge')}
                            className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={formData['portal.hero_badge'] || ''}
                        onChange={(e) => handleFieldChange('portal.hero_badge', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Welcome Headline
                        </label>
                        {confirmReset === 'portal.hero_headline' ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-rose-500 font-bold">Reset to default?</span>
                            <button
                              onClick={() => handleResetField('portal.hero_headline')}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500 text-white cursor-pointer"
                            >
                              Yes
                            </button>
                            <button
                              onClick={() => setConfirmReset(null)}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmReset('portal.hero_headline')}
                            className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={formData['portal.hero_headline'] || ''}
                        onChange={(e) => handleFieldChange('portal.hero_headline', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Hero Subtitle Text
                        </label>
                        {confirmReset === 'portal.hero_subtext' ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-rose-500 font-bold">Reset to default?</span>
                            <button
                              onClick={() => handleResetField('portal.hero_subtext')}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500 text-white cursor-pointer"
                            >
                              Yes
                            </button>
                            <button
                              onClick={() => setConfirmReset(null)}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmReset('portal.hero_subtext')}
                            className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={formData['portal.hero_subtext'] || ''}
                        onChange={(e) => handleFieldChange('portal.hero_subtext', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: THE 4 ACTION PORTALS */}
              {activeTab === 'portals' && (
                <div className="space-y-8">
                  {/* Card 1 */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400">
                        Portal 1: Find Food Trucks (Live Map)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Category Badge Label
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card1_badge'] || ''}
                          onChange={(e) => handleFieldChange('portal.card1_badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Action Title
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card1_title'] || ''}
                          onChange={(e) => handleFieldChange('portal.card1_title', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Explanatory Subtext
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card1_subtext'] || ''}
                          onChange={(e) => handleFieldChange('portal.card1_subtext', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Banner Photo URL
                        </label>
                        <input
                          type="url"
                          value={formData['portal.card1_image'] || ''}
                          onChange={(e) => handleFieldChange('portal.card1_image', e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 2 */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400">
                        Portal 2: Private Party Catering
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Category Badge Label
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card2_badge'] || ''}
                          onChange={(e) => handleFieldChange('portal.card2_badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Action Title
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card2_title'] || ''}
                          onChange={(e) => handleFieldChange('portal.card2_title', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Explanatory Subtext
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card2_subtext'] || ''}
                          onChange={(e) => handleFieldChange('portal.card2_subtext', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Banner Photo URL
                        </label>
                        <input
                          type="url"
                          value={formData['portal.card2_image'] || ''}
                          onChange={(e) => handleFieldChange('portal.card2_image', e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 3 */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400">
                        Portal 3: Public Festival / Rallies
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Category Badge Label
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card3_badge'] || ''}
                          onChange={(e) => handleFieldChange('portal.card3_badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Action Title
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card3_title'] || ''}
                          onChange={(e) => handleFieldChange('portal.card3_title', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Explanatory Subtext
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card3_subtext'] || ''}
                          onChange={(e) => handleFieldChange('portal.card3_subtext', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Banner Photo URL
                        </label>
                        <input
                          type="url"
                          value={formData['portal.card3_image'] || ''}
                          onChange={(e) => handleFieldChange('portal.card3_image', e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 4 */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400">
                        Portal 4: Property Host Onboarding
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Category Badge Label
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card4_badge'] || ''}
                          onChange={(e) => handleFieldChange('portal.card4_badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Action Title
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card4_title'] || ''}
                          onChange={(e) => handleFieldChange('portal.card4_title', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Explanatory Subtext
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card4_subtext'] || ''}
                          onChange={(e) => handleFieldChange('portal.card4_subtext', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Banner Photo URL
                        </label>
                        <input
                          type="url"
                          value={formData['portal.card4_image'] || ''}
                          onChange={(e) => handleFieldChange('portal.card4_image', e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 5 (Register Food Truck) */}
                  <div className="p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-950/20 space-y-3">
                    <div className="flex items-center justify-between border-b border-indigo-200 dark:border-indigo-800 pb-2">
                      <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400">
                        Portal 5: Register My Food Truck (Vendor Onboarding)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Category Badge Label
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card5_badge'] || ''}
                          onChange={(e) => handleFieldChange('portal.card5_badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Action Title
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card5_title'] || ''}
                          onChange={(e) => handleFieldChange('portal.card5_title', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Explanatory Subtext
                        </label>
                        <input
                          type="text"
                          value={formData['portal.card5_subtext'] || ''}
                          onChange={(e) => handleFieldChange('portal.card5_subtext', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Banner Photo URL
                        </label>
                        <input
                          type="url"
                          value={formData['portal.card5_image'] || ''}
                          onChange={(e) => handleFieldChange('portal.card5_image', e.target.value)}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: FOOTER */}
              {activeTab === 'footer' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Footer Vendor/Host Sign In Label
                    </label>
                    <input
                      type="text"
                      value={formData['portal.footer_login'] || ''}
                      onChange={(e) => handleFieldChange('portal.footer_login', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Footer Full Directory Link Label
                    </label>
                    <input
                      type="text"
                      value={formData['portal.footer_explore'] || ''}
                      onChange={(e) => handleFieldChange('portal.footer_explore', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Footer Communities & Cities Served Line
                    </label>
                    <input
                      type="text"
                      value={formData['portal.footer_cities'] || ''}
                      onChange={(e) => handleFieldChange('portal.footer_cities', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {saveSuccess && (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                All changes saved live to database!
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              onClick={handleManualSave}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
