import React, { useState, useEffect } from 'react';
import { 
  Type, Edit3, Save, RotateCcw, Search, Check, Sparkles, 
  Home, UtensilsCrossed, Store, MessageSquare, MapPin, AlignLeft, ShieldCheck, Layers, Settings
} from 'lucide-react';
import { siteCopyService, SiteCopyBlock, DEFAULT_SITE_COPY_BLOCKS } from '../../services/siteCopyService';
import { TruckNavLinksCmsModal } from './TruckNavLinksCmsModal';
import { EditNavStructureModal } from './EditNavStructureModal';

export function SiteCopyCmsStudio() {
  const [blocks, setBlocks] = useState<Record<string, SiteCopyBlock>>(DEFAULT_SITE_COPY_BLOCKS);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('all');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [isNavModalOpen, setIsNavModalOpen] = useState(false);
  const [isNavStructureModalOpen, setIsNavStructureModalOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = siteCopyService.subscribeToAllCopyBlocks((allBlocks) => {
      if (allBlocks && typeof allBlocks === 'object') {
        setBlocks(allBlocks);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleUpdateBlock = async (key: string, newContent: string) => {
    if (!key) return;
    setSavingKey(key);
    try {
      await siteCopyService.updateCopyBlock(key, newContent || '');
      setSavedKeys((prev) => ({ ...prev, [key]: true }));
      setTimeout(() => {
        setSavedKeys((prev) => ({ ...prev, [key]: false }));
      }, 2000);
    } catch (err) {
      console.error(`Failed to update copy block ${key}:`, err);
    } finally {
      setSavingKey(null);
    }
  };

  const handleResetBlock = async (key: string) => {
    if (!key) return;
    if (confirm('Reset this copy block back to system default?')) {
      setSavingKey(key);
      try {
        await siteCopyService.resetCopyBlock(key);
        setSavedKeys((prev) => ({ ...prev, [key]: true }));
        setTimeout(() => {
          setSavedKeys((prev) => ({ ...prev, [key]: false }));
        }, 2000);
      } catch (err) {
        console.error(`Failed to reset copy block ${key}:`, err);
      } finally {
        setSavingKey(null);
      }
    }
  };

  const blockList = Object.values(blocks || {}).filter((b): b is SiteCopyBlock => Boolean(b && typeof b === 'object' && b.id));

  const filteredBlocks = blockList.filter((block) => {
    if (!block) return false;
    const matchesSection = activeSectionFilter === 'all' || block.section === activeSectionFilter;
    const contentStr = (block.content || '').toLowerCase();
    const labelStr = (block.label || '').toLowerCase();
    const idStr = (block.id || '').toLowerCase();
    const query = (searchQuery || '').toLowerCase();
    
    const matchesQuery =
      labelStr.includes(query) ||
      idStr.includes(query) ||
      contentStr.includes(query);
    return matchesSection && matchesQuery;
  });

  const sectionTabs = [
    { id: 'all', label: 'All Copy Blocks', icon: AlignLeft },
    { id: 'general', label: 'Truck Nav Links', icon: Layers },
    { id: 'home', label: 'Homepage & Hero', icon: Home },
    { id: 'catering', label: 'Catering & Bidding', icon: UtensilsCrossed },
    { id: 'marketplace', label: 'Vendor Marketplace', icon: Store },
    { id: 'community', label: 'Community Feed', icon: MessageSquare },
    { id: 'footer', label: 'Footer & Disclaimer', icon: MapPin },
  ];

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-indigo-900/50">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              <span>Platform-Wide Copy Engine</span>
            </span>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
              Site Copy CMS Studio
            </h2>
            <p className="text-xs text-indigo-200/80 max-w-2xl leading-relaxed">
              Edit headlines, subheadings, callouts, and footer disclaimers across the entire Bellevue food truck platform live in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsNavStructureModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Edit Navigation Structure</span>
            </button>
            <button
              type="button"
              onClick={() => setIsNavModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Truck Nav CRM Customizer</span>
            </button>
            <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 text-white border border-white/10 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Super Admin Master Access</span>
            </span>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Section Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {sectionTabs.map((tab) => {
              const IconComp = tab.icon;
              const isActive = activeSectionFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveSectionFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search copy blocks..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Copy Blocks Form Cards */}
      <div className="space-y-4">
        {filteredBlocks.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
            <Type className="w-8 h-8 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Copy Blocks Found</p>
            <p className="text-xs text-slate-500 mt-0.5">Try clearing your search query or switching section filters.</p>
          </div>
        ) : (
          filteredBlocks.map((block) => {
            if (!block || !block.id) return null;
            const isSaved = Boolean(savedKeys[block.id]);
            const isSaving = savingKey === block.id;
            const content = block.content || '';
            const label = block.label || block.id;
            const section = block.section || 'general';

            return (
              <div
                key={block.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                      {section}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {label}
                    </h3>
                  </div>

                  <span className="text-[10px] font-mono text-slate-400">
                    ID: {block.id}
                  </span>
                </div>

                {/* Content Editor */}
                <div>
                  {content.length > 80 ? (
                    <textarea
                      value={content}
                      onChange={(e) =>
                        setBlocks((prev) => ({
                          ...prev,
                          [block.id]: { ...block, content: e.target.value },
                        }))
                      }
                      rows={3}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  ) : (
                    <input
                      type="text"
                      value={content}
                      onChange={(e) =>
                        setBlocks((prev) => ({
                          ...prev,
                          [block.id]: { ...block, content: e.target.value },
                        }))
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  )}
                </div>

                {/* Bottom Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleResetBlock(block.id)}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Default</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateBlock(block.id, content)}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-black shadow-2xs transition-all cursor-pointer"
                  >
                    {isSaved ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Updated Live!</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSaving ? 'Saving...' : 'Save Block'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <TruckNavLinksCmsModal
        isOpen={isNavModalOpen}
        onClose={() => setIsNavModalOpen(false)}
      />

      <EditNavStructureModal
        isOpen={isNavStructureModalOpen}
        onClose={() => setIsNavStructureModalOpen(false)}
      />
    </div>
  );
}

export default SiteCopyCmsStudio;
