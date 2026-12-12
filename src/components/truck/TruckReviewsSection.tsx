import React, { useState, useEffect } from 'react';
import { 
  Star, 
  MessageSquare, 
  ThumbsUp, 
  User, 
  Trash2, 
  Edit3, 
  CheckCircle, 
  AlertCircle,
  LogIn,
  Send,
  Sparkles,
  Filter,
  RefreshCw,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck, Review } from '../../types';
import { reviewService } from '../../services/reviewService';
import { reviewSyncService } from '../../services/reviewSyncService';
import ReviewLoader from '../ReviewLoader';

interface TruckReviewsSectionProps {
  truck: Truck;
}

export function TruckReviewsSection({ truck }: TruckReviewsSectionProps) {
  const { currentUser, userProfile, isSuperAdmin } = useAuth();
  const isOwnerOrAdmin = currentUser && (currentUser.uid === truck.ownerId || isSuperAdmin);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [userReview, setUserReview] = useState<Review | null>(null);

  // Filter & Sorting
  const [selectedSource, setSelectedSource] = useState<'all' | 'google' | 'yelp' | 'local'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest');

  useEffect(() => {
    loadReviews();
  }, [truck.id, currentUser?.uid]);

  const loadReviews = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await reviewService.getReviewsForTruck(truck.id);
      setReviews(data);

      if (currentUser) {
        const existing = data.find(r => r.userId === currentUser.uid) || null;
        setUserReview(existing);
        if (existing) {
          setRating(existing.rating);
          setComment(existing.comment);
        }
      } else {
        setUserReview(null);
      }
    } catch (err) {
      console.error('Failed to load reviews:', err);
      setError('Could not load reviews. Please refresh the page.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSync = async () => {
    try {
      setSyncing(true);
      setError('');
      setSuccess('');
      const res = await reviewSyncService.syncAllPlatforms(truck);
      setSuccess(res.message);
      await loadReviews();
    } catch (err: any) {
      console.error('Sync failed:', err);
      setError('Failed to sync reviews from external platforms.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!comment.trim()) {
      setError('Please enter a brief comment describing your experience.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    const userName = userProfile?.name || currentUser.displayName || currentUser.email?.split('@')[0] || 'Foodie';
    const userPhoto = currentUser.photoURL || userProfile?.photoURL || '';

    try {
      if (userReview && isEditing) {
        await reviewService.updateReview(userReview.id, rating, comment, truck.id);
        setSuccess('Your review has been updated!');
        setIsEditing(false);
      } else {
        await reviewService.addReview({
          truckId: truck.id,
          userId: currentUser.uid,
          userName,
          userPhoto,
          rating,
          comment: comment.trim()
        });
        setSuccess('Thank you! Your review has been published.');
      }

      await loadReviews();
    } catch (err: any) {
      console.error('Failed to submit review:', err);
      setError(err.message || 'Failed to save review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const [confirmDeleteOwnReview, setConfirmDeleteOwnReview] = useState(false);

  const handleDeleteReview = async () => {
    if (!userReview) return;

    setSubmitting(true);
    setError('');
    try {
      await reviewService.deleteReview(userReview.id, truck.id);
      setSuccess('Your review has been deleted.');
      setUserReview(null);
      setRating(5);
      setComment('');
      setIsEditing(false);
      setConfirmDeleteOwnReview(false);
      await loadReviews();
    } catch (err: any) {
      console.error('Failed to delete review:', err);
      setError('Failed to delete review.');
    } finally {
      setSubmitting(false);
    }
  };

  // Only show approved reviews on the public truck profile (pending QR reviews wait for owner approval)
  const approvedReviews = reviews.filter(
    (r) => r.moderationStatus !== 'pending_approval' && r.moderationStatus !== 'rejected'
  );

  // Calculations for rating stats
  const totalReviews = approvedReviews.length;
  const avgRating = totalReviews > 0
    ? (approvedReviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1)
    : (truck.rating ? truck.rating.toFixed(1) : '4.8');

  const countsByStar = [5, 4, 3, 2, 1].map(star => {
    const count = approvedReviews.filter(r => Math.round(r.rating) === star).length;
    const percentage = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
    return { star, count, percentage };
  });

  const googleCount = approvedReviews.filter(r => r.source === 'google').length;
  const yelpCount = approvedReviews.filter(r => r.source === 'yelp').length;
  const localCount = approvedReviews.filter(r => !r.source || r.source === 'local' || r.source === 'qr_scan').length;

  // Filtered and Sorted reviews list
  const filteredReviews = approvedReviews.filter(r => {
    if (selectedSource === 'google') return r.source === 'google';
    if (selectedSource === 'yelp') return r.source === 'yelp';
    if (selectedSource === 'local') return !r.source || r.source === 'local' || r.source === 'qr_scan';
    return true;
  });

  const sortedReviews = [...filteredReviews].sort((a, b) => {
    if (sortBy === 'highest') return b.rating - a.rating;
    if (sortBy === 'lowest') return a.rating - b.rating;
    // default newest
    const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt as any) || 0;
    const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt as any) || 0;
    return timeB - timeA;
  });

  const ratingLabels: Record<number, string> = {
    1: 'Disappointing',
    2: 'Below Average',
    3: 'Average / Good',
    4: 'Very Good & Delicious',
    5: 'Outstanding! Must Try 🔥'
  };

  return (
    <div id="reviews-section" className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-xs space-y-8">
      
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Star className="w-6 h-6 text-amber-500 fill-amber-500" />
            <span>Ratings & Verified Foodie Reviews</span>
          </h2>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Real feedback and verified cross-platform testimonials from Google, Yelp, and Bellevue foodies.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isOwnerOrAdmin && (
            <button
              onClick={handleQuickSync}
              disabled={syncing}
              title="Sync latest reviews from Google and Yelp"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing Reviews...' : 'Sync Google & Yelp'}</span>
            </button>
          )}

          {currentUser && userReview && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit My Review</span>
            </button>
          )}
        </div>
      </div>

      {/* Internal Community Reviews Score Card */}
      <div className="bg-gradient-to-br from-emerald-50/50 to-white p-4 rounded-xl border border-emerald-200/80 shadow-2xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
            ★
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-black text-slate-900">{avgRating}</span>
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span className="text-xs text-slate-500 font-medium">({reviews.length} verified foodie review{reviews.length !== 1 ? 's' : ''})</span>
            </div>
            <span className="text-[11px] font-bold text-emerald-700">Internal Community Reviews</span>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
          Verified Foodie Ratings
        </span>
      </div>

      {/* Ratings Summary Banner & Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-slate-50/80 p-6 rounded-2xl border border-slate-200/80">
        
        {/* Score Card */}
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center p-4 bg-white rounded-xl border border-slate-200/60 shadow-2xs">
          <span className="text-5xl font-black text-slate-900 tracking-tight">{avgRating}</span>
          
          <div className="flex items-center gap-1 my-2">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star 
                key={s} 
                className={`w-5 h-5 ${
                  s <= Math.round(Number(avgRating)) 
                    ? 'text-amber-400 fill-amber-400' 
                    : 'text-slate-200 fill-slate-100'
                }`} 
              />
            ))}
          </div>

          <p className="text-xs font-semibold text-slate-600">
            {totalReviews === 0 ? 'No reviews yet' : `Based on ${totalReviews} verified review${totalReviews > 1 ? 's' : ''}`}
          </p>
          <span className="mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            Verified Cross-Platform Testimonials
          </span>
        </div>

        {/* Star Progress Bars */}
        <div className="md:col-span-8 flex flex-col justify-center space-y-2">
          {countsByStar.map(({ star, count, percentage }) => (
            <div key={star} className="flex items-center gap-3 text-xs">
              <span className="w-12 font-bold text-slate-700 flex items-center gap-1 shrink-0">
                <span>{star}</span>
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              </span>

              <div className="flex-1 bg-slate-200 rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-amber-400 h-full rounded-full transition-all duration-500" 
                  style={{ width: `${percentage}%` }}
                />
              </div>

              <span className="w-8 text-right font-semibold text-slate-500 shrink-0">
                {count}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start gap-3 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex items-start gap-3 text-xs text-emerald-900 font-medium">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* Form Area for Authenticated Users */}
      {currentUser ? (
        (!userReview || isEditing) ? (
          <form onSubmit={handleSubmitReview} className="bg-slate-900 text-white rounded-2xl p-6 shadow-md space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>{userReview ? 'Edit Your Foodie Review' : 'Leave a Star Rating & Review'}</span>
              </h3>
              {userReview && isEditing && (
                <button 
                  type="button" 
                  onClick={() => setIsEditing(false)}
                  className="text-xs text-slate-400 hover:text-white underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {/* Interactive 5-Star Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Your Rating: <span className="text-amber-400 font-bold">{ratingLabels[hoverRating || rating]}</span>
              </label>

              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((s) => {
                  const active = s <= (hoverRating || rating);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      onMouseEnter={() => setHoverRating(s)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 rounded-lg transition-transform hover:scale-110 focus:outline-none"
                    >
                      <Star 
                        className={`w-7 h-7 ${
                          active 
                            ? 'text-amber-400 fill-amber-400 drop-shadow-xs' 
                            : 'text-slate-600 fill-slate-800'
                        }`} 
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comment Textarea */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Your Foodie Review / Experience:
                </label>
                <span className="text-[11px] text-slate-400">
                  {comment.length} / 2000 chars
                </span>
              </div>

              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={2000}
                placeholder="What did you order? How was the food quality, speed of service, and overall taste?..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>

            {/* Submit Action */}
            <div className="flex items-center justify-between pt-2">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Posting as <strong>{userProfile?.name || currentUser.displayName || 'Foodie'}</strong></span>
              </div>

              <button
                type="submit"
                disabled={submitting || !comment.trim()}
                className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950 font-bold px-5 py-2.5 rounded-xl text-xs transition-colors flex items-center gap-2 shadow-md"
              >
                {submitting ? 'Publishing...' : userReview ? 'Update Review' : 'Post Review'}
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        ) : (
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>You have reviewed {truck.name}</span>
                <span className="flex items-center gap-0.5 bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full text-[11px]">
                  {userReview.rating} <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                </span>
              </div>
              <p className="text-xs text-slate-600 italic">
                "{userReview.comment}"
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsEditing(true)}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                <span>Edit</span>
              </button>
              <button
                onClick={handleDeleteReview}
                disabled={submitting}
                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="bg-slate-900 text-white rounded-2xl p-6 text-center space-y-3">
          <LogIn className="w-8 h-8 text-amber-400 mx-auto" />
          <h3 className="text-sm font-bold text-white">Want to leave a review for {truck.name}?</h3>
          <p className="text-xs text-slate-300 max-w-md mx-auto">
            Sign in with your Google account to share your food experience and help other Bellevue foodies discover great meals!
          </p>
          <a
            href="/portal"
            className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold px-5 py-2.5 rounded-xl text-xs transition-colors shadow-md"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In to Leave a Review</span>
          </a>
        </div>
      )}

      {/* Live External Customer Reviews (Rendered only when enabled by truck owner, with zero configuration controls) */}
      <ReviewLoader 
        truckId={truck.id} 
        truckName={truck.name} 
        truck={truck}
        reviewWidgetId={truck.reviewWidgetId}
        googleWidgetId={truck.googleWidgetId || truck.reviewWidgetId}
        yelpWidgetId={truck.yelpWidgetId}
        showGoogleWidgetOnProfile={truck.showGoogleWidgetOnProfile}
        showYelpWidgetOnProfile={truck.showYelpWidgetOnProfile}
        isPublicView={true}
      />

      {/* Reviews Feed Section */}
      <div className="space-y-4 pt-4 border-t border-slate-100">
        
        {/* Feed Header & Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>Customer Reviews ({filteredReviews.length})</span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Source selector */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
              <button
                onClick={() => setSelectedSource('all')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                  selectedSource === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedSource('google')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors flex items-center gap-1 ${
                  selectedSource === 'google' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-blue-600'
                }`}
              >
                <span>Google</span>
                <span className="text-[10px] opacity-80">({googleCount})</span>
              </button>
              <button
                onClick={() => setSelectedSource('yelp')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors flex items-center gap-1 ${
                  selectedSource === 'yelp' ? 'bg-red-600 text-white shadow-2xs' : 'text-slate-600 hover:text-red-600'
                }`}
              >
                <span>Yelp</span>
                <span className="text-[10px] opacity-80">({yelpCount})</span>
              </button>
              <button
                onClick={() => setSelectedSource('local')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors flex items-center gap-1 ${
                  selectedSource === 'local' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-emerald-600'
                }`}
              >
                <span>Community</span>
                <span className="text-[10px] opacity-80">({localCount})</span>
              </button>
            </div>

            {/* Sort selector */}
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="newest">Newest First</option>
                <option value="highest">Highest Rated</option>
                <option value="lowest">Lowest Rated</option>
              </select>
            </div>
          </div>
        </div>

        {/* Reviews List */}
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading reviews...</div>
        ) : sortedReviews.length === 0 ? (
          <div className="p-8 bg-slate-50 border border-slate-200/80 rounded-2xl text-center space-y-2">
            <Star className="w-8 h-8 text-amber-300 mx-auto" />
            <p className="text-xs font-bold text-slate-800">No reviews found for this filter</p>
            <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
              Be the very first foodie to try {truck.name} and leave a review!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {sortedReviews.map((rev) => {
              const isMyReview = currentUser && rev.userId === currentUser.uid;
              const isGoogle = rev.source === 'google';
              const isYelp = rev.source === 'yelp';

              return (
                <div 
                  key={rev.id} 
                  className={`p-5 rounded-2xl border transition-all ${
                    isMyReview 
                      ? 'bg-emerald-50/40 border-emerald-300 ring-1 ring-emerald-400/30' 
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      {rev.userPhoto || rev.sourceAuthorPhoto ? (
                        <img 
                          src={rev.userPhoto || rev.sourceAuthorPhoto} 
                          alt={rev.userName} 
                          referrerPolicy="no-referrer" 
                          className="w-10 h-10 rounded-full object-cover border border-slate-200" 
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {rev.userName.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900">{rev.userName}</h4>
                          
                          {isMyReview && (
                            <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.2 rounded">
                              Your Review
                            </span>
                          )}

                          {isGoogle && (
                            <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                              <span className="font-black text-blue-600">G</span>
                              <span>Google</span>
                            </span>
                          )}

                          {isYelp && (
                            <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                              <span className="font-black text-red-600">Y</span>
                              <span>Yelp</span>
                            </span>
                          )}
                        </div>

                        <span className="text-[10px] text-slate-400">
                          {rev.relativePublishTimeDescription || (rev.createdAt?.seconds 
                            ? new Date(rev.createdAt.seconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                            : 'Recently')}
                        </span>
                      </div>
                    </div>

                    {/* Star Rating Badge */}
                    <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl shrink-0">
                      <span className="text-xs font-bold text-amber-900">{rev.rating}</span>
                      <div className="flex items-center">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star 
                            key={s} 
                            className={`w-3.5 h-3.5 ${
                              s <= rev.rating 
                                ? 'text-amber-400 fill-amber-400' 
                                : 'text-slate-200 fill-slate-100'
                            }`} 
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Comment Body */}
                  <p className="text-xs text-slate-700 leading-relaxed pl-13 whitespace-pre-wrap">
                    {rev.comment}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
