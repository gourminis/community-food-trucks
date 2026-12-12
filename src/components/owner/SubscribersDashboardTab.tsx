import { useState, useEffect } from 'react';
import { Truck, Location, TruckSubscription, EmailNotification } from '../../types';
import { subscriptionService } from '../../services/subscriptionService';
import { emailNotificationService } from '../../services/emailNotificationService';
import { reminderSchedulerService } from '../../services/reminderSchedulerService';
import { 
  Bell, 
  Mail, 
  Send, 
  Users, 
  Eye, 
  CheckCircle, 
  Trash2, 
  Clock, 
  MapPin, 
  AlertCircle, 
  Loader2, 
  X,
  Sparkles,
  RefreshCw,
  Search
} from 'lucide-react';

interface SubscribersDashboardTabProps {
  truck: Truck;
  locations: Location[];
  ownerEmail?: string | null;
}

export function SubscribersDashboardTab({ truck, locations, ownerEmail }: SubscribersDashboardTabProps) {
  const [subscribers, setSubscribers] = useState<TruckSubscription[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');

  // Quick broadcast state
  const [selectedLocId, setSelectedLocId] = useState<string>(locations[0]?.id || '');
  const [broadcastDate, setBroadcastDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [broadcastStartTime, setBroadcastStartTime] = useState<string>('11:30');
  const [broadcastEndTime, setBroadcastEndTime] = useState<string>('14:30');
  const [broadcastNote, setBroadcastNote] = useState<string>('');
  const [broadcasting, setBroadcasting] = useState(false);

  // Email preview modal state
  const [previewNotification, setPreviewNotification] = useState<EmailNotification | null>(null);

  // Feedback notifications
  const [alertSuccess, setAlertSuccess] = useState('');
  const [alertError, setAlertError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setAlertError('');
    try {
      const [subs, logs] = await Promise.all([
        subscriptionService.getSubscriptionsByTruck(truck.id),
        emailNotificationService.getEmailNotificationsByTruck(truck.id)
      ]);
      setSubscribers(subs);
      setEmailLogs(logs);
    } catch (err: any) {
      console.error(err);
      setAlertError('Failed to load subscriber list or notification history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [truck.id]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subscribers.length === 0) {
      setAlertError('You have no active subscribers yet. Diners can subscribe on your public truck profile!');
      return;
    }

    const loc = locations.find(l => l.id === selectedLocId) || locations[0];
    if (!loc) {
      setAlertError('Please select a valid Bellevue parking location.');
      return;
    }

    setBroadcasting(true);
    setAlertError('');
    setAlertSuccess('');

    try {
      const result = await emailNotificationService.sendLocationUpdateNotification({
        truck,
        location: loc,
        date: broadcastDate,
        startTime: broadcastStartTime,
        endTime: broadcastEndTime,
        triggerType: 'location_update',
        customNote: broadcastNote.trim() || undefined
      });

      setAlertSuccess(`Broadcast sent! Automated location alert dispatched to ${result.sentCount} subscriber${result.sentCount === 1 ? '' : 's'}.`);
      setBroadcastNote('');
      // Reload logs
      const updatedLogs = await emailNotificationService.getEmailNotificationsByTruck(truck.id);
      setEmailLogs(updatedLogs);
    } catch (err: any) {
      console.error(err);
      setAlertError(err.message || 'Failed to dispatch email notifications.');
    } finally {
      setBroadcasting(false);
    }
  };

  const handleSendOwnerTest = async () => {
    const testRecipient = ownerEmail || prompt('Enter email address to send a test notification alert:');
    if (!testRecipient || !testRecipient.includes('@')) return;

    setBroadcasting(true);
    setAlertError('');
    setAlertSuccess('');

    try {
      const loc = locations.find(l => l.id === selectedLocId) || locations[0] || {
        id: 'loc_test',
        name: 'Bellevue Downtown Park',
        address: '100 102nd Ave NE',
        createdAt: null as any,
        updatedAt: null as any
      };

      const result = await emailNotificationService.sendWelcomeNotification(
        truck.id,
        truck.name,
        testRecipient.trim().toLowerCase()
      );

      setAlertSuccess(`Test email successfully sent to ${testRecipient}! Check your inbox or preview below.`);
      const updatedLogs = await emailNotificationService.getEmailNotificationsByTruck(truck.id);
      setEmailLogs(updatedLogs);
    } catch (err: any) {
      console.error(err);
      setAlertError('Failed to send test email.');
    } finally {
      setBroadcasting(false);
    }
  };

  const handleRun24hReminderCheck = async () => {
    setBroadcasting(true);
    setAlertError('');
    setAlertSuccess('');
    try {
      const res = await reminderSchedulerService.checkAndDispatch24hReminders();
      if (res.sentCount > 0) {
        setAlertSuccess(`⏰ Automated 24h Scheduler processed ${res.checkedCount} bookings and dispatched ${res.sentCount} reminder email(s)!`);
      } else {
        setAlertSuccess(`⏰ Automated 24h Scheduler executed cleanly: ${res.checkedCount} upcoming bookings checked. No pending 24h reminders required at this time.`);
      }
      const updatedLogs = await emailNotificationService.getEmailNotificationsByTruck(truck.id);
      setEmailLogs(updatedLogs);
    } catch (err: any) {
      console.error(err);
      setAlertError('Error running automated 24h reminder check: ' + (err.message || 'Unknown error'));
    } finally {
      setBroadcasting(false);
    }
  };

  const handleRemoveSubscriber = async (sub: TruckSubscription) => {
    if (!window.confirm(`Remove subscriber ${sub.email}?`)) return;
    try {
      await subscriptionService.unsubscribe(sub.truckId, sub.email);
      setSubscribers(prev => prev.filter(s => s.id !== sub.id));
      setAlertSuccess(`Subscriber ${sub.email} removed.`);
    } catch (err: any) {
      console.error(err);
      setAlertError('Failed to remove subscriber.');
    }
  };

  const handleDeleteLog = async (logId: string) => {
    try {
      await emailNotificationService.deleteEmailNotification(logId);
      setEmailLogs(prev => prev.filter(l => l.id !== logId));
    } catch (err: any) {
      console.error(err);
    }
  };

  const filteredSubscribers = subscribers.filter(s => 
    s.email.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="space-y-8">
      
      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Subscribed Diners</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{subscribers.length}</p>
          <p className="text-xs text-slate-500 mt-1">Diners receiving automated location updates</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Total Alerts Sent</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Send className="h-5 w-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{emailLogs.length}</p>
          <p className="text-xs text-slate-500 mt-1">Dispatched location & reminder emails</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">24h Shift Scheduler</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <button
            type="button"
            onClick={handleRun24hReminderCheck}
            disabled={broadcasting}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-black transition-colors disabled:opacity-60 shadow-xs"
            title="Scan upcoming confirmed bookings and dispatch 24h reminder emails"
          >
            {broadcasting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>Run 24h Scheduler</span>
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Test Notification</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>
          <button
            type="button"
            onClick={handleSendOwnerTest}
            disabled={broadcasting}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
          >
            {broadcasting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
            <span>Send Test Alert</span>
          </button>
        </div>
      </div>

      {/* Status Banners */}
      {alertSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{alertSuccess}</span>
          </div>
          <button onClick={() => setAlertSuccess('')} className="text-emerald-600 hover:text-emerald-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {alertError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
            <span>{alertError}</span>
          </div>
          <button onClick={() => setAlertError('')} className="text-red-600 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Broadcast Live Location Section */}
      <div className="bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 border border-indigo-100 rounded-2xl p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-indigo-600 text-white rounded-lg">
                <Bell className="h-4 w-4" />
              </span>
              <h3 className="text-base font-bold text-slate-900">
                Instant Location Update Broadcast
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Announce a live parking location or impromptu shift directly to all {subscribers.length} subscribed diners via email.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-600 hover:bg-slate-50 font-medium"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleBroadcast} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Parking Location in Bellevue
              </label>
              <select
                value={selectedLocId}
                onChange={(e) => setSelectedLocId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} — {loc.address}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={broadcastDate}
                onChange={(e) => setBroadcastDate(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Operating Hours (Start – End)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  required
                  value={broadcastStartTime}
                  onChange={(e) => setBroadcastStartTime(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <input
                  type="time"
                  required
                  value={broadcastEndTime}
                  onChange={(e) => setBroadcastEndTime(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Custom Announcement Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Parked by the fountains! Lunch rush combo available until 2 PM."
                value={broadcastNote}
                onChange={(e) => setBroadcastNote(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={broadcasting || subscribers.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm shadow-indigo-600/20 disabled:opacity-50"
            >
              {broadcasting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Broadcasting Email Alert...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send Location Alert to {subscribers.length} Subscribers</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 2-Column Grid: Subscriber Directory + Sent Email Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Subscriber Directory */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-600" />
                <span>Active Subscribers</span>
              </h3>
              <p className="text-xs text-slate-500">
                Diners who subscribed to {truck.name}
              </p>
            </div>
            <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
              {subscribers.length} Total
            </span>
          </div>

          {/* Search Filter */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="h-3.5 w-3.5" />
            </div>
            <input
              type="text"
              placeholder="Search subscribers by email..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="h-6 w-6 text-indigo-600 animate-spin mx-auto" />
            </div>
          ) : filteredSubscribers.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl">
              <Users className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">No subscribers match your search</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Diners can subscribe on your public food truck profile at /trucks/{truck.id}
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 max-h-96 overflow-y-auto bg-white shadow-2xs">
              {filteredSubscribers.map(sub => (
                <div key={sub.id} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {sub.email}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Subscribed: {sub.createdAt?.toDate ? sub.createdAt.toDate().toLocaleDateString() : 'Active'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSubscriber(sub)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Remove Subscriber"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sent Email Notifications History */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-600" />
                <span>Sent Alerts History</span>
              </h3>
              <p className="text-xs text-slate-500">
                Audit log of dispatched automated notifications
              </p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              {emailLogs.length} Dispatched
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="h-6 w-6 text-emerald-600 animate-spin mx-auto" />
            </div>
          ) : emailLogs.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl">
              <Mail className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">No email alerts sent yet</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Updating your schedule or clicking "Broadcast" will automatically dispatch location alerts to your subscribers.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 max-h-96 overflow-y-auto bg-white shadow-2xs">
              {emailLogs.map(log => (
                <div key={log.id} className="p-3.5 space-y-2 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {log.subject}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        To: {log.recipientEmail} · {log.locationName}
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {log.triggerType === '24h_location_reminder' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          <Clock className="h-2.5 w-2.5 text-amber-700" />
                          <span>⏰ 24h Reminder</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          <CheckCircle className="h-2.5 w-2.5" />
                          <span>Delivered</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span>
                      {log.sentAt?.toDate ? log.sentAt.toDate().toLocaleString() : log.date}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewNotification(log)}
                        className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Preview Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(log.id)}
                        className="text-slate-400 hover:text-red-500"
                        title="Delete record"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Lightbox Modal: Preview Rendered Email */}
      {previewNotification && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="h-5 w-5 text-indigo-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900 truncate max-w-md">
                    {previewNotification.subject}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Delivered to {previewNotification.recipientEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewNotification(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-hidden bg-slate-100 p-2 rounded-xl">
              <iframe
                title="Email Message Preview"
                sandbox=""
                srcDoc={previewNotification.htmlBody}
                className="w-full h-96 rounded-lg border border-slate-200 bg-white"
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewNotification(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
