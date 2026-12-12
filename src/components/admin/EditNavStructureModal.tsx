import React, { useState, useEffect } from 'react';
import { 
  X, Save, RotateCcw, Check, Plus, Trash2, Edit3, Eye, EyeOff,
  ArrowUp, ArrowDown, GripVertical, ShieldCheck, Sparkles, Layers,
  Truck, Share2, BarChart2, ShieldCheck as ShieldIcon, Utensils, Calendar, QrCode,
  Image as ImageIcon, Bell, Star, MessageSquare, UtensilsCrossed, Settings, DollarSign,
  Users, Mail, Compass, Zap, Folder, CheckCircle, HelpCircle, ChevronDown, ChevronUp, ChevronRight,
  Package, FileText, Tag, Printer
} from 'lucide-react';
import { siteCopyService, NavCategoryConfig, DEFAULT_NAV_CATEGORIES, SiteCopyBlock, DEFAULT_SITE_COPY_BLOCKS } from '../../services/siteCopyService';
import { dashboardLayoutService } from '../../services/dashboardLayoutService';
import { useAuth } from '../../firebase';

export interface EditNavStructureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CATEGORY_ICON_OPTIONS = [
  { name: 'Truck', label: 'Truck / Fleet', icon: Truck },
  { name: 'Share2', label: 'Share / Social', icon: Share2 },
  { name: 'BarChart2', label: 'Analytics / Charts', icon: BarChart2 },
  { name: 'ShieldCheck', label: 'Shield / Compliance', icon: ShieldIcon },
  { name: 'Utensils', label: 'Utensils / Food', icon: Utensils },
  { name: 'Calendar', label: 'Calendar / Schedule', icon: Calendar },
  { name: 'QrCode', label: 'QR Code', icon: QrCode },
  { name: 'Image', label: 'Media / Photos', icon: ImageIcon },
  { name: 'Bell', label: 'Bell / Subscriptions', icon: Bell },
  { name: 'Star', label: 'Star / Reviews', icon: Star },
  { name: 'MessageSquare', label: 'Chat / Messenger', icon: MessageSquare },
  { name: 'UtensilsCrossed', label: 'Catering / RFPs', icon: UtensilsCrossed },
  { name: 'Settings', label: 'Settings / System', icon: Settings },
  { name: 'DollarSign', label: 'Financials / Revenue', icon: DollarSign },
  { name: 'Users', label: 'Users / CRM', icon: Users },
  { name: 'Mail', label: 'Mail / Outreach', icon: Mail },
  { name: 'Layers', label: 'Layers / Tools', icon: Layers },
  { name: 'Compass', label: 'Compass / Explore', icon: Compass },
  { name: 'Zap', label: 'Zap / Automated', icon: Zap },
  { name: 'Folder', label: 'Folder / Vault', icon: Folder },
  { name: 'Package', label: 'Package / Bundles', icon: Package },
  { name: 'FileText', label: 'Invoice / Documents', icon: FileText },
  { name: 'Tag', label: 'Tag / Labels', icon: Tag },
];

export const MASTER_NAV_TOOLS = [
  { id: 'profile', defaultGroup: 'Core Operations', defaultTitle: 'Basic Profile', defaultDesc: 'Truck identity, cuisine, phone & home base', icon: Truck },
  { id: 'special-offers', defaultGroup: 'Core Operations', defaultTitle: 'Special Offers', defaultDesc: 'Promotional banner strip, daily specials & toggle', icon: Sparkles },
  { id: 'menu', defaultGroup: 'Core Operations', defaultTitle: 'Menu Dashboard', defaultDesc: 'Food items, pricing & availability', icon: Utensils },
  { id: 'menu-packages', defaultGroup: 'Core Operations', defaultTitle: 'Manage Menu Packages', defaultDesc: 'Catering packages, set meal bundles & bulk event options', icon: Package },
  { id: 'schedule', defaultGroup: 'Core Operations', defaultTitle: 'Schedule & Spots', defaultDesc: 'Parking dates, spot bookings & conflict alerts', icon: Calendar },
  { id: 'qr-sign', defaultGroup: 'Core Operations', defaultTitle: 'QR Code Studio', defaultDesc: 'Printable window signs & scan analytics', icon: QrCode },
  { id: 'media', defaultGroup: 'Core Operations', defaultTitle: 'Media & Photos', defaultDesc: 'Logo, hero banner & menu photo vault', icon: ImageIcon },
  { id: 'label-studio', defaultGroup: 'Core Operations', defaultTitle: 'Label Studio', defaultDesc: 'Printable food labels, ingredient stickers & QR barcodes', icon: Tag },
  { id: 'social', defaultGroup: 'Marketing & CRM', defaultTitle: 'Social Auto-Publisher', defaultDesc: 'Automated social drop announcements', icon: Share2 },
  { id: 'subscribers', defaultGroup: 'Marketing & CRM', defaultTitle: 'Subscribers & CRM', defaultDesc: 'Diner follower list, email alerts & campaigns', icon: Bell },
  { id: 'reviews', defaultGroup: 'Marketing & CRM', defaultTitle: 'Reviews & Rating Sync', defaultDesc: 'Public feedback, ratings & review sync', icon: Star },
  { id: 'messaging', defaultGroup: 'Marketing & CRM', defaultTitle: 'Live Messenger', defaultDesc: 'Real-time customer & coordinator chat', icon: MessageSquare },
  { id: 'analytics', defaultGroup: 'Financials', defaultTitle: 'Analytics & Trends', defaultDesc: 'Revenue velocity, ticket size & telemetry', icon: BarChart2 },
  { id: 'catering', defaultGroup: 'Financials', defaultTitle: 'Catering RFPs & Bids', defaultDesc: 'Corporate RFPs, bids & custom quotes', icon: UtensilsCrossed },
  { id: 'invoice-branding', defaultGroup: 'Financials', defaultTitle: 'Invoice Branding', defaultDesc: 'Custom invoice templates, payment terms & logo styling', icon: FileText },
  { id: 'compliance', defaultGroup: 'Support', defaultTitle: 'Compliance Vault', defaultDesc: 'Health permits, commissary proof & insurance', icon: ShieldIcon },
];

export function getCategoryIconComponent(iconName: string) {
  const found = CATEGORY_ICON_OPTIONS.find((opt) => opt.name === iconName);
  return found ? found.icon : Layers;
}

export function EditNavStructureModal({ isOpen, onClose }: EditNavStructureModalProps) {
  const [categories, setCategories] = useState<NavCategoryConfig[]>(DEFAULT_NAV_CATEGORIES);
  const [blocks, setBlocks] = useState<Record<string, SiteCopyBlock>>(DEFAULT_SITE_COPY_BLOCKS);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('Layers');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Drag and Drop States
  const [draggedCategoryIndex, setDraggedCategoryIndex] = useState<number | null>(null);
  const [dragOverCategoryIndex, setDragOverCategoryIndex] = useState<number | null>(null);
  const [draggedSubLinkId, setDraggedSubLinkId] = useState<string | null>(null);
  const [dragOverCategoryName, setDragOverCategoryName] = useState<string | null>(null);

  const { currentUser } = useAuth();
  const navUserId = currentUser?.uid || 'default_admin';
  const [customSubLinkOrder, setCustomSubLinkOrder] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const unsubCats = siteCopyService.subscribeToNavCategories((cats) => {
      setCategories(cats);
    });
    const unsubBlocks = siteCopyService.subscribeToAllCopyBlocks((allBlocks) => {
      setBlocks(allBlocks);
    });
    dashboardLayoutService.getUserCustomSubLinkOrder(navUserId).then((saved) => {
      if (saved && Array.isArray(saved) && saved.length > 0) {
        setCustomSubLinkOrder(saved);
      }
    });
    return () => {
      unsubCats();
      unsubBlocks();
    };
  }, [isOpen, navUserId]);

  if (!isOpen) return null;

  const handleMoveSubLink = (toolId: string, direction: 'up' | 'down', groupSubLinks: typeof MASTER_NAV_TOOLS) => {
    const itemIdsInGroup = groupSubLinks.map(i => i.id);
    const currentIndex = itemIdsInGroup.indexOf(toolId);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= itemIdsInGroup.length) return;

    const reorderedGroup = [...itemIdsInGroup];
    const [movedId] = reorderedGroup.splice(currentIndex, 1);
    reorderedGroup.splice(targetIndex, 0, movedId);

    const allBaseIds = MASTER_NAV_TOOLS.map(t => t.id);
    const currentFullOrder = customSubLinkOrder.length > 0 ? [...customSubLinkOrder] : [...allBaseIds];

    const groupSet = new Set(itemIdsInGroup);
    let insertIndex = currentFullOrder.findIndex(id => groupSet.has(id));
    if (insertIndex === -1) insertIndex = 0;

    const remainingOrder = currentFullOrder.filter(id => !groupSet.has(id));
    remainingOrder.splice(insertIndex, 0, ...reorderedGroup);

    setCustomSubLinkOrder(remainingOrder);
    dashboardLayoutService.saveUserCustomSubLinkOrder(navUserId, remainingOrder);
  };

  const handleSaveCategories = async (updatedCategories: NavCategoryConfig[]) => {
    setLoading(true);
    try {
      await siteCopyService.updateNavCategories(updatedCategories);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error('Failed to update navigation categories:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleVisibility = (id: string) => {
    const updated = categories.map((cat) =>
      cat.id === id ? { ...cat, visible: !cat.visible } : cat
    );
    setCategories(updated);
    handleSaveCategories(updated);
  };

  const handleUpdateName = (id: string, newName: string) => {
    const updated = categories.map((cat) =>
      cat.id === id ? { ...cat, name: newName } : cat
    );
    setCategories(updated);
  };

  const handleUpdateIcon = (id: string, newIcon: string) => {
    const updated = categories.map((cat) =>
      cat.id === id ? { ...cat, icon: newIcon } : cat
    );
    setCategories(updated);
    handleSaveCategories(updated);
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const updated = [...categories];
    const temp = updated[index - 1];
    updated[index - 1] = updated[index];
    updated[index] = temp;
    const reordered = updated.map((cat, idx) => ({ ...cat, order: idx }));
    setCategories(reordered);
    handleSaveCategories(reordered);
  };

  const handleMoveDown = (index: number) => {
    if (index === categories.length - 1) return;
    const updated = [...categories];
    const temp = updated[index + 1];
    updated[index + 1] = updated[index];
    updated[index] = temp;
    const reordered = updated.map((cat, idx) => ({ ...cat, order: idx }));
    setCategories(reordered);
    handleSaveCategories(reordered);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    const newId = `cat-${Date.now()}`;
    const newCat: NavCategoryConfig = {
      id: newId,
      name: newCategoryName.trim(),
      icon: newCategoryIcon,
      visible: true,
      order: categories.length,
    };

    const updated = [...categories, newCat];
    setCategories(updated);
    setNewCategoryName('');
    handleSaveCategories(updated);
  };

  const handleDeleteCategory = (id: string) => {
    if (categories.length <= 1) {
      alert('You must keep at least one category.');
      return;
    }
    const updated = categories.filter((cat) => cat.id !== id);
    setCategories(updated);
    setConfirmDeleteId(null);
    handleSaveCategories(updated);
  };

  const handleResetToDefaults = async () => {
    if (confirm('Reset navigation categories back to original platform defaults?')) {
      setLoading(true);
      try {
        await siteCopyService.resetNavCategories();
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } catch (err) {
        console.error('Failed to reset categories:', err);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleToggleSubLinkVisibility = async (toolId: string) => {
    const visKey = `nav.${toolId}.visible`;
    const currentVis = blocks[visKey]?.content !== 'false';
    const newVis = !currentVis ? 'true' : 'false';

    setBlocks((prev) => ({
      ...prev,
      [visKey]: {
        ...prev[visKey],
        id: visKey,
        content: newVis,
        section: 'general',
        label: `Nav Link: ${toolId} Visibility`
      }
    }));

    try {
      await siteCopyService.updateCopyBlock(visKey, newVis, {
        section: 'general',
        label: `Nav Link: ${toolId} Visibility`
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error(`Failed to toggle visibility for sub-link ${toolId}:`, err);
    }
  };

  // -------------------------------------------------------------
  // CATEGORY DRAG & DROP HANDLERS
  // -------------------------------------------------------------
  const handleCategoryDragStart = (e: React.DragEvent, index: number) => {
    setDraggedCategoryIndex(index);
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'category', index }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCategoryDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedCategoryIndex !== null && draggedCategoryIndex !== index) {
      setDragOverCategoryIndex(index);
    }
  };

  const handleCategoryDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      const payload = dataStr ? JSON.parse(dataStr) : null;

      if (payload && payload.type === 'category' && draggedCategoryIndex !== null) {
        if (draggedCategoryIndex === targetIndex) return;

        const updated = [...categories];
        const [movedCat] = updated.splice(draggedCategoryIndex, 1);
        updated.splice(targetIndex, 0, movedCat);

        const reordered = updated.map((cat, idx) => ({ ...cat, order: idx }));
        setCategories(reordered);
        handleSaveCategories(reordered);
      }
    } catch (err) {
      console.error('Category drop error:', err);
    } finally {
      setDraggedCategoryIndex(null);
      setDragOverCategoryIndex(null);
    }
  };

  // -------------------------------------------------------------
  // SUB-LINK DRAG & DROP HANDLERS (Cross-Category & Within Category)
  // -------------------------------------------------------------
  const handleSubLinkDragStart = (e: React.DragEvent, linkId: string, currentCategoryName: string) => {
    setDraggedSubLinkId(linkId);
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'sublink', linkId, sourceCategory: currentCategoryName }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCategoryContainerDragOver = (e: React.DragEvent, categoryName: string) => {
    e.preventDefault();
    if (draggedSubLinkId) {
      setDragOverCategoryName(categoryName);
    }
  };

  const handleSubLinkDropOnCategory = async (e: React.DragEvent, targetCategoryName: string) => {
    e.preventDefault();
    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      const payload = dataStr ? JSON.parse(dataStr) : null;

      if (payload && payload.type === 'sublink' && payload.linkId) {
        const linkId = payload.linkId;
        const groupKey = `nav.${linkId}.group`;

        // Update group key in Firestore live
        await siteCopyService.updateCopyBlock(groupKey, targetCategoryName, {
          section: 'general',
          label: `Nav Link: ${linkId} Category Group`,
        });

        // Optimistically update local block state
        setBlocks((prev) => ({
          ...prev,
          [groupKey]: { ...prev[groupKey], id: groupKey, content: targetCategoryName, section: 'general' }
        }));

        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } catch (err) {
      console.error('Sub-link drop error:', err);
    } finally {
      setDraggedSubLinkId(null);
      setDragOverCategoryName(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden">
        {/* MODAL HEADER */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-100">Drag & Drop Navigation Builder</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Visual Drag-and-Drop
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Drag category cards to reorder main groups, or drag individual sub-link cards between categories visually in real time.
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

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 scrollbar-thin scrollbar-thumb-slate-800">
          {/* ADD NEW CATEGORY FORM */}
          <form onSubmit={handleAddCategory} className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                <span>Add New Category</span>
              </span>
              <span className="text-[10px] text-slate-400">Creates a new drag-and-drop category group</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Category Name</label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Operations, Marketing, Logistics..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-semibold text-slate-100 placeholder-slate-500 outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Category Icon</label>
                <select
                  value={newCategoryIcon}
                  onChange={(e) => setNewCategoryIcon(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-semibold text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                >
                  {CATEGORY_ICON_OPTIONS.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={!newCategoryName.trim() || loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </div>
          </form>

          {/* DRAG AND DROP CATEGORIES LIST */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <GripVertical className="w-4 h-4 text-amber-400 animate-pulse" />
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Drag & Drop Categories ({categories.length})
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetToDefaults}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="space-y-4">
              {categories.map((cat, index) => {
                const IconComp = getCategoryIconComponent(cat.icon);
                const isConfirmingDelete = confirmDeleteId === cat.id;

                // Find sub-links assigned to this category
                const assignedSubLinks = MASTER_NAV_TOOLS.filter((tool) => {
                  const groupKey = `nav.${tool.id}.group`;
                  const assignedGroup = blocks[groupKey]?.content || tool.defaultGroup;
                  return assignedGroup === cat.name;
                }).sort((a, b) => {
                  if (!customSubLinkOrder || customSubLinkOrder.length === 0) return 0;
                  const idxA = customSubLinkOrder.indexOf(a.id);
                  const idxB = customSubLinkOrder.indexOf(b.id);
                  if (idxA === -1 && idxB === -1) return 0;
                  if (idxA === -1) return 1;
                  if (idxB === -1) return -1;
                  return idxA - idxB;
                });

                const isDragOverCategory = dragOverCategoryIndex === index || dragOverCategoryName === cat.name;

                return (
                  <div
                    key={cat.id}
                    draggable="true"
                    onDragStart={(e) => handleCategoryDragStart(e, index)}
                    onDragOver={(e) => {
                      handleCategoryDragOver(e, index);
                      handleCategoryContainerDragOver(e, cat.name);
                    }}
                    onDrop={(e) => {
                      handleCategoryDrop(e, index);
                      handleSubLinkDropOnCategory(e, cat.name);
                    }}
                    onDragEnd={() => {
                      setDraggedCategoryIndex(null);
                      setDragOverCategoryIndex(null);
                      setDraggedSubLinkId(null);
                      setDragOverCategoryName(null);
                    }}
                    className={`bg-slate-800/60 border rounded-2xl p-4 transition-all space-y-4 relative ${
                      isDragOverCategory
                        ? 'border-amber-400 shadow-lg shadow-amber-950/40 bg-slate-800'
                        : cat.visible
                        ? 'border-slate-700/80 hover:border-slate-600'
                        : 'border-slate-800 opacity-60 bg-slate-950/40'
                    }`}
                  >
                    {/* CATEGORY HEADER ROW */}
                    <div className="flex items-center justify-between gap-3">
                      {/* Left: Drag Grip Handle, Icon, Name Input */}
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div
                          className="p-1 text-slate-500 hover:text-amber-400 cursor-grab active:cursor-grabbing shrink-0"
                          title="Click and drag to reorder category"
                        >
                          <GripVertical className="w-5 h-5" />
                        </div>

                        <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
                          <IconComp className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={cat.name}
                            onChange={(e) => handleUpdateName(cat.id, e.target.value)}
                            onBlur={() => handleSaveCategories(categories)}
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs font-bold text-slate-100 outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                      </div>

                      {/* Right: Icon Selector, Visibility Toggle, Up/Down, Delete */}
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={cat.icon}
                          onChange={(e) => handleUpdateIcon(cat.id, e.target.value)}
                          className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-medium text-slate-300 outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer hidden sm:block"
                          title="Change Category Icon"
                        >
                          {CATEGORY_ICON_OPTIONS.map((opt) => (
                            <option key={opt.name} value={opt.name}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(cat.id)}
                          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                            cat.visible
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'
                              : 'bg-slate-800 text-slate-500 border-slate-700 hover:text-slate-300'
                          }`}
                          title={cat.visible ? 'Category Visible (Click to Hide)' : 'Category Hidden (Click to Show)'}
                        >
                          {cat.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>

                        <div className="flex items-center bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
                          <button
                            type="button"
                            onClick={() => handleMoveUp(index)}
                            disabled={index === 0}
                            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                            title="Move Category Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDown(index)}
                            disabled={index === categories.length - 1}
                            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 cursor-pointer border-l border-slate-800"
                            title="Move Category Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 bg-slate-700 text-slate-300 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(cat.id)}
                            className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors cursor-pointer"
                            title="Delete Category"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* ASSIGNED SUB-LINKS DROP ZONE */}
                    <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold border-b border-slate-800/80 pb-1.5">
                        <span>Assigned Sub-Links ({assignedSubLinks.length})</span>
                        <span className="text-[10px] text-amber-400 font-normal">
                          Drag or use Up/Down controls to reorder links
                        </span>
                      </div>

                      {assignedSubLinks.length === 0 ? (
                        <div className="py-4 text-center border-2 border-dashed border-slate-800 rounded-xl text-slate-500 text-xs font-semibold">
                          Drop sub-links here to assign to <strong className="text-slate-300">{cat.name}</strong>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {assignedSubLinks.map((subTool, subIdx) => {
                            const SubIcon = subTool.icon;
                            const customTitle = blocks[`nav.${subTool.id}.title`]?.content || subTool.defaultTitle;
                            const visKey = `nav.${subTool.id}.visible`;
                            const isSubVisible = blocks[visKey]?.content !== 'false';
                            const isBeingDragged = draggedSubLinkId === subTool.id;

                            return (
                              <div
                                key={subTool.id}
                                draggable="true"
                                onDragStart={(e) => handleSubLinkDragStart(e, subTool.id, cat.name)}
                                className={`flex items-center justify-between p-2 rounded-xl border transition-all cursor-grab active:cursor-grabbing ${
                                  isBeingDragged
                                    ? 'border-amber-500 bg-amber-500/10 opacity-50 scale-95'
                                    : !isSubVisible
                                    ? 'bg-slate-950/80 border-slate-800/80 opacity-60'
                                    : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <div className={`p-1 rounded-lg shrink-0 ${isSubVisible ? 'bg-amber-500/10 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                                    <SubIcon className="w-3.5 h-3.5" />
                                  </div>
                                  <span className={`text-xs font-bold truncate ${isSubVisible ? 'text-slate-200' : 'text-slate-400 line-through'}`}>
                                    {customTitle}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {/* MOVE UP / DOWN CONTROLS */}
                                  <div className="flex items-center bg-slate-900 border border-slate-700 rounded-md overflow-hidden">
                                    <button
                                      type="button"
                                      disabled={subIdx === 0}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleMoveSubLink(subTool.id, 'up', assignedSubLinks);
                                      }}
                                      className="p-1 hover:bg-slate-800 text-slate-400 hover:text-amber-400 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-colors"
                                      title="Move sub-link up"
                                    >
                                      <ChevronUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={subIdx === assignedSubLinks.length - 1}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleMoveSubLink(subTool.id, 'down', assignedSubLinks);
                                      }}
                                      className="p-1 hover:bg-slate-800 text-slate-400 hover:text-amber-400 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed border-l border-slate-700 transition-colors"
                                      title="Move sub-link down"
                                    >
                                      <ChevronDown className="w-3 h-3" />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleSubLinkVisibility(subTool.id);
                                    }}
                                    className={`px-1.5 py-0.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1 text-[10px] font-bold ${
                                      isSubVisible
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'
                                        : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                                    }`}
                                    title={isSubVisible ? 'Tool Visible (Click to Hide)' : 'Tool Hidden (Click to Show)'}
                                  >
                                    {isSubVisible ? <Eye className="w-3 h-3 text-emerald-400" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                                    <span className="hidden sm:inline">{isSubVisible ? 'Visible' : 'Hidden'}</span>
                                  </button>

                                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                                    {subTool.id}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Changes sync live to Firestore and update all client navigation menus in real time.</span>
          </div>

          <div className="flex items-center gap-2">
            {saved && (
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <Check className="w-4 h-4" />
                <span>Saved Live!</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-sm"
            >
              Done Editing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
