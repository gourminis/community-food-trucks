import React, { useState } from 'react';
import { 
  Key, 
  Copy, 
  Check, 
  ShieldAlert, 
  Sparkles, 
  Download, 
  Search,
  Filter,
  CheckCircle2
} from 'lucide-react';

const HIGH_INTENT_KEYWORDS = [
  '[food truck catering bellevue]',
  '[book food truck bellevue wa]',
  '[corporate food truck catering seattle]',
  '[hire food trucks bellevue wa]',
  '[food truck catering redmond wa]',
  '"food truck catering bellevue"',
  '"corporate lunch food truck seattle"',
  '"food truck catering cost bellevue"',
  '"wedding food truck rental king county"',
  '"tech campus food truck catering"',
  '"office park food truck lunch bellevue"',
  '+food +truck +catering +bellevue',
  '+hire +food +truck +seattle',
  '+corporate +catering +food +truck'
];

const NEGATIVE_KEYWORDS = [
  '-free',
  '-jobs',
  '-hiring',
  '-salary',
  '-career',
  '-for sale',
  '-used food truck',
  '-buy food truck',
  '-builder',
  '-manufacturer',
  '-permit application',
  '-license requirements',
  '-recipe',
  '-how to make',
  '-diy',
  '-cheap',
  '-coupons',
  '-discount code'
];

export function AdWordsKeywordPlanner() {
  const [copiedSection, setCopiedSection] = useState<'keywords' | 'negatives' | null>(null);

  const copyText = (text: string, section: 'keywords' | 'negatives') => {
    navigator.clipboard.writeText(text);
    setCopiedSection(section);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Key className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              AdWords Keyword Match Planner & Negative Keyword Exporter
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Export ready-to-use Exact, Phrase Match, and Negative Keyword lists formatted for Google Ads Campaign Manager.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* High-Intent Keyword Match List */}
        <div className="space-y-3 p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-500" />
              <h4 className="text-xs font-black uppercase text-slate-900 dark:text-white tracking-wider">
                High-Intent Catering Match Keywords
              </h4>
            </div>

            <button
              type="button"
              onClick={() => copyText(HIGH_INTENT_KEYWORDS.join('\n'), 'keywords')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSection === 'keywords' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Keywords Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Keyword List</span>
                </>
              )}
            </button>
          </div>

          <textarea
            readOnly
            value={HIGH_INTENT_KEYWORDS.join('\n')}
            rows={10}
            className="w-full p-3.5 bg-slate-950 rounded-xl font-mono text-xs text-emerald-400 border border-slate-800 outline-none select-all resize-none"
          />
        </div>

        {/* High-Converting Negative Keyword Exporter */}
        <div className="space-y-3 p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              <h4 className="text-xs font-black uppercase text-slate-900 dark:text-white tracking-wider">
                Negative Keywords (Prevents Ad Spend Waste)
              </h4>
            </div>

            <button
              type="button"
              onClick={() => copyText(NEGATIVE_KEYWORDS.join('\n'), 'negatives')}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSection === 'negatives' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Negatives Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Negative List</span>
                </>
              )}
            </button>
          </div>

          <textarea
            readOnly
            value={NEGATIVE_KEYWORDS.join('\n')}
            rows={10}
            className="w-full p-3.5 bg-slate-950 rounded-xl font-mono text-xs text-rose-400 border border-slate-800 outline-none select-all resize-none"
          />
        </div>
      </div>
    </div>
  );
}
