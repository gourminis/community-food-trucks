import React, { useState, useEffect } from 'react';
import { Database, Save, CheckCircle2, AlertCircle, RefreshCw, Code, Hash, X, Sparkles } from 'lucide-react';
import { truckService } from '../../services/truckService';

interface VendorReviewInputProps {
  truckId: string;
  initialValue?: string;
  initialGoogleValue?: string;
  initialYelpValue?: string;
  onSaved?: (googleId: string, yelpId?: string) => void;
  onClose?: () => void;
}

export function VendorReviewInput({ 
  truckId, 
  initialValue = '', 
  initialGoogleValue,
  initialYelpValue = '',
  onSaved, 
  onClose 
}: VendorReviewInputProps) {
  const isHtml = (val: string) => val.includes('<') && val.includes('>');

  // Google widget states
  const effectiveInitialGoogle = initialGoogleValue !== undefined ? initialGoogleValue : initialValue;
  const [googleMode, setGoogleMode] = useState<'embed' | 'id'>(() => 
    isHtml(effectiveInitialGoogle) ? 'embed' : (effectiveInitialGoogle ? 'id' : 'embed')
  );
  const [googleEmbedCode, setGoogleEmbedCode] = useState(isHtml(effectiveInitialGoogle) ? effectiveInitialGoogle : '');
  const [googleWidgetId, setGoogleWidgetId] = useState(!isHtml(effectiveInitialGoogle) ? effectiveInitialGoogle : '');

  // Yelp widget states
  const [yelpMode, setYelpMode] = useState<'embed' | 'id'>(() => 
    isHtml(initialYelpValue) ? 'embed' : (initialYelpValue ? 'id' : 'embed')
  );
  const [yelpEmbedCode, setYelpEmbedCode] = useState(isHtml(initialYelpValue) ? initialYelpValue : '');
  const [yelpWidgetId, setYelpWidgetId] = useState(!isHtml(initialYelpValue) ? initialYelpValue : '');

  // Active platform tab being edited: 'google' | 'yelp'
  const [activePlatform, setActivePlatform] = useState<'google' | 'yelp'>('google');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const gVal = initialGoogleValue !== undefined ? initialGoogleValue : initialValue;
    if (gVal) {
      if (isHtml(gVal)) {
        setGoogleEmbedCode(gVal);
        setGoogleMode('embed');
      } else {
        setGoogleWidgetId(gVal);
        setGoogleMode('id');
      }
    }
    if (initialYelpValue) {
      if (isHtml(initialYelpValue)) {
        setYelpEmbedCode(initialYelpValue);
        setYelpMode('embed');
      } else {
        setYelpWidgetId(initialYelpValue);
        setYelpMode('id');
      }
    }
  }, [initialValue, initialGoogleValue, initialYelpValue]);

  const handleSave = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!truckId) {
      setFeedback({ type: 'error', message: 'No truck selected.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const finalGoogle = googleMode === 'embed' ? googleEmbedCode.trim() : googleWidgetId.trim();
    const finalYelp = yelpMode === 'embed' ? yelpEmbedCode.trim() : yelpWidgetId.trim();

    try {
      await truckService.updateTruck(truckId, {
        reviewWidgetId: finalGoogle,
        googleWidgetId: finalGoogle,
        yelpWidgetId: finalYelp
      });
      
      setFeedback({
        type: 'success',
        message: 'Review widgets (Google & Yelp) configured and saved successfully!'
      });
      
      if (onSaved) onSaved(finalGoogle, finalYelp);
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      console.error('[VendorReviewInput] Save failed:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to save configuration.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearGoogle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (googleMode === 'embed') setGoogleEmbedCode('');
    else setGoogleWidgetId('');
  };

  const handleClearYelp = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (yelpMode === 'embed') setYelpEmbedCode('');
    else setYelpWidgetId('');
  };

  return (
    <div 
      className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">External Review Widgets Integration</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Configure both Google and Yelp review widgets to display stacked on your public profile.
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Platform Switcher Tabs */}
      <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-xl text-xs font-bold">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setActivePlatform('google');
          }}
          className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-2 ${
            activePlatform === 'google'
              ? 'bg-white text-blue-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
          <span>Google Review Widget</span>
          {(googleEmbedCode || googleWidgetId) && <span className="text-[10px] text-blue-600">✓</span>}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setActivePlatform('yelp');
          }}
          className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-2 ${
            activePlatform === 'yelp'
              ? 'bg-white text-red-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
          <span>Yelp Review Widget</span>
          {(yelpEmbedCode || yelpWidgetId) && <span className="text-[10px] text-red-600">✓</span>}
        </button>
      </div>

      {/* Active Platform Configuration Body */}
      {activePlatform === 'google' ? (
        <div className="space-y-3 p-3.5 bg-blue-50/40 border border-blue-100 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              Google Reviews Widget Configuration
            </span>
            {/* Mode Switcher */}
            <div className="flex items-center gap-1 bg-white p-0.5 border border-blue-200 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setGoogleMode('embed');
                }}
                className={`px-2 py-0.5 rounded font-bold transition-all ${
                  googleMode === 'embed' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Embed Code
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setGoogleMode('id');
                }}
                className={`px-2 py-0.5 rounded font-bold transition-all ${
                  googleMode === 'id' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Widget ID
              </button>
            </div>
          </div>

          {googleMode === 'embed' ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  Google Embed HTML / Script Block
                </label>
                {googleEmbedCode && (
                  <button
                    type="button"
                    onClick={handleClearGoogle}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    Clear Code
                  </button>
                )}
              </div>
              <textarea
                value={googleEmbedCode}
                onChange={(e) => setGoogleEmbedCode(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder={'<script src="https://static.elfsight.com/platform/platform.js" async></script>\n<div class="elfsight-app-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" data-elfsight-app-lazy></div>'}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 h-28 resize-y"
                spellCheck={false}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Paste your Elfsight Google Reviews widget embed code or script block here.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  Google Widget App ID Only
                </label>
                {googleWidgetId && (
                  <button
                    type="button"
                    onClick={handleClearGoogle}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    Clear ID
                  </button>
                )}
              </div>
              <input
                type="text"
                value={googleWidgetId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.includes('<') && val.includes('>')) {
                    setGoogleEmbedCode(val);
                    setGoogleMode('embed');
                  } else {
                    setGoogleWidgetId(val);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                placeholder="e.g. 9804b408-da2b-45e3-9ae4-e3ad759b8ebc"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Paste just the Elfsight UUID for your Google reviews widget.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 p-3.5 bg-red-50/40 border border-red-100 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-red-900 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              Yelp Reviews Widget Configuration
            </span>
            {/* Mode Switcher */}
            <div className="flex items-center gap-1 bg-white p-0.5 border border-red-200 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setYelpMode('embed');
                }}
                className={`px-2 py-0.5 rounded font-bold transition-all ${
                  yelpMode === 'embed' ? 'bg-red-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Embed Code
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setYelpMode('id');
                }}
                className={`px-2 py-0.5 rounded font-bold transition-all ${
                  yelpMode === 'id' ? 'bg-red-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Widget ID
              </button>
            </div>
          </div>

          {yelpMode === 'embed' ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  Yelp Embed HTML / Script Block
                </label>
                {yelpEmbedCode && (
                  <button
                    type="button"
                    onClick={handleClearYelp}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    Clear Code
                  </button>
                )}
              </div>
              <textarea
                value={yelpEmbedCode}
                onChange={(e) => setYelpEmbedCode(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder={'<script src="https://static.elfsight.com/platform/platform.js" async></script>\n<div class="elfsight-app-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" data-elfsight-app-lazy></div>'}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-red-500/20 h-28 resize-y"
                spellCheck={false}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Paste your Elfsight Yelp Reviews widget embed code or Yelp widget script block here.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  Yelp Widget App ID Only
                </label>
                {yelpWidgetId && (
                  <button
                    type="button"
                    onClick={handleClearYelp}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    Clear ID
                  </button>
                )}
              </div>
              <input
                type="text"
                value={yelpWidgetId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.includes('<') && val.includes('>')) {
                    setYelpEmbedCode(val);
                    setYelpMode('embed');
                  } else {
                    setYelpWidgetId(val);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                placeholder="e.g. b271ce94-48f1-41e9-a3bf-92a0e4fa9b01"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Paste just the Elfsight UUID for your Yelp reviews widget.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Stacked Preview Summary */}
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
        <div className="font-bold text-slate-800 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
          <span>Both widgets will display stacked on your truck page:</span>
        </div>
        <div className="flex items-center gap-2 pl-5 text-[10px]">
          <span className={googleEmbedCode || googleWidgetId ? 'text-emerald-700 font-bold' : 'text-slate-400'}>
            1. Google Reviews Widget {googleEmbedCode || googleWidgetId ? '(Configured)' : '(Not set)'}
          </span>
          <span className="text-slate-300">&bull;</span>
          <span className={yelpEmbedCode || yelpWidgetId ? 'text-emerald-700 font-bold' : 'text-slate-400'}>
            2. Yelp Reviews Widget {yelpEmbedCode || yelpWidgetId ? '(Configured)' : '(Not set)'}
          </span>
        </div>
      </div>

      {/* Save Action */}
      <div className="pt-1 flex gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 shadow-xs"
        >
          {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Both Review Widgets
        </button>
      </div>

      {feedback && (
        <div className={`p-3 rounded-xl text-[11px] font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-1 ${
          feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  );
}
