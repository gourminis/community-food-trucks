import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ArrowRight, ShieldCheck, Edit3, CheckCircle2, X, Save, Sparkles } from 'lucide-react';
import { useAuth } from '../../firebase';
import { cmsService, DEFAULT_CORPORATE_BIDDING_BLOCK } from '../../services/cmsService';
import { CmsBlock } from '../../types';

export function CorporateBiddingCallout() {
  const { isSuperAdmin } = useAuth();
  const [block, setBlock] = useState<CmsBlock>(DEFAULT_CORPORATE_BIDDING_BLOCK);
  const [isEditing, setIsEditing] = useState(false);
  const [formState, setFormState] = useState<CmsBlock>(DEFAULT_CORPORATE_BIDDING_BLOCK);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsubscribe = cmsService.subscribeToCmsBlock('corporate_bidding_callout', (data) => {
      setBlock(data);
      setFormState(data);
    });
    return () => unsubscribe();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await cmsService.updateCmsBlock(formState);
      setIsEditing(false);
    } catch (err) {
      console.error('Failed to update CMS block:', err);
      alert('Could not save CMS block updates.');
    } finally {
      setSaving(false);
    }
  };

  if (!block.isActive && !isSuperAdmin) {
    return null;
  }

  return (
    <section className="relative my-8 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-10 shadow-xl overflow-hidden border border-slate-800">
      {/* Background Decorative Glow */}
      <div className="absolute -top-24 -right-24 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Admin Quick Edit Button */}
      {isSuperAdmin && (
        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold backdrop-blur-xs border border-white/10 transition-colors shadow-sm cursor-pointer"
            title="Edit dynamic callout content"
          >
            <Edit3 className="h-3.5 w-3.5 text-amber-400" />
            <span>Admin CMS Edit</span>
          </button>
        </div>
      )}

      <div className="relative z-10 max-w-4xl">
        {block.badge && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 mb-4">
            <Building2 className="h-3.5 w-3.5" />
            <span>{block.badge}</span>
          </div>
        )}

        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white mb-3 leading-tight">
          {block.title}
        </h2>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 max-w-2xl">
          {block.description}
        </p>

        {/* Highlights Bullets */}
        {block.highlightBullets && block.highlightBullets.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
            {block.highlightBullets.map((bullet, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{bullet}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <Link
            to={block.buttonLink || '/catering'}
            className="inline-flex items-center gap-2 px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl text-sm transition-transform hover:-translate-y-0.5 shadow-md"
          >
            <span>{block.buttonText || 'Launch Catering RFP'}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>WA DOR Compliant • Verified Insured Trucks</span>
          </div>
        </div>
      </div>

      {/* Admin CMS Edit Modal */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full text-slate-900 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                <h3 className="font-bold text-lg text-slate-900">CMS: Corporate Bidding Callout</h3>
              </div>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Badge Tagline</label>
                <input
                  type="text"
                  value={formState.badge || ''}
                  onChange={(e) => setFormState({ ...formState, badge: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Headline Title</label>
                <input
                  type="text"
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description Paragraph</label>
                <textarea
                  rows={3}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">CTA Button Text</label>
                  <input
                    type="text"
                    value={formState.buttonText || ''}
                    onChange={(e) => setFormState({ ...formState, buttonText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">CTA Button Link</label>
                  <input
                    type="text"
                    value={formState.buttonLink || ''}
                    onChange={(e) => setFormState({ ...formState, buttonLink: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Bullet Points (One per line)</label>
                <textarea
                  rows={3}
                  value={(formState.highlightBullets || []).join('\n')}
                  onChange={(e) => setFormState({
                    ...formState,
                    highlightBullets: e.target.value.split('\n').filter(b => b.trim().length > 0)
                  })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
                  placeholder="Bullet 1&#10;Bullet 2&#10;Bullet 3"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Publish to Live Site'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
