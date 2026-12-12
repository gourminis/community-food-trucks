import React, { useState, useRef } from 'react';
import { 
  Edit3, 
  Check, 
  X, 
  Save, 
  RotateCcw, 
  Sparkles, 
  Bold, 
  Italic, 
  Underline, 
  Palette, 
  Eye, 
  FileText,
  List
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { useSiteCopy } from '../../hooks/useSiteCopy';
import { siteCopyService } from '../../services/siteCopyService';
import { useCmsEditMode } from '../../context/CmsEditModeContext';

interface EditableTextProps {
  copyKey: string;
  defaultText: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div';
  className?: string;
  multiline?: boolean;
  label?: string;
}

export function EditableText({
  copyKey,
  defaultText,
  as = 'span',
  className = '',
  multiline = false,
  label,
}: EditableTextProps) {
  const { isSuperAdmin } = useAuth();
  const { isCmsEditModeActive } = useCmsEditMode();
  const { content, updateCopy } = useSiteCopy(copyKey, defaultText);
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState(content);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

  const Component = as as React.ElementType;
  const Wrapper = (as === 'span' ? 'span' : 'div') as React.ElementType;
  const isEditActive = isSuperAdmin && isCmsEditModeActive;

  const handleOpenEdit = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (!isSuperAdmin) return;
    if (e) {
      e.preventDefault();
      e.stopPropagation();
      if ('nativeEvent' in e && e.nativeEvent) {
        e.nativeEvent.stopImmediatePropagation?.();
      }
    }
    setTempValue(content);
    setShowResetConfirm(false);
    setShowDiscardConfirm(false);
    setActiveTab('edit');
    setIsEditing(true);
  };

  const handleClose = () => {
    // If text was modified and not saved yet, show safe 2-step confirmation
    if (tempValue !== content) {
      setShowDiscardConfirm(true);
    } else {
      setIsEditing(false);
      setShowResetConfirm(false);
      setShowDiscardConfirm(false);
    }
  };

  const handleConfirmDiscard = () => {
    setTempValue(content);
    setShowDiscardConfirm(false);
    setShowResetConfirm(false);
    setIsEditing(false);
  };

  const handleCancelDiscard = () => {
    setShowDiscardConfirm(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateCopy(tempValue);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
      setShowDiscardConfirm(false);
      setShowResetConfirm(false);
      setIsEditing(false);
    } catch (err) {
      console.error('Failed to update site copy:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!showResetConfirm) {
      setShowResetConfirm(true);
      return;
    }
    setSaving(true);
    try {
      await siteCopyService.resetCopyBlock(copyKey);
      setTempValue(defaultText);
      setShowResetConfirm(false);
      setShowDiscardConfirm(false);
      setIsEditing(false);
    } catch (err) {
      console.error('Failed to reset site copy:', err);
    } finally {
      setSaving(false);
    }
  };

  // Helper to insert formatting markup at selection cursor
  const applyFormatting = (prefix: string, suffix: string = '') => {
    if (!textareaRef.current) return;
    const input = textareaRef.current;
    const start = input.selectionStart || 0;
    const end = input.selectionEnd || 0;
    const selected = tempValue.substring(start, end) || 'text';
    const replacement = `${prefix}${selected}${suffix}`;
    const newValue = tempValue.substring(0, start) + replacement + tempValue.substring(end);
    setTempValue(newValue);

    setTimeout(() => {
      input.focus();
      input.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 50);
  };

  // Length warning calculations
  const charCount = tempValue.length;
  const getCharBadge = () => {
    if (charCount < 120) {
      return { label: 'Optimal Headline', bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
    }
    if (charCount < 250) {
      return { label: 'Medium Length', bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30' };
    }
    return { label: 'Detailed Content', bg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' };
  };

  const badge = getCharBadge();

  return (
    <>
      <Wrapper 
        className={`relative group/cms ${as === 'span' ? 'inline-block' : 'block w-full'} transition-all duration-200 editable-text-wrapper ${
          isEditActive 
            ? 'border-2 border-dashed border-indigo-500/80 dark:border-indigo-400/80 bg-indigo-50/40 dark:bg-indigo-950/30 rounded-2xl p-2 cursor-pointer hover:border-indigo-600 hover:bg-indigo-100/50 dark:hover:bg-indigo-900/40 ring-2 ring-indigo-400/20' 
            : ''
        }`}
        data-editable-text="true"
        onClick={isEditActive ? (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          handleOpenEdit(e);
        } : undefined}
      >
        <Component className={className}>
          {content}
        </Component>

        {/* Super Admin Always-Visible Edit Pill Button when Edit Mode is Active */}
        {isEditActive && (
          <span
            role="button"
            tabIndex={0}
            data-editable-button="true"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleOpenEdit(e);
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                handleOpenEdit(e);
              }
            }}
            className="ml-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-md cursor-pointer align-middle border border-indigo-300 dark:border-indigo-700 animate-in fade-in select-none relative z-20 pointer-events-auto"
            title={`Click to edit copy [${copyKey}]`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Copy</span>
          </span>
        )}
      </Wrapper>

      {/* Rich-Text Edit Popover Modal - Backdrop click disabled so editor stays open while typing */}
      {isEditing && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 animate-in fade-in"
          /* Backdrop clicking off is disabled so users never lose in-progress text while typing or selecting */
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-xl w-full p-6 space-y-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl shadow-md">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {label || 'Rich-Text Page Editor'}
                    </h3>
                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-full">
                      Stays open until saved
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Key: {copyKey}
                  </p>
                </div>
              </div>

              {/* Edit vs Live Preview Tabs */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'edit'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Editor</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'preview'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-black'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Live Preview</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close Editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {activeTab === 'edit' ? (
                <div className="space-y-2">
                  {/* Formatting Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyFormatting('**', '**')}
                        className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        title="Bold Text"
                      >
                        <Bold className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => applyFormatting('*', '*')}
                        className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        title="Italic Text"
                      >
                        <Italic className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => applyFormatting('<u>', '</u>')}
                        className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        title="Underline Text"
                      >
                        <Underline className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => applyFormatting('✨ ', '')}
                        className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-amber-600 dark:text-amber-400 transition-colors cursor-pointer"
                        title="Insert Sparkle Accent"
                      >
                        <Palette className="w-4 h-4" />
                      </button>

                      {multiline && (
                        <button
                          type="button"
                          onClick={() => applyFormatting('\n• ', '')}
                          className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                          title="Bullet Point"
                        >
                          <List className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Character Count & Optimization Badge */}
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.bg}`}>
                        {badge.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 font-bold">
                        {charCount} chars
                      </span>
                    </div>
                  </div>

                  {/* Input / Textarea Field */}
                  {multiline ? (
                    <textarea
                      ref={textareaRef as React.RefObject<HTMLTextAreaElement>}
                      value={tempValue}
                      onChange={(e) => setTempValue(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                      rows={5}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Enter copy content..."
                      required
                    />
                  ) : (
                    <input
                      ref={textareaRef as React.RefObject<HTMLInputElement>}
                      type="text"
                      value={tempValue}
                      onChange={(e) => setTempValue(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      onKeyUp={(e) => e.stopPropagation()}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Enter headline copy..."
                      required
                    />
                  )}
                </div>
              ) : (
                /* Live Typography Preview Mode */
                <div className="p-5 bg-gradient-to-br from-slate-900 to-indigo-950 rounded-2xl border border-indigo-900/50 text-white space-y-3 animate-in fade-in">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Live Typography Preview</span>
                  </div>
                  <Component className={className}>
                    {tempValue}
                  </Component>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                {showResetConfirm ? (
                  <div className="flex items-center gap-2 animate-in fade-in">
                    <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">Reset copy?</span>
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={saving}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowResetConfirm(false)}
                      className="px-2 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Default</span>
                  </button>
                )}

                {showDiscardConfirm ? (
                  <div className="flex items-center gap-2 animate-in fade-in bg-rose-50 dark:bg-rose-950/60 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-300">Discard unsaved edits?</span>
                    <button
                      type="button"
                      onClick={handleConfirmDiscard}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelDiscard}
                      className="px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Keep Editing
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
                    >
                      {justSaved ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-300" />
                          <span>Saved Live!</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>{saving ? 'Saving...' : 'Save Live Changes'}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default EditableText;
