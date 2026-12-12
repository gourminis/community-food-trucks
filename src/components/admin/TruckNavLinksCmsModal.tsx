import React, { useState, useEffect } from 'react';
import { 
  X, Save, RotateCcw, Check, Type, Sparkles, 
  Layers, Edit3, Search, RefreshCw, Eye, EyeOff, ShieldCheck, Settings,
  Truck, Utensils, Calendar, QrCode, Image as ImageIcon,
  Share2, Bell, Star, MessageSquare, BarChart2, UtensilsCrossed, ShieldCheck as ShieldIcon
} from 'lucide-react';
import { 
  siteCopyService, 
  SiteCopyBlock, 
  DEFAULT_SITE_COPY_BLOCKS, 
  NavCategoryConfig, 
  DEFAULT_NAV_CATEGORIES 
} from '../../services/siteCopyService';
import { EditNavStructureModal } from './EditNavStructureModal';

export interface TruckNavLinksCmsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NAV_ITEMS_META = [
  { id: 'analytics', group: 'Financials', defaultTitle: 'Analytics & Trends', defaultDesc: 'Revenue velocity, ticket size & telemetry', icon: BarChart2 },
  { id: 'profile', group: 'Core Operations', defaultTitle: 'Basic Profile', defaultDesc: 'Truck identity, cuisine, phone & home base', icon: Truck },
  { id: 'special-offers', group: 'Core Operations', defaultTitle: 'Special Offers', defaultDesc: 'Promotional banner strip, daily specials & toggle', icon: Sparkles },
  { id: 'qr-sign', group: 'Core Operations', defaultTitle: 'QR Code Studio', defaultDesc: 'Printable window signs & scan analytics', icon: QrCode },
  { id: 'media', group: 'Core Operations', defaultTitle: 'Media & Photos', defaultDesc: 'Logo, hero banner & menu photo vault', icon: ImageIcon },
  { id: 'menu', group: 'Core Operations', defaultTitle: 'Menu Dashboard', defaultDesc: 'Food items, pricing & availability', icon: Utensils },
  { id: 'schedule', group: 'Core Operations', defaultTitle: 'Schedule & Spots', defaultDesc: 'Parking dates, spot bookings & conflict alerts', icon: Calendar },
  { id: 'catering', group: 'Financials', defaultTitle: 'Catering RFPs & Bids', defaultDesc: 'Corporate RFPs, bids & custom quotes', icon: UtensilsCrossed },
  { id: 'compliance', group: 'Support', defaultTitle: 'Compliance Vault', defaultDesc: 'Health permits, commissary proof & insurance', icon: ShieldIcon },
  { id: 'social', group: 'Marketing & CRM', defaultTitle: 'Social Auto-Publisher', defaultDesc: 'Automated social drop announcements', icon: Share2 },
  { id: 'subscribers', group: 'Marketing & CRM', defaultTitle: 'Subscribers & CRM', defaultDesc: 'Diner follower list, email alerts & campaigns', icon: Bell },
  { id: 'messaging', group: 'Marketing & CRM', defaultTitle: 'Live Messenger', defaultDesc: 'Real-time customer & coordinator chat', icon: MessageSquare },
  { id: 'reviews', group: 'Marketing & CRM', defaultTitle: 'Reviews & Rating Sync', defaultDesc: 'Public feedback, ratings & review sync', icon: Star },
];

export function TruckNavLinksCmsModal({ isOpen, onClose }: TruckNavLinksCmsModalProps) {
  const [blocks, setBlocks] = useState<Record<string, SiteCopyBlock>>(DEFAULT_SITE_COPY_BLOCKS);
  const [categories, setCategories] = useState<NavCategoryConfig[]>(DEFAULT_NAV_CATEGORIES);
  const [searchQuery, setSearchQuery] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('all');
  const [isEditNavStructureOpen, setIsEditNavStructureOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const unsubBlocks = siteCopyService.subscribeToAllCopyBlocks((allBlocks) => {
      setBlocks(allBlocks);
    });
    const unsubCats = siteCopyService.subscribeToNavCategories((cats) => {
      setCategories(cats);
    });
    return () => {
      unsubBlocks();
      unsubCats();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUpdateBlock = async (key: string, content: string) => {
    setSavingKey(key);
    try {
      await siteCopyService.updateCopyBlock(key, content);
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

  const handleResetNavBlock = async (itemId: string) => {
    const titleKey = `nav.${itemId}.title`;
    const descKey = `nav.${itemId}.desc`;
    const groupKey = `nav.${itemId}.group`;
    if (confirm(`Reset labels, descriptions, and category group for this tool back to defaults?`)) {
      setSavingKey(titleKey);
      try {
        await siteCopyService.resetCopyBlock(titleKey);
        await siteCopyService.resetCopyBlock(descKey);
        await siteCopyService.resetCopyBlock(groupKey);
        setSavedKeys((prev) => ({ ...prev, [titleKey]: true, [descKey]: true, [groupKey]: true }));
        setTimeout(() => {
          setSavedKeys((prev) => ({ ...prev, [titleKey]: false, [descKey]: false, [groupKey]: false }));
        }, 2000);
      } catch (err) {
        console.error('Failed to reset block:', err);
      } finally {
        setSavingKey(null);
      }
    }
  };

  const filteredItems = NAV_ITEMS_META.filter((item) => {
    const groupKey = `nav.${item.id}.group`;
    const effectiveGroup = blocks[groupKey]?.content || item.group;
    const matchesGroup = activeGroupFilter === 'all' || effectiveGroup === activeGroupFilter;
    const currentTitle = blocks[`nav.${item.id}.title`]?.content || item.defaultTitle;
    const currentDesc = blocks[`nav.${item.id}.desc`]?.content || item.defaultDesc;
    const matchesQuery = 
      currentTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      currentDesc.toLowerCase().includes(searchQuery.toLowerCase()) ||
      effectiveGroup.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesGroup && matchesQuery;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden">
        {/* MODAL HEADER */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-100">Truck Management Tools CRM Customizer</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Global CMS Sync
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Customize titles, descriptions, and category groups for Truck Management Tools. Changes update live in real time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SEARCH AND FILTER BAR */}
        <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {['all', ...categories.map(c => c.name)].map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setActiveGroupFilter(grp)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeGroupFilter === grp
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {grp === 'all' ? 'All 12 Tools' : grp}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsEditNavStructureOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Edit Navigation Structure</span>
            </button>

            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search nav link copy..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-800/80 border border-slate-700/80 rounded-xl text-xs font-medium text-slate-100 placeholder-slate-500 outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 scrollbar-thin scrollbar-thumb-slate-800">
          {filteredItems.map((item) => {
            const Icon = item.icon;
            const titleKey = `nav.${item.id}.title`;
            const descKey = `nav.${item.id}.desc`;
            const groupKey = `nav.${item.id}.group`;
            const visKey = `nav.${item.id}.visible`;
            
            const currentTitle = blocks[titleKey]?.content ?? item.defaultTitle;
            const currentDesc = blocks[descKey]?.content ?? item.defaultDesc;
            const currentGroup = blocks[groupKey]?.content ?? item.group;
            const isVisible = blocks[visKey]?.content !== 'false';

            const isTitleSaved = savedKeys[titleKey];
            const isDescSaved = savedKeys[descKey];
            const isGroupSaved = savedKeys[groupKey];
            const isSaving = savingKey === titleKey || savingKey === descKey || savingKey === groupKey || savingKey === visKey;

            return (
              <div
                key={item.id}
                className={`border rounded-2xl p-4 space-y-3 transition-colors ${
                  !isVisible
                    ? 'bg-slate-950/70 border-slate-800 opacity-70'
                    : 'bg-slate-800/50 border-slate-700/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${isVisible ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold block ${isVisible ? 'text-slate-200' : 'text-slate-400 line-through'}`}>{item.defaultTitle}</span>
                        {!isVisible && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">
                            Hidden
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-amber-400 font-medium">Deep Link ID: {item.id}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const newVis = isVisible ? 'false' : 'true';
                        setBlocks((prev) => ({
                          ...prev,
                          [visKey]: { ...prev[visKey], id: visKey, content: newVis, section: 'general', label: `Nav Link: ${item.defaultTitle} Visibility` }
                        }));
                        handleUpdateBlock(visKey, newVis);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                        isVisible
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'
                          : 'bg-red-500/20 text-red-300 border-red-500/30 hover:bg-red-500/30'
                      }`}
                      title={isVisible ? 'Click to hide tool' : 'Click to show tool'}
                    >
                      {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{isVisible ? 'Visible' : 'Hidden'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleResetNavBlock(item.id)}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border border-slate-700"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  {/* Category Group Selector */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Assign Category Group
                    </label>
                    <div className="relative">
                      <select
                        value={currentGroup}
                        onChange={(e) => {
                          const newGrp = e.target.value;
                          setBlocks((prev) => ({
                            ...prev,
                            [groupKey]: { ...prev[groupKey], id: groupKey, content: newGrp, section: 'general', label: `Nav Link: ${item.defaultTitle} Category Group` }
                          }));
                          handleUpdateBlock(groupKey, newGrp);
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name} {!c.visible ? '(Hidden)' : ''}
                          </option>
                        ))}
                      </select>
                      {isGroupSaved && (
                        <span className="text-[9px] text-emerald-400 font-bold block mt-1">Group Updated!</span>
                      )}
                    </div>
                  </div>

                  {/* Title Editor */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Custom Tool Title
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={currentTitle}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBlocks((prev) => ({
                            ...prev,
                            [titleKey]: { ...prev[titleKey], id: titleKey, content: val, section: 'general', label: `Nav Link: ${item.defaultTitle} Title` }
                          }));
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-semibold text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 pr-20"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateBlock(titleKey, currentTitle)}
                        className="absolute right-1.5 top-1.5 px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        {isTitleSaved ? 'Saved!' : 'Save Title'}
                      </button>
                    </div>
                  </div>

                  {/* Subtitle Editor */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Custom Subtitle
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={currentDesc}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBlocks((prev) => ({
                            ...prev,
                            [descKey]: { ...prev[descKey], id: descKey, content: val, section: 'general', label: `Nav Link: ${item.defaultTitle} Description` }
                          }));
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-medium text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 pr-20"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateBlock(descKey, currentDesc)}
                        className="absolute right-1.5 top-1.5 px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[10px] font-extrabold transition-colors cursor-pointer"
                      >
                        {isDescSaved ? 'Saved!' : 'Save Subtitle'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Changes persist immediately to Firestore and update all live client listeners.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl transition-colors cursor-pointer"
          >
            Done Editing
          </button>
        </div>
      </div>

      <EditNavStructureModal
        isOpen={isEditNavStructureOpen}
        onClose={() => setIsEditNavStructureOpen(false)}
      />
    </div>
  );
}
