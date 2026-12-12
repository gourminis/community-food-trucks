import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { subscriptionService } from '../../services/subscriptionService';
import { useAuth } from '../../firebase';
import { TruckSubscription } from '../../types';
import { 
  Bell, 
  Mail, 
  X, 
  Loader2, 
  Trash2, 
  ExternalLink, 
  CheckCircle,
  Truck,
  AlertCircle
} from 'lucide-react';

interface MySubscriptionsModalProps {
  isOpen?: boolean;
  onClose: () => void;
  initialEmail?: string;
}

export function MySubscriptionsModal({ isOpen = true, onClose, initialEmail }: MySubscriptionsModalProps) {
  const { currentUser } = useAuth();
  const savedEmail = initialEmail || currentUser?.email || localStorage.getItem('bellevue_trucks_subscriber_email') || '';
  
  const [emailInput, setEmailInput] = useState(savedEmail);
  const [subscriptions, setSubscriptions] = useState<TruckSubscription[]>([]);
  const [loading, setLoading] = useState(false);
  const [unsubscribingId, setUnsubscribingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadSubscriptions = async (emailToQuery: string) => {
    if (!emailToQuery.trim()) return;
    setLoading(true);
    setMessage('');
    try {
      const list = await subscriptionService.getSubscriptionsByEmail(emailToQuery.trim());
      setSubscriptions(list);
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && savedEmail) {
      setEmailInput(savedEmail);
      loadSubscriptions(savedEmail);
    }
  }, [isOpen, savedEmail]);

  if (!isOpen) return null;

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) {
      localStorage.setItem('bellevue_trucks_subscriber_email', emailInput.trim().toLowerCase());
      loadSubscriptions(emailInput.trim());
    }
  };

  const handleUnsubscribe = async (sub: TruckSubscription) => {
    setUnsubscribingId(sub.id);
    try {
      await subscriptionService.unsubscribe(sub.truckId, sub.email);
      setSubscriptions(prev => prev.filter(s => s.id !== sub.id));
      setMessage(`Unsubscribed from ${sub.truckName} updates.`);
    } catch (err: any) {
      console.error(err);
    } finally {
      setUnsubscribingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                My Truck Subscriptions
              </h3>
              <p className="text-xs text-slate-500">
                Manage your automated food truck location email alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">

          {/* Email input form */}
          <form onSubmit={handleLookup} className="flex gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="h-4 w-4" />
              </div>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Enter your email address"
                className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Find My Alerts'}
            </button>
          </form>

          {message && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {/* Subscriptions List */}
          {loading ? (
            <div className="py-8 text-center space-y-2">
              <Loader2 className="h-6 w-6 text-indigo-600 animate-spin mx-auto" />
              <p className="text-xs text-slate-500">Loading your subscribed food trucks...</p>
            </div>
          ) : subscriptions.length === 0 ? (
            <div className="py-8 text-center border-2 border-dashed border-slate-200 rounded-2xl p-6">
              <Truck className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No Active Subscriptions Found</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                {emailInput 
                  ? `No active truck alerts found for ${emailInput}. Browse trucks and tap "Subscribe" on your favorites!`
                  : 'Enter your email above to find your subscriptions.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 px-1">
                <span>Subscribed Trucks ({subscriptions.length})</span>
                <span>Active Alerts</span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                {subscriptions.map(sub => (
                  <div key={sub.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 truncate">
                        {sub.truckName}
                      </h4>
                      <p className="text-[11px] text-slate-500 truncate">
                        Receiving alerts at {sub.email}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <Link
                        to={`/trucks/${sub.truckId}`}
                        onClick={onClose}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="View Truck Profile"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleUnsubscribe(sub)}
                        disabled={unsubscribingId === sub.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-red-200 shadow-2xs"
                        title="Unsubscribe"
                      >
                        {unsubscribingId === sub.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        <span>Unsubscribe</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
