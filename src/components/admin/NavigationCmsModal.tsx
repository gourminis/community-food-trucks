import React, { useState, useEffect } from 'react';
import { 
  X, Save, RotateCcw, Check, Type, Edit3, Sparkles, 
  ArrowUp, ArrowDown, GripVertical, Eye, EyeOff, 
  MapPin, Truck, Building, Calendar, MessageSquare, Store, Radio, UtensilsCrossed
} from 'lucide-react';
import { cmsService, NavigationCmsConfig, NavItemConfig, DEFAULT_NAVIGATION_CMS, DEFAULT_NAV_ITEMS } from '../../services/cmsService';

interface NavigationCmsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AVAILABLE_ICONS = [
  { name: 'MapPin', label: 'Map Pin', icon: MapPin },
  { name: 'Truck', label: 'Truck', icon: Truck },
  { name: 'Building', label: 'Spot / Building', icon: Building },
  { name: 'Calendar', label: 'Calendar', icon: Calendar },
  { name: 'MessageSquare', label: 'Chat / Feed', icon: MessageSquare },
  { name: 'Store', label: 'Store / Market', icon: Store },
  { name: 'Radio', label: 'Broadcast Radio', icon: Radio },
  { name: 'Sparkles', label: 'Sparkles', icon: Sparkles },
  { name: 'UtensilsCrossed', label: 'Utensils', icon: UtensilsCrossed },
];

export function NavigationCmsModal({ isOpen, onClose }: NavigationCmsModalProps) {
  const [config, setConfig] = useState<NavigationCmsConfig>(DEFAULT_NAVIGATION_CMS);
  const [items, setItems] = useState<NavItemConfig[]>(DEFAULT_NAV_ITEMS);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = cmsService.subscribeToNavigationCms((navConfig) => {
      setConfig(navConfig);
      if (Array.isArray(navConfig.navItems) && navConfig.navItems.length > 0) {
        setItems(navConfig.navItems);
      } else {
        setItems(DEFAULT_NAV_ITEMS);
      }
    });
    return () => unsubscribe();
  }, [isOpen]);

  if (!isOpen) return null;

  // Move item UP
  const moveUp = (index: number) => {
    if (index === 0) return;
    const newItems = [...items];
    const temp = newItems[index - 1];
    newItems[index - 1] = newItems[index];
    newItems[index] = temp;
    setItems(newItems);
  };

  // Move item DOWN
  const moveDown = (index: number) => {
    if (index === items.length - 1) return;
    const newItems = [...items];
    const temp = newItems[index + 1];
    newItems[index + 1] = newItems[index];
    newItems[index] = temp;
    setItems(newItems);
  };

  // Toggle item visibility
  const toggleVisibility = (index: number) => {
    const newItems = [...items];
    newItems[index].visible = !newItems[index].visible;
    setItems(newItems);
  };

  // Update specific field on item
  const updateItem = (index: number, field: keyof NavItemConfig, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await cmsService.updateNavigationCms({
        ...config,
        navItems: items,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error('Failed to update navigation CMS:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (confirm('Reset navigation layout and labels back to system defaults?')) {
      setLoading(true);
      try {
        await cmsService.updateNavigationCms(DEFAULT_NAVIGATION_CMS);
        setConfig(DEFAULT_NAVIGATION_CMS);
        setItems(DEFAULT_NAV_ITEMS);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } catch (err) {
        console.error('Failed to reset navigation CMS:', err);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 space-y-6 overflow-hidden max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white leading-tight flex items-center gap-2">
                <span>Navigation Re-Order & CMS Editor</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  Super Admin
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Drag or use arrows to re-order navigation buttons in real time
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="space-y-5 overflow-y-auto pr-1 flex-1">
          
          {/* Brand Header Copy */}
          <div className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-indigo-500" />
              <span>Brand Logo & Header Titles</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Brand Title
                </label>
                <input
                  type="text"
                  value={config.brandTitle}
                  onChange={(e) => setConfig({ ...config, brandTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="e.g. Bellevue Food Trucks"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Brand Subtitle
                </label>
                <input
                  type="text"
                  value={config.brandSubtitle}
                  onChange={(e) => setConfig({ ...config, brandSubtitle: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="e.g. Street Food Collective"
                  required
                />
              </div>
            </div>
          </div>

          {/* Re-orderable Nav Items List */}
          <div className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>Re-Order Navigation Tabs ({items.length})</span>
              </h3>
              <span className="text-[10px] text-slate-400 font-medium">
                Top 5 active items display in mobile bottom bar
              </span>
            </div>

            <div className="space-y-2.5">
              {items.map((item, index) => {
                const IconComp = AVAILABLE_ICONS.find(i => i.name === item.icon)?.icon || MapPin;

                return (
                  <div
                    key={item.id}
                    className={`p-3 bg-white dark:bg-slate-900 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center gap-3 shadow-2xs ${
                      !item.visible 
                        ? 'opacity-60 border-slate-200 dark:border-slate-800 bg-slate-100/50' 
                        : 'border-slate-200/90 dark:border-slate-700'
                    }`}
                  >
                    {/* Drag Handle & Order Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-slate-400 cursor-grab p-1" title="Drag Handle">
                        <GripVertical className="w-4 h-4" />
                      </div>

                      <span className="w-5 h-5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black text-[10px] flex items-center justify-center">
                        {index + 1}
                      </span>

                      {/* Move UP / Move DOWN buttons */}
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveUp(index)}
                          disabled={index === 0}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDown(index)}
                          disabled={index === items.length - 1}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Desktop & Mobile Label Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-w-0">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                          Desktop Label
                        </label>
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) => updateItem(index, 'label', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                          Mobile Short Label
                        </label>
                        <input
                          type="text"
                          value={item.shortLabel}
                          onChange={(e) => updateItem(index, 'shortLabel', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                          required
                        />
                      </div>
                    </div>

                    {/* Icon Picker & Visibility Switch */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      {/* Icon Selector Dropdown */}
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl text-indigo-600 dark:text-indigo-400">
                          <IconComp className="w-4 h-4" />
                        </div>
                        <select
                          value={item.icon}
                          onChange={(e) => updateItem(index, 'icon', e.target.value)}
                          className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200"
                        >
                          {AVAILABLE_ICONS.map((i) => (
                            <option key={i.name} value={i.name}>
                              {i.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Visibility Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleVisibility(index)}
                        className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          item.visible
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                        }`}
                        title={item.visible ? 'Visible in Navigation' : 'Hidden from Navigation'}
                      >
                        {item.visible ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                        <span className="hidden sm:inline text-[11px]">{item.visible ? 'Visible' : 'Hidden'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset System Defaults</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-black shadow-md transition-all cursor-pointer"
              >
                {saved ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>Saved Live!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{loading ? 'Saving Layout...' : 'Save Re-Order'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default NavigationCmsModal;
