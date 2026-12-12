import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  UserPlus,
  LogIn,
  ShieldCheck,
  Truck,
  Wrench,
  MessageSquare,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

interface FoodieAuthPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  returnPath?: string;
}

export const FoodieAuthPromptModal: React.FC<FoodieAuthPromptModalProps> = ({
  isOpen,
  onClose,
  returnPath = '/classifieds?post=true',
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const encodedNext = encodeURIComponent(returnPath);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="foodie-auth-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="p-6 bg-slate-900 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400 mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Verified Community Marketplace</span>
          </div>

          <h2 id="foodie-auth-modal-title" className="text-xl font-bold tracking-tight text-white">
            Sign Up with a Foodie Account to Post Classified Ads
          </h2>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            Posting food trucks, trailers, and commercial kitchen equipment is 100% free with a registered Foodie account.
          </p>
        </div>

        {/* Benefits List */}
        <div className="p-6 space-y-5">
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Instant Public Marketplace Publishing
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  List turn-key food trucks, step-vans, griddles, generators, or commissary bays with technical specs and photo galleries.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Direct Buyer Inquiries & Offer Management
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Receive real-time platform messages, purchase offers, or direct phone/email inquiries right in your Foodie Dashboard.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                <Wrench className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Full Seller Controls & Sold Status Tracking
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Edit pricing, update equipment photos, or mark items as Sold anytime from your account.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/auth?mode=signup&next=${encodedNext}`);
              }}
              className="flex-1 py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Free Foodie Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/auth?mode=login&next=${encodedNext}`);
              }}
              className="py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Takes 30 seconds · Returns you directly to the ad composer</span>
          </div>
        </div>
      </div>
    </div>
  );
};
