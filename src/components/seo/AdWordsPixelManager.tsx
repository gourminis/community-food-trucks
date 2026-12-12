import React, { useState, useEffect } from 'react';
import { 
  Target, 
  Code, 
  Save, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  BarChart3, 
  DollarSign, 
  MousePointerClick,
  Info
} from 'lucide-react';
import { adwordsTrackingService, AdWordsConfig, DEFAULT_ADWORDS_CONFIG } from '../../services/adwordsTrackingService';

export function AdWordsPixelManager() {
  const [config, setConfig] = useState<AdWordsConfig>(DEFAULT_ADWORDS_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const unsub = adwordsTrackingService.subscribeConfig((data) => {
      setConfig(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adwordsTrackingService.saveConfig(config);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to save AdWords config:', err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-slate-400">Loading Conversion Tracking...</div>;
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Target className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Google Ads Conversion & Meta Pixel Tracking
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Automatically track AdWords PPC conversion tags and attribute incoming UTM lead parameters on Catering RFP submissions.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-bold">
          <ShieldCheck className="w-4 h-4" />
          <span>UTM Lead Capture Active</span>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Google Ads Conversion ID */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-500" />
              <span>Google Ads ID (`AW-XXXXXXXXX`)</span>
            </label>
            <input
              type="text"
              value={config.googleAdsId || ''}
              onChange={(e) => setConfig({ ...config, googleAdsId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="e.g. AW-110928374"
            />
          </div>

          {/* Catering RFP Conversion Tag Label */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              <span>Catering RFP Conversion Label</span>
            </label>
            <input
              type="text"
              value={config.cateringConversionLabel || ''}
              onChange={(e) => setConfig({ ...config, cateringConversionLabel: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="e.g. rM1cCOvP3I0ZEInX"
            />
          </div>

          {/* Meta Pixel ID */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MousePointerClick className="w-3.5 h-3.5 text-purple-500" />
              <span>Meta Pixel ID (Facebook / Instagram Ads)</span>
            </label>
            <input
              type="text"
              value={config.metaPixelId || ''}
              onChange={(e) => setConfig({ ...config, metaPixelId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="e.g. 782391029381"
            />
          </div>

          {/* GA4 Measurement ID */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
              <span>Google Analytics 4 Measurement ID</span>
            </label>
            <input
              type="text"
              value={config.ga4MeasurementId || ''}
              onChange={(e) => setConfig({ ...config, ga4MeasurementId: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="e.g. G-BFTCATERING1"
            />
          </div>
        </div>

        {/* Custom Head Conversion Scripts */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Code className="w-3.5 h-3.5 text-indigo-500" />
            <span>Custom Head Snippets (`&lt;script&gt;` tags)</span>
          </label>
          <textarea
            value={config.customHeadScripts || ''}
            onChange={(e) => setConfig({ ...config, customHeadScripts: e.target.value })}
            rows={3}
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-2xl text-xs font-mono text-emerald-400 focus:ring-2 focus:ring-indigo-500 outline-none"
            placeholder="<!-- Paste third-party ad tracking scripts here -->"
          />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="w-4 h-4 text-amber-500 shrink-0" />
            <span>UTM Parameters (`utm_source`, `gclid`) are automatically attached to lead submissions.</span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
          >
            {saveSuccess ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span>Conversion Tracking Live!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Conversion Config'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
