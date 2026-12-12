import React, { useState, useEffect } from 'react';
import { 
  Globe, 
  Search, 
  Share2, 
  Code, 
  Save, 
  Check, 
  RotateCcw, 
  Sparkles, 
  AlertCircle, 
  ExternalLink,
  Layers,
  Image,
  CheckCircle2,
  FileText,
  Target,
  Rocket,
  Key
} from 'lucide-react';
import { useSeoMetadata } from '../../hooks/useSeoMetadata';
import { seoCmsService, PageSeoMetadata, DEFAULT_SEO_PAGES } from '../../services/seoCmsService';
import { AdWordsPixelManager } from '../seo/AdWordsPixelManager';
import { PpcLandingPageGenerator } from './PpcLandingPageGenerator';
import { AdWordsKeywordPlanner } from './AdWordsKeywordPlanner';

export function AdminSeoCmsTab() {
  const [activeSubTab, setActiveSubTab] = useState<'meta' | 'pixels' | 'ppc-pages' | 'keywords'>('meta');
  const { seoPages, loading } = useSeoMetadata();
  const [selectedRouteId, setSelectedRouteId] = useState<string>('route_home');
  const [formData, setFormData] = useState<PageSeoMetadata>(DEFAULT_SEO_PAGES[0]);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Sync form when selected page changes
  useEffect(() => {
    const matched = seoPages.find(p => p.id === selectedRouteId) || seoPages[0];
    if (matched) {
      setFormData(matched);
      setJsonError(null);
    }
  }, [selectedRouteId, seoPages]);

  const handleInputChange = (field: keyof PageSeoMetadata, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));

    if (field === 'jsonLdSchema') {
      try {
        JSON.parse(value);
        setJsonError(null);
      } catch (err: any) {
        setJsonError('Invalid JSON format for Structured Data schema.');
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (jsonError) {
      alert('Please fix the JSON-LD schema syntax error before saving.');
      return;
    }

    setSaving(true);
    try {
      await seoCmsService.saveSeoPage(formData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to save SEO metadata:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    const defaultItem = DEFAULT_SEO_PAGES.find(p => p.id === formData.id) || DEFAULT_SEO_PAGES[0];
    if (confirm(`Reset SEO metadata for ${formData.pageName} back to system defaults?`)) {
      setFormData(defaultItem);
      await seoCmsService.saveSeoPage(defaultItem);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    }
  };

  // Length indicators
  const titleLength = formData.titleTag?.length || 0;
  const descLength = formData.metaDescription?.length || 0;

  const getTitleQuality = () => {
    if (titleLength >= 30 && titleLength <= 60) return { color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30', label: 'Optimal Length (30-60 chars)' };
    if (titleLength < 30) return { color: 'text-amber-500 bg-amber-500/10 border-amber-500/30', label: 'Too Short (< 30 chars)' };
    return { color: 'text-rose-500 bg-rose-500/10 border-rose-500/30', label: 'May Truncate (> 60 chars)' };
  };

  const getDescQuality = () => {
    if (descLength >= 120 && descLength <= 160) return { color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30', label: 'Optimal Length (120-160 chars)' };
    if (descLength < 120) return { color: 'text-amber-500 bg-amber-500/10 border-amber-500/30', label: 'Too Short (< 120 chars)' };
    return { color: 'text-rose-500 bg-rose-500/10 border-rose-500/30', label: 'May Truncate (> 160 chars)' };
  };

  const titleQuality = getTitleQuality();
  const descQuality = getDescQuality();

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-400 font-medium animate-pulse">
        Loading SEO Management CMS...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* CMS Header & Route Selector */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Globe className="w-4 h-4" />
              </span>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                Search Engine Metadata CMS
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dynamically customize Title Tags, Meta Descriptions, OpenGraph Social Cards, and JSON-LD for major pages.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefault}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Page Defaults</span>
            </button>
          </div>
        </div>

        {/* Sub-Tab Navigation Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('meta')}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'meta'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Page Meta & Head Tags</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('pixels')}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'pixels'
                ? 'bg-amber-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-amber-300" />
            <span>AdWords & Meta Pixels</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('ppc-pages')}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'ppc-pages'
                ? 'bg-purple-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Rocket className="w-3.5 h-3.5 text-purple-300" />
            <span>PPC Landing Page Links</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('keywords')}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'keywords'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Key className="w-3.5 h-3.5 text-emerald-300" />
            <span>Keyword & Negative Exporter</span>
          </button>
        </div>

        {/* Route Selector Chips (Shown when editing Page Meta) */}
        {activeSubTab === 'meta' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar animate-in fade-in">
            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider shrink-0 pr-1">
              Select Page:
            </span>
            {seoPages.map((page) => (
              <button
                key={page.id}
                type="button"
                onClick={() => setSelectedRouteId(page.id)}
                className={`px-4 py-2 rounded-2xl text-xs font-extrabold transition-all shrink-0 cursor-pointer flex items-center gap-2 border ${
                  selectedRouteId === page.id
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-transparent shadow-md scale-102'
                    : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <span>{page.pageName}</span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                  selectedRouteId === page.id ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}>
                  {page.route}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {activeSubTab === 'meta' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in">
        {/* Left Column: Editable Form Fields */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-500" />
                <span>SEO Tags for {formData.pageName}</span>
              </h3>
              <span className="text-xs font-mono text-slate-400">
                Route: {formData.route}
              </span>
            </div>

            {/* Title Tag */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Search Engine Title Tag (`&lt;title&gt;`)
                </label>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${titleQuality.color}`}>
                  {titleLength} / 60 chars • {titleQuality.label}
                </span>
              </div>
              <input
                type="text"
                value={formData.titleTag || ''}
                onChange={(e) => handleInputChange('titleTag', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Page Title Tag..."
                required
              />
            </div>

            {/* Meta Description */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Meta Description (`&lt;meta name="description"&gt;`)
                </label>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${descQuality.color}`}>
                  {descLength} / 160 chars • {descQuality.label}
                </span>
              </div>
              <textarea
                value={formData.metaDescription || ''}
                onChange={(e) => handleInputChange('metaDescription', e.target.value)}
                rows={3}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Page Meta Description..."
                required
              />
            </div>

            {/* OpenGraph Image URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Image className="w-3.5 h-3.5 text-indigo-500" />
                <span>OpenGraph Social Image URL (`og:image`)</span>
              </label>
              <input
                type="url"
                value={formData.ogImage || ''}
                onChange={(e) => handleInputChange('ogImage', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="https://images.unsplash.com/..."
              />
            </div>

            {/* Canonical URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5 text-indigo-500" />
                <span>Canonical URL (`&lt;link rel="canonical"&gt;`)</span>
              </label>
              <input
                type="url"
                value={formData.canonicalUrl || ''}
                onChange={(e) => handleInputChange('canonicalUrl', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="https://bellevuefoodtrucks.com/..."
              />
            </div>

            {/* JSON-LD Schema */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Code className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Schema.org JSON-LD Structured Data</span>
                </label>
                {jsonError && (
                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    Invalid JSON
                  </span>
                )}
              </div>
              <textarea
                value={formData.jsonLdSchema || ''}
                onChange={(e) => handleInputChange('jsonLdSchema', e.target.value)}
                rows={5}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-2xl text-[11px] font-mono text-emerald-400 focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder='{"@context": "https://schema.org", ...}'
              />
            </div>

            {/* Submit Bar */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
              >
                {saveSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>Published to Live Site!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save & Publish SEO Meta'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Real-Time Live Simulators */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Google Search Snippet Simulator */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                <Search className="w-4 h-4 text-blue-500" />
                <span>Google Search Snippet Simulator</span>
              </div>
              <span className="text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20">
                SERP Preview
              </span>
            </div>

            {/* Google Result Card */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1 font-sans text-left">
              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-normal">
                <div className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[9px] font-black flex items-center justify-center">
                  B
                </div>
                <span className="text-[11px] text-slate-700 dark:text-slate-300">
                  {formData.canonicalUrl || `https://bellevuefoodtrucks.com${formData.route}`}
                </span>
              </div>

              <h3 className="text-base sm:text-lg text-blue-600 dark:text-blue-400 hover:underline font-normal cursor-pointer leading-tight">
                {formData.titleTag || 'Page Title Tag'}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
                {formData.metaDescription || 'Meta description will appear here in Google search engine result pages.'}
              </p>
            </div>
          </div>

          {/* 2. OpenGraph Social Card Preview */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                <Share2 className="w-4 h-4 text-purple-500" />
                <span>Social Share Card Preview</span>
              </div>
              <span className="text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded-full border border-purple-500/20">
                Slack / Twitter / Facebook
              </span>
            </div>

            {/* Social Card Mockup */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="h-36 bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                {formData.ogImage ? (
                  <img 
                    src={formData.ogImage} 
                    alt="Social Card Banner" 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold">
                    No OpenGraph Image Specified
                  </div>
                )}
              </div>

              <div className="p-3.5 space-y-1">
                <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                  BELLEVUEFOODTRUCKS.COM
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                  {formData.titleTag}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                  {formData.metaDescription}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Sub-tab 2: AdWords Conversion & Meta Pixels */}
      {activeSubTab === 'pixels' && (
        <div className="animate-in fade-in">
          <AdWordsPixelManager />
        </div>
      )}

      {/* Sub-tab 3: PPC Landing Page Links */}
      {activeSubTab === 'ppc-pages' && (
        <div className="animate-in fade-in">
          <PpcLandingPageGenerator />
        </div>
      )}

      {/* Sub-tab 4: Keyword & Negative Keyword Planner */}
      {activeSubTab === 'keywords' && (
        <div className="animate-in fade-in">
          <AdWordsKeywordPlanner />
        </div>
      )}
    </div>
  );
}
