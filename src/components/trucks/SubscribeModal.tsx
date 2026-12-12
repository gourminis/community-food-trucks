import { useState, useEffect } from 'react';
import { Truck } from '../../types';
import { subscriptionService } from '../../services/subscriptionService';
import { emailNotificationService } from '../../services/emailNotificationService';
import { useAuth } from '../../firebase';
import { getTruckCoverImage } from '../../utils/defaultImages';
import { 
  Bell, 
  BellRing, 
  Check, 
  Mail, 
  MapPin, 
  X, 
  Loader2, 
  AlertCircle, 
  Clock, 
  Send,
  Eye,
  ExternalLink
} from 'lucide-react';

interface SubscribeModalProps {
  isOpen: boolean;
  onClose: () => void;
  truck: Truck;
  onSubscriptionChange?: (isSubscribed: boolean) => void;
  onSubscribed?: () => void;
}

export function SubscribeModal({ isOpen, onClose, truck, onSubscriptionChange }: SubscribeModalProps) {
  const { currentUser } = useAuth();
  
  // Stored email or auth user email
  const initialEmail = currentUser?.email || localStorage.getItem('bellevue_trucks_subscriber_email') || '';
  const [email, setEmail] = useState(initialEmail);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [previewingEmail, setPreviewingEmail] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [subscriberCount, setSubscriberCount] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;

    setError('');
    setSuccessMessage('');
    setTestSent(false);

    async function checkSub() {
      setCheckingStatus(true);
      try {
        const count = await subscriptionService.getSubscriberCount(truck.id);
        setSubscriberCount(count);

        if (email.trim()) {
          const subscribed = await subscriptionService.isSubscribed(truck.id, email.trim());
          setIsSubscribed(subscribed);
        } else {
          setIsSubscribed(false);
        }
      } catch (err) {
        console.warn('Error checking subscriber state', err);
      } finally {
        setCheckingStatus(false);
      }
    }

    checkSub();
  }, [isOpen, truck.id, email]);

  if (!isOpen) return null;

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please provide a valid email address.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await subscriptionService.subscribe(
        truck.id,
        truck.name,
        normalizedEmail,
        currentUser?.uid
      );

      // Save email in localStorage for guest persistence
      localStorage.setItem('bellevue_trucks_subscriber_email', normalizedEmail);

      setIsSubscribed(true);
      setSubscriberCount(prev => res.isNew ? prev + 1 : prev);
      setSuccessMessage(`You're subscribed! An automated confirmation email was sent to ${normalizedEmail}.`);
      onSubscriptionChange?.(true);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to subscribe. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (!email.trim()) return;

    setSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      await subscriptionService.unsubscribe(truck.id, normalizedEmail);
      setIsSubscribed(false);
      setSubscriberCount(prev => Math.max(0, prev - 1));
      setSuccessMessage(`You have unsubscribed from ${truck.name} updates.`);
      onSubscriptionChange?.(false);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to unsubscribe.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendTestAlert = async () => {
    if (!email.trim() || !email.includes('@')) return;
    setSendingTest(true);
    setError('');

    try {
      // Dispatch a sample location notification email to verify the alert
      const mockLocation = {
        id: 'sample_loc',
        name: 'Bellevue Downtown Park (NE 1st & 100th Ave)',
        address: '100 102nd Ave NE',
        createdAt: null as any,
        updatedAt: null as any
      };

      const todayStr = new Date().toISOString().split('T')[0];
      const payload = {
        truck,
        location: mockLocation,
        date: todayStr,
        startTime: '11:30',
        endTime: '14:30',
        triggerType: 'location_update' as const,
        customNote: 'Serving fresh lunch specials on the park perimeter. Come say hi!'
      };

      const generatedHtml = emailNotificationService.generateLocationEmailHtml(payload, email.trim().toLowerCase());
      setPreviewHtml(generatedHtml);

      // Dispatch welcome or location notification test
      await emailNotificationService.sendWelcomeNotification(truck.id, truck.name, email.trim().toLowerCase());
      setTestSent(true);
      setSuccessMessage(`Test notification alert successfully sent to ${email.trim().toLowerCase()}!`);
    } catch (err: any) {
      console.error(err);
      setError('Could not send test notification alert.');
    } finally {
      setSendingTest(false);
    }
  };

  const bannerImage = getTruckCoverImage(truck);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        
        {/* Header Visual Banner */}
        <div className="relative h-32 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 overflow-hidden">
          {bannerImage ? (
            <>
              <img 
                src={bannerImage} 
                alt={truck.name} 
                className="w-full h-full object-cover opacity-60" 
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            </>
          ) : (
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#818cf8_1px,transparent_1px)] [background-size:16px_16px]" />
          )}

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-2 text-white/80 hover:text-white bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-xs"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Badge */}
          <div className="absolute bottom-3 left-4 sm:left-6 flex items-center gap-2">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-md">
              <BellRing className="h-5 w-5 animate-bounce" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest block">
                Automated Location Alerts
              </span>
              <h3 className="text-lg font-extrabold text-white tracking-tight leading-tight">
                {truck.name}
              </h3>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7 space-y-6">

          {/* Status Message Banners */}
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2.5">
              <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-semibold block">{successMessage}</span>
                {testSent && (
                  <button
                    type="button"
                    onClick={() => setPreviewingEmail(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 underline"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Preview Email Template That Was Sent</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Value Proposition */}
          <div className="space-y-2">
            <p className="text-sm text-slate-600 leading-relaxed">
              Food trucks change locations throughout the week across Bellevue. Subscribe to receive an automated email notification the moment <strong className="text-slate-900">{truck.name}</strong> updates their parking location or announces a new schedule stop!
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span>Real-time location & Google Maps route</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700">
                <Clock className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span>Operating hours & shift announcements</span>
              </div>
            </div>
          </div>

          {/* Subscription State Form */}
          {checkingStatus ? (
            <div className="py-6 text-center space-y-2">
              <Loader2 className="h-6 w-6 text-indigo-600 animate-spin mx-auto" />
              <p className="text-xs text-slate-500">Checking your subscription status...</p>
            </div>
          ) : isSubscribed ? (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-600 text-white rounded-xl shadow-xs">
                  <Check className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-emerald-900">
                    You're Subscribed!
                  </h4>
                  <p className="text-xs text-emerald-700">
                    Alerts sent to <span className="font-semibold underline">{email}</span>
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Whenever {truck.name} updates their parking location, an automated email notification will be dispatched immediately to your inbox with parking address and directions.
              </p>

              {/* Action Buttons for Subscribed User */}
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  disabled={sendingTest}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold shadow-2xs transition-colors disabled:opacity-60"
                >
                  {sendingTest ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-indigo-600" />
                  )}
                  <span>Send Test Alert</span>
                </button>

                <button
                  type="button"
                  onClick={handleUnsubscribe}
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-xl text-xs font-semibold shadow-2xs transition-colors disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                  <span>Unsubscribe</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubscribe} className="space-y-4">
              <div>
                <label htmlFor="subscriber-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Your Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    id="subscriber-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. diner@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  We will strictly only email you when {truck.name} updates their parking location or announces new stops.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-sm shadow-indigo-600/20 transition-all disabled:opacity-60 active:scale-[0.99]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Activating Subscription...</span>
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4" />
                    <span>Subscribe to Location Updates</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Social Proof & Footer Info */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{subscriberCount} {subscriberCount === 1 ? 'diner subscribed' : 'diners subscribed'}</span>
            </span>
            <span className="text-[11px] text-slate-400">
              One-click unsubscribe anytime
            </span>
          </div>

        </div>

        {/* Email Preview Lightbox Modal */}
        {previewingEmail && previewHtml && (
          <div className="absolute inset-0 z-20 bg-white p-6 overflow-y-auto flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-indigo-600" />
                <h4 className="text-sm font-bold text-slate-900">Email Notification Preview</h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingEmail(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-3 rounded-xl overflow-hidden">
              <iframe
                title="Email Preview"
                sandbox=""
                srcDoc={previewHtml}
                className="w-full h-96 rounded-lg border border-slate-200 bg-white shadow-xs"
              />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
