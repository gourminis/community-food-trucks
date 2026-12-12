import React, { useState, useRef, useMemo } from 'react';
import {
  Type, QrCode, Image as ImageIcon, Tag, Minus, Trash2, Copy, ArrowUp, ArrowDown,
  AlignLeft, AlignCenter, AlignRight, Bold, RotateCcw, Link2, Loader2, Move, Plus, ChevronDown
} from 'lucide-react';
import {
  SmartLabelConfig,
  CustomLabelElement,
  LABEL_FORMAT_SPECS,
  LABEL_ACCENT_COLORS,
  ALLERGEN_PILLS,
  LabelBadgePreset,
  LabelFontFamily,
  buildLabelSvg
} from '../../services/unifiedLabelEngine';
import { SavedQrPoster } from '../../services/qrCodeService';

interface CustomLabelCanvasEditorProps {
  config: SmartLabelConfig;
  resolvedLogo: string;
  qrAssets: SavedQrPoster[];
  isRegisteringQr: boolean;
  customBadges?: LabelBadgePreset[];
  onOpenManageCustomBadges?: () => void;
  onChange: (patch: Partial<SmartLabelConfig>) => void;
  onSelectExistingQrAsset: (posterId: string, elementId?: string) => void;
  onRegisterTrackedQr: (elementId?: string) => void;
  onExitCustomMode: () => void;
}

const QUICK_TEXT_COLORS = [
  '#020617',
  '#334155',
  '#dc2626',
  '#4f46e5',
  '#059669',
  '#ea580c',
  '#b45309',
  '#ffffff'
];

const QUICK_BG_COLORS = [
  { label: 'None', value: 'transparent' },
  { label: 'White', value: '#ffffff' },
  { label: 'Red Tint', value: '#fef2f2' },
  { label: 'Green Tint', value: '#ecfdf5' },
  { label: 'Amber Tint', value: '#fffbeb' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Dark', value: '#0f172a' }
];

export const CustomLabelCanvasEditor: React.FC<CustomLabelCanvasEditorProps> = ({
  config,
  resolvedLogo,
  qrAssets,
  isRegisteringQr,
  customBadges = [],
  onOpenManageCustomBadges,
  onChange,
  onSelectExistingQrAsset,
  onRegisterTrackedQr,
  onExitCustomMode
}) => {
  const spec = LABEL_FORMAT_SPECS[config.formatId] || LABEL_FORMAT_SPECS.avery_5160;
  const designW = config.customDesignWidth || Math.round(spec.labelWidthIn * 300);
  const designH = config.customDesignHeight || Math.round(spec.labelHeightIn * 300);
  const elements = config.customElements || [];

  const [selectedId, setSelectedId] = useState<string | null>(elements[0]?.id || null);
  const [showBadgeTray, setShowBadgeTray] = useState<boolean>(false);
  const [badgeTrayGroup, setBadgeTrayGroup] = useState<'dietary_freshness' | 'contains_allergen' | 'custom'>('dietary_freshness');
  const canvasBoxRef = useRef<HTMLDivElement>(null);

  const allBadgePresets = useMemo(
    () => [...customBadges, ...ALLERGEN_PILLS],
    [customBadges]
  );

  const selectedEl = useMemo(
    () => elements.find((e) => e.id === selectedId) || null,
    [elements, selectedId]
  );

  const svgMarkup = useMemo(
    () => buildLabelSvg(config, resolvedLogo, config.formatId),
    [config, resolvedLogo]
  );

  const setElements = (next: CustomLabelElement[]) => {
    onChange({
      customMode: true,
      customDesignWidth: designW,
      customDesignHeight: designH,
      customElements: next
    });
  };

  const updateElement = (id: string, patch: Partial<CustomLabelElement>) => {
    setElements(elements.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  };

  // Drag & Resize pointer handlers
  const handlePointerStart = (
    e: React.PointerEvent,
    el: CustomLabelElement,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedId(el.id);

    const box = canvasBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    const origW = el.width;
    const origH = el.height;

    const scaleX = designW / rect.width;
    const scaleY = designH / rect.height;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * scaleX;
      const dy = (ev.clientY - startY) * scaleY;

      if (mode === 'move') {
        const nx = Math.max(0, Math.min(designW - origW, Math.round(origX + dx)));
        const ny = Math.max(0, Math.min(designH - origH, Math.round(origY + dy)));
        updateElement(el.id, { x: nx, y: ny });
      } else {
        const minSize = el.type === 'line' ? 20 : 30;
        const nw = Math.max(minSize, Math.min(designW - origX, Math.round(origW + dx)));
        const nh =
          el.type === 'line'
            ? Math.max(2, Math.min(24, Math.round(origH + dy)))
            : el.type === 'qr'
            ? Math.max(48, Math.min(Math.min(designW - origX, designH - origY), Math.round(Math.max(origW + dx, origH + dy))))
            : Math.max(20, Math.min(designH - origY, Math.round(origH + dy)));
        updateElement(el.id, { width: nw, height: nh });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Add new elements
  const addElement = (type: CustomLabelElement['type']) => {
    const id = `el_${type}_${Date.now().toString(36)}`;
    const isLarge = designH >= 500;
    let newEl: CustomLabelElement;

    if (type === 'text') {
      newEl = {
        id,
        type: 'text',
        x: 30,
        y: Math.round(designH * 0.35),
        width: Math.round(designW * 0.45),
        height: isLarge ? 64 : 42,
        text: 'Custom Text',
        fontSize: isLarge ? 36 : 24,
        fontWeight: 'bold',
        fontFamily: config.fontFamily || 'sans',
        textAlign: 'left',
        color: '#0f172a'
      };
    } else if (type === 'qr') {
      const sz = isLarge ? 190 : 140;
      newEl = {
        id,
        type: 'qr',
        x: Math.max(16, designW - sz - 22),
        y: Math.round((designH - sz) / 2),
        width: sz,
        height: sz,
        qrUrl: config.qrScanUrl || config.qrTargetUrl || 'https://communityfoodtrucks.com'
      };
    } else if (type === 'logo') {
      const sz = isLarge ? 120 : 88;
      newEl = {
        id,
        type: 'logo',
        x: 24,
        y: 24,
        width: sz,
        height: sz,
        borderRadius: 10
      };
    } else if (type === 'badge') {
      newEl = {
        id,
        type: 'badge',
        x: Math.round(designW * 0.55),
        y: designH - (isLarge ? 70 : 48),
        width: isLarge ? 130 : 92,
        height: isLarge ? 46 : 32,
        text: 'FRESH',
        fontSize: isLarge ? 20 : 14,
        fontWeight: 'bold',
        color: '#047857',
        bgColor: '#ecfdf5',
        borderColor: '#6ee7b7',
        borderRadius: 8
      };
    } else {
      newEl = {
        id,
        type: 'line',
        x: 24,
        y: Math.round(designH * 0.72),
        width: designW - 48,
        height: 3,
        color: '#cbd5e1'
      };
    }

    setElements([...elements, newEl]);
    setSelectedId(id);
  };

  const addPresetBadge = (preset: LabelBadgePreset) => {
    const id = `el_badge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const isLarge = designH >= 500;
    const fs = isLarge ? 20 : 14;
    const h = isLarge ? 46 : 32;
    const charW = isLarge ? 12.5 : 8.8;
    const w = Math.max(
      isLarge ? 92 : 64,
      Math.min(Math.round(designW * 0.72), Math.round(preset.label.length * charW + (isLarge ? 36 : 24)))
    );
    const existingBadgesCount = elements.filter((e) => e.type === 'badge').length;
    const staggerX = (existingBadgesCount % 3) * (isLarge ? 26 : 18);
    const staggerY = (existingBadgesCount % 3) * (isLarge ? 18 : 12);

    const newBadge: CustomLabelElement = {
      id,
      type: 'badge',
      x: Math.max(16, Math.min(designW - w - 16, Math.round(designW * 0.42) + staggerX)),
      y: Math.max(16, Math.min(designH - h - 16, designH - (isLarge ? 78 : 54) - staggerY)),
      width: w,
      height: h,
      text: preset.label,
      fontSize: fs,
      fontWeight: 'bold',
      color: preset.fg,
      bgColor: preset.bg,
      borderColor: preset.border,
      borderRadius: 8
    };
    setElements([...elements, newBadge]);
    setSelectedId(id);
  };

  const duplicateSelected = () => {
    if (!selectedEl) return;
    const copy: CustomLabelElement = {
      ...selectedEl,
      id: `el_${selectedEl.type}_${Date.now().toString(36)}`,
      x: Math.min(designW - selectedEl.width, selectedEl.x + 20),
      y: Math.min(designH - selectedEl.height, selectedEl.y + 18)
    };
    setElements([...elements, copy]);
    setSelectedId(copy.id);
  };

  const deleteSelected = () => {
    if (!selectedEl) return;
    const remaining = elements.filter((e) => e.id !== selectedEl.id);
    setElements(remaining);
    setSelectedId(remaining[0]?.id || null);
  };

  const moveLayer = (dir: 'up' | 'down') => {
    if (!selectedEl) return;
    const idx = elements.findIndex((e) => e.id === selectedEl.id);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= elements.length) return;
    const copy = [...elements];
    const [removed] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, removed);
    setElements(copy);
  };

  return (
    <div className="space-y-4">
      {/* Add Element Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/40 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mr-1">
            Add Element:
          </span>
          <button
            type="button"
            onClick={() => addElement('text')}
            className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5" />
            <span>+ Text</span>
          </button>
          <button
            type="button"
            onClick={() => addElement('qr')}
            className="px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-200 dark:border-indigo-500/30 text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>+ QR Code</span>
          </button>
          <button
            type="button"
            onClick={() => addElement('logo')}
            className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>+ Logo</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBadgeTray((prev) => !prev)}
            className={`px-2.5 py-1.5 text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer border ${
              showBadgeTray
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                : 'bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-800 dark:text-emerald-300 hover:text-white border-emerald-200 dark:border-emerald-500/30'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>+ Allergen / Freshness Badge</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showBadgeTray ? 'rotate-180' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => addElement('line')}
            className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
            <span>+ Line</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onExitCustomMode}
          className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-600 dark:text-slate-300 text-[11px] font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
          title="Return to automatic Smart Layout"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset to Auto-Layout</span>
        </button>
      </div>

      {/* Collapsible 1-Click Allergen & Freshness Badge Picker Tray */}
      {showBadgeTray && (
        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-500/40 rounded-2xl p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'dietary_freshness', label: 'Freshness & Dietary Safe' },
                  { id: 'contains_allergen', label: 'Allergen Warnings (Contains...)' },
                  { id: 'custom', label: `My Custom Badges (${customBadges.length})` }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBadgeTrayGroup(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    badgeTrayGroup === tab.id
                      ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {onOpenManageCustomBadges && (
                <button
                  type="button"
                  onClick={onOpenManageCustomBadges}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-500 text-amber-800 dark:text-amber-300 hover:text-slate-950 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Custom Allergen / Badge</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => addElement('badge')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
              >
                + Blank Badge
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {(badgeTrayGroup === 'custom'
              ? customBadges
              : ALLERGEN_PILLS.filter((p) => p.group === badgeTrayGroup)
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => addPresetBadge(preset)}
                style={{
                  backgroundColor: preset.bg,
                  color: preset.fg,
                  borderColor: preset.border
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border-2 hover:scale-[1.03] active:scale-[0.98] transition cursor-pointer shadow-2xs"
                title={`Click to add "${preset.label}" badge onto the label canvas`}
              >
                + {preset.label}
              </button>
            ))}

            {badgeTrayGroup === 'custom' && customBadges.length === 0 && (
              <div className="text-xs text-slate-500 py-1 flex items-center gap-2">
                <span>No custom allergens or badges saved yet.</span>
                {onOpenManageCustomBadges && (
                  <button
                    type="button"
                    onClick={onOpenManageCustomBadges}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Create &amp; save your first custom allergen →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Drag & Resize Canvas */}
      <div className="p-6 sm:p-8 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3">
        <div
          ref={canvasBoxRef}
          onClick={() => setSelectedId(null)}
          className="relative shadow-xl rounded-md bg-white select-none touch-none"
          style={{
            width: '100%',
            maxWidth: config.formatId === 'thermal_2x2' ? '340px' : config.formatId === 'avery_5163' ? '560px' : '540px',
            aspectRatio: `${spec.labelWidthIn} / ${spec.labelHeightIn}`
          }}
        >
          {/* Exact SVG Output Layer */}
          <div
            className="w-full h-full pointer-events-none [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />

          {/* Interactive Hit-Box & Resize Handle Overlay */}
          {elements.map((el) => {
            const isSelected = el.id === selectedId;
            return (
              <div
                key={el.id}
                onPointerDown={(e) => handlePointerStart(e, el, 'move')}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(el.id);
                }}
                style={{
                  position: 'absolute',
                  left: `${(el.x / designW) * 100}%`,
                  top: `${(el.y / designH) * 100}%`,
                  width: `${(el.width / designW) * 100}%`,
                  height: `${(el.height / designH) * 100}%`
                }}
                className={`cursor-move transition-colors ${
                  isSelected
                    ? 'ring-2 ring-indigo-600 bg-indigo-500/10 z-20'
                    : 'hover:ring-1 hover:ring-indigo-400/70 z-10'
                }`}
              >
                {isSelected && (
                  <div
                    onPointerDown={(e) => handlePointerStart(e, el, 'resize')}
                    title="Drag corner to resize"
                    className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-indigo-600 border-2 border-white rounded-full cursor-se-resize shadow-sm"
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5 text-indigo-500" />
          <span>Click any element to select · Drag to move · Drag blue corner dot to resize</span>
        </div>
      </div>

      {/* Selected Element Properties Inspector */}
      {selectedEl ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase">
                {selectedEl.type}
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white">Element Properties</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => moveLayer('up')}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                title="Bring Forward"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveLayer('down')}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                title="Send Backward"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={duplicateSelected}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
                title="Duplicate Element"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className="p-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg cursor-pointer"
                title="Delete Element"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Text & Badge Controls */}
          {(selectedEl.type === 'text' || selectedEl.type === 'badge') && (
            <div className="space-y-3">
              {selectedEl.type === 'badge' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Quick-Apply Allergen / Freshness Preset
                    </span>
                    {onOpenManageCustomBadges && (
                      <button
                        type="button"
                        onClick={onOpenManageCustomBadges}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        + Manage Custom Allergens
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {allBadgePresets.map((preset) => {
                      const isLarge = designH >= 500;
                      const fs = selectedEl.fontSize || (isLarge ? 20 : 14);
                      const nextW = Math.max(
                        isLarge ? 92 : 64,
                        Math.min(
                          Math.round(designW - selectedEl.x),
                          Math.round(preset.label.length * (fs * 0.62) + (isLarge ? 36 : 24))
                        )
                      );
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            updateElement(selectedEl.id, {
                              text: preset.label,
                              color: preset.fg,
                              bgColor: preset.bg,
                              borderColor: preset.border,
                              width: nextW
                            })
                          }
                          style={{
                            backgroundColor: preset.bg,
                            color: preset.fg,
                            borderColor: preset.border
                          }}
                          className="px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 cursor-pointer hover:opacity-90"
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Text Content
                </label>
                <input
                  type="text"
                  value={selectedEl.text || ''}
                  onChange={(e) => updateElement(selectedEl.id, { text: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {['{{itemName}}', '{{expDate}}', '{{prepDate}}', '{{price}}', '{{promoCode}}', '{{truckName}}'].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => updateElement(selectedEl.id, { text: `${selectedEl.text || ''}${selectedEl.text ? ' ' : ''}${tok}` })}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-[10px] font-mono text-slate-600 dark:text-slate-300 cursor-pointer transition"
                    >
                      +{tok}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Font Size Slider */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Font Size</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {Math.round(selectedEl.fontSize || 28)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={80}
                    value={Math.round(selectedEl.fontSize || 28)}
                    onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                {/* Font Family */}
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Font</span>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    {(['sans', 'serif', 'mono'] as LabelFontFamily[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { fontFamily: f })}
                        className={`py-1 rounded-lg text-[10px] font-bold capitalize cursor-pointer ${
                          (selectedEl.fontFamily || 'sans') === f
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                            : 'text-slate-500'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Weight & Alignment */}
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Weight &amp; Align</span>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() =>
                        updateElement(selectedEl.id, {
                          fontWeight: selectedEl.fontWeight === 'normal' ? 'bold' : 'normal'
                        })
                      }
                      className={`p-1 rounded-lg cursor-pointer ${
                        selectedEl.fontWeight !== 'normal'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                      title="Toggle Bold"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    {selectedEl.type === 'text' &&
                      ([
                        { id: 'left', icon: AlignLeft },
                        { id: 'center', icon: AlignCenter },
                        { id: 'right', icon: AlignRight }
                      ] as const).map((al) => {
                        const Icon = al.icon;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => updateElement(selectedEl.id, { textAlign: al.id })}
                            className={`flex-1 p-1 rounded-lg flex items-center justify-center cursor-pointer ${
                              (selectedEl.textAlign || 'left') === al.id
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                                : 'text-slate-500'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Text Color</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {QUICK_TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { color: hex })}
                        className={`w-5 h-5 rounded-full border border-slate-300 cursor-pointer ${
                          selectedEl.color === hex ? 'ring-2 ring-indigo-500 ring-offset-1' : ''
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Background Fill</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {QUICK_BG_COLORS.map((bg) => (
                      <button
                        key={bg.value}
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { bgColor: bg.value })}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                          (selectedEl.bgColor || 'transparent') === bg.value
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* QR Element Controls */}
          {selectedEl.type === 'qr' && (
            <div className="space-y-3">
              {qrAssets.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Link Tracked QR Asset from QR Code Studio
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) onSelectExistingQrAsset(e.target.value, selectedEl.id);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">— Select saved QR Studio asset —</option>
                    {qrAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.posterTitle || 'Saved QR Asset'} · {(a.presetType || 'custom').toUpperCase()} ({a.totalScans || 0} scans)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  QR Target URL
                </label>
                <input
                  type="url"
                  value={selectedEl.qrUrl || config.qrScanUrl || config.qrTargetUrl || ''}
                  onChange={(e) => updateElement(selectedEl.id, { qrUrl: e.target.value })}
                  placeholder="https://communityfoodtrucks.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="button"
                disabled={isRegisteringQr}
                onClick={() => onRegisterTrackedQr(selectedEl.id)}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isRegisteringQr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>Register &amp; Track This QR in QR Studio</span>
              </button>
            </div>
          )}

          {/* Line Color */}
          {selectedEl.type === 'line' && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Line Color:</span>
              {LABEL_ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => updateElement(selectedEl.id, { color: c.hex })}
                  className="w-5 h-5 rounded-full border border-slate-300 cursor-pointer"
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
          Click any element on the label above to edit its font size, color, alignment, or QR link.
        </div>
      )}
    </div>
  );
};
