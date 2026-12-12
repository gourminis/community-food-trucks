import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Star,
  Sparkles,
  CheckCircle2,
  Utensils,
  User,
  Mail,
  MessageSquare,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  QrCode,
  Heart,
  Flame,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../firebase';
import { useTruck, useMenuItems } from '../hooks/useFirestore';
import { reviewService } from '../services/reviewService';
import { ownerNotificationService } from '../services/ownerNotificationService';
import { getTruckCoverImage, getTruckLogoImage } from '../utils/defaultImages';

const QUICK_COMPLIMENT_TAGS = [
  '🔥 Fresh & Hot',
  '⚡ Fast Window Service',
  '🌟 Incredible Flavor',
  '🙌 Friendly Crew',
  '🥙 Generous Portions',
  '💎 Spotless Truck'
];

const RATING_SENTIMENT_LABELS: Record<number, { title: string; subtitle: string; color: string }> = {
  5: {
    title: '5 Stars — Absolutely Phenomenal! 🔥',
    subtitle: 'What made your meal at this truck unforgettable?',
    color: 'text-amber-400'
  },
  4: {
    title: '4 Stars — Delicious & Great Experience!',
    subtitle: 'What did you enjoy most, and what would make it 5 stars?',
    color: 'text-emerald-400'
  },
  3: {
    title: '3 Stars — Solid & Good',
    subtitle: 'Tell the chef what you liked and how they can improve.',
    color: 'text-sky-400'
  },
  2: {
    title: '2 Stars — Below Expectations',
    subtitle: 'Share direct feedback with the truck owner so they can make it right.',
    color: 'text-amber-300'
  },
  1: {
    title: '1 Star — Needs Immediate Attention',
    subtitle: 'Your feedback goes directly to the truck owner for review.',
    color: 'text-rose-400'
  }
};

export function TruckQrReviewCapturePage() {
  const { truckId } = useParams<{ truckId: string }>();
  const [searchParams] = useSearchParams();
  const { currentUser, userProfile } = useAuth();
  const { data: truck, loading: truckLoading } = useTruck(truckId);
  const { data: menuItems } = useMenuItems(truckId);

  const posterId = searchParams.get('posterId') || undefined;
  const posterTitle = searchParams.get('posterTitle') || undefined;

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>(['🔥 Fresh & Hot', '🌟 Incredible Flavor']);
  const [favoriteDish, setFavoriteDish] = useState<string>('');
  const [reviewerName, setReviewerName] = useState<string>('');
  const [reviewerEmail, setReviewerEmail] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (currentUser || userProfile) {
      const defaultName =
        userProfile?.name ||
        currentUser?.displayName ||
        (currentUser?.email ? currentUser.email.split('@')[0] : '');
      if (defaultName && !reviewerName) {
        setReviewerName(defaultName);
      }
      if (currentUser?.email && !reviewerEmail) {
        setReviewerEmail(currentUser.email);
      }
    }
  }, [currentUser, userProfile]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!truckId || !truck) return;

    const finalComment =
      comment.trim() ||
      (selectedTags.length > 0
        ? `${selectedTags.join(' • ')}${favoriteDish ? ` — Ordered: ${favoriteDish}` : ''}`
        : '');

    if (!finalComment) {
      setError('Please share a quick note or select a compliment tag above.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const displayName = reviewerName.trim() || 'Verified QR Guest';

      if (!currentUser) {
        const resp = await fetch('/api/qr/guest-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _hp: '',
            truckId: truck.id,
            truckName: truck.name,
            userName: displayName,
            rating,
            comment: finalComment,
            favoriteDish: favoriteDish.trim() || undefined,
            quickTags: selectedTags,
            reviewerEmail: reviewerEmail.trim() || undefined,
            posterId,
            posterTitle,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error || 'Could not submit your review right now. Please try again.');
        }
      } else {
        await reviewService.addReview({
          truckId: truck.id,
          userId: currentUser.uid,
          userName: displayName,
          userPhoto: currentUser.photoURL || userProfile?.photoURL || '',
          rating,
          comment: finalComment,
          source: 'qr_scan',
          moderationStatus: 'pending_approval',
          favoriteDish: favoriteDish.trim() || undefined,
          quickTags: selectedTags,
          reviewerEmail: reviewerEmail.trim() || undefined,
          posterId,
          posterTitle,
          isVerified: true
        });

        // Notify the truck owner in real time
        ownerNotificationService
          .triggerNotification({
            truckId: truck.id,
            truckName: truck.name,
            type: 'SYSTEM_ALERT' as any,
            title: `⭐ New ${rating}-Star QR Review Pending Approval`,
            message: `${displayName} scanned your Leave Review QR code and submitted a ${rating}-star review: "${finalComment.slice(0, 110)}" — Approve or delete in Review Sync.`,
            requestId: `review_${truck.id}_${Date.now()}`
          })
          .catch(() => {});
      }

      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('QR Review submission error:', err);
      setError(err?.message || 'Could not submit your review right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (truckLoading) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 animate-pulse space-y-6">
        <div className="h-56 bg-slate-200 rounded-3xl" />
        <div className="h-96 bg-slate-100 rounded-3xl" />
      </div>
    );
  }

  if (!truck) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Food Truck Not Found</h2>
        <p className="text-sm text-slate-600">We couldn&apos;t locate the food truck associated with this QR code.</p>
        <Link
          to="/trucks"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Browse All Food Trucks</span>
        </Link>
      </div>
    );
  }

  const coverImage = getTruckCoverImage(truck);
  const logoImage = getTruckLogoImage(truck);
  const activeRating = hoverRating || rating;
  const sentiment = RATING_SENTIMENT_LABELS[activeRating] || RATING_SENTIMENT_LABELS[5];

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto py-8 px-4">
        <div className="bg-slate-950 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl text-white">
          <div className="relative h-36 overflow-hidden">
            <img src={coverImage} alt={truck.name} className="w-full h-full object-cover opacity-50" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
          </div>

          <div className="p-8 -mt-12 relative text-center space-y-5">
            <div className="w-20 h-20 rounded-3xl bg-emerald-500 text-slate-950 flex items-center justify-center mx-auto shadow-xl border-4 border-slate-950">
              <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Review Captured &amp; Sent to {truck.name}</span>
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Thank You, {reviewerName.trim() || 'Foodie'}!
              </h1>
              <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                Your {rating}-star review has been delivered directly to the{' '}
                <strong className="text-amber-400">{truck.name}</strong> team for verification and publishing on their profile.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 text-left space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">{reviewerName.trim() || 'Verified QR Guest'}</span>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${s <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-700'}`}
                    />
                  ))}
                </div>
              </div>
              {selectedTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {favoriteDish && (
                <p className="text-xs text-emerald-400 font-semibold">Ordered: {favoriteDish}</p>
              )}
              {comment && <p className="text-xs text-slate-300 italic">&ldquo;{comment}&rdquo;</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Link
                to={`/trucks/${truck.id}?qr_action=menu#menu`}
                className="py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl text-xs transition flex items-center justify-center gap-2 shadow-lg"
              >
                <Utensils className="w-4 h-4" />
                <span>View {truck.name} Live Menu</span>
              </Link>
              <Link
                to={`/trucks/${truck.id}`}
                className="py-3 px-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl text-xs transition flex items-center justify-center gap-2"
              >
                <span>Visit Full Truck Profile</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-4 sm:py-8 px-2 sm:px-4">
      <div className="bg-slate-950 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl text-white">
        {/* Branded Truck Hero Header */}
        <div className="relative h-44 sm:h-52 overflow-hidden">
          <img
            src={coverImage}
            alt={truck.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/20" />

          <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
            <Link
              to={`/trucks/${truck.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15 text-xs font-bold text-slate-200 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Truck Profile</span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-lg">
              <QrCode className="w-3 h-3" />
              <span>Official QR Review Check-In</span>
            </span>
          </div>

          <div className="absolute bottom-4 left-5 right-5 flex items-end gap-4">
            <img
              src={logoImage}
              alt={truck.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-400 bg-slate-900 shadow-xl shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-white/15 backdrop-blur-xs text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  {truck.cuisine || 'Artisan Food Truck'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Direct to Chef &amp; Owner</span>
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate mt-0.5">
                How was your meal at {truck.name}?
              </h1>
              <p className="text-xs text-slate-300">
                Take 20 seconds to rate your experience &amp; support local street food!
              </p>
            </div>
          </div>
        </div>

        {/* High-Conversion Review Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-6">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Interactive Giant 5-Star Selector */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
            <span className="text-[11px] font-black uppercase tracking-widest text-amber-400 block">
              Step 1 • Tap a Star to Rate Your Visit
            </span>

            <div className="flex items-center justify-center gap-2 sm:gap-3 py-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= activeRating;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className={`p-2.5 sm:p-3 rounded-2xl border transition-all transform cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 border-amber-400/60 scale-105 shadow-lg shadow-amber-500/10'
                        : 'bg-slate-950 border-slate-800 opacity-50 hover:opacity-80'
                    }`}
                  >
                    <Star
                      className={`w-8 h-8 sm:w-9 sm:h-9 transition-colors ${
                        active ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div>
              <p className={`text-sm font-black ${sentiment.color}`}>{sentiment.title}</p>
              <p className="text-xs text-slate-400 mt-0.5">{sentiment.subtitle}</p>
            </div>
          </div>

          {/* 2. Quick 1-Tap Compliment Highlights */}
          <div className="space-y-2.5">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-400" />
              <span>Step 2 • What Stood Out Today? (Tap all that apply)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {QUICK_COMPLIMENT_TAGS.map((tag) => {
                const isSelected = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Favorite Dish Ordered (with 1-tap menu item suggestions if truck has menu items) */}
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-emerald-400" />
              <span>What Dish Did You Order? (Optional)</span>
            </label>
            <input
              type="text"
              value={favoriteDish}
              onChange={(e) => setFavoriteDish(e.target.value)}
              placeholder={`e.g., Signature Tacos, Truffle Slider, Garlic Fries...`}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
            {menuItems && menuItems.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-none">
                <span className="text-[10px] text-slate-400 font-bold shrink-0">Menu Quick-Pick:</span>
                {menuItems.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFavoriteDish(item.name)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                      favoriteDish === item.name
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    + {item.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. Written Review Comment */}
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-amber-400" />
              <span>Step 3 • Share Your Review for {truck.name}</span>
            </label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`Tell fellow foodies and the ${truck.name} crew what you loved about your meal...`}
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 leading-relaxed"
            />
          </div>

          {/* 5. Reviewer Name & Optional Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span>Your Name or First Name *</span>
              </label>
              <input
                type="text"
                required
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g., Alex M."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>Email (Optional — Private to Truck)</span>
              </label>
              <input
                type="email"
                value={reviewerEmail}
                onChange={(e) => setReviewerEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-2xl text-sm transition cursor-pointer flex items-center justify-center gap-2 shadow-xl shadow-amber-500/15"
          >
            <Heart className="w-4 h-4 fill-slate-950" />
            <span>{submitting ? 'Sending Your Review to Truck...' : `Send My ${rating}-Star Review to ${truck.name}`}</span>
          </button>

          <p className="text-[11px] text-center text-slate-500">
            Your review is sent directly to the <strong className="text-slate-300">{truck.name}</strong> owner dashboard for review &amp; public profile publishing.
          </p>
        </form>
      </div>
    </div>
  );
}
