import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Mail,
  Plus,
  Search,
  Sparkles,
  Eye,
  Code,
  Monitor,
  Smartphone,
  Save,
  RotateCcw,
  Trash2,
  Copy,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Send,
  CheckCircle2,
  AlertTriangle,
  Type,
  Heading1,
  Image as ImageIcon,
  MousePointerClick,
  MessageSquareQuote,
  Table2,
  Minus,
  MoveVertical,
  LayoutTemplate,
  PanelBottom,
  Palette,
  Braces,
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Loader2,
  Check
} from 'lucide-react';
import { PRELOADED_EMAIL_TEMPLATES, EmailTemplateDefinition } from '../../data/emailTemplatesData';
import {
  fetchMarketingTemplates,
  saveMarketingTemplate,
  deleteMarketingTemplate
} from '../../services/masterCrmService';
import { sendOutboundEmail } from '../../services/messagingTriggerService';
import { labelEmailTemplateService } from '../../services/labelEmailTemplateService';
import {
  EmailBlock,
  EmailBlockType,
  EmailThemeConfig,
  EMAIL_THEME_PRESETS,
  compileEmailBlocksToHtml,
  applySamplePlaceholders,
  createDefaultBlock,
  createBlockId,
  getDefaultBlocksForTemplate
} from '../../utils/emailBlockCompiler';

interface EmailTemplateStudioProps {
  currentAdminEmail?: string;
}

const CATEGORY_META: Record<
  EmailTemplateDefinition['category'],
  { label: string; badgeClass: string }
> = {
  catering: {
    label: 'Catering',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30',
  },
  onboarding: {
    label: 'Onboarding & Alerts',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
  vendor: {
    label: 'Vendor Ops',
    badgeClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
  billing: {
    label: 'Billing',
    badgeClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
  },
  compliance: {
    label: 'Compliance',
    badgeClass: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
  },
  utm_proposals: {
    label: 'UTM Proposals',
    badgeClass: 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30',
  },
};

const PALETTE_BLOCKS: { type: EmailBlockType; label: string; desc: string; icon: React.ReactNode }[] = [
  { type: 'header', label: 'Brand Header', desc: 'Logo, title & badge', icon: <LayoutTemplate className="w-4 h-4" /> },
  { type: 'hero', label: 'Hero Heading', desc: 'Eyebrow + title + intro', icon: <Heading1 className="w-4 h-4" /> },
  { type: 'text', label: 'Text Paragraph', desc: 'Body copy & variables', icon: <Type className="w-4 h-4" /> },
  { type: 'image', label: 'Image Banner', desc: 'Photo with caption', icon: <ImageIcon className="w-4 h-4" /> },
  { type: 'button', label: 'CTA Button', desc: 'Primary action link', icon: <MousePointerClick className="w-4 h-4" /> },
  { type: 'callout', label: 'Callout Box', desc: 'Perk or notice card', icon: <MessageSquareQuote className="w-4 h-4" /> },
  { type: 'details_table', label: 'Details Table', desc: 'Key-value summary', icon: <Table2 className="w-4 h-4" /> },
  { type: 'divider', label: 'Divider Line', desc: 'Horizontal rule', icon: <Minus className="w-4 h-4" /> },
  { type: 'spacer', label: 'Spacer', desc: 'Vertical gap', icon: <MoveVertical className="w-4 h-4" /> },
  { type: 'footer', label: 'Footer', desc: 'Address & legal note', icon: <PanelBottom className="w-4 h-4" /> },
];

const QUICK_COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#0ea5e9', '#e11d48', '#ea580c', '#0f172a', '#ffffff'];

export const EmailTemplateStudio: React.FC<EmailTemplateStudioProps> = ({ currentAdminEmail }) => {
  const [templates, setTemplates] = useState<EmailTemplateDefinition[]>(PRELOADED_EMAIL_TEMPLATES);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Gallery modal preview
  const [previewModalTemplate, setPreviewModalTemplate] = useState<EmailTemplateDefinition | null>(null);
  const [previewModalDevice, setPreviewModalDevice] = useState<'desktop' | 'mobile'>('desktop');

  // Active editor state
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplateDefinition | null>(null);
  const [blocks, setBlocks] = useState<EmailBlock[]>([]);
  const [theme, setTheme] = useState<EmailThemeConfig>(EMAIL_THEME_PRESETS.cft_signature);
  const [syncingDefaults, setSyncingDefaults] = useState<boolean>(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<'blocks' | 'theme' | 'vars'>('blocks');
  const [canvasMode, setCanvasMode] = useState<'visual' | 'preview' | 'html'>('visual');
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');
  const [showSampleData, setShowSampleData] = useState<boolean>(true);

  // Drag-and-drop state
  const [dragPayload, setDragPayload] = useState<
    { kind: 'new'; blockType: EmailBlockType } | { kind: 'existing'; blockId: string } | null
  >(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  // Save / Test Email / Feedback state
  const [saving, setSaving] = useState<boolean>(false);
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [copiedHtml, setCopiedHtml] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [testEmailTo, setTestEmailTo] = useState<string>(currentAdminEmail || 'gourminis@gmail.com');
  const [sendingTest, setSendingTest] = useState<boolean>(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMarketingTemplates();
      setTemplates(list);
    } catch (err) {
      console.error('Failed to load email templates:', err);
      setTemplates(PRELOADED_EMAIL_TEMPLATES);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const openTemplateInEditor = (tpl: EmailTemplateDefinition) => {
    const { blocks: initBlocks, theme: initTheme } = getDefaultBlocksForTemplate(tpl);
    setEditingTemplate({ ...tpl });
    setBlocks(
      initBlocks.map((b) => {
        const clone: EmailBlock = { ...b };
        if (b.rows) {
          clone.rows = b.rows.map((r) => ({ ...r }));
        } else {
          delete clone.rows;
        }
        return clone;
      })
    );
    setTheme({ ...initTheme });
    setSelectedBlockId(initBlocks[0]?.id || null);
    setCanvasMode('visual');
    setLeftTab('blocks');
  };

  const handleCreateBlankTemplate = () => {
    const id = `custom_email_${Date.now().toString(36)}`;
    const defaultTheme = { ...EMAIL_THEME_PRESETS.cft_signature };
    const starterBlocks: EmailBlock[] = [
      createDefaultBlock('header', defaultTheme),
      createDefaultBlock('hero', defaultTheme),
      createDefaultBlock('callout', defaultTheme),
      createDefaultBlock('button', defaultTheme),
      createDefaultBlock('footer', defaultTheme),
    ];
    const blank: EmailTemplateDefinition = {
      id,
      name: 'New CommunityFoodTrucks.com Email',
      category: 'catering',
      description: 'Custom nationwide email template created in the graphical studio.',
      defaultSubject: 'Update from CommunityFoodTrucks.com — {{eventTitle}}',
      smsBody: 'Hi {{clientName}}, check your latest update from CommunityFoodTrucks.com: {{magicLink}}',
      placeholders: ['clientName', 'eventTitle', 'eventDate', 'truckName', 'magicLink'],
      blocks: starterBlocks,
      theme: defaultTheme,
      htmlBody: compileEmailBlocksToHtml(starterBlocks, defaultTheme),
      isCustom: true,
    };
    openTemplateInEditor(blank);
  };

  const handleSyncAllBrandDefaults = async () => {
    if (
      !window.confirm(
        'Refresh all 13 system email templates to the nationwide CommunityFoodTrucks.com designs? Custom templates you created will not be touched.'
      )
    ) {
      return;
    }
    setSyncingDefaults(true);
    try {
      const updatedSystem: EmailTemplateDefinition[] = [];
      for (const base of PRELOADED_EMAIL_TEMPLATES) {
        const { blocks: defBlocks, theme: defTheme } = getDefaultBlocksForTemplate({
          ...base,
          blocks: undefined,
          theme: undefined,
        });
        const fresh: EmailTemplateDefinition = {
          ...base,
          blocks: defBlocks,
          theme: defTheme,
          htmlBody: compileEmailBlocksToHtml(defBlocks, defTheme),
          updatedAt: new Date().toISOString(),
        };
        await saveMarketingTemplate(fresh);
        updatedSystem.push(fresh);
      }
      setTemplates((prev) => {
        const customOnly = prev.filter((t) => !PRELOADED_EMAIL_TEMPLATES.some((p) => p.id === t.id));
        return [...updatedSystem, ...customOnly];
      });
      showToast('success', 'All 13 system templates updated to the nationwide CommunityFoodTrucks.com theme!');
    } catch (err: any) {
      showToast('error', 'Failed to sync brand defaults: ' + (err?.message || 'Permission error'));
    } finally {
      setSyncingDefaults(false);
    }
  };

  const handleDuplicateTemplate = async (tpl: EmailTemplateDefinition) => {
    const id = `${tpl.id}_copy_${Date.now().toString(36).slice(-4)}`;
    const { blocks: initBlocks, theme: initTheme } = getDefaultBlocksForTemplate(tpl);
    const copy: EmailTemplateDefinition = {
      ...tpl,
      id,
      name: `${tpl.name} (Copy)`,
      blocks: initBlocks,
      theme: initTheme,
      htmlBody: compileEmailBlocksToHtml(initBlocks, initTheme),
      isCustom: true,
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveMarketingTemplate(copy);
      setTemplates((prev) => [copy, ...prev]);
      showToast('success', `Duplicated "${tpl.name}" into your gallery.`);
    } catch (err: any) {
      showToast('error', 'Failed to duplicate template: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleDeleteTemplate = async (tpl: EmailTemplateDefinition) => {
    if (!window.confirm(`Delete custom template "${tpl.name}"?`)) return;
    try {
      await deleteMarketingTemplate(tpl.id);
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      showToast('success', `Deleted "${tpl.name}".`);
    } catch (err: any) {
      showToast('error', 'Failed to delete template: ' + (err?.message || 'Unknown error'));
    }
  };

  // Compiled live HTML
  const compiledHtml = useMemo(() => {
    if (!editingTemplate) return '';
    return compileEmailBlocksToHtml(blocks, theme);
  }, [editingTemplate, blocks, theme]);

  const previewHtml = useMemo(() => {
    return showSampleData ? applySamplePlaceholders(compiledHtml) : compiledHtml;
  }, [compiledHtml, showSampleData]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) || null,
    [blocks, selectedBlockId]
  );

  // Block mutations
  const updateBlock = (blockId: string, patch: Partial<EmailBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)));
  };

  const insertBlockAt = (type: EmailBlockType, index: number) => {
    const newBlock = createDefaultBlock(type, theme);
    setBlocks((prev) => {
      const next = [...prev];
      const clamped = Math.max(0, Math.min(index, next.length));
      next.splice(clamped, 0, newBlock);
      return next;
    });
    setSelectedBlockId(newBlock.id);
  };

  const moveBlock = (blockId: string, direction: 'up' | 'down') => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const reorderBlockToIndex = (blockId: string, targetIndex: number) => {
    setBlocks((prev) => {
      const fromIdx = prev.findIndex((b) => b.id === blockId);
      if (fromIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      const adjusted = fromIdx < targetIndex ? targetIndex - 1 : targetIndex;
      const clamped = Math.max(0, Math.min(adjusted, next.length));
      next.splice(clamped, 0, moved);
      return next;
    });
  };

  const duplicateBlock = (blockId: string) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const orig = prev[idx];
      const copy: EmailBlock = {
        ...orig,
        id: createBlockId(orig.type.slice(0, 3)),
      };
      if (orig.rows) {
        copy.rows = orig.rows.map((r) => ({ ...r, id: createBlockId('row') }));
      } else {
        delete copy.rows;
      }
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setSelectedBlockId(copy.id);
      return next;
    });
  };

  const deleteBlock = (blockId: string) => {
    setBlocks((prev) => {
      const next = prev.filter((b) => b.id !== blockId);
      if (selectedBlockId === blockId) {
        setSelectedBlockId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleDropAt = (index: number) => {
    if (!dragPayload) return;
    if (dragPayload.kind === 'new') {
      insertBlockAt(dragPayload.blockType, index);
    } else {
      reorderBlockToIndex(dragPayload.blockId, index);
    }
    setDragPayload(null);
    setDropTargetIndex(null);
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate) return;
    setSaving(true);
    try {
      const htmlBody = compileEmailBlocksToHtml(blocks, theme);
      const updated: EmailTemplateDefinition = {
        ...editingTemplate,
        blocks,
        theme,
        htmlBody,
        updatedAt: new Date().toISOString(),
      };
      await saveMarketingTemplate(updated);

      // Keep Kitchen Label Studio template in sync when editing kitchen_label_sheet
      if (updated.id === 'kitchen_label_sheet') {
        try {
          const existingLabelCfg = await labelEmailTemplateService.getTemplateConfig();
          await labelEmailTemplateService.saveTemplateConfig(
            {
              ...existingLabelCfg,
              subjectTemplate: updated.defaultSubject,
              htmlBodyTemplate: htmlBody,
            },
            currentAdminEmail
          );
        } catch {
          // Non-blocking sync
        }
      }

      setTemplates((prev) => {
        const exists = prev.some((t) => t.id === updated.id);
        return exists ? prev.map((t) => (t.id === updated.id ? updated : t)) : [updated, ...prev];
      });
      setEditingTemplate(updated);
      showToast('success', `Saved "${updated.name}" — live outgoing emails will use this design.`);
    } catch (err: any) {
      showToast('error', 'Failed to save template: ' + (err?.message || 'Permission error'));
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = () => {
    if (!editingTemplate) return;
    const base = PRELOADED_EMAIL_TEMPLATES.find((t) => t.id === editingTemplate.id);
    if (!base) {
      showToast('error', 'Custom templates do not have a system default to restore.');
      return;
    }
    if (!window.confirm(`Reset "${editingTemplate.name}" back to the system default layout?`)) return;
    const { blocks: defBlocks, theme: defTheme } = getDefaultBlocksForTemplate({
      ...base,
      blocks: undefined,
      theme: undefined,
    });
    setEditingTemplate({ ...base });
    setBlocks(defBlocks);
    setTheme(defTheme);
    setSelectedBlockId(defBlocks[0]?.id || null);
    showToast('success', 'Restored system default layout. Click Save Template to publish.');
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate || !testEmailTo.trim()) return;
    setSendingTest(true);
    try {
      const renderedSubject = `[TEST] ${applySamplePlaceholders(editingTemplate.defaultSubject)}`;
      const renderedHtml = applySamplePlaceholders(compiledHtml);
      await sendOutboundEmail({
        toEmail: testEmailTo.trim(),
        subject: renderedSubject,
        htmlBody: renderedHtml,
        eventType: `TEST_${editingTemplate.id.toUpperCase()}`,
        metadata: { templateId: editingTemplate.id, isTest: true },
      });
      showToast('success', `Test email dispatched to ${testEmailTo.trim()}.`);
      setShowTestModal(false);
    } catch (err: any) {
      showToast('error', 'Failed to dispatch test email: ' + (err?.message || 'Gateway error'));
    } finally {
      setSendingTest(false);
    }
  };

  const insertVariableIntoSelectedBlock = (varName: string) => {
    const token = `{{${varName}}}`;
    if (selectedBlock) {
      if (selectedBlock.type === 'text' || selectedBlock.type === 'hero' || selectedBlock.type === 'callout') {
        updateBlock(selectedBlock.id, { body: `${selectedBlock.body || ''} ${token}`.trim() });
      } else if (selectedBlock.type === 'button') {
        updateBlock(selectedBlock.id, { buttonUrl: token });
      } else if (selectedBlock.type === 'header') {
        updateBlock(selectedBlock.id, { brandName: `${selectedBlock.brandName || ''} ${token}`.trim() });
      }
    }
    navigator.clipboard?.writeText(token).catch(() => {});
    setCopiedVar(varName);
    setTimeout(() => setCopiedVar(null), 1500);
  };

  // Filtered templates for Gallery
  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.defaultSubject.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [templates, categoryFilter, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: templates.length };
    for (const t of templates) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, [templates]);

  const renderPreviewText = (val?: string) => {
    const str = val || '';
    return showSampleData ? applySamplePlaceholders(str) : str;
  };

  // =========================================================================
  // VIEW 1: TEMPLATE GALLERY
  // =========================================================================
  if (!editingTemplate) {
    return (
      <section className="space-y-5">
        {/* Gallery Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Email Template Gallery &amp; Visual Studio
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Browse all {templates.length} outgoing system email templates. Click any template to edit with the drag-and-drop graphical builder.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates..."
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 w-52"
                />
              </div>

              <button
                type="button"
                onClick={handleSyncAllBrandDefaults}
                disabled={syncingDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                title="Refresh all 13 system templates in Firestore to the nationwide CommunityFoodTrucks.com designs"
              >
                {syncingDefaults ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>{syncingDefaults ? 'Syncing...' : 'Sync Brand Defaults'}</span>
              </button>

              <button
                type="button"
                onClick={handleCreateBlankTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Email Template</span>
              </button>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All Templates ({categoryCounts.ALL || 0})
            </button>
            {(Object.keys(CATEGORY_META) as EmailTemplateDefinition['category'][]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {CATEGORY_META[cat].label} ({categoryCounts[cat] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Toast Feedback */}
        {feedback && (
          <div
            role="alert"
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2.5 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Template Gallery Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
            <span className="text-xs font-medium">Loading system email templates...</span>
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2">
            <Mail className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">No matching email templates</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Try clearing your search or switching category filters.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredTemplates.map((tpl) => {
              const catMeta = CATEGORY_META[tpl.category] || CATEGORY_META.catering;
              const { blocks: previewBlocks, theme: previewTheme } = getDefaultBlocksForTemplate(tpl);
              const thumbHtml = applySamplePlaceholders(
                tpl.blocks && tpl.blocks.length > 0
                  ? compileEmailBlocksToHtml(previewBlocks, previewTheme)
                  : compileEmailBlocksToHtml(previewBlocks, previewTheme)
              );
              const isCustomized = Boolean(tpl.blocks && tpl.blocks.length > 0);
              const isSystem = PRELOADED_EMAIL_TEMPLATES.some((p) => p.id === tpl.id);

              return (
                <article
                  key={tpl.id}
                  className="group bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
                >
                  {/* Live Scaled Miniature Email Preview */}
                  <div
                    onClick={() => openTemplateInEditor(tpl)}
                    className="relative h-52 bg-slate-100 dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800 overflow-hidden cursor-pointer"
                  >
                    <iframe
                      title={`Preview of ${tpl.name}`}
                      srcDoc={thumbHtml}
                      sandbox=""
                      className="pointer-events-none border-0 origin-top-left"
                      style={{
                        width: '640px',
                        height: '520px',
                        transform: 'scale(0.54)',
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-3">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-lg">
                        <Sparkles className="w-3.5 h-3.5" />
                        Open in Visual Editor
                      </span>
                    </div>
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-xs ${catMeta.badgeClass}`}>
                        {catMeta.label}
                      </span>
                      {isCustomized && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shadow-2xs">
                          Customized
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {tpl.description}
                      </p>
                      <div className="pt-1">
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 rounded-lg px-2.5 py-1.5 truncate">
                          <span className="font-semibold text-slate-400 mr-1">Subj:</span>
                          {tpl.defaultSubject}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openTemplateInEditor(tpl)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Edit Visually</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPreviewModalTemplate(tpl)}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                        title="Full Preview"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicateTemplate(tpl)}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                        title="Duplicate Template"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      {!isSystem && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl)}
                          className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                          title="Delete Custom Template"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Full-Size Gallery Preview Modal */}
        {previewModalTemplate && (
          <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {previewModalTemplate.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Subject: {applySamplePlaceholders(previewModalTemplate.defaultSubject)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPreviewModalDevice('desktop')}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        previewModalDevice === 'desktop'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewModalDevice('mobile')}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        previewModalDevice === 'mobile'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewModalTemplate;
                      setPreviewModalTemplate(null);
                      openTemplateInEditor(target);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Edit Visually
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewModalTemplate(null)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-4 flex justify-center">
                <iframe
                  title="Email Full Preview"
                  sandbox=""
                  srcDoc={applySamplePlaceholders(
                    compileEmailBlocksToHtml(
                      getDefaultBlocksForTemplate(previewModalTemplate).blocks,
                      getDefaultBlocksForTemplate(previewModalTemplate).theme
                    )
                  )}
                  className="bg-white rounded-xl shadow-md border border-slate-200 dark:border-slate-800 transition-all"
                  style={{
                    width: previewModalDevice === 'mobile' ? '375px' : '640px',
                    minHeight: '560px',
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // =========================================================================
  // VIEW 2: 3-PANE DRAG-AND-DROP GRAPHICAL EMAIL EDITOR
  // =========================================================================
  return (
    <section className="space-y-4">
      {/* Top Studio Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 sm:px-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setEditingTemplate(null)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Gallery</span>
            </button>

            <input
              type="text"
              value={editingTemplate.name}
              onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
              className="min-w-0 flex-1 max-w-md bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 focus:bg-slate-50 dark:focus:bg-slate-950 rounded-lg px-2 py-1 text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none"
              placeholder="Template Name..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Visual / Preview / HTML switcher */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(
                [
                  { id: 'visual', label: 'Builder', icon: Sparkles },
                  { id: 'preview', label: 'Preview', icon: Eye },
                  { id: 'html', label: 'HTML', icon: Code },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCanvasMode(m.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      canvasMode === m.id
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Desktop / Mobile width toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setDeviceMode('desktop')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  deviceMode === 'desktop'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-500'
                }`}
                title="Desktop (600px)"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeviceMode('mobile')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  deviceMode === 'mobile'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-500'
                }`}
                title="Mobile (375px)"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowTestModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Send Test</span>
            </button>

            <button
              type="button"
              onClick={handleResetToDefault}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              title="Reset to system default"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save Template'}</span>
            </button>
          </div>
        </div>

        {/* Subject Line & Sample Data Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0">Subject</span>
            <input
              type="text"
              value={editingTemplate.defaultSubject}
              onChange={(e) => setEditingTemplate({ ...editingTemplate, defaultSubject: e.target.value })}
              className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              placeholder="Email subject line (supports {{variables}})..."
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={showSampleData}
              onChange={(e) => setShowSampleData(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Preview with sample data</span>
          </label>
        </div>
      </div>

      {/* Toast Feedback */}
      {feedback && (
        <div
          role="alert"
          className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* 3-PANE STUDIO WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE: BLOCK PALETTE / THEME / VARIABLES */}
        <aside className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
            {(
              [
                { id: 'blocks', label: 'Blocks', icon: Plus },
                { id: 'theme', label: 'Theme', icon: Palette },
                { id: 'vars', label: 'Vars', icon: Braces },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                    leftTab === t.id
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-3.5 max-h-[640px] overflow-y-auto custom-scrollbar">
            {leftTab === 'blocks' && (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Drag any block onto the email canvas, or click to append it.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {PALETTE_BLOCKS.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      onDragStart={() => setDragPayload({ kind: 'new', blockType: item.type })}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDropTargetIndex(null);
                      }}
                      onClick={() => insertBlockAt(item.type, blocks.length)}
                      className="flex flex-col items-start gap-1 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-indigo-50/70 dark:hover:bg-indigo-500/10 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-left transition cursor-grab active:cursor-grabbing"
                    >
                      <span className="p-1.5 rounded-lg bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                        {item.icon}
                      </span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight mt-0.5">
                        {item.label}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                        {item.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {leftTab === 'theme' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Email Style Preset
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        { id: 'cft_signature', label: 'CommunityFoodTrucks.com', swatch: '#0f172a', accent: '#f97316' },
                        { id: 'clean_light', label: 'Clean Light', swatch: '#ffffff', accent: '#4f46e5' },
                        { id: 'midnight_dark', label: 'Midnight Dark', swatch: '#0f172a', accent: '#f59e0b' },
                        { id: 'warm_culinary', label: 'Warm Culinary', swatch: '#fffbeb', accent: '#ea580c' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setTheme({ ...EMAIL_THEME_PRESETS[p.id] })}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          theme.preset === p.id
                            ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-full border border-slate-300"
                            style={{ background: p.swatch }}
                          />
                          <span>{p.label}</span>
                        </span>
                        <span className="w-3 h-3 rounded-full" style={{ background: p.accent }} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Outer BG</label>
                    <input
                      type="color"
                      value={theme.outerBg}
                      onChange={(e) => setTheme({ ...theme, outerBg: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Card BG</label>
                    <input
                      type="color"
                      value={theme.cardBg}
                      onChange={(e) => setTheme({ ...theme, cardBg: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Accent</label>
                    <input
                      type="color"
                      value={theme.accentColor}
                      onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Text Color</label>
                    <input
                      type="color"
                      value={theme.textColor}
                      onChange={(e) => setTheme({ ...theme, textColor: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Corner Radius</span>
                    <span className="font-mono">{theme.cardRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={theme.cardRadius}
                    onChange={(e) => setTheme({ ...theme, cardRadius: Number(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>
            )}

            {leftTab === 'vars' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Click a variable to copy and insert it into the selected block:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(editingTemplate.placeholders || ['clientName', 'eventTitle', 'eventDate', 'magicLink']).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => insertVariableIntoSelectedBlock(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 text-[11px] font-mono font-semibold transition cursor-pointer"
                      >
                        {copiedVar === v ? <Check className="w-3 h-3" /> : null}
                        <span>{`{{${v}}}`}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Companion SMS Copy
                  </label>
                  <textarea
                    rows={4}
                    value={editingTemplate.smsBody || ''}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, smsBody: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    placeholder="Short SMS message sent alongside this email..."
                  />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANE: INTERACTIVE DRAG-AND-DROP CANVAS */}
        <div className="xl:col-span-6 bg-slate-100/90 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-6 min-h-[640px] flex flex-col items-center overflow-x-auto">
          {canvasMode === 'html' ? (
            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Compiled Email-Safe HTML (Gmail / Apple Mail / Outlook)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(compiledHtml).catch(() => {});
                    setCopiedHtml(true);
                    setTimeout(() => setCopiedHtml(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedHtml ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedHtml ? 'Copied HTML' : 'Copy HTML'}</span>
                </button>
              </div>
              <pre className="w-full max-h-[580px] overflow-auto bg-slate-900 text-slate-100 p-4 rounded-xl text-[11px] font-mono leading-relaxed border border-slate-800">
                {compiledHtml}
              </pre>
            </div>
          ) : canvasMode === 'preview' ? (
            <iframe
              title="Live Email Preview"
              sandbox=""
              srcDoc={previewHtml}
              className="bg-white rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 transition-all"
              style={{
                width: deviceMode === 'mobile' ? '375px' : '100%',
                maxWidth: '640px',
                minHeight: '600px',
              }}
            />
          ) : (
            /* VISUAL DRAG-AND-DROP BUILDER CANVAS */
            <div
              className="w-full transition-all rounded-2xl shadow-lg overflow-hidden border"
              style={{
                maxWidth: deviceMode === 'mobile' ? '375px' : `${theme.maxWidth}px`,
                backgroundColor: theme.cardBg,
                borderColor: theme.cardBorder,
                borderRadius: `${theme.cardRadius}px`,
                fontFamily: theme.fontFamily,
              }}
            >
              {blocks.length === 0 ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetIndex(0);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropAt(0);
                  }}
                  className="p-12 text-center border-2 border-dashed border-indigo-400/60 m-4 rounded-xl space-y-2"
                >
                  <Sparkles className="w-6 h-6 text-indigo-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Drop your first email block here</p>
                  <p className="text-xs text-slate-500">Or click any block in the left palette to add it.</p>
                </div>
              ) : (
                blocks.map((block, idx) => {
                  const isSelected = block.id === selectedBlockId;
                  const isDropBefore = dropTargetIndex === idx;

                  return (
                    <div key={block.id} className="relative">
                      {/* Drop Indicator Above Block */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDropTargetIndex(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropAt(idx);
                        }}
                        className={`transition-all ${
                          isDropBefore
                            ? 'h-2.5 bg-indigo-500/80 ring-2 ring-indigo-300'
                            : dragPayload
                            ? 'h-2 bg-indigo-500/15 hover:bg-indigo-500/40'
                            : 'h-0'
                        }`}
                      />

                      {/* Interactive Block Wrapper */}
                      <div
                        draggable
                        onDragStart={() => setDragPayload({ kind: 'existing', blockId: block.id })}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setDropTargetIndex(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDropTargetIndex(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropAt(idx);
                        }}
                        onClick={() => setSelectedBlockId(block.id)}
                        className={`group relative cursor-pointer transition-all ${
                          isSelected
                            ? 'ring-2 ring-inset ring-indigo-500'
                            : 'hover:ring-1 hover:ring-inset hover:ring-indigo-400/60'
                        }`}
                      >
                        {/* Floating Block Controls */}
                        <div
                          className={`absolute top-1.5 right-1.5 z-20 flex items-center gap-0.5 bg-slate-900/95 text-white rounded-lg p-0.5 shadow-md transition-opacity ${
                            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="p-1 text-slate-400 cursor-grab" title="Drag to reorder">
                            <GripVertical className="w-3 h-3" />
                          </span>
                          <button
                            type="button"
                            onClick={() => moveBlock(block.id, 'up')}
                            disabled={idx === 0}
                            className="p-1 hover:bg-slate-700 rounded disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(block.id, 'down')}
                            disabled={idx === blocks.length - 1}
                            className="p-1 hover:bg-slate-700 rounded disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateBlock(block.id)}
                            className="p-1 hover:bg-slate-700 rounded cursor-pointer"
                            title="Duplicate Block"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteBlock(block.id)}
                            className="p-1 hover:bg-rose-600 rounded cursor-pointer"
                            title="Delete Block"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Rendered Block Visual */}
                        {block.type === 'header' && (
                          <div
                            style={{
                              backgroundColor: block.bgColor || '#0f172a',
                              color: block.textColor || '#ffffff',
                              borderBottom: `3px solid ${block.accentColor || theme.accentColor}`,
                              padding: `${block.paddingY ?? 24}px 28px`,
                              textAlign: block.align || 'center',
                            }}
                          >
                            {block.badgeText && (
                              <div className="mb-2">
                                <span
                                  className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: block.accentColor || theme.accentColor,
                                    color:
                                      (block.accentColor || '').toLowerCase() === '#f59e0b' ||
                                      (block.accentColor || '').toLowerCase() === '#38bdf8'
                                        ? '#0f172a'
                                        : '#ffffff',
                                  }}
                                >
                                  {renderPreviewText(block.badgeText)}
                                </span>
                              </div>
                            )}
                            <h1 className="text-xl font-extrabold tracking-tight leading-snug">
                              {renderPreviewText(block.brandName)}
                            </h1>
                            {block.subtitle && (
                              <p className="text-xs text-slate-400 mt-1">{renderPreviewText(block.subtitle)}</p>
                            )}
                          </div>
                        )}

                        {block.type === 'hero' && (
                          <div
                            style={{
                              padding: `${block.paddingY ?? 16}px 28px`,
                              textAlign: block.align || 'left',
                            }}
                          >
                            {block.eyebrow && (
                              <p
                                className="text-[11px] font-extrabold uppercase tracking-wider mb-1"
                                style={{ color: theme.accentColor }}
                              >
                                {renderPreviewText(block.eyebrow)}
                              </p>
                            )}
                            <h2
                              className="text-xl font-extrabold leading-snug"
                              style={{ color: theme.textColor }}
                            >
                              {renderPreviewText(block.heading)}
                            </h2>
                            {block.body && (
                              <p
                                className="text-sm leading-relaxed mt-2 whitespace-pre-line"
                                style={{ color: theme.mutedTextColor }}
                              >
                                {renderPreviewText(block.body)}
                              </p>
                            )}
                          </div>
                        )}

                        {block.type === 'text' && (
                          <div
                            style={{
                              padding: `${block.paddingY ?? 10}px 28px`,
                              textAlign: block.align || 'left',
                            }}
                          >
                            <p
                              className="leading-relaxed whitespace-pre-line"
                              style={{
                                color: block.textColor || theme.mutedTextColor,
                                fontSize: `${block.fontSize || 15}px`,
                              }}
                            >
                              {renderPreviewText(block.body)}
                            </p>
                          </div>
                        )}

                        {block.type === 'image' && (
                          <div
                            style={{
                              padding: `${block.paddingY ?? 12}px 28px`,
                              textAlign: block.align || 'center',
                            }}
                          >
                            <img
                              src={block.imageUrl}
                              alt={block.altText || ''}
                              className="w-full h-auto block object-cover max-h-64"
                              style={{ borderRadius: `${block.borderRadius ?? 12}px` }}
                            />
                            {block.caption && (
                              <p className="text-xs mt-2" style={{ color: theme.mutedTextColor }}>
                                {renderPreviewText(block.caption)}
                              </p>
                            )}
                          </div>
                        )}

                        {block.type === 'button' && (
                          <div
                            style={{
                              padding: `${block.paddingY ?? 18}px 28px`,
                              textAlign: block.align || 'center',
                            }}
                          >
                            <span
                              className={block.fullWidth ? 'block w-full text-center' : 'inline-block'}
                              style={{
                                backgroundColor: block.buttonBgColor || theme.accentColor,
                                color: block.buttonTextColor || '#ffffff',
                                borderRadius: `${block.borderRadius ?? 10}px`,
                                padding: '12px 26px',
                                fontWeight: 700,
                                fontSize: '14px',
                              }}
                            >
                              {renderPreviewText(block.buttonText)}
                            </span>
                          </div>
                        )}

                        {block.type === 'callout' && (
                          <div style={{ padding: `${block.paddingY ?? 14}px 28px` }}>
                            <div
                              className="rounded-lg p-4"
                              style={{
                                backgroundColor: block.bgColor || '#f8fafc',
                                borderLeft: `4px solid ${block.accentColor || theme.accentColor}`,
                              }}
                            >
                              {block.heading && (
                                <p
                                  className="text-sm font-extrabold mb-1"
                                  style={{ color: block.accentColor || theme.accentColor }}
                                >
                                  {renderPreviewText(block.heading)}
                                </p>
                              )}
                              <p
                                className="text-xs leading-relaxed whitespace-pre-line"
                                style={{ color: block.textColor || theme.mutedTextColor }}
                              >
                                {renderPreviewText(block.body)}
                              </p>
                            </div>
                          </div>
                        )}

                        {block.type === 'details_table' && (
                          <div style={{ padding: `${block.paddingY ?? 12}px 28px` }}>
                            <div
                              className="rounded-xl p-4 border"
                              style={{
                                backgroundColor: block.bgColor || '#f8fafc',
                                borderColor: theme.cardBorder,
                              }}
                            >
                              {block.tableTitle && (
                                <p
                                  className="text-[11px] font-extrabold uppercase tracking-wider mb-2"
                                  style={{ color: theme.accentColor }}
                                >
                                  {renderPreviewText(block.tableTitle)}
                                </p>
                              )}
                              <div className="divide-y" style={{ borderColor: theme.cardBorder }}>
                                {(block.rows || []).map((row) => (
                                  <div key={row.id} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                                    <span style={{ color: theme.mutedTextColor }}>{renderPreviewText(row.label)}</span>
                                    <span className="font-bold text-right" style={{ color: theme.textColor }}>
                                      {renderPreviewText(row.value)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'divider' && (
                          <div style={{ padding: `${block.paddingY ?? 14}px 28px` }}>
                            <hr style={{ borderColor: block.dividerColor || theme.cardBorder }} />
                          </div>
                        )}

                        {block.type === 'spacer' && (
                          <div
                            className="flex items-center justify-center text-[10px] text-slate-400/70"
                            style={{ height: `${block.height || 20}px` }}
                          >
                            {isSelected ? `Spacer (${block.height || 20}px)` : ''}
                          </div>
                        )}

                        {block.type === 'footer' && (
                          <div
                            style={{
                              padding: `${block.paddingY ?? 18}px 28px`,
                              borderTop: `1px solid ${theme.cardBorder}`,
                              textAlign: block.align || 'center',
                            }}
                          >
                            <p className="text-xs font-bold" style={{ color: theme.mutedTextColor }}>
                              {renderPreviewText(block.companyName)}
                            </p>
                            {block.companyAddress && (
                              <p className="text-[11px] opacity-80 mt-0.5" style={{ color: theme.mutedTextColor }}>
                                {renderPreviewText(block.companyAddress)}
                              </p>
                            )}
                            {block.footerNote && (
                              <p className="text-[11px] opacity-70 mt-1.5" style={{ color: theme.mutedTextColor }}>
                                {renderPreviewText(block.footerNote)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Bottom Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetIndex(blocks.length);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropAt(blocks.length);
                }}
                className={`transition-all text-center text-[11px] font-semibold ${
                  dropTargetIndex === blocks.length
                    ? 'py-4 bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border-t-2 border-indigo-500'
                    : dragPayload
                    ? 'py-3 bg-indigo-500/5 text-slate-400'
                    : 'h-2'
                }`}
              >
                {dragPayload ? 'Drop block at bottom' : ''}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: BLOCK PROPERTIES INSPECTOR */}
        <aside className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {selectedBlock ? `${selectedBlock.type.replace('_', ' ')} Properties` : 'Inspector'}
            </span>
            {selectedBlock && (
              <button
                type="button"
                onClick={() => deleteBlock(selectedBlock.id)}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>

          <div className="p-4 max-h-[600px] overflow-y-auto custom-scrollbar space-y-3.5">
            {!selectedBlock ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                Select any block on the canvas to customize its content, colors, and layout.
              </p>
            ) : (
              <>
                {/* Alignment Control (for blocks that support it) */}
                {['header', 'hero', 'text', 'image', 'button', 'footer'].includes(selectedBlock.type) && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Alignment
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as const
                      ).map((a) => {
                        const Icon = a.icon;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => updateBlock(selectedBlock.id, { align: a.id })}
                            className={`py-1.5 rounded-lg flex justify-center cursor-pointer transition ${
                              (selectedBlock.align || 'left') === a.id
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
                )}

                {/* HEADER FIELDS */}
                {selectedBlock.type === 'header' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Brand Title</label>
                      <input
                        type="text"
                        value={selectedBlock.brandName || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { brandName: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Subtitle</label>
                      <input
                        type="text"
                        value={selectedBlock.subtitle || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { subtitle: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Top Badge</label>
                      <input
                        type="text"
                        value={selectedBlock.badgeText || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { badgeText: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Header BG</label>
                        <input
                          type="color"
                          value={selectedBlock.bgColor || '#0f172a'}
                          onChange={(e) => updateBlock(selectedBlock.id, { bgColor: e.target.value })}
                          className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Accent</label>
                        <input
                          type="color"
                          value={selectedBlock.accentColor || theme.accentColor}
                          onChange={(e) => updateBlock(selectedBlock.id, { accentColor: e.target.value })}
                          className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* HERO FIELDS */}
                {selectedBlock.type === 'hero' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Eyebrow Label</label>
                      <input
                        type="text"
                        value={selectedBlock.eyebrow || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { eyebrow: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Headline</label>
                      <input
                        type="text"
                        value={selectedBlock.heading || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { heading: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Intro Paragraph</label>
                      <textarea
                        rows={4}
                        value={selectedBlock.body || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { body: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {/* TEXT FIELDS */}
                {selectedBlock.type === 'text' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Body Copy</label>
                      <textarea
                        rows={5}
                        value={selectedBlock.body || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { body: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        <span>Font Size</span>
                        <span className="font-mono">{selectedBlock.fontSize || 15}px</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={22}
                        value={selectedBlock.fontSize || 15}
                        onChange={(e) => updateBlock(selectedBlock.id, { fontSize: Number(e.target.value) })}
                        className="w-full accent-indigo-600"
                      />
                    </div>
                  </>
                )}

                {/* IMAGE FIELDS */}
                {selectedBlock.type === 'image' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Image URL</label>
                      <input
                        type="url"
                        value={selectedBlock.imageUrl || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { imageUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Caption</label>
                      <input
                        type="text"
                        value={selectedBlock.caption || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { caption: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {/* BUTTON FIELDS */}
                {selectedBlock.type === 'button' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Button Text</label>
                      <input
                        type="text"
                        value={selectedBlock.buttonText || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { buttonText: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Destination URL</label>
                      <input
                        type="text"
                        value={selectedBlock.buttonUrl || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { buttonUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Button Color</label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {QUICK_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              updateBlock(selectedBlock.id, {
                                buttonBgColor: hex,
                                buttonTextColor: hex === '#f59e0b' || hex === '#ffffff' ? '#0f172a' : '#ffffff',
                              })
                            }
                            className="w-6 h-6 rounded-full border border-slate-300 cursor-pointer"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedBlock.fullWidth)}
                        onChange={(e) => updateBlock(selectedBlock.id, { fullWidth: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Full-width CTA button</span>
                    </label>
                  </>
                )}

                {/* CALLOUT FIELDS */}
                {selectedBlock.type === 'callout' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Callout Title</label>
                      <input
                        type="text"
                        value={selectedBlock.heading || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { heading: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Callout Body</label>
                      <textarea
                        rows={4}
                        value={selectedBlock.body || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { body: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Box BG</label>
                        <input
                          type="color"
                          value={selectedBlock.bgColor || '#f8fafc'}
                          onChange={(e) => updateBlock(selectedBlock.id, { bgColor: e.target.value })}
                          className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Left Accent</label>
                        <input
                          type="color"
                          value={selectedBlock.accentColor || theme.accentColor}
                          onChange={(e) => updateBlock(selectedBlock.id, { accentColor: e.target.value })}
                          className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* DETAILS TABLE FIELDS */}
                {selectedBlock.type === 'details_table' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Table Heading</label>
                      <input
                        type="text"
                        value={selectedBlock.tableTitle || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { tableTitle: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold uppercase text-slate-500">Summary Rows</label>
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(selectedBlock.id, {
                              rows: [
                                ...(selectedBlock.rows || []),
                                { id: createBlockId('row'), label: 'Label', value: '{{clientName}}' },
                              ],
                            })
                          }
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          + Add Row
                        </button>
                      </div>
                      {(selectedBlock.rows || []).map((row) => (
                        <div key={row.id} className="grid grid-cols-11 gap-1 items-center">
                          <input
                            type="text"
                            value={row.label}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, {
                                rows: (selectedBlock.rows || []).map((r) =>
                                  r.id === row.id ? { ...r, label: e.target.value } : r
                                ),
                              })
                            }
                            className="col-span-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-900 dark:text-white"
                            placeholder="Label"
                          />
                          <input
                            type="text"
                            value={row.value}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, {
                                rows: (selectedBlock.rows || []).map((r) =>
                                  r.id === row.id ? { ...r, value: e.target.value } : r
                                ),
                              })
                            }
                            className="col-span-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-900 dark:text-white"
                            placeholder="Value"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(selectedBlock.id, {
                                rows: (selectedBlock.rows || []).filter((r) => r.id !== row.id),
                              })
                            }
                            className="col-span-1 p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* SPACER FIELDS */}
                {selectedBlock.type === 'spacer' && (
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      <span>Height</span>
                      <span className="font-mono">{selectedBlock.height || 20}px</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={64}
                      value={selectedBlock.height || 20}
                      onChange={(e) => updateBlock(selectedBlock.id, { height: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}

                {/* FOOTER FIELDS */}
                {selectedBlock.type === 'footer' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Company Name</label>
                      <input
                        type="text"
                        value={selectedBlock.companyName || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { companyName: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Address / Line</label>
                      <input
                        type="text"
                        value={selectedBlock.companyAddress || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { companyAddress: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Footer Note</label>
                      <textarea
                        rows={3}
                        value={selectedBlock.footerNote || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { footerNote: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {/* Vertical Padding Control */}
                {selectedBlock.type !== 'spacer' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      <span>Vertical Padding</span>
                      <span className="font-mono">{selectedBlock.paddingY ?? 14}px</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={40}
                      value={selectedBlock.paddingY ?? 14}
                      onChange={(e) => updateBlock(selectedBlock.id, { paddingY: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* SEND TEST EMAIL MODAL */}
      {showTestModal && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendTestEmail}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-indigo-600" />
                <span>Send Test Email</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowTestModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sends the compiled HTML with realistic sample data through your active Email Gateway.
            </p>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Recipient Email</label>
              <input
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                placeholder="you@example.com"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTestModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingTest}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{sendingTest ? 'Sending...' : 'Send Test'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
