import React, { useState } from 'react';
import { X, Plus, Trash2, CheckCircle2, Utensils, RotateCcw } from 'lucide-react';
import { CravingPreset } from '../../types';

export const DEFAULT_CRAVING_PRESETS: CravingPreset[] = [
  { id: 'All', label: 'All Cravings', icon: '✨', categoryKeyword: 'All', bgClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { id: 'Tacos', label: 'Tacos & Mexican', icon: '🌮', categoryKeyword: 'taco', bgClass: 'bg-orange-500/10 text-orange-700 dark:text-orange-300' },
  { id: 'Burgers', label: 'Smash Burgers & BBQ', icon: '🍔', categoryKeyword: 'burger', bgClass: 'bg-red-500/10 text-red-700 dark:text-red-300' },
  { id: 'Pizza', label: 'Woodfired Pizza', icon: '🍕', categoryKeyword: 'pizza', bgClass: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-300' },
  { id: 'Asian', label: 'Asian & Boba', icon: '🍱', categoryKeyword: 'asian', bgClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { id: 'Sweets', label: 'Ice Cream & Sweets', icon: '🍦', categoryKeyword: 'dessert', bgClass: 'bg-pink-500/10 text-pink-700 dark:text-pink-300' },
  { id: 'Coffee', label: 'Coffee & Pastries', icon: '☕', categoryKeyword: 'coffee', bgClass: 'bg-amber-700/10 text-amber-800 dark:text-amber-200' },
  { id: 'Healthy', label: 'Fresh & Healthy', icon: '🥗', categoryKeyword: 'vegan', bgClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-300' },
];

interface CravingPresetEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  presets: CravingPreset[];
  onSavePresets: (updated: CravingPreset[]) => void;
}

export function CravingPresetEditorModal({
  isOpen,
  onClose,
  presets,
  onSavePresets,
}: CravingPresetEditorModalProps) {
  const [items, setItems] = useState<CravingPreset[]>(() => presets.length > 0 ? presets : DEFAULT_CRAVING_PRESETS);
  const [newLabel, setNewLabel] = useState('');
  const [newIcon, setNewIcon] = useState('🍿');
  const [newKeyword, setNewKeyword] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;

    const newItem: CravingPreset = {
      id: newLabel.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now(),
      label: newLabel.trim(),
      icon: newIcon || '😋',
      categoryKeyword: newKeyword.trim() || newLabel.toLowerCase(),
      bgClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
    };

    const updated = [...items, newItem];
    setItems(updated);
    setNewLabel('');
    setNewKeyword('');
    setNewIcon('🍿');
  };

  const handleDeleteItem = (id: string) => {
    if (id === 'All') return; // Cannot delete All
    const updated = items.filter(item => item.id !== id);
    setItems(updated);
  };

  const handleResetDefaults = () => {
    setItems(DEFAULT_CRAVING_PRESETS);
  };

  const handleSave = () => {
    onSavePresets(items);
    setSuccessMsg('Craving presets updated successfully!');
    setTimeout(() => {
      setSuccessMsg(null);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-2xl shadow-xs">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Customize Craving Mood Presets
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add, edit, or reorder food craving filter chips on the Locations page.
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

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          
          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-2xl flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Add Form */}
          <form onSubmit={handleAddItem} className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
            <h3 className="text-xs font-black uppercase text-slate-600 dark:text-slate-300">
              Add Custom Craving Mood
            </h3>

            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-3">
                <input
                  type="text"
                  value={newIcon}
                  onChange={(e) => setNewIcon(e.target.value)}
                  maxLength={4}
                  placeholder="Emoji"
                  className="w-full text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 text-sm"
                />
              </div>

              <div className="col-span-9">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  required
                  placeholder="Craving Name (e.g. Seafood & Oysters)"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                placeholder="Category Keyword match (e.g. seafood, fish, oyster)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={!newLabel.trim()}
              className="w-full py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Craving Category</span>
            </button>
          </form>

          {/* Existing Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-slate-400">
              <span>Active Craving Presets ({items.length})</span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer font-bold"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {items.map(item => (
                <div
                  key={item.id}
                  className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between text-xs gap-2"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-base">{item.icon}</span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">{item.label}</span>
                    <span className="text-[10px] text-slate-400">({item.categoryKeyword})</span>
                  </div>

                  {item.id !== 'All' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs cursor-pointer shadow-xs"
          >
            Save Craving Presets
          </button>
        </div>
      </div>
    </div>
  );
}
