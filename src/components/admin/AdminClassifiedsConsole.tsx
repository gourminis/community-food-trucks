import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Star,
  Edit2,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Eye,
  MessageSquare,
  Flag,
  Check,
  Truck,
} from 'lucide-react';
import {
  ClassifiedListing,
  ClassifiedCategory,
  ClassifiedStatus,
  ClassifiedInquiry,
} from '../../types';
import {
  CLASSIFIED_CATEGORIES,
  classifiedsService,
} from '../../services/classifiedsService';
import { ClassifiedAdComposerModal } from '../classifieds/ClassifiedAdComposerModal';
import { ClassifiedDetailModal } from '../classifieds/ClassifiedDetailModal';

interface AdminClassifiedsConsoleProps {
  currentAdminUid: string;
  currentAdminEmail: string;
}

export const AdminClassifiedsConsole: React.FC<AdminClassifiedsConsoleProps> = ({
  currentAdminUid,
  currentAdminEmail,
}) => {
  const [listings, setListings] = useState<ClassifiedListing[]>([]);
  const [inquiries, setInquiries] = useState<ClassifiedInquiry[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeSubTab, setActiveSubTab] = useState<'listings' | 'inquiries'>('listings');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ClassifiedCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ClassifiedStatus | 'all'>('all');

  const [showComposerModal, setShowComposerModal] = useState(false);
  const [editingListing, setEditingListing] = useState<ClassifiedListing | null>(null);
  const [previewListing, setPreviewListing] = useState<ClassifiedListing | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<ClassifiedListing | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showAlert = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  useEffect(() => {
    setLoading(true);
    const unsubListings = classifiedsService.subscribeToListings((items) => {
      setListings(items);
      setLoading(false);
    });
    const unsubInquiries = classifiedsService.subscribeToAllInquiries((inqs) => {
      setInquiries(inqs);
    });
    return () => {
      unsubListings();
      unsubInquiries();
    };
  }, []);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchSeller =
          item.sellerName.toLowerCase().includes(q) ||
          item.sellerEmail.toLowerCase().includes(q);
        const matchCity = item.city.toLowerCase().includes(q);
        if (!matchTitle && !matchSeller && !matchCity) return false;
      }
      return true;
    });
  }, [listings, categoryFilter, statusFilter, searchQuery]);

  const handleToggleFeatured = async (item: ClassifiedListing) => {
    try {
      const next = !item.isFeatured;
      await classifiedsService.toggleFeatured(item.id, next);
      showAlert(
        'success',
        next
          ? `Pinned "${item.title}" to Featured Spotlight.`
          : `Removed "${item.title}" from Featured Spotlight.`
      );
    } catch (err: any) {
      showAlert('error', 'Failed to toggle featured state: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleStatusChange = async (item: ClassifiedListing, nextStatus: ClassifiedStatus) => {
    try {
      await classifiedsService.updateListingStatus(item.id, nextStatus);
      showAlert(
        'success',
        `Updated status of "${item.title}" to ${nextStatus.toUpperCase()}.`
      );
    } catch (err: any) {
      showAlert('error', 'Failed to update status: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    try {
      await classifiedsService.deleteListing(deleteConfirmTarget.id);
      showAlert(
        'success',
        `Permanently deleted classified listing "${deleteConfirmTarget.title}".`
      );
      setDeleteConfirmTarget(null);
    } catch (err: any) {
      showAlert('error', 'Deletion failed: ' + (err?.message || 'Permission denied'));
    }
  };

  const totalActive = listings.filter((l) => l.status === 'active').length;
  const totalFeatured = listings.filter((l) => l.isFeatured).length;
  const totalSold = listings.filter((l) => l.status === 'sold').length;
  const totalFlagged = listings.filter((l) => l.status === 'flagged').length;

  return (
    <div className="space-y-6">
      {/* Top Admin Module Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Classifieds Marketplace Moderation & Curation Console
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit community food truck and equipment classifieds, spotlight featured ads, moderate flagged posts, and monitor buyer inquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/classifieds"
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>View Public Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingListing(null);
              setShowComposerModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Post Admin Classified Ad</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Total Listings</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">
            {listings.length}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Active Live Ads</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1 block">
            {totalActive}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Featured Spotlight</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1 block">
            {totalFeatured}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Sold Items</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-indigo-600 mt-1 block">
            {totalSold}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Buyer Inquiries</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1 block">
            {inquiries.length}
          </span>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Sub-Tab Switcher & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setActiveSubTab('listings')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'listings'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Classified Listings ({listings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('inquiries')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeSubTab === 'inquiries'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Buyer Inquiries Audit ({inquiries.length})
            </button>
          </div>

          {activeSubTab === 'listings' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, seller email, city..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 w-56"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              >
                <option value="all">All Categories</option>
                {CLASSIFIED_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active ({totalActive})</option>
                <option value="sold">Sold ({totalSold})</option>
                <option value="flagged">Flagged / Hidden ({totalFlagged})</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}
        </div>

        {/* High-Density Admin Listings Data Table */}
        {activeSubTab === 'listings' ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Listing & Category</th>
                  <th className="px-4 py-3">Seller Account</th>
                  <th className="px-4 py-3 text-right">Asking Price</th>
                  <th className="px-4 py-3 text-right">Engagement</th>
                  <th className="px-4 py-3">Moderation Status</th>
                  <th className="px-4 py-3 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Loading classifieds directory...
                    </td>
                  </tr>
                ) : filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No classified listings match your current filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((item) => {
                    const catInfo = CLASSIFIED_CATEGORIES.find((c) => c.id === item.category);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/90 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3 max-w-md">
                            <img
                              src={item.primaryImage}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-14 aspect-4/3 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setPreviewListing(item)}
                                className="font-bold text-slate-900 hover:text-indigo-600 text-left line-clamp-1 cursor-pointer"
                              >
                                {item.title}
                              </button>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                <span>{catInfo?.shortLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {item.city}, {item.state}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.sellerName}</div>
                          <div className="text-[11px] text-slate-500">{item.sellerEmail}</div>
                        </td>

                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {item.priceType === 'contact'
                            ? 'Contact'
                            : `$${Number(item.price || 0).toLocaleString()}`}
                        </td>

                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                          {item.viewsCount || 1} views · {item.inquiriesCount || 0} msg
                        </td>

                        <td className="px-4 py-3">
                          <select
                            value={item.status}
                            onChange={(e) =>
                              handleStatusChange(item, e.target.value as ClassifiedStatus)
                            }
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                              item.status === 'active'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : item.status === 'sold'
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                  : item.status === 'flagged'
                                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                                    : 'bg-slate-100 border-slate-300 text-slate-700'
                            }`}
                          >
                            <option value="active">Active (Live)</option>
                            <option value="sold">Sold</option>
                            <option value="flagged">Flagged (Hidden)</option>
                            <option value="archived">Archived</option>
                          </select>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleFeatured(item)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                item.isFeatured
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                              title="Toggle Featured Spotlight"
                            >
                              <Star className="w-3.5 h-3.5" />
                              <span>{item.isFeatured ? 'Featured' : 'Feature'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPreviewListing(item)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                              title="Inspect Listing"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingListing(item);
                                setShowComposerModal(true);
                              }}
                              className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                              title="Edit Listing"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteConfirmTarget(item)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                              title="Delete Listing"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Listing</th>
                  <th className="px-4 py-3">Buyer Contact</th>
                  <th className="px-4 py-3 text-right">Offer Amount</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No buyer inquiries recorded yet.
                    </td>
                  </tr>
                ) : (
                  inquiries.map((inq) => (
                    <tr key={inq.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {inq.listingTitle}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{inq.buyerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {inq.buyerEmail} {inq.buyerPhone ? `· ${inq.buyerPhone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {inq.offerAmount ? `$${inq.offerAmount.toLocaleString()}` : '—'}
                      </td>
                      <td className="px-4 py-3 max-w-md truncate">{inq.message}</td>
                      <td className="px-4 py-3 uppercase font-semibold text-[11px]">
                        {inq.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                Delete Classified Listing Permanently?
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently remove{' '}
              <strong className="text-slate-900">"{deleteConfirmTarget.title}"</strong> from the marketplace? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete Listing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Composer & Detail Modals */}
      <ClassifiedAdComposerModal
        isOpen={showComposerModal}
        onClose={() => {
          setShowComposerModal(false);
          setEditingListing(null);
        }}
        editingListing={editingListing}
        currentUserUid={currentAdminUid}
        currentUserName="Community Food Trucks Admin"
        currentUserEmail={currentAdminEmail}
        currentUserRole="super_admin"
        isSuperAdmin={true}
        onSuccess={(saved, isEdit) => {
          showAlert(
            'success',
            isEdit
              ? `Updated classified listing "${saved.title}".`
              : `Published classified listing "${saved.title}".`
          );
        }}
      />

      <ClassifiedDetailModal
        listing={previewListing}
        onClose={() => setPreviewListing(null)}
        currentUserUid={currentAdminUid}
        currentUserName="Platform Admin"
        currentUserEmail={currentAdminEmail}
        isSuperAdmin={true}
        onEditListing={(item) => {
          setPreviewListing(null);
          setEditingListing(item);
          setShowComposerModal(true);
        }}
        onDeleteListing={(item) => {
          setPreviewListing(null);
          setDeleteConfirmTarget(item);
        }}
        onToggleStatus={handleStatusChange}
        onToggleFeatured={handleToggleFeatured}
      />
    </div>
  );
};
