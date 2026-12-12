import React, { useState, useEffect } from 'react';
import { 
  Star, 
  RefreshCw, 
  CheckCircle, 
  AlertCircle, 
  Search, 
  Settings2, 
  Trash2, 
  Plus, 
  Reply, 
  Shield, 
  Database, 
  LayoutPanelTop,
  ShieldCheck,
  MessageSquare
} from 'lucide-react';
import { Truck, Review } from '../../types';
import { reviewService } from '../../services/reviewService';
import { reviewSyncService, SyncResult } from '../../services/reviewSyncService';
import { reviewSyncWorker, WorkerState } from '../../services/reviewSync';
import { VendorReviewInput } from './VendorReviewInput';
import ReviewLoader from '../ReviewLoader';

interface OwnerReviewSyncTabProps {
  truck: Truck;
  onTruckUpdated: (updatedTruck: Truck) => void;
}

export function OwnerReviewSyncTab({ truck, onTruckUpdated }: OwnerReviewSyncTabProps) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingPlatform, setSyncingPlatform] = useState<'google' | 'yelp' | 'all' | null>(null);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Config & Modal states
  const [googleReviewsUrl, setGoogleReviewsUrl] = useState(truck.googleReviewsUrl || '');
  const [yelpUrl, setYelpUrl] = useState(truck.yelpUrl || '');
  const [autoSync, setAutoSync] = useState(truck.syncAutoImportEnabled ?? true);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showWidgetModal, setShowWidgetModal] = useState(false);
  const [showManualAddModal, setShowManualAddModal] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Manual Review Form
  const [manualReview, setManualReview] = useState({
    userName: '',
    rating: 5,
    comment: '',
    source: 'local' as 'local' | 'google' | 'yelp'
  });

  // Background Worker Subscription
  const [workerState, setWorkerState] = useState<WorkerState>(reviewSyncWorker.getState());

  useEffect(() => {
    loadReviews();
  }, [truck.id]);

  useEffect(() => {
    const unsubscribe = reviewSyncWorker.subscribe((state) => {
      setWorkerState(state);
    });
    return () => unsubscribe();
  }, []);

  const loadReviews = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await reviewService.getReviewsForTruck(truck.id);
      setReviews(data);
    } catch (err: any) {
      console.error('[ReviewModule] Data load failed:', err);
      setError(`Database Error: ${err.message || 'Could not connect to Firestore reviews.'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncAll = async () => {
    try {
      setSyncingPlatform('all');
      setError('');
      setSuccess('');
      const res = await reviewSyncService.syncAllPlatforms(truck);
      setSyncResult(res);
      setSuccess(res.message);
      await loadReviews();
      onTruckUpdated({
        ...truck,
        rating: res.updatedRating,
        reviewCount: res.totalReviewCount,
        lastReviewSync: new Date().toISOString()
      });
    } catch (err: any) {
      console.error('[ReviewModule] Unified sync exception:', err);
      setError(`Sync Failure: ${err.message || 'The review aggregation pipeline encountered an error.'}`);
    } finally {
      setSyncingPlatform(null);
    }
  };

  const handlePurge = async () => {
    try {
      setLoading(true);
      setError('');
      const count = await reviewSyncService.purgeGhostReviews(truck.id);
      setSuccess(`Purge Complete: Removed ${count} simulated/synced reviews.`);
      setConfirmPurge(false);
      await loadReviews();
      onTruckUpdated({
        ...truck,
        googleRating: 0,
        googleReviewCount: 0,
        yelpRating: 0,
        yelpReviewCount: 0,
        rating: 4.8,
        reviewCount: 0,
        lastReviewSync: undefined
      });
    } catch (err: any) {
      setError(`Purge Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // API Key states (Private)
  const [googleApiKey, setGoogleApiKey] = useState('');
  const [yelpApiKey, setYelpApiKey] = useState('');

  useEffect(() => {
    if (showConfigModal && truck.ownerId) {
      reviewSyncService.getPrivateReputationConfig(truck.ownerId)
        .then(config => {
          setGoogleApiKey(config.googleApiKey || '');
          setYelpApiKey(config.yelpApiKey || '');
        })
        .catch(() => {
          // Gracefully ignore if private config is not accessible
        });
    }
  }, [showConfigModal, truck.ownerId]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');
      
      // 1. Save Public Links to Truck
      await reviewSyncService.updatePlatformLinks(truck.id, {
        googleReviewsUrl: googleReviewsUrl.trim(),
        yelpUrl: yelpUrl.trim(),
        syncAutoImportEnabled: autoSync
      });
      
      // 2. Save Private API Keys to Owner Profile (Secure) if provided
      if (truck.ownerId && (googleApiKey.trim() || yelpApiKey.trim())) {
        try {
          await reviewSyncService.savePrivateReputationConfig(truck.ownerId, {
            googleApiKey: googleApiKey.trim(),
            yelpApiKey: yelpApiKey.trim()
          });
        } catch (privErr) {
          console.warn('[handleSaveConfig] Private API keys save note:', privErr);
        }
      }

      onTruckUpdated({
        ...truck,
        googleReviewsUrl: googleReviewsUrl.trim(),
        yelpUrl: yelpUrl.trim(),
        syncAutoImportEnabled: autoSync
      });

      setSuccess('Reputation settings saved successfully.');
      setShowConfigModal(false);
    } catch (err: any) {
      setError(`Config Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await reviewService.addReview({
        truckId: truck.id,
        userId: `owner_${truck.id}_${Date.now()}`,
        userName: manualReview.userName,
        rating: manualReview.rating,
        comment: manualReview.comment,
        source: manualReview.source,
        isVerified: true
      });
      setSuccess('Manual review added to profile.');
      setShowManualAddModal(false);
      setManualReview({ userName: '', rating: 5, comment: '', source: 'local' });
      await loadReviews();
    } catch (err: any) {
      setError(`Manual Add Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReply = async (reviewId: string) => {
    if (!replyText.trim()) return;
    try {
      await reviewService.updateOwnerReply(reviewId, truck.id, replyText);
      setSuccess('Reply published successfully.');
      setReplyingToId(null);
      setReplyText('');
      await loadReviews();
    } catch (err: any) {
      setError(`Reply Error: ${err.message}`);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      setLoading(true);
      await reviewService.deleteReview(reviewId, truck.id);
      setSuccess('Review removed from database.');
      setConfirmDeleteId(null);
      await loadReviews();
    } catch (err: any) {
      setError(`Delete Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveReview = async (reviewId: string) => {
    try {
      setLoading(true);
      setError('');
      const res = await reviewService.approveReview(reviewId, truck.id);
      setSuccess('Review approved! Published to public truck profile.');
      await loadReviews();
      onTruckUpdated({
        ...truck,
        rating: res.rating,
        reviewCount: res.reviewCount
      });
    } catch (err: any) {
      setError(`Approval Error: ${err.message || 'Could not approve review.'}`);
    } finally {
      setLoading(false);
    }
  };

  const isNewReview = (rev: Review) => {
    const timeSec = rev.createdAt?.seconds ? rev.createdAt.seconds * 1000 : (rev.createdAt as any) || Date.now();
    return (Date.now() - timeSec) / (1000 * 60 * 60 * 24) <= 7;
  };

  // Filters
  const [selectedSource, setSelectedSource] = useState<'all' | 'pending_qr' | 'google' | 'yelp' | 'local' | 'new' | 'needs_reply' | 'critical'>('all');
  const [selectedStarFilter, setSelectedStarFilter] = useState<number | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const pendingQrReviews = reviews.filter(r => r.moderationStatus === 'pending_approval');

  const filteredReviews = reviews.filter(r => {
    const isCritical = r.rating <= 2;
    const needsReply = !r.ownerReply;

    let matchesSource = true;
    if (selectedSource === 'pending_qr') matchesSource = r.moderationStatus === 'pending_approval';
    else if (selectedSource === 'new') matchesSource = isNewReview(r);
    else if (selectedSource === 'local') matchesSource = (!r.source || r.source === 'local' || r.source === 'qr_scan') && r.moderationStatus !== 'pending_approval';
    else if (selectedSource === 'needs_reply') matchesSource = needsReply;
    else if (selectedSource === 'critical') matchesSource = isCritical;
    else if (selectedSource !== 'all') matchesSource = r.source === selectedSource;

    const matchesStar = selectedStarFilter === 'all' ? true : Math.round(r.rating) === selectedStarFilter;
    const matchesSearch = r.comment.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         r.userName.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSource && matchesStar && matchesSearch;
  });

  const stats = {
    pendingQr: pendingQrReviews.length,
    google: reviews.filter(r => r.source === 'google').length,
    yelp: reviews.filter(r => r.source === 'yelp').length,
    community: reviews.filter(r => (!r.source || r.source === 'local' || r.source === 'qr_scan') && r.moderationStatus !== 'pending_approval').length,
    new: reviews.filter(isNewReview).length
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Simulation Banner */}
      <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-xl flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-amber-500" />
          <div>
            <p className="text-sm font-bold text-amber-900">Developer Dashboard: Simulation Mode Active</p>
            <p className="text-xs text-amber-700">The current module generates verified-quality simulated data for testing reputation management workflows.</p>
          </div>
        </div>
        <button 
          type="button"
          onClick={handleSyncAll}
          className="px-4 py-1.5 bg-amber-600 text-white text-xs font-bold rounded-lg hover:bg-amber-700 transition-colors flex items-center gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Test Sync Pipeline
        </button>
      </div>


      {/* Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Database className="h-5 w-5 text-indigo-600" />
            Reputation Management Engine
          </h2>
          <p className="text-sm text-slate-500">Monitor, reply to, and synchronize your public food truck reviews.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Dedicated Review Widget Boxes Button */}
          <button 
            type="button"
            onClick={() => {
              const el = document.getElementById('owner-review-widget-boxes');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-4 py-2 text-xs font-bold bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl hover:bg-indigo-100 transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <LayoutPanelTop className="h-4 w-4 text-indigo-600" />
            Review Widget Boxes
          </button>

          <button 
            type="button"
            onClick={() => setShowManualAddModal(true)}
            className="px-4 py-2 text-xs font-bold bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Manual Review
          </button>

          {confirmPurge ? (
            <div className="flex items-center gap-1.5 bg-red-50 p-1 rounded-xl border border-red-200">
              <span className="text-[11px] font-bold text-red-700 px-2">Confirm Purge?</span>
              <button
                type="button"
                onClick={handlePurge}
                className="px-3 py-1 bg-red-600 text-white text-xs font-bold rounded-lg hover:bg-red-700"
              >
                Yes, Purge
              </button>
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="px-2 py-1 text-xs text-slate-600 font-bold hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button 
              type="button"
              onClick={() => setConfirmPurge(true)}
              className="px-4 py-2 text-xs font-bold bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 transition-colors flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Purge All
            </button>
          )}

          <button 
            type="button"
            onClick={handleSyncAll}
            disabled={syncingPlatform !== null}
            className="px-6 py-2 text-xs font-black bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-md shadow-indigo-200 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncingPlatform ? 'animate-spin' : ''}`} />
            {syncingPlatform ? 'Syncing...' : 'Force Sync All'}
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div className="bg-red-50 border-2 border-red-200 p-4 rounded-2xl flex items-start gap-3 animate-in slide-in-from-top-1">
          <AlertCircle className="h-5 w-5 text-red-500 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-bold text-red-900">Operation Notice</p>
            <p className="text-xs text-red-700 mt-0.5">{error}</p>
          </div>
          <button type="button" onClick={() => setError('')} className="text-red-400 hover:text-red-700 text-sm">✕</button>
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border-2 border-emerald-200 p-4 rounded-2xl flex items-start gap-3 animate-in slide-in-from-top-1">
          <CheckCircle className="h-5 w-5 text-emerald-600 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-bold text-emerald-900">Success</p>
            <p className="text-xs text-emerald-700 mt-0.5">{success}</p>
          </div>
          <button type="button" onClick={() => setSuccess('')} className="text-emerald-400 hover:text-emerald-700 text-sm">✕</button>
        </div>
      )}

      {/* =========================================================================
          TRUCK OWNER CONTROL PANEL: OFFICIAL REVIEW WIDGET BOXES
          (Dedicated to truck owner control panel; completely hidden from public profile)
          ========================================================================= */}
      <div id="owner-review-widget-boxes" className="space-y-4">
        <ReviewLoader
          truckId={truck.id}
          truckName={truck.name}
          truck={truck}
          reviewWidgetId={truck.reviewWidgetId}
          googleWidgetId={truck.googleWidgetId || truck.reviewWidgetId}
          yelpWidgetId={truck.yelpWidgetId}
          showGoogleWidgetOnProfile={truck.showGoogleWidgetOnProfile}
          showYelpWidgetOnProfile={truck.showYelpWidgetOnProfile}
          onTruckUpdated={onTruckUpdated}
          isPublicView={false}
        />
      </div>

      {/* Pending QR Customer Reviews Approval Queue */}
      {pendingQrReviews.length > 0 && (
        <div className="bg-amber-500/10 border-2 border-amber-400 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl shadow-xs font-black">
                <Star className="h-5 w-5 fill-slate-950" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    QR Customer Reviews — Pending Owner Approval
                  </h3>
                  <span className="px-2 py-0.5 bg-amber-500 text-slate-950 text-[10px] font-black rounded-full uppercase">
                    {pendingQrReviews.length} New
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Customers scanned your <strong>Leave Review QR Code</strong>. Verify and click <strong>Approve &amp; Publish</strong> to add to your public profile rating, or delete inappropriate submissions.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedSource('pending_qr')}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-xl transition-colors shrink-0"
            >
              Filter to Pending QR Only
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {pendingQrReviews.map((rev) => (
              <div key={rev.id} className="bg-white border border-amber-200 rounded-xl p-4 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{rev.userName}</span>
                      <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 text-[9px] font-black rounded uppercase">
                        QR Scan
                      </span>
                      {rev.posterTitle && (
                        <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                          via {rev.posterTitle}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 mt-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3 w-3 ${s <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`}
                        />
                      ))}
                      <span className="text-[10px] text-slate-400 ml-1.5 font-medium">
                        {rev.createdAt?.seconds
                          ? new Date(rev.createdAt.seconds * 1000).toLocaleDateString()
                          : 'Just now'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleApproveReview(rev.id)}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                      title="Approve and publish to public truck profile"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Delete Review"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {rev.favoriteDish && (
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Ordered: {rev.favoriteDish}
                  </p>
                )}

                {rev.quickTags && rev.quickTags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {rev.quickTags.map((t) => (
                      <span key={t} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-bold">
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-700 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Feed Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All', count: reviews.length },
              ...(stats.pendingQr > 0
                ? [{ id: 'pending_qr', label: '⭐ QR Approvals', count: stats.pendingQr }]
                : []),
              { id: 'needs_reply', label: 'Needs Reply', count: reviews.filter(r => !r.ownerReply).length },
              { id: 'critical', label: 'Critical', count: reviews.filter(r => r.rating <= 2).length },
              { id: 'google', label: 'Google', count: stats.google },
              { id: 'yelp', label: 'Yelp', count: stats.yelp },
              { id: 'local', label: 'Community', count: stats.community }
            ].map(tab => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setSelectedSource(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  selectedSource === tab.id 
                    ? (tab.id === 'critical' ? 'bg-red-600 text-white shadow-md' : 'bg-indigo-600 text-white shadow-sm')
                    : (tab.id === 'critical' && tab.count > 0 ? 'text-red-600 bg-red-50 hover:bg-red-100' : 'text-slate-500 hover:bg-slate-200')
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] opacity-70 ${selectedSource === tab.id ? 'text-white' : ''}`}>({tab.count})</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input 
                type="text"
                placeholder="Search reviews..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-48"
              />
            </div>
            <select 
              value={selectedStarFilter}
              onChange={(e) => setSelectedStarFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="all">All Stars</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-12 text-center">
              <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-600">Connecting to Reputation Database...</p>
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="p-16 text-center">
              <MessageSquare className="h-12 w-12 text-slate-200 mx-auto mb-4" />
              <p className="text-base font-black text-slate-900">No matching reviews found</p>
              <p className="text-sm text-slate-500 max-w-sm mx-auto mt-2">Adjust your filters or click Sync to pull fresh data from your connected platforms.</p>
            </div>
          ) : (
            filteredReviews.map((rev) => (
              <div key={rev.id} className={`p-6 hover:bg-slate-50/50 transition-colors group relative ${!rev.ownerReply && rev.rating <= 3 ? 'border-l-4 border-amber-400' : ''}`}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-full text-white flex items-center justify-center font-bold text-xs ${rev.rating >= 4 ? 'bg-emerald-600' : rev.rating <= 2 ? 'bg-rose-600' : 'bg-slate-800'}`}>
                      {rev.userName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{rev.userName}</span>
                        
                        {/* Sentiment Badge */}
                        {rev.rating >= 4 ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[8px] font-black uppercase tracking-tighter border border-emerald-100">Positive</span>
                        ) : rev.rating <= 2 ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[8px] font-black uppercase tracking-tighter border border-rose-100">Critical</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-600 text-[8px] font-black uppercase tracking-tighter border border-slate-100">Neutral</span>
                        )}

                        {/* Reply Status */}
                        {rev.ownerReply ? (
                          <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600">
                            <CheckCircle className="h-2.5 w-2.5" />
                            Replied
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[9px] font-bold text-amber-600">
                            <AlertCircle className="h-2.5 w-2.5" />
                            Needs Attention
                          </span>
                        )}
                        
                        {rev.source === 'google' && <span className="bg-blue-50 text-blue-700 border border-blue-100 text-[8px] font-black px-1.5 py-0.5 rounded uppercase">Google</span>}
                        {rev.source === 'yelp' && <span className="bg-red-50 text-red-700 border border-red-100 text-[8px] font-black px-1.5 py-0.5 rounded uppercase">Yelp</span>}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {[1,2,3,4,5].map(s => (
                          <Star key={s} className={`h-3 w-3 ${s <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`} />
                        ))}
                        <span className="text-[10px] text-slate-400 ml-2 font-medium">
                          {rev.createdAt?.seconds ? new Date(rev.createdAt.seconds * 1000).toLocaleDateString() : 'Recently'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button 
                      type="button"
                      onClick={() => setReplyingToId(replyingToId === rev.id ? null : rev.id)}
                      className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold"
                    >
                      <Reply className="h-4 w-4" />
                      <span>{rev.ownerReply ? 'Edit Reply' : 'Reply'}</span>
                    </button>

                    {confirmDeleteId === rev.id ? (
                      <div className="flex items-center gap-1 bg-red-50 p-1 rounded-lg border border-red-200">
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(rev.id)}
                          className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-bold rounded"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 text-[10px] text-slate-500 font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button 
                        type="button"
                        onClick={() => setConfirmDeleteId(rev.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                        title="Delete Review"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 pl-13">
                  <p className="text-sm text-slate-700 leading-relaxed italic">"{rev.comment}"</p>
                  
                  {rev.ownerReply && (
                    <div className="mt-4 bg-indigo-50 border border-indigo-100 p-4 rounded-xl relative">
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="h-6 w-6 rounded-full bg-indigo-600 flex items-center justify-center text-[10px] font-bold text-white uppercase">V</div>
                        <span className="text-xs font-bold text-indigo-900">Your Response:</span>
                      </div>
                      <p className="text-xs text-indigo-800 leading-relaxed">{rev.ownerReply}</p>
                    </div>
                  )}

                  {replyingToId === rev.id && (
                    <div className="mt-4 space-y-3 animate-in fade-in zoom-in duration-150">
                      <textarea 
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write your public response to this customer..."
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        rows={3}
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setReplyingToId(null)} className="px-3 py-1.5 text-xs font-bold text-slate-500">Cancel</button>
                        <button 
                          type="button"
                          onClick={() => handleReply(rev.id)}
                          className="px-4 py-1.5 text-xs font-bold bg-indigo-600 text-white rounded-lg"
                        >
                          Post Public Response
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Dedicated Review Widget Embed Modal */}
      {showWidgetModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowWidgetModal(false)}
        >
          <div 
            className="bg-white rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <LayoutPanelTop className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Review Widget & Embed Code</h3>
                  <p className="text-xs text-slate-500">Embed verified real-time feedback directly on your public truck profile.</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setShowWidgetModal(false)} 
                className="text-slate-400 hover:text-slate-900 text-xl p-1 rounded-lg transition-colors"
              >
                ✕
              </button>
            </div>
            
            <div className="p-6">
              <VendorReviewInput 
                truckId={truck.id} 
                initialValue={truck.reviewWidgetId}
                initialGoogleValue={truck.googleWidgetId || truck.reviewWidgetId}
                initialYelpValue={truck.yelpWidgetId}
                onSaved={(newGoogleId, newYelpId) => {
                  onTruckUpdated({ 
                    ...truck, 
                    reviewWidgetId: newGoogleId, 
                    googleWidgetId: newGoogleId,
                    yelpWidgetId: newYelpId 
                  });
                  setSuccess('Review widgets (Google & Yelp) updated successfully.');
                }}
              />

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowWidgetModal(false)}
                  className="px-5 py-2.5 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Config Modal */}
      {showConfigModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowConfigModal(false)}
        >
          <div 
            className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Settings2 className="h-5 w-5 text-indigo-600" />
                Reputation Link Config
              </h3>
              <button 
                type="button" 
                onClick={() => setShowConfigModal(false)} 
                className="text-slate-400 hover:text-slate-900 text-xl p-1"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveConfig} className="p-8 space-y-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">Google Maps URL</label>
                  <input 
                    type="url"
                    value={googleReviewsUrl}
                    onChange={(e) => setGoogleReviewsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1.5">Yelp Business URL</label>
                  <input 
                    type="url"
                    value={yelpUrl}
                    onChange={(e) => setYelpUrl(e.target.value)}
                    placeholder="https://www.yelp.com/biz/..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  />
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                      <LayoutPanelTop className="h-4 w-4 text-indigo-600" />
                      Review Widget Embed
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowConfigModal(false);
                        setShowWidgetModal(true);
                      }}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Open Embed Editor &rarr;
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mb-3">
                    {truck.reviewWidgetId || truck.googleWidgetId || truck.yelpWidgetId ? (
                      <span className="text-emerald-600 font-bold">
                        ✓ Review widgets configured: {[
                          (truck.reviewWidgetId || truck.googleWidgetId) ? 'Google' : null,
                          truck.yelpWidgetId ? 'Yelp' : null
                        ].filter(Boolean).join(' & ')}
                      </span>
                    ) : (
                      'No review widgets linked yet. Click to embed Google & Yelp widgets stacked.'
                    )}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Commercial API Settings (Private)
                  </h4>
                  <p className="text-[10px] text-slate-500 mb-4 leading-relaxed">
                    Provide your own API keys to use your personal commercial quotas. These keys are stored securely and are never exposed to the public.
                  </p>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Google Places API Key</label>
                      <input 
                        type="password"
                        value={googleApiKey}
                        onChange={(e) => setGoogleApiKey(e.target.value)}
                        placeholder="AIzaSy..."
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Yelp Fusion API Key</label>
                      <input 
                        type="password"
                        value={yelpApiKey}
                        onChange={(e) => setYelpApiKey(e.target.value)}
                        placeholder="Bearer ..."
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono"
                      />
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-3 cursor-pointer pt-2">
                  <input 
                    type="checkbox" 
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-sm font-bold text-slate-700">Enable Automated Weekly Background Sync</span>
                </label>
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  type="button" 
                  onClick={() => setShowConfigModal(false)} 
                  className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="flex-1 py-3 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-colors"
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Add Modal */}
      {showManualAddModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowManualAddModal(false)}
        >
          <div 
            className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">Manually Import Review</h3>
                <p className="text-xs text-slate-500">Add a review you received via text, card, or email.</p>
              </div>
              <button 
                type="button" 
                onClick={() => setShowManualAddModal(false)} 
                className="text-slate-400 hover:text-slate-900 text-xl p-1"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleManualAdd} className="p-8 space-y-4">
              <input 
                type="text"
                placeholder="Customer Name"
                required
                value={manualReview.userName}
                onChange={(e) => setManualReview(prev => ({...prev, userName: e.target.value}))}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm outline-none"
              />
              <div className="flex items-center gap-4">
                <span className="text-sm font-bold text-slate-700">Rating:</span>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(s => (
                    <button 
                      type="button" 
                      key={s} 
                      onClick={() => setManualReview(p => ({...p, rating: s}))}
                    >
                      <Star className={`h-6 w-6 ${s <= manualReview.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea 
                placeholder="Review Comment..."
                required
                value={manualReview.comment}
                onChange={(e) => setManualReview(prev => ({...prev, comment: e.target.value}))}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm outline-none"
                rows={4}
              />
              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={() => setShowManualAddModal(false)} 
                  className="flex-1 py-3 text-slate-600 font-bold bg-slate-100 rounded-xl hover:bg-slate-200"
                >
                  Discard
                </button>
                <button 
                  type="submit" 
                  className="flex-1 py-3 bg-emerald-600 text-white font-bold rounded-xl shadow-lg hover:bg-emerald-700"
                >
                  Save Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
