import React, { useState } from 'react';
import {
  X,
  MapPin,
  Phone,
  Mail,
  ExternalLink,
  MessageSquare,
  CheckCircle2,
  ShieldCheck,
  Send,
  Truck,
  Copy,
  Check,
  Edit3,
  Trash2,
  Star,
  AlertTriangle,
} from 'lucide-react';
import { ClassifiedListing } from '../../types';
import {
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  classifiedsService,
  resolveClassifiedImageUrl,
} from '../../services/classifiedsService';

interface ClassifiedDetailModalProps {
  listing: ClassifiedListing | null;
  onClose: () => void;
  currentUserUid?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  isSuperAdmin?: boolean;
  onEditListing?: (listing: ClassifiedListing) => void;
  onDeleteListing?: (listing: ClassifiedListing) => void;
  onToggleStatus?: (listing: ClassifiedListing, nextStatus: ClassifiedListing['status']) => void;
  onToggleFeatured?: (listing: ClassifiedListing) => void;
}

export const ClassifiedDetailModal: React.FC<ClassifiedDetailModalProps> = ({
  listing,
  onClose,
  currentUserUid,
  currentUserName = '',
  currentUserEmail = '',
  isSuperAdmin = false,
  onEditListing,
  onDeleteListing,
  onToggleStatus,
  onToggleFeatured,
}) => {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [buyerName, setBuyerName] = useState(currentUserName);
  const [buyerEmail, setBuyerEmail] = useState(currentUserEmail);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [offerAmount, setOfferAmount] = useState('');
  const [message, setMessage] = useState(
    'Hi, I saw your listing on Community Food Trucks Classifieds and would like to schedule a time to inspect it. Is it still available?'
  );
  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'phone' | 'email' | null>(null);

  if (!listing) return null;

  const isOwner = Boolean(currentUserUid && currentUserUid === listing.sellerId);
  const canManage = isOwner || isSuperAdmin;

  const categoryInfo = CLASSIFIED_CATEGORIES.find((c) => c.id === listing.category);
  const conditionInfo = CLASSIFIED_CONDITIONS.find((c) => c.id === listing.condition);

  const images =
    listing.images && listing.images.length > 0
      ? listing.images.map((u) => resolveClassifiedImageUrl(u, listing.category))
      : [resolveClassifiedImageUrl(listing.primaryImage, listing.category)];

  const activeImage = images[selectedImageIdx] || images[0];

  const formatPriceDisplay = (item: ClassifiedListing) => {
    if (item.priceType === 'contact') return 'Contact for Price';
    const base = `$${Number(item.price || 0).toLocaleString()}`;
    if (item.priceType === 'obo') return `${base} OBO`;
    if (item.priceType === 'lease_monthly') return `${base}/mo`;
    return base;
  };

  const handleCopy = (value: string, field: 'phone' | 'email') => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryError(null);
    if (!buyerName.trim() || !buyerEmail.trim() || !message.trim()) {
      setInquiryError('Please provide your name, email address, and message.');
      return;
    }

    setSendingInquiry(true);
    try {
      const parsedOffer = offerAmount.trim() ? Number(offerAmount) : undefined;
      await classifiedsService.submitInquiry({
        listingId: listing.id,
        listingTitle: listing.title,
        listingImage: listing.primaryImage,
        listingPrice: listing.price,
        sellerId: listing.sellerId,
        sellerName: listing.sellerName,
        sellerEmail: listing.sellerEmail,
        buyerId: currentUserUid || undefined,
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: buyerPhone.trim() || undefined,
        offerAmount: parsedOffer && !isNaN(parsedOffer) ? parsedOffer : undefined,
        message: message.trim(),
      });
      setInquirySent(true);
    } catch (err: any) {
      console.error('Failed to send buyer inquiry:', err);
      setInquiryError(err?.message || 'Could not send inquiry. Please try again.');
    } finally {
      setSendingInquiry(false);
    }
  };

  const specEntries = [
    { label: 'Make / Model', value: listing.specs?.makeModel },
    { label: 'Year', value: listing.specs?.year },
    { label: 'Condition', value: conditionInfo?.label || listing.condition },
    {
      label: 'Length',
      value: listing.specs?.lengthFeet ? `${listing.specs.lengthFeet} ft` : undefined,
    },
    {
      label: 'Odometer Mileage',
      value: listing.specs?.mileage
        ? `${Number(String(listing.specs.mileage).replace(/,/g, '')).toLocaleString()} mi`
        : undefined,
    },
    {
      label: 'Generator Hours',
      value: listing.specs?.generatorHours ? `${listing.specs.generatorHours} hrs` : undefined,
    },
    { label: 'Power / Fuel System', value: listing.specs?.powerType },
    { label: 'Dimensions', value: listing.specs?.dimensions },
    { label: 'Health / L&I Permit', value: listing.specs?.healthPermitState },
    { label: 'Availability', value: listing.specs?.availableDate },
  ].filter((entry) => Boolean(entry.value));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classified-detail-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-300 truncate">
            <span>{categoryInfo?.label || 'Classified Listing'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {listing.city}, {listing.state}
            </span>
            {listing.isFeatured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 font-semibold">Featured Listing</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <div className="flex items-center gap-1.5 mr-2">
                {isSuperAdmin && onToggleFeatured && (
                  <button
                    type="button"
                    onClick={() => onToggleFeatured(listing)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      listing.isFeatured
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>{listing.isFeatured ? 'Featured' : 'Feature'}</span>
                  </button>
                )}

                {onToggleStatus && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleStatus(listing, listing.status === 'sold' ? 'active' : 'sold')
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {listing.status === 'sold' ? 'Reactivate Ad' : 'Mark as Sold'}
                  </button>
                )}

                {onEditListing && (
                  <button
                    type="button"
                    onClick={() => onEditListing(listing)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}

                {onDeleteListing && (
                  <button
                    type="button"
                    onClick={() => onDeleteListing(listing)}
                    className="p-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white transition-colors cursor-pointer"
                    title="Delete Listing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close detail view"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Split (Contiguous Purchase & Inquiry Module) */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (7 cols): Photo Gallery, Description & Technical Specs */}
          <div className="lg:col-span-7 space-y-6">
            {/* Primary Photo Viewport */}
            <div className="space-y-3">
              <div className="relative aspect-4/3 w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
                <img
                  src={activeImage}
                  alt={listing.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied) return;
                    img.dataset.fallbackApplied = '1';
                    img.src = resolveClassifiedImageUrl(undefined, listing.category);
                  }}
                />
                {listing.status === 'sold' && (
                  <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                    <span className="px-6 py-2 bg-rose-600 text-white font-black text-lg uppercase tracking-widest rounded-xl shadow-lg">
                      SOLD
                    </span>
                  </div>
                )}
              </div>

              {images.length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`w-20 aspect-4/3 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                        selectedImageIdx === idx
                          ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                          : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`Thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Technical Specifications Grid */}
            {specEntries.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                  Technical Specifications & Inspection Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  {specEntries.map((spec, i) => (
                    <div
                      key={i}
                      className="flex items-baseline justify-between gap-2 py-1 border-b border-slate-200/70 dark:border-slate-700/60 last:border-b-0"
                    >
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {spec.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white text-right font-mono tabular-nums">
                        {spec.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Full Seller Description */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Seller Description & Included Equipment
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {listing.description}
              </p>
            </div>
          </div>

          {/* Right Column (5 cols): Contiguous Purchase / Seller Contact & Inquiry Module */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-2">
            {/* Title, Price & Location Card */}
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span>{categoryInfo?.shortLabel || 'Classifieds'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{conditionInfo?.label || listing.condition}</span>
                </div>
                <h2
                  id="classified-detail-title"
                  className="text-xl font-bold text-slate-900 dark:text-white leading-snug"
                >
                  {listing.title}
                </h2>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Asking Price
                  </span>
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatPriceDisplay(listing)}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {listing.city}, {listing.state} {listing.zipCode || ''}
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {listing.viewsCount || 1} views · {listing.inquiriesCount || 0} inquiries
                  </span>
                </div>
              </div>

              {/* Seller Identity & Direct Contact Buttons */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{listing.sellerName}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Registered Community Seller
                    </div>
                  </div>
                </div>

                {/* Direct Contact Buttons (Phone, Email, External URL) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {listing.showPhone && listing.sellerPhone && (
                    <div className="flex items-center gap-1">
                      <a
                        href={`tel:${listing.sellerPhone}`}
                        className="flex-1 py-2 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate font-mono tabular-nums">{listing.sellerPhone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopy(listing.sellerPhone!, 'phone')}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        title="Copy phone number"
                      >
                        {copiedField === 'phone' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}

                  {listing.showEmail && listing.sellerEmail && (
                    <div className="flex items-center gap-1">
                      <a
                        href={`mailto:${listing.sellerEmail}?subject=${encodeURIComponent(
                          `Inquiry: ${listing.title}`
                        )}`}
                        className="flex-1 py-2 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate">Email Seller</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopy(listing.sellerEmail, 'email')}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        title="Copy email address"
                      >
                        {copiedField === 'email' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {listing.externalUrl && (
                  <a
                    href={listing.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View External Spec Sheet / Listing Link</span>
                  </a>
                )}
              </div>
            </div>

            {/* Built-in Platform Inquiry & Offer Form */}
            {listing.allowPlatformMessages !== false && listing.status !== 'sold' && (
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Message Seller or Submit Offer
                  </h3>
                </div>

                {inquirySent ? (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-2 text-center">
                    <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                    <div className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                      Inquiry Dispatched to {listing.sellerName}
                    </div>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      Your message and contact info have been delivered to the seller’s Foodie Dashboard and inbox.
                    </p>
                    <button
                      type="button"
                      onClick={() => setInquirySent(false)}
                      className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleInquirySubmit} className="space-y-3">
                    {inquiryError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{inquiryError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Your Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Your Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="alex@example.com"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Phone Number (Optional)
                        </label>
                        <input
                          type="tel"
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="(425) 555-0123"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Offer Amount USD (Optional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={offerAmount}
                          onChange={(e) => setOfferAmount(e.target.value)}
                          placeholder={listing.price ? String(listing.price) : 'Optional offer'}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Message to Seller *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sendingInquiry}
                      className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingInquiry ? 'Sending Inquiry...' : 'Send Message to Seller'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
