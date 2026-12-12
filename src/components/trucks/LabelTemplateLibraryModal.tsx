import React, { useState } from 'react';
import { 
  X, Search, Sparkles, Plus, Tag, Check, Calendar, Clock, Filter, Layers, ArrowRight, ShieldCheck, FileText, QrCode
} from 'lucide-react';
import { PRESET_LABEL_TEMPLATES, LabelTemplatePreset, buildLabelFromPreset } from '../../data/labelTemplateLibrary';
import { SingleVectorLabel } from './VectorLabelCanvas';
import { KitchenLabel } from '../../services/kitchenLabelService';

interface LabelTemplateLibraryModalProps {
  truckId: string;
  truckName: string;
  truckLogo?: string;
  onClose: () => void;
  onSelectPreset: (labelData: Partial<KitchenLabel> & { truckId: string; name: string }) => void;
  onStartBlank: () => void;
}

export type CategoryFilter = 'all' | 'prep' | 'food' | 'qr';

export const LabelTemplateLibraryModal: React.FC<LabelTemplateLibraryModalProps> = ({
  truckId,
  truckName,
  truckLogo,
  onClose,
  onSelectPreset,
  onStartBlank
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');

  const filteredTemplates = PRESET_LABEL_TEMPLATES.filter((tpl) => {
    const matchesCat = activeCategory === 'all' || tpl.category === activeCategory;
    const matchesSearch =
      tpl.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tpl.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tpl.foodItemName && tpl.foodItemName.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-white">
        
        {/* Top Header */}
        <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900/90 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <span>Pre-Saved Label Template Library</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select a pre-configured template to auto-fill dates, shelf life, and storage temp instantly.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onStartBlank}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center space-x-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-slate-400" />
              <span>Start Blank Scratch</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/50 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {/* Category Tabs */}
          <div className="flex items-center bg-slate-900 p-1 border border-slate-800 rounded-2xl w-full sm:w-auto">
            {[
              { id: 'all', label: 'All Presets', icon: Layers },
              { id: 'prep', label: 'Food Prep Safety', icon: ShieldCheck },
              { id: 'food', label: 'Menu & Ingredients', icon: FileText },
              { id: 'qr', label: 'QR Links', icon: QrCode }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id as CategoryFilter)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-md font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prep, meats, dairy, sauces..."
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
            />
          </div>
        </div>

        {/* Templates Grid Container */}
        <div className="flex-1 p-6 overflow-y-auto scrollbar-thin">
          {filteredTemplates.length === 0 ? (
            <div className="text-center py-12 text-slate-500 space-y-3">
              <Tag className="w-10 h-10 mx-auto opacity-40 text-slate-400" />
              <p className="text-sm font-bold">No templates match your search criteria.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="text-xs text-emerald-400 hover:underline"
              >
                Reset filters and view all presets
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((preset) => {
                const previewLabel = buildLabelFromPreset(preset, truckId, truckName, truckLogo) as KitchenLabel;

                return (
                  <div
                    key={preset.id}
                    onClick={() => {
                      onSelectPreset(buildLabelFromPreset(preset, truckId, truckName, truckLogo));
                      onClose();
                    }}
                    className="group bg-slate-950 border border-slate-800 hover:border-emerald-500/60 rounded-2xl p-4 transition-all duration-200 hover:shadow-xl cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      {/* Header Badge */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg text-[10px] font-mono font-bold uppercase">
                          {preset.category === 'prep'
                            ? `${preset.shelfLifeDays || 3}-Day Prep`
                            : preset.category === 'food'
                            ? 'Menu Item'
                            : 'QR Code Promo'}
                        </span>

                        <span className="text-[10px] font-mono text-emerald-400">
                          Avery 5160 (30-Up)
                        </span>
                      </div>

                      <h3 className="font-black text-sm text-white group-hover:text-emerald-300 transition leading-snug">
                        {preset.title}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">
                        {preset.description}
                      </p>

                      {/* Vector Canvas Thumbnail Box */}
                      <div className="p-2 bg-white rounded-xl my-3 shadow-inner overflow-hidden flex items-center justify-center">
                        <SingleVectorLabel
                          label={previewLabel}
                          truckName={truckName}
                          truckLogo={truckLogo}
                          className="w-full shadow-none"
                        />
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-xs font-bold text-emerald-400 group-hover:text-emerald-300">
                      <span>Auto-Fill Editor</span>
                      <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between shrink-0 text-xs text-slate-400">
          <span>{filteredTemplates.length} Starter Templates Available</span>
          <button
            type="button"
            onClick={onStartBlank}
            className="text-emerald-400 hover:underline font-bold"
          >
            Or start from blank scratch template →
          </button>
        </div>

      </div>
    </div>
  );
};
