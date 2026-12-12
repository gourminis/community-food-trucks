import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Truck,
  Edit3,
  Trash2,
  MessageSquare,
  Mail,
  Phone,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { ClassifiedListing, ClassifiedInquiry } from '../../types';
import {
  CLASSIFIED_CATEGORIES,
  classifiedsService,
} from '../../services/classifiedsService';
import { ClassifiedAdComposerModal } from '../classifieds/ClassifiedAdComposerModal';
import { ClassifiedDetailModal } from '../classifieds/ClassifiedDetailModal';

export const FoodieClassifiedsManager: React.FC = () => {
  const { currentUser, userProfile, role, isSuperAdmin } = useAuth();
  const [listings, setListings] = useState<ClassifiedListing[]>([]);
  const [inquiries, setInquiries] = useState<ClassifiedInquiry[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [editingListing, setEditingListing] = useState<ClassifiedListing | null>(null);
  const [selectedListing, setSelectedListing] = useState<ClassifiedListing | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const showAlert = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  useEffect(() => {
    const unsub = classifiedsService.subscribeToListings((all) => {
      if (currentUser?.uid) {
        setListings(all.filter((l) => l.sellerId === currentUser.uid));
      } else {
        setListings([]);
      }
    });
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsub = classifiedsService.subscribeToSellerInquiries(currentUser.uid, (list) => {
      setInquiries(list);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  const handleToggleStatus = async (
    item: ClassifiedListing,
    nextStatus: ClassifiedListing['status']
  ) => {
    try {
      await classifiedsService.updateListingStatus(item.id, nextStatus);
      showAlert('success', `Listing "${item.title}" marked as ${nextStatus.toUpperCase()}.`);
    } catch (err: any) {
      showAlert('error', 'Failed to update status: ' + (err?.message || 'Permission denied'));
    }
  };

  const handleDelete = async (item: ClassifiedListing) => {
    try {
      await classifiedsService.deleteListing(item.id);
      showAlert('success', `Deleted listing "${item.title}".`);
      if (selectedListing?.id === item.id) setSelectedListing(null);
    } catch (err: any) {
      showAlert('error', 'Failed to delete listing: ' + (err?.message || 'Permission denied'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            My Classified Ads & Equipment Listings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Post food trucks, trailers, kitchen equipment, or commissary space to the public marketplace and manage buyer inquiries.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/classifieds"
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Browse Public Classifieds</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingListing(null);
              setShowComposer(true);
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Post Classified Ad</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 text-rose-800 dark:text-rose-200'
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Seller Listings Column */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Your Active & Past Listings ({listings.length})
          </h3>

          {listings.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <Truck className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                No Classified Ads Posted Yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Click "Post Classified Ad" to list a food truck, trailer, commercial griddle, generator, or commissary spot for sale.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingListing(null);
                  setShowComposer(true);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Post Your First Classified Ad
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {listings.map((item) => {
                const catInfo = CLASSIFIED_CATEGORIES.find((c) => c.id === item.category);
                return (
                  <div
                    key={item.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={item.primaryImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-20 aspect-4/3 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{catInfo?.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            ${Number(item.price || 0).toLocaleString()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase font-semibold">{item.status}</span>
                        </div>
                        <h4
                          onClick={() => setSelectedListing(item)}
                          className="text-sm font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer truncate"
                        >
                          {item.title}
                        </h4>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {item.viewsCount || 1} views · {item.inquiriesCount || 0} inquiries
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleStatus(item, item.status === 'sold' ? 'active' : 'sold')
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {item.status === 'sold' ? 'Reactivate' : 'Mark Sold'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingListing(item);
                          setShowComposer(true);
                        }}
                        className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                        title="Edit Listing"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                        title="Delete Listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Buyer Inquiries Column */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Buyer Inquiries & Offers ({inquiries.length})
          </h3>

          {inquiries.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                No Buyer Messages Yet
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Inquiries and offers from prospective buyers will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {inquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        {inq.buyerName}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        {inq.listingTitle}
                      </span>
                    </div>
                    {inq.offerAmount && (
                      <span className="text-xs font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        Offer: ${inq.offerAmount.toLocaleString()}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    {inq.message}
                  </p>

                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={`mailto:${inq.buyerEmail}?subject=${encodeURIComponent(
                        `Re: ${inq.listingTitle}`
                      )}`}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Mail className="w-3 h-3" />
                      <span>Email Buyer</span>
                    </a>
                    {inq.buyerPhone && (
                      <a
                        href={`tel:${inq.buyerPhone}`}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 font-mono tabular-nums"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{inq.buyerPhone}</span>
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {currentUser && (
        <ClassifiedAdComposerModal
          isOpen={showComposer}
          onClose={() => {
            setShowComposer(false);
            setEditingListing(null);
          }}
          editingListing={editingListing}
          currentUserUid={currentUser.uid}
          currentUserName={
            currentUser.displayName || userProfile?.name || currentUser.email?.split('@')[0] || 'Bellevue Foodie'
          }
          currentUserEmail={currentUser.email || userProfile?.email || ''}
          currentUserPhone={userProfile?.phone || ''}
          currentUserRole={role || 'foodie'}
          isSuperAdmin={isSuperAdmin}
          onSuccess={(saved, isEdit) => {
            showAlert(
              'success',
              isEdit
                ? `Updated classified listing "${saved.title}".`
                : `Published classified listing "${saved.title}".`
            );
          }}
        />
      )}

      <ClassifiedDetailModal
        listing={selectedListing}
        onClose={() => setSelectedListing(null)}
        currentUserUid={currentUser?.uid}
        currentUserName={currentUser?.displayName || userProfile?.name || ''}
        currentUserEmail={currentUser?.email || userProfile?.email || ''}
        isSuperAdmin={isSuperAdmin}
        onEditListing={(item) => {
          setSelectedListing(null);
          setEditingListing(item);
          setShowComposer(true);
        }}
        onDeleteListing={handleDelete}
        onToggleStatus={handleToggleStatus}
      />
    </div>
  );
};
