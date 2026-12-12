import React, { useState } from 'react';
import {
  Sparkles, Percent, Plus, Trash2, Edit2, Check, X, Tag, Calendar,
  Megaphone, ExternalLink, CheckCircle2, Copy
} from 'lucide-react';
import { Truck, TruckPromoCode } from '../../types';

interface SpecialOffersStudioProps {
  formData: Partial<Truck>;
  truckId: string;
  onUpdateField: (patch: Partial<Truck>, immediate?: boolean) => void;
  onJumpToLabelStudioWithCoupon?: (coupon: TruckPromoCode) => void;
}

const BADGE_PRESETS = ['Special Offer', 'VIP Coupon', 'Lunch Deal', "Chef's Pick", 'Catering Promo'];
const HEADLINE_PRESETS = [
  'Daily Lunch Special: Combo + Drink',
  'Book Corporate Catering & Save 10%',
  'Free Delivery on Catering Orders $500+',
  'Show Coupon Code at Window for Instant Savings'
];

export const SpecialOffersStudio: React.FC<SpecialOffersStudioProps> = ({
  formData,
  truckId,
  onUpdateField,
  onJumpToLabelStudioWithCoupon
}) => {
  const promoCodes: TruckPromoCode[] = Array.isArray(formData.promoCodes) ? formData.promoCodes : [];
  const isBannerEnabled = formData.specialOffersEnabled !== false;

  // Add / Edit Coupon Form State
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [headline, setHeadline] = useState('');
  const [eyebrow, setEyebrow] = useState('VIP CUSTOMER PERK');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed' | 'free_item'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [expiresAt, setExpiresAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [finePrint, setFinePrint] = useState('Show sticker or code at truck window');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const openNewCoupon = () => {
    setEditingId(null);
    setCode('FRESH15');
    setHeadline('15% OFF NEXT ORDER');
    setEyebrow('VIP CUSTOMER PERK');
    setDiscountType('percent');
    setDiscountValue(15);
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setExpiresAt(d.toISOString().slice(0, 10));
    setFinePrint('Valid at truck window · One per customer');
    setIsComposerOpen(true);
  };

  const openEditCoupon = (c: TruckPromoCode) => {
    setEditingId(c.id);
    setCode(c.code);
    setHeadline(c.headline);
    setEyebrow(c.eyebrow || 'VIP CUSTOMER PERK');
    setDiscountType(c.discountType || 'percent');
    setDiscountValue(c.discountValue ?? 15);
    setExpiresAt(c.expiresAt || '');
    setFinePrint(c.finePrint || '');
    setIsComposerOpen(true);
  };

  const handleSaveCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || !headline.trim()) return;

    const record: TruckPromoCode = {
      id: editingId || `promo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: cleanCode,
      headline: headline.trim(),
      eyebrow: eyebrow.trim() || 'SPECIAL OFFER',
      discountType,
      discountValue,
      expiresAt,
      finePrint: finePrint.trim() || (expiresAt ? `Valid through ${expiresAt}` : 'Show at window'),
      active: true,
      createdAt: new Date().toISOString()
    };

    const nextList = editingId
      ? promoCodes.map((p) => (p.id === editingId ? { ...p, ...record } : p))
      : [record, ...promoCodes];

    onUpdateField({ promoCodes: nextList }, true);
    setIsComposerOpen(false);
    setEditingId(null);
  };

  const handleToggleCouponActive = (id: string) => {
    const nextList = promoCodes.map((p) => (p.id === id ? { ...p, active: !p.active } : p));
    onUpdateField({ promoCodes: nextList }, true);
  };

  const handleDeleteCoupon = (id: string) => {
    const nextList = promoCodes.filter((p) => p.id !== id);
    onUpdateField({ promoCodes: nextList }, true);
  };

  const handleFeatureCouponOnBanner = (c: TruckPromoCode) => {
    onUpdateField(
      {
        specialOffersEnabled: true,
        promotionalBadge: `CODE: ${c.code}`,
        promoBannerText: `${c.headline}${c.expiresAt ? ` · Ends ${c.expiresAt}` : ''}`
      },
      true
    );
  };

  const activeCount = promoCodes.filter((c) => c.active).length;

  return (
    <div className="space-y-6">
      {/* =================================================================== */}
      {/* SECTION 1: STOREFRONT PROMO BANNER                                  */}
      {/* =================================================================== */}
      <div className="bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Storefront Directory Promo Banner</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isBannerEnabled
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {isBannerEnabled ? 'Live on Directory' : 'Hidden'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Highlight your daily special, catering offer, or featured coupon code on public truck cards.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isBannerEnabled}
            onClick={() => onUpdateField({ specialOffersEnabled: !isBannerEnabled }, true)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              isBannerEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                isBannerEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className={`space-y-4 transition-opacity ${isBannerEnabled ? 'opacity-100' : 'opacity-50'}`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Banner Badge
              </label>
              <input
                type="text"
                value={formData.promotionalBadge || ''}
                onChange={(e) => onUpdateField({ promotionalBadge: e.target.value })}
                placeholder="e.g. Special Offer, CODE: FRESH15"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BADGE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onUpdateField({ promotionalBadge: preset })}
                    className="px-2 py-0.5 text-[11px] font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 cursor-pointer transition"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Promo Message
              </label>
              <input
                type="text"
                value={formData.promoBannerText || ''}
                onChange={(e) => onUpdateField({ promoBannerText: e.target.value })}
                placeholder="e.g. Daily Lunch Special: Combo + Drink"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {HEADLINE_PRESETS.map((presetText) => (
                  <button
                    key={presetText}
                    type="button"
                    onClick={() => onUpdateField({ promoBannerText: presetText })}
                    className="px-2 py-0.5 text-[11px] font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 cursor-pointer transition"
                  >
                    {presetText}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Directory Strip Preview */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Live Storefront Strip Preview
            </div>
            <div className="max-w-lg rounded-xl overflow-hidden bg-gradient-to-r from-indigo-600 via-orange-500 to-amber-500 text-white px-4 py-2.5 flex items-center gap-2.5 text-xs shadow-sm">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 text-[11px] font-bold text-white shrink-0">
                <Sparkles className="w-3 h-3" />
                {formData.promotionalBadge || 'Special Offer'}
              </span>
              <span className="font-semibold truncate">
                {formData.promoBannerText || 'Daily Lunch Special: Combo + Drink'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SECTION 2: COUPON & DISCOUNT CODES (SYNCED WITH LABEL STUDIO)       */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Percent className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Coupon &amp; Discount Codes</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                  {activeCount} Active · Synced to Label Studio
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Create promo codes once — feature them on your storefront banner AND print Avery 5160/5163 discount stickers in 1 click.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewCoupon}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Coupon Code</span>
          </button>
        </div>

        {/* Add / Edit Coupon Composer */}
        {isComposerOpen && (
          <form
            onSubmit={handleSaveCoupon}
            className="p-4 rounded-xl bg-indigo-50/60 dark:bg-slate-950 border border-indigo-200 dark:border-indigo-500/40 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Coupon Code' : 'Create New Coupon Code'}
              </h4>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Promo Code *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="FRESH15"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold uppercase text-indigo-700 dark:text-indigo-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Offer Headline *
                </label>
                <input
                  type="text"
                  required
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="15% OFF NEXT ORDER"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Discount Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="percent">% Off</option>
                  <option value="fixed">$ Dollar Off</option>
                  <option value="free_item">Free Item / Perk</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Amount
                </label>
                <input
                  type="number"
                  min={0}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Eyebrow Label
                </label>
                <input
                  type="text"
                  value={eyebrow}
                  onChange={(e) => setEyebrow(e.target.value)}
                  placeholder="VIP CUSTOMER PERK"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Expires On
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Fine Print / Terms
              </label>
              <input
                type="text"
                value={finePrint}
                onChange={(e) => setFinePrint(e.target.value)}
                placeholder="Valid at window · One per order"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Coupon Code</span>
              </button>
            </div>
          </form>
        )}

        {/* Saved Coupon Cards Grid */}
        {promoCodes.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 space-y-2.5">
            <Percent className="w-7 h-7 text-slate-400 mx-auto" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">No Coupon Codes Created Yet</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create your first discount code (like <code className="font-mono font-bold">FRESH15</code> or <code className="font-mono font-bold">LUNCH5</code>) to feature it on your storefront banner and print instant sticker sheets in Label Studio.
            </p>
            <button
              type="button"
              onClick={openNewCoupon}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Coupon</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promoCodes.map((c) => (
              <div
                key={c.id}
                className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                  c.active
                    ? 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-100/60 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-65'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {c.eyebrow || 'SPECIAL OFFER'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleCouponActive(c.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                        c.active
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {c.active ? 'Active' : 'Paused'}
                    </button>
                  </div>

                  <div className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {c.headline}
                  </div>

                  {/* Dashed Coupon Pill */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border-2 border-dashed border-amber-400 dark:border-amber-500/50">
                    <span className="font-mono font-black text-sm text-amber-800 dark:text-amber-300 tracking-wider">
                      CODE: {c.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(c.code).catch(() => {});
                        setCopiedCodeId(c.id);
                        setTimeout(() => setCopiedCodeId(null), 2000);
                      }}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCodeId === c.id ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCodeId === c.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {c.expiresAt && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Calendar className="w-3 h-3" />
                        Ends {c.expiresAt}
                      </span>
                    )}
                    {c.finePrint && <span>· {c.finePrint}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onJumpToLabelStudioWithCoupon ? (
                      <button
                        type="button"
                        onClick={() => onJumpToLabelStudioWithCoupon(c)}
                        className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Tag className="w-3 h-3" />
                        <span>Print Labels</span>
                      </button>
                    ) : (
                      <a
                        href={`/portal?truckId=${encodeURIComponent(truckId)}&tab=label_studio&promoCode=${encodeURIComponent(c.code)}`}
                        className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg transition inline-flex items-center gap-1"
                      >
                        <Tag className="w-3 h-3" />
                        <span>Print Labels</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleFeatureCouponOnBanner(c)}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-amber-500 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold rounded-lg transition cursor-pointer"
                    >
                      Feature on Banner
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditCoupon(c)}
                      className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-lg cursor-pointer"
                      title="Edit Coupon"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCoupon(c.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      title="Delete Coupon"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
