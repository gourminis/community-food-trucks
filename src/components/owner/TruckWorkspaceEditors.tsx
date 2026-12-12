import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Edit2,
  CheckCircle,
  XCircle,
  Calendar,
  Clock,
  MapPin,
  Crop,
  Share2,
  Bell,
  ShieldCheck,
  RefreshCw,
  Filter,
  RotateCcw,
  Activity,
  AlertCircle,
  AlertTriangle,
  LayoutList,
  Info,
  Navigation,
  Sparkles,
  Image as ImageIcon,
  Store,
  Check
} from 'lucide-react';
import { Truck, MenuItem, Schedule, Location } from '../../types';
import { truckService } from '../../services/truckService';
import { menuItemService } from '../../services/menuItemService';
import { scheduleService } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { bookableSpotService } from '../../services/bookableSpotService';
import { cateringService } from '../../services/cateringService';
import { subscriptionService } from '../../services/subscriptionService';
import { emailNotificationService } from '../../services/emailNotificationService';
import { useAuth } from '../../firebase';
import { useTruckBookings, reconcile } from '../../hooks/useFirestore';
import { useDebouncedCallback } from '../../hooks/useDebounce';
import { detectScheduleConflicts, checkCandidateConflict, ScheduleConflict } from '../../utils/scheduleConflictChecker';
import { ImageUpload } from '../ImageUpload';
import { BookingDetailsModal } from './BookingDetailsModal';
import { TruckScheduleCalendarView } from './TruckScheduleCalendarView';
import { ScheduleConflictAlert } from './ScheduleConflictAlert';
import { SleekDatePicker, SleekTimePicker } from '../common/SleekDatePicker';
import { SpecialOffersStudio } from './SpecialOffersStudio';

export type TruckEditorTab = 'profile' | 'menu' | 'special-offers' | 'media' | 'schedule';

export interface TruckWorkspaceEditorsProps {
  truck: Truck;
  activeTab: TruckEditorTab;
  onTruckUpdated: (updatedTruck: Truck) => void;
  onNavigateTab?: (tab: string) => void;
}

type BookingDateScope = 'recent_30' | 'today' | 'next_7' | 'next_30' | 'next_90' | 'this_month' | 'past_30' | 'custom' | 'all';
type BookingStatusFilter = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled';

export const TruckWorkspaceEditors: React.FC<TruckWorkspaceEditorsProps> = ({
  truck,
  activeTab,
  onTruckUpdated,
  onNavigateTab
}) => {
  const { currentUser, isSuperAdmin } = useAuth();
  const truckId = truck.id;

  const [formData, setFormData] = useState<Partial<Truck>>({
    ...truck,
    specialOffersEnabled: truck.specialOffersEnabled ?? true,
    homeBaseAddress: truck.homeBaseAddress || truck.homeBaseConfig?.address || '',
    homeBaseCity: truck.homeBaseCity || truck.homeBaseConfig?.city || 'Seattle',
    homeBaseState: truck.homeBaseState || truck.homeBaseConfig?.state || 'WA',
    homeBaseZip: truck.homeBaseZip || truck.homeBaseConfig?.zip || '98107',
    homeBaseConfig: truck.homeBaseConfig
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Menu Item states
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [showMenuItemForm, setShowMenuItemForm] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [pendingDeleteMenuId, setPendingDeleteMenuId] = useState<string | null>(null);
  const [menuFormData, setMenuFormData] = useState<Partial<MenuItem>>({
    name: '',
    description: '',
    price: 0,
    category: 'Mains',
    isAvailable: true
  });

  // Schedule states
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [subscribersCount, setSubscribersCount] = useState(0);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [notifySubscribersOnSchedule, setNotifySubscribersOnSchedule] = useState(true);
  const [scheduleNotificationNote, setScheduleNotificationNote] = useState('');
  const [scheduleFormData, setScheduleFormData] = useState<Partial<Schedule>>({
    locationId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:00',
    status: 'confirmed'
  });
  const [showNewLocModal, setShowNewLocModal] = useState(false);
  const [newLocName, setNewLocName] = useState('');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [creatingLocation, setCreatingLocation] = useState(false);
  const [showMissingShiftOverrideWarning, setShowMissingShiftOverrideWarning] = useState(false);
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(null);

  const [scheduleViewMode, setScheduleViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedBookingForModal, setSelectedBookingForModal] = useState<Schedule | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  const [dateScope, setDateScope] = useState<BookingDateScope>('recent_30');
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [showSyncDiagnostics, setShowSyncDiagnostics] = useState<boolean>(false);
  const [lastMutationTimestamp, setLastMutationTimestamp] = useState<number>(0);
  const [syncStatus, setSyncStatus] = useState<'in_sync' | 'mismatch' | 'reconciling'>('in_sync');
  const [syncDiagnosticInfo, setSyncDiagnosticInfo] = useState<string | null>(null);

  // Sync form state whenever selected truck changes
  useEffect(() => {
    let cancelled = false;
    setError('');
    setSuccess('');

    const hydrateTruckDetails = async () => {
      let initialHomeBase = truck.homeBaseConfig;
      if (!initialHomeBase && truckId) {
        try {
          initialHomeBase = await cateringService.getTruckHomeBase(truckId);
        } catch (err) {
          console.warn('Could not fetch truck home base config:', err);
        }
      }
      if (!cancelled) {
        setFormData({
          ...truck,
          specialOffersEnabled: truck.specialOffersEnabled ?? true,
          homeBaseAddress: truck.homeBaseAddress || initialHomeBase?.address || '',
          homeBaseCity: truck.homeBaseCity || initialHomeBase?.city || 'Seattle',
          homeBaseState: truck.homeBaseState || initialHomeBase?.state || 'WA',
          homeBaseZip: truck.homeBaseZip || initialHomeBase?.zip || '98107',
          homeBaseConfig: initialHomeBase || truck.homeBaseConfig
        });
      }
    };

    hydrateTruckDetails();
    return () => {
      cancelled = true;
    };
  }, [truck, truckId]);

  // Load menu items when on menu tab or truck changes
  useEffect(() => {
    if (!truckId) return;
    let cancelled = false;
    const loadMenu = async () => {
      setMenuLoading(true);
      try {
        const items = await menuItemService.getMenuByTruck(truckId);
        if (!cancelled) setMenuItems(items || []);
      } catch (err: any) {
        console.error('Failed to load menu items:', err);
        if (!cancelled) setError(err?.message || 'Failed to load menu catalog.');
      } finally {
        if (!cancelled) setMenuLoading(false);
      }
    };
    loadMenu();
    return () => {
      cancelled = true;
    };
  }, [truckId]);

  // Date range calculation for schedule tab
  const { activeStartDate, activeEndDate } = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    if (dateScope === 'all') return { activeStartDate: null, activeEndDate: null };
    if (dateScope === 'custom') return { activeStartDate: customStartDate || null, activeEndDate: customEndDate || null };
    if (dateScope === 'today') return { activeStartDate: today, activeEndDate: today };
    if (dateScope === 'next_7') {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'next_30') {
      const d = new Date();
      d.setDate(d.getDate() + 30);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'next_90') {
      const d = new Date();
      d.setDate(d.getDate() + 90);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'this_month') {
      const now = new Date();
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { activeStartDate: start, activeEndDate: end };
    }
    if (dateScope === 'past_30') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      return { activeStartDate: d.toISOString().split('T')[0], activeEndDate: today };
    }
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return { activeStartDate: d.toISOString().split('T')[0], activeEndDate: null };
  }, [dateScope, customStartDate, customEndDate]);

  // Real-time Firestore bookings stream for Operating Stops tab
  const {
    data: remoteBookings,
    loading: bookingsLoading,
    lastUpdated: bookingsLastUpdated,
    isFallback: bookingsIsFallback
  } = useTruckBookings(activeTab === 'schedule' ? truckId : undefined, {
    status: statusFilter === 'pending' || statusFilter === 'cancelled' ? statusFilter : undefined,
    startDate: activeStartDate,
    endDate: activeEndDate,
    orderDirection: 'asc'
  });

  // Load locations, schedules, and subscriber counts when schedule tab opens
  useEffect(() => {
    if (activeTab !== 'schedule' || !truckId) return;
    let cancelled = false;
    const loadScheduleDeps = async () => {
      try {
        let loadedLocations = await locationService.getAllLocations();
        if (loadedLocations.length === 0) {
          try {
            loadedLocations = await locationService.seedDefaultLocations();
          } catch (seedErr) {
            console.warn('Could not seed default locations:', seedErr);
          }
        }
        const loadedSchedules = await scheduleService.getSchedulesByTruck(
          truckId,
          activeStartDate || undefined,
          activeEndDate || undefined,
          statusFilter !== 'all' ? statusFilter : undefined
        );
        if (!cancelled) {
          setLocations(loadedLocations);
          setSchedules(loadedSchedules);
          if (loadedLocations.length > 0) {
            const firstOpen = loadedLocations.find((l) => l.status !== 'closed') || loadedLocations[0];
            setScheduleFormData((prev) => ({
              ...prev,
              locationId: prev.locationId || firstOpen.id
            }));
          }
        }
        try {
          const count = await subscriptionService.getSubscriberCount(truckId);
          if (!cancelled) setSubscribersCount(count);
        } catch {
          // non-critical
        }
      } catch (err: any) {
        console.error('Failed to load schedule dependencies:', err);
        if (!cancelled) setError(err?.message || 'Failed to load schedules and locations.');
      }
    };
    loadScheduleDeps();
    return () => {
      cancelled = true;
    };
  }, [activeTab, truckId, activeStartDate, activeEndDate, statusFilter]);

  // Reconcile remote bookings snapshot
  const reconciliation = useMemo(() => {
    return reconcile<Schedule>(schedules, remoteBookings, {
      localTimestamp: lastMutationTimestamp,
      serverTimestamp: bookingsLastUpdated,
      toleranceMs: 250,
      timestampFields: ['updatedAt', 'createdAt'],
      comparedFields: ['status', 'date', 'startTime', 'endTime', 'locationId']
    });
  }, [schedules, remoteBookings, lastMutationTimestamp, bookingsLastUpdated]);

  useEffect(() => {
    if (activeTab !== 'schedule' || bookingsLoading || !remoteBookings) return;
    setSchedules(remoteBookings);
    setSyncStatus('in_sync');
    setSyncDiagnosticInfo(null);
  }, [activeTab, remoteBookings, bookingsLoading]);

  useEffect(() => {
    setShowMissingShiftOverrideWarning(false);
    setScheduleFormError(null);
  }, [scheduleFormData.locationId, scheduleFormData.date, showScheduleForm]);

  const executeTruckUpdate = async (dataToSave: Partial<Truck>) => {
    if (!truckId) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const baseConfig = dataToSave.homeBaseConfig || {
        address: dataToSave.homeBaseAddress || '5420 Ballard Ave NW',
        city: dataToSave.homeBaseCity || 'Seattle',
        state: dataToSave.homeBaseState || 'WA',
        zip: dataToSave.homeBaseZip || '98107',
        defaultTravelRatePerMile: 2.5,
        defaultFreeRadiusMiles: 15,
        defaultIsRoundTrip: true,
        minTravelFee: 50
      };

      const updatedBaseConfig = {
        ...baseConfig,
        address: dataToSave.homeBaseAddress ?? baseConfig.address,
        city: dataToSave.homeBaseCity ?? baseConfig.city,
        state: dataToSave.homeBaseState ?? baseConfig.state,
        zip: dataToSave.homeBaseZip ?? baseConfig.zip
      };

      const updatePayload: Partial<Truck> = {
        name: dataToSave.name,
        description: dataToSave.description,
        cuisine: dataToSave.cuisine,
        priceCategory: dataToSave.priceCategory,
        promotionalBadge: dataToSave.promotionalBadge ?? '',
        promoBannerText: dataToSave.promoBannerText ?? '',
        specialOffersEnabled: dataToSave.specialOffersEnabled ?? true,
        promoCodes: dataToSave.promoCodes ?? [],
        phone: dataToSave.phone,
        email: dataToSave.email,
        website: dataToSave.website,
        instagram: dataToSave.instagram,
        logo: dataToSave.logo,
        truckPhoto: dataToSave.truckPhoto,
        menuPhoto: dataToSave.menuPhoto,
        socialMedia: dataToSave.socialMedia,
        homeBaseAddress: dataToSave.homeBaseAddress,
        homeBaseCity: dataToSave.homeBaseCity,
        homeBaseState: dataToSave.homeBaseState,
        homeBaseZip: dataToSave.homeBaseZip,
        homeBaseConfig: updatedBaseConfig
      };

      await truckService.updateTruck(truckId, updatePayload);

      try {
        await cateringService.updateTruckHomeBase(truckId, updatedBaseConfig);
      } catch (homeBaseErr) {
        console.warn('Could not sync catering home base:', homeBaseErr);
      }

      onTruckUpdated({
        ...truck,
        ...updatePayload
      });
      setSuccess('Changes saved to Firestore.');
      setTimeout(() => setSuccess(''), 3500);
    } catch (err: any) {
      console.error('Error saving truck updates:', err);
      setError(err?.message || 'Failed to save truck changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const { run: debouncedSave, flush: flushSave } = useDebouncedCallback(
    (latestData: Partial<Truck>) => executeTruckUpdate(latestData),
    550
  );

  const handleFieldChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      debouncedSave(updated);
      return updated;
    });
    setSuccess('');
  };

  const handleImmediateMediaUpdate = (field: 'logo' | 'truckPhoto' | 'menuPhoto', value: string) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      executeTruckUpdate(updated);
      return updated;
    });
  };

  // Menu handlers
  const handleMenuChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setMenuFormData((prev) => ({ ...prev, [name]: checked }));
    } else if (type === 'number') {
      setMenuFormData((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
    } else {
      setMenuFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const saveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!truckId) return;
    setError('');
    try {
      if (editingMenuItem) {
        await menuItemService.updateMenuItem(editingMenuItem.id, menuFormData);
      } else {
        await menuItemService.createMenuItem({
          ...menuFormData,
          truckId,
          name: menuFormData.name || '',
          description: menuFormData.description || '',
          price: menuFormData.price || 0,
          category: menuFormData.category || 'Mains',
          isAvailable: menuFormData.isAvailable ?? true
        } as Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>);
      }
      const items = await menuItemService.getMenuByTruck(truckId);
      setMenuItems(items);
      setShowMenuItemForm(false);
      setEditingMenuItem(null);
      setMenuFormData({ name: '', description: '', price: 0, category: 'Mains', isAvailable: true });
      setSuccess(editingMenuItem ? 'Menu item updated.' : 'Menu item added.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      console.error('Error saving menu item:', err);
      setError(err?.message || 'Failed to save menu item.');
    }
  };

  const confirmDeleteMenuItem = async (id: string) => {
    if (!truckId) return;
    setError('');
    try {
      await menuItemService.deleteMenuItem(id);
      setMenuItems((prev) => prev.filter((item) => item.id !== id));
      setPendingDeleteMenuId(null);
      setSuccess('Menu item removed.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      console.error('Error deleting menu item:', err);
      setError(err?.message || 'Failed to delete menu item.');
    }
  };

  // Schedule helpers
  const getEffectiveStatus = useCallback((booking: Schedule): 'pending' | 'confirmed' | 'completed' | 'cancelled' => {
    if (booking.status === 'cancelled' || booking.status === 'rejected') return 'cancelled';
    if (booking.status === 'completed') return 'completed';
    if (booking.status === 'pending' || booking.status === 'pending_approval') return 'pending';
    const today = new Date().toISOString().split('T')[0];
    const currentTime = new Date().toTimeString().slice(0, 5);
    if (booking.date < today || (booking.date === today && booking.endTime && booking.endTime < currentTime)) {
      return 'completed';
    }
    return 'confirmed';
  }, []);

  const statusCounts = useMemo(() => {
    const counts = { all: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    schedules.forEach((item) => {
      if (activeStartDate && item.date < activeStartDate) return;
      if (activeEndDate && item.date > activeEndDate) return;
      counts.all++;
      const eff = getEffectiveStatus(item);
      counts[eff]++;
    });
    return counts;
  }, [schedules, activeStartDate, activeEndDate, getEffectiveStatus]);

  const displayedSchedules = useMemo(() => {
    return schedules
      .filter((item) => {
        if (statusFilter !== 'all' && getEffectiveStatus(item) !== statusFilter) return false;
        if (activeStartDate && item.date < activeStartDate) return false;
        if (activeEndDate && item.date > activeEndDate) return false;
        return true;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || ''));
  }, [schedules, statusFilter, activeStartDate, activeEndDate, getEffectiveStatus]);

  const scheduleConflicts: ScheduleConflict[] = useMemo(() => {
    return detectScheduleConflicts(schedules, locations);
  }, [schedules, locations]);

  const candidateConflicts: ScheduleConflict[] = useMemo(() => {
    if (!showScheduleForm || !scheduleFormData.date || !scheduleFormData.startTime || !scheduleFormData.endTime) {
      return [];
    }
    return checkCandidateConflict(
      {
        id: editingSchedule?.id,
        date: scheduleFormData.date,
        startTime: scheduleFormData.startTime,
        endTime: scheduleFormData.endTime,
        locationId: scheduleFormData.locationId || ''
      },
      schedules,
      locations
    );
  }, [showScheduleForm, scheduleFormData, editingSchedule, schedules, locations]);

  const handleDatePresetChange = (scope: BookingDateScope) => {
    const today = new Date().toISOString().split('T')[0];
    setDateScope(scope);
    if (scope === 'all') {
      setCustomStartDate('');
      setCustomEndDate('');
    } else if (scope === 'today') {
      setCustomStartDate(today);
      setCustomEndDate(today);
    } else if (scope === 'next_7' || scope === 'next_30' || scope === 'next_90') {
      const days = scope === 'next_7' ? 7 : scope === 'next_30' ? 30 : 90;
      const d = new Date();
      d.setDate(d.getDate() + days);
      setCustomStartDate(today);
      setCustomEndDate(d.toISOString().split('T')[0]);
    } else if (scope === 'this_month') {
      const now = new Date();
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      setCustomStartDate(start);
      setCustomEndDate(end);
    } else if (scope === 'past_30') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      setCustomStartDate(d.toISOString().split('T')[0]);
      setCustomEndDate(today);
    }
  };

  const handleForceRefreshBookings = async () => {
    if (!truckId) return;
    try {
      setSyncStatus('reconciling');
      const fresh = await scheduleService.getSchedulesByTruck(
        truckId,
        activeStartDate || undefined,
        activeEndDate || undefined,
        statusFilter !== 'all' ? statusFilter : undefined
      );
      setSchedules(fresh);
      setLastMutationTimestamp(Date.now());
      setSuccess('Schedules refreshed from Firestore.');
      setTimeout(() => {
        setSyncStatus('in_sync');
        setSuccess('');
      }, 2500);
    } catch (err: any) {
      console.error('Failed to refresh schedules:', err);
      setError(err?.message || 'Failed to refresh schedules.');
      setSyncStatus('mismatch');
    }
  };

  const executeSaveSchedule = async (overrideConfirmed: boolean) => {
    if (!truckId || !currentUser) return;
    setScheduleFormError(null);
    const todayStr = new Date().toISOString().split('T')[0];
    if (scheduleFormData.date && scheduleFormData.date < todayStr) {
      setScheduleFormError(`Cannot schedule for a past date (${scheduleFormData.date}).`);
      return;
    }

    const targetLocId = scheduleFormData.locationId || locations[0]?.id || '';
    const targetDate = scheduleFormData.date || '';
    const targetLoc = locations.find((l) => l.id === targetLocId);
    const isGhostLoc = Boolean(targetLoc?.isGhost || targetLoc?.managerUserId === 'GHOST_UNCLAIMED');

    if (isGhostLoc && !isSuperAdmin) {
      setScheduleFormError(`Only Super Admins can book at unclaimed Ghost Locations ("${targetLoc?.name || 'Ghost Hub'}").`);
      return;
    }

    if (!editingSchedule && targetLocId && targetDate && !(isSuperAdmin && isGhostLoc) && !overrideConfirmed) {
      try {
        const hasShifts = await bookableSpotService.hasActiveShiftsForDate(targetLocId, targetDate, isSuperAdmin);
        if (!hasShifts) {
          if (isSuperAdmin) {
            setShowMissingShiftOverrideWarning(true);
          } else {
            setScheduleFormError(
              `Spots at "${targetLoc?.name || 'this location'}" are locked on ${targetDate}. A shift must be created in the Shift Coordinator before booking.`
            );
          }
          return;
        }
      } catch (err: any) {
        setScheduleFormError(err?.message || 'Failed to verify spot availability.');
        return;
      }
    }

    try {
      if (editingSchedule) {
        await scheduleService.updateSchedule(editingSchedule.id, scheduleFormData);
      } else {
        await scheduleService.createSchedule({
          ...scheduleFormData,
          truckId,
          ownerId: currentUser.uid,
          locationId: targetLocId,
          date: targetDate,
          startTime: scheduleFormData.startTime || '',
          endTime: scheduleFormData.endTime || '',
          isGhostShift: isGhostLoc,
          superAdminOverrideConfirmed: Boolean(isSuperAdmin && (isGhostLoc || overrideConfirmed))
        } as Omit<Schedule, 'id' | 'createdAt' | 'updatedAt'> & { isGhostShift?: boolean; superAdminOverrideConfirmed?: boolean });
      }

      const updatedSchedules = await scheduleService.getSchedulesByTruck(truckId, activeStartDate || undefined);
      setSchedules(updatedSchedules);
      setLastMutationTimestamp(Date.now());

      let notifMessage = '';
      if (notifySubscribersOnSchedule && targetLoc) {
        try {
          const notifRes = await emailNotificationService.sendLocationUpdateNotification({
            truck,
            location: targetLoc,
            date: scheduleFormData.date || '',
            startTime: scheduleFormData.startTime,
            endTime: scheduleFormData.endTime,
            triggerType: editingSchedule ? 'schedule_updated' : 'schedule_created',
            customNote: scheduleNotificationNote.trim() || undefined
          });
          if (notifRes.sentCount > 0) {
            notifMessage = ` and notified ${notifRes.sentCount} subscriber${notifRes.sentCount > 1 ? 's' : ''}`;
          }
        } catch (notifErr) {
          console.warn('Could not dispatch subscriber email alerts:', notifErr);
        }
      }

      setShowMissingShiftOverrideWarning(false);
      setShowScheduleForm(false);
      setEditingSchedule(null);
      setScheduleNotificationNote('');
      setScheduleFormData({
        locationId: locations[0]?.id || '',
        date: new Date().toISOString().split('T')[0],
        startTime: '11:00',
        endTime: '14:00',
        status: 'confirmed'
      });
      setSuccess(`Stop ${editingSchedule ? 'updated' : 'scheduled'}${notifMessage}.`);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err: any) {
      console.error('Error saving schedule:', err);
      setScheduleFormError(err?.message || 'Failed to save schedule stop.');
    }
  };

  const handleCreateCustomLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim() || !newLocAddress.trim()) return;
    setCreatingLocation(true);
    setError('');
    try {
      const newId = await locationService.createLocation(newLocName.trim(), newLocAddress.trim());
      const updatedLocs = await locationService.getAllLocations();
      setLocations(updatedLocs);
      setScheduleFormData((prev) => ({ ...prev, locationId: newId }));
      setShowNewLocModal(false);
      setNewLocName('');
      setNewLocAddress('');
    } catch (err: any) {
      console.error('Failed to add parking location:', err);
      setError(err?.message || 'Failed to add parking location.');
    } finally {
      setCreatingLocation(false);
    }
  };

  const deleteSchedule = async (id: string) => {
    try {
      await scheduleService.deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
      setLastMutationTimestamp(Date.now());
      setSuccess('Scheduled stop deleted.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      console.error('Failed to delete schedule:', err);
      setError(err?.message || 'Failed to delete schedule stop.');
    }
  };

  const handleUpdateBookingStatus = async (id: string, newStatus: Schedule['status']) => {
    try {
      await scheduleService.updateSchedule(id, { status: newStatus });
      setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, status: newStatus } : s)));
      setSelectedBookingForModal((prev) => (prev && prev.id === id ? { ...prev, status: newStatus } : prev));
      setLastMutationTimestamp(Date.now());
      setSuccess(`Stop marked as ${newStatus}.`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      console.error('Failed to update booking status:', err);
      setError(err?.message || 'Failed to update stop status.');
    }
  };

  const handleSaveBookingNotes = async (
    id: string,
    notes: string,
    contactUpdates?: {
      contactName?: string;
      contactPhone?: string;
      contactEmail?: string;
      eventName?: string;
    }
  ) => {
    const updatePayload: Partial<Schedule> = { notes, ...contactUpdates };
    await scheduleService.updateSchedule(id, updatePayload);
    setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, ...updatePayload } : s)));
    setSelectedBookingForModal((prev) => (prev && prev.id === id ? { ...prev, ...updatePayload } : prev));
    setLastMutationTimestamp(Date.now());
  };

  const tabHeadingMap: Record<TruckEditorTab, { title: string; subtitle: string; showSave: boolean }> = {
    profile: {
      title: 'Profile & Identity',
      subtitle: 'Core storefront details, contact links, and Home Base mileage origin.',
      showSave: true
    },
    menu: {
      title: 'Menu Catalog',
      subtitle: 'Manage dishes, prices, availability, and your high-resolution menu board.',
      showSave: false
    },
    'special-offers': {
      title: 'Special Offers & Promo Banner',
      subtitle: 'Control the promotional highlight strip shown on directory cards.',
      showSave: true
    },
    media: {
      title: 'Media & Brand Logos',
      subtitle: 'Upload and crop your brand logo and widescreen vehicle hero photo.',
      showSave: true
    },
    schedule: {
      title: 'Operating Stops & Routes',
      subtitle: 'Plan parking stops, monitor time overlaps, and alert subscribed diners.',
      showSave: false
    }
  };

  const heading = tabHeadingMap[activeTab];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
      {/* Unified Editor Top Bar */}
      <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Store className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{truck.name}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{truck.cuisine || 'Food Truck'}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5">
            {heading.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {heading.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {success && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              <span>{success}</span>
            </span>
          )}
          {heading.showSave && (
            <button
              type="button"
              onClick={() => flushSave(formData)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Error Banner */}
      {error && (
        <div className="mx-5 sm:mx-7 mt-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span className="font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer"
            aria-label="Dismiss error"
          >
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Editor Body */}
      <div className="p-5 sm:p-7">
        {/* ======================== PROFILE TAB ======================== */}
        {activeTab === 'profile' && (
          <div className="space-y-8">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Core Identity</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Truck Name
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name || ''}
                    onChange={handleFieldChange}
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Cuisine Specialty
                  </label>
                  <input
                    type="text"
                    name="cuisine"
                    value={formData.cuisine || ''}
                    onChange={handleFieldChange}
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Price Category
                  </label>
                  <select
                    name="priceCategory"
                    value={formData.priceCategory || ''}
                    onChange={handleFieldChange}
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select Category</option>
                    <option value="$">$ (Inexpensive)</option>
                    <option value="$$">$$ (Moderate)</option>
                    <option value="$$$">$$$ (Expensive)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Storefront Description
                  </label>
                  <textarea
                    name="description"
                    rows={4}
                    value={formData.description || ''}
                    onChange={handleFieldChange}
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Share your signature dishes, ingredients, and story..."
                  />
                </div>
              </div>
            </div>

            <div className="pt-7 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Contact & Social Links</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone || ''}
                    onChange={handleFieldChange}
                    placeholder="(425) 555-0199"
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Public Email Address
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email || ''}
                    onChange={handleFieldChange}
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Official Website
                  </label>
                  <input
                    type="url"
                    name="website"
                    value={formData.website || ''}
                    onChange={handleFieldChange}
                    placeholder="https://yourtruck.com"
                    className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Instagram Handle
                  </label>
                  <div className="flex rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 focus-within:ring-2 focus-within:ring-indigo-500">
                    <span className="inline-flex items-center px-3 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm border-r border-slate-300 dark:border-slate-700">
                      @
                    </span>
                    <input
                      type="text"
                      name="instagram"
                      value={formData.instagram || ''}
                      onChange={handleFieldChange}
                      placeholder="yourtruckhandle"
                      className="flex-1 min-w-0 block w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Home Base & Commissary Origin */}
            <div className="pt-7 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Navigation className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Home Base Address & Commissary Origin
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Departure point used by the Rapid Quote Compiler to compute mileage and travel fees.
                  </p>
                </div>
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  Synced with Rapid Quote Compiler
                </span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Street Address
                    </label>
                    <input
                      type="text"
                      name="homeBaseAddress"
                      value={formData.homeBaseAddress || ''}
                      onChange={handleFieldChange}
                      placeholder="e.g. 5420 Ballard Ave NW"
                      className="block w-full px-3.5 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      name="homeBaseCity"
                      value={formData.homeBaseCity || ''}
                      onChange={handleFieldChange}
                      placeholder="Seattle"
                      className="block w-full px-3.5 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        State
                      </label>
                      <input
                        type="text"
                        name="homeBaseState"
                        value={formData.homeBaseState || 'WA'}
                        onChange={handleFieldChange}
                        maxLength={2}
                        className="block w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm uppercase text-center focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        ZIP
                      </label>
                      <input
                        type="text"
                        name="homeBaseZip"
                        value={formData.homeBaseZip || ''}
                        onChange={handleFieldChange}
                        maxLength={5}
                        placeholder="98107"
                        className="block w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-center font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Travel Rate ($ / mile)
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={formData.homeBaseConfig?.defaultTravelRatePerMile ?? 2.5}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setFormData((prev) => {
                          const updatedConfig = {
                            address: prev.homeBaseAddress || '',
                            city: prev.homeBaseCity || 'Seattle',
                            state: prev.homeBaseState || 'WA',
                            zip: prev.homeBaseZip || '98107',
                            defaultTravelRatePerMile: val,
                            defaultFreeRadiusMiles: prev.homeBaseConfig?.defaultFreeRadiusMiles ?? 15,
                            defaultIsRoundTrip: prev.homeBaseConfig?.defaultIsRoundTrip ?? true,
                            minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50
                          };
                          const updated = { ...prev, homeBaseConfig: updatedConfig };
                          debouncedSave(updated);
                          return updated;
                        });
                      }}
                      className="block w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Free Travel Radius (Miles)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={formData.homeBaseConfig?.defaultFreeRadiusMiles ?? 15}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10) || 0;
                        setFormData((prev) => {
                          const updatedConfig = {
                            address: prev.homeBaseAddress || '',
                            city: prev.homeBaseCity || 'Seattle',
                            state: prev.homeBaseState || 'WA',
                            zip: prev.homeBaseZip || '98107',
                            defaultTravelRatePerMile: prev.homeBaseConfig?.defaultTravelRatePerMile ?? 2.5,
                            defaultFreeRadiusMiles: val,
                            defaultIsRoundTrip: prev.homeBaseConfig?.defaultIsRoundTrip ?? true,
                            minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50
                          };
                          const updated = { ...prev, homeBaseConfig: updatedConfig };
                          debouncedSave(updated);
                          return updated;
                        });
                      }}
                      className="block w-full px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Mileage Billing Mode
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => {
                          const currentVal = prev.homeBaseConfig?.defaultIsRoundTrip ?? true;
                          const updatedConfig = {
                            address: prev.homeBaseAddress || '',
                            city: prev.homeBaseCity || 'Seattle',
                            state: prev.homeBaseState || 'WA',
                            zip: prev.homeBaseZip || '98107',
                            defaultTravelRatePerMile: prev.homeBaseConfig?.defaultTravelRatePerMile ?? 2.5,
                            defaultFreeRadiusMiles: prev.homeBaseConfig?.defaultFreeRadiusMiles ?? 15,
                            defaultIsRoundTrip: !currentVal,
                            minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50
                          };
                          const updated = { ...prev, homeBaseConfig: updatedConfig };
                          debouncedSave(updated);
                          return updated;
                        });
                      }}
                      className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        formData.homeBaseConfig?.defaultIsRoundTrip ?? true
                          ? 'bg-amber-600 border-amber-700 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>
                        {formData.homeBaseConfig?.defaultIsRoundTrip ?? true ? 'Round-Trip (2x Miles)' : 'One-Way (1x Miles)'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================== SPECIAL OFFERS TAB ======================== */}
        {activeTab === 'special-offers' && (
          <SpecialOffersStudio
            formData={formData}
            truckId={truck.id}
            onUpdateField={(patch, immediate) => {
              const updated = { ...formData, ...patch };
              setFormData(updated);
              if (immediate) {
                executeTruckUpdate(updated);
              } else {
                debouncedSave(updated);
              }
            }}
          />
        )}

        {/* ======================== MEDIA & LOGOS TAB ======================== */}
        {activeTab === 'media' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Click any uploaded photo to crop, rotate, or reframe. Changes save immediately.</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                <Crop className="w-3.5 h-3.5" />
                Interactive Cropper
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-50 dark:bg-slate-950/60 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
                <ImageUpload
                  label="Brand Logo (1:1)"
                  value={formData.logo}
                  circular
                  aspectRatio={1}
                  maxWidth={1200}
                  maxHeight={1200}
                  quality={0.9}
                  onChange={(b64) => handleImmediateMediaUpdate('logo', b64)}
                  onClear={() => handleImmediateMediaUpdate('logo', '')}
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                  Displays in your portal truck selector, search results, and map cards.
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/60 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
                <ImageUpload
                  label="Food Truck Vehicle Photo (16:9)"
                  value={formData.truckPhoto}
                  aspectRatio={16 / 9}
                  maxWidth={2400}
                  maxHeight={1600}
                  quality={0.9}
                  onChange={(b64) => handleImmediateMediaUpdate('truckPhoto', b64)}
                  onClear={() => handleImmediateMediaUpdate('truckPhoto', '')}
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                  Widescreen hero exterior photo displayed on your public storefront page.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ======================== MENU CATALOG TAB ======================== */}
        {activeTab === 'menu' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {menuItems.length} published {menuItems.length === 1 ? 'dish' : 'dishes'}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMenuItem(null);
                  setMenuFormData({ name: '', description: '', price: 0, category: 'Mains', isAvailable: true });
                  setShowMenuItemForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Plus className="h-4 w-4" />
                <span>Add Menu Item</span>
              </button>
            </div>

            {showMenuItemForm ? (
              <div className="bg-slate-50 dark:bg-slate-950/60 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingMenuItem ? 'Edit Menu Item' : 'New Menu Item'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowMenuItemForm(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <XCircle className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={saveMenuItem} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="md:col-span-2">
                      <ImageUpload
                        label="Dish Photo"
                        value={menuFormData.photo}
                        aspectRatio={1}
                        maxWidth={1200}
                        maxHeight={1200}
                        onChange={(b64) => setMenuFormData((p) => ({ ...p, photo: b64 }))}
                        onClear={() => setMenuFormData((p) => ({ ...p, photo: '' }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Item Name *
                      </label>
                      <input
                        type="text"
                        name="name"
                        required
                        value={menuFormData.name || ''}
                        onChange={handleMenuChange}
                        className="block w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Price ($) *
                      </label>
                      <input
                        type="number"
                        name="price"
                        step="0.01"
                        min="0"
                        required
                        value={menuFormData.price ?? ''}
                        onChange={handleMenuChange}
                        className="block w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Category *
                      </label>
                      <input
                        type="text"
                        name="category"
                        required
                        value={menuFormData.category || ''}
                        onChange={handleMenuChange}
                        placeholder="e.g. Mains, Sides, Drinks"
                        className="block w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="flex items-center pt-5">
                      <input
                        id="unified-isAvailable"
                        name="isAvailable"
                        type="checkbox"
                        checked={menuFormData.isAvailable ?? true}
                        onChange={handleMenuChange}
                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded"
                      />
                      <label htmlFor="unified-isAvailable" className="ml-2 text-sm text-slate-800 dark:text-slate-200">
                        Currently available
                      </label>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Description
                      </label>
                      <textarea
                        name="description"
                        rows={3}
                        value={menuFormData.description || ''}
                        onChange={handleMenuChange}
                        className="block w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowMenuItemForm(false)}
                      className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Save Item
                    </button>
                  </div>
                </form>
              </div>
            ) : menuLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                ))}
              </div>
            ) : menuItems.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                <ImageIcon className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">No menu items yet</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Add your first dish to display pricing and photos on your storefront.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-4 p-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950/40 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    {item.photo ? (
                      <img
                        src={item.photo}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-20 w-20 object-cover rounded-lg shrink-0"
                      />
                    ) : (
                      <div className="h-20 w-20 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0 flex items-center justify-center">
                        <ImageIcon className="h-6 w-6 text-slate-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{item.name}</h4>
                        <span className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                          ${Number(item.price || 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={item.isAvailable ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-rose-500 font-medium'}>
                          {item.isAvailable ? 'Available' : 'Sold Out'}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{item.description}</p>
                      )}
                      <div className="mt-2.5 flex items-center justify-end gap-1.5">
                        {pendingDeleteMenuId === item.id ? (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="text-rose-600 dark:text-rose-400 font-medium">Remove?</span>
                            <button
                              type="button"
                              onClick={() => confirmDeleteMenuItem(item.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteMenuId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMenuItem(item);
                                setMenuFormData(item);
                                setShowMenuItemForm(true);
                              }}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors cursor-pointer"
                              title="Edit dish"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteMenuId(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                              title="Delete dish"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Full Board Menu Photo */}
            <div className="pt-7 border-t border-slate-200 dark:border-slate-800">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Full Board Menu Photo</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload a high-resolution photo of your physical truck menu board so diners can zoom in and read prices clearly.
                </p>
              </div>
              <ImageUpload
                label="High-Resolution Board Menu Image"
                value={formData.menuPhoto}
                maxWidth={2400}
                maxHeight={2400}
                quality={0.88}
                onChange={(b64) => handleImmediateMediaUpdate('menuPhoto', b64)}
                onClear={() => handleImmediateMediaUpdate('menuPhoto', '')}
              />
            </div>
          </div>
        )}

        {/* ======================== OPERATING STOPS / SCHEDULE TAB ======================== */}
        {activeTab === 'schedule' && (
          <div className="space-y-6">
            {/* Schedule Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {displayedSchedules.length} of {schedules.length} stops
                </span>
                <span aria-hidden="true">·</span>
                <span className={syncStatus === 'mismatch' ? 'text-amber-600 font-semibold' : 'text-emerald-600 dark:text-emerald-400 font-medium'}>
                  {syncStatus === 'reconciling'
                    ? 'Syncing...'
                    : syncStatus === 'mismatch'
                    ? syncDiagnosticInfo || 'Out of sync'
                    : `Synced (${remoteBookings.length})`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSyncDiagnostics((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    showSyncDiagnostics
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Sync Details</span>
                </button>
                <button
                  type="button"
                  onClick={handleForceRefreshBookings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'reconciling' ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('social')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-fuchsia-500" />
                    <span>Broadcast</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingSchedule(null);
                    setScheduleFormData({
                      locationId: locations[0]?.id || '',
                      date: new Date().toISOString().split('T')[0],
                      startTime: '11:00',
                      endTime: '14:00',
                      status: 'confirmed'
                    });
                    setShowScheduleForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Stop</span>
                </button>
              </div>
            </div>

            {/* Optional Compact Sync Diagnostic Strip */}
            {showSyncDiagnostics && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3 font-mono tabular-nums">
                <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                  <span>Server Docs: <strong>{remoteBookings.length}</strong></span>
                  <span>Local Stops: <strong>{schedules.length}</strong></span>
                  <span>Mode: <strong>{bookingsIsFallback ? 'Fallback Cache' : 'Live Snapshot'}</strong></span>
                  <span>Drift: <strong>{reconciliation.isStale ? 'Stale' : 'In Sync'}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={handleForceRefreshBookings}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 text-white rounded-lg font-sans font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Force Reconcile</span>
                </button>
              </div>
            )}

            {/* Schedule Overlap Conflicts Alert */}
            <ScheduleConflictAlert
              conflicts={scheduleConflicts}
              onEditSchedule={(item) => {
                setEditingSchedule(item);
                setScheduleFormData(item);
                setShowScheduleForm(true);
              }}
              onDeleteSchedule={deleteSchedule}
            />

            {/* Status & Date Range Filter Bar */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Filter className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Filter Status</span>
                </div>
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(['all', 'pending', 'confirmed', 'completed', ...(statusCounts.cancelled > 0 ? ['cancelled'] : [])] as BookingStatusFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors tabular-nums cursor-pointer ${
                        statusFilter === st
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {st} ({statusCounts[st]})
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <SleekDatePicker
                    value={customStartDate}
                    onChange={(val) => {
                      setCustomStartDate(val);
                      setDateScope('custom');
                    }}
                    placeholder="Start date"
                    darkTheme={false}
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <SleekDatePicker
                    value={customEndDate}
                    onChange={(val) => {
                      setCustomEndDate(val);
                      setDateScope('custom');
                    }}
                    placeholder="End date"
                    darkTheme={false}
                  />
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      ['today', 'Today'],
                      ['next_7', 'Next 7d'],
                      ['next_30', 'Next 30d'],
                      ['this_month', 'This Month'],
                      ['past_30', 'Past 30d'],
                      ['all', 'All Time']
                    ] as Array<[BookingDateScope, string]>
                  ).map(([scopeKey, label]) => (
                    <button
                      key={scopeKey}
                      type="button"
                      onClick={() => handleDatePresetChange(scopeKey)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        dateScope === scopeKey
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Add / Edit Stop Form */}
            {showScheduleForm && (
              <div className="bg-slate-50 dark:bg-slate-950/60 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingSchedule ? 'Edit Schedule Stop' : 'New Schedule Stop'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowScheduleForm(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    executeSaveSchedule(false);
                  }}
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="md:col-span-2">
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Location
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowNewLocModal(true)}
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add New Location
                        </button>
                      </div>
                      <select
                        name="locationId"
                        required
                        value={scheduleFormData.locationId || ''}
                        onChange={(e) => setScheduleFormData((prev) => ({ ...prev, locationId: e.target.value }))}
                        className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {locations.filter((loc) => isSuperAdmin || (!loc.isGhost && loc.managerUserId !== 'GHOST_UNCLAIMED')).length === 0 ? (
                          <option value="" disabled>No locations available yet</option>
                        ) : (
                          locations
                            .filter((loc) => isSuperAdmin || (!loc.isGhost && loc.managerUserId !== 'GHOST_UNCLAIMED'))
                            .map((loc) => (
                              <option key={loc.id} value={loc.id} disabled={loc.status === 'closed'}>
                                {loc.name} — {loc.address}
                                {loc.status === 'closed' ? ' [CLOSED]' : loc.status === 'maintenance' ? ' [MAINTENANCE]' : ''}
                              </option>
                            ))
                        )}
                      </select>
                    </div>

                    <div>
                      <SleekDatePicker
                        label="Date"
                        value={scheduleFormData.date || ''}
                        onChange={(val) => setScheduleFormData((prev) => ({ ...prev, date: val }))}
                        required
                        darkTheme={false}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Booking Status
                      </label>
                      <select
                        name="status"
                        value={scheduleFormData.status || 'confirmed'}
                        onChange={(e) => setScheduleFormData((prev) => ({ ...prev, status: e.target.value as Schedule['status'] }))}
                        className="block w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="pending">Pending</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <SleekTimePicker
                        label="Start Time"
                        value={scheduleFormData.startTime || ''}
                        onChange={(val) => setScheduleFormData((prev) => ({ ...prev, startTime: val }))}
                        darkTheme={false}
                      />
                      <SleekTimePicker
                        label="End Time"
                        value={scheduleFormData.endTime || ''}
                        onChange={(val) => setScheduleFormData((prev) => ({ ...prev, endTime: val }))}
                        darkTheme={false}
                      />
                    </div>

                    <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifySubscribersOnSchedule}
                          onChange={(e) => setNotifySubscribersOnSchedule(e.target.checked)}
                          className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                        />
                        <Bell className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Email {subscribersCount} subscriber{subscribersCount === 1 ? '' : 's'}</span>
                      </label>
                      {notifySubscribersOnSchedule && (
                        <input
                          type="text"
                          placeholder="Optional note for subscribers..."
                          value={scheduleNotificationNote}
                          onChange={(e) => setScheduleNotificationNote(e.target.value)}
                          className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200"
                        />
                      )}
                    </div>

                    {candidateConflicts.length > 0 && (
                      <div className="md:col-span-2 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-200 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Overlap Warning: conflicts with {candidateConflicts.length} existing stop(s)</span>
                        </div>
                        {candidateConflicts.map((cc) => (
                          <div key={cc.id} className="pl-5">{cc.reason}</div>
                        ))}
                      </div>
                    )}

                    {scheduleFormError && (
                      <div className="md:col-span-2 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl flex items-start gap-2 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{scheduleFormError}</span>
                      </div>
                    )}

                    {showMissingShiftOverrideWarning && isSuperAdmin && (
                      <div className="md:col-span-2 p-4 rounded-xl bg-slate-900 text-slate-100 border border-amber-500/60 space-y-3">
                        <div className="flex items-start gap-2.5 text-xs">
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold text-amber-300">Super Admin Override Required</p>
                            <p className="text-slate-300 mt-0.5">
                              No spot shift exists for this location on {scheduleFormData.date}. Override lock and book anyway?
                            </p>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowMissingShiftOverrideWarning(false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => executeSaveSchedule(true)}
                            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Override & Book</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowScheduleForm(false)}
                      className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={locations.length === 0 || showMissingShiftOverrideWarning}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Save Stop
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* List / Calendar Toggle & Content */}
            {!showScheduleForm && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                    <button
                      type="button"
                      onClick={() => setScheduleViewMode('list')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        scheduleViewMode === 'list'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <LayoutList className="w-3.5 h-3.5" />
                      <span>List ({displayedSchedules.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleViewMode('calendar')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        scheduleViewMode === 'calendar'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Calendar</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Click any stop to view details, host contacts, or add notes.</span>
                  </p>
                </div>

                {scheduleViewMode === 'calendar' ? (
                  <TruckScheduleCalendarView
                    schedules={displayedSchedules}
                    locations={locations}
                    truck={truck}
                    onSelectBooking={(item) => {
                      setSelectedBookingForModal(item);
                      setIsBookingModalOpen(true);
                    }}
                    onAddBookingAtDate={(dateStr) => {
                      setEditingSchedule(null);
                      setScheduleFormData({
                        locationId: locations[0]?.id || '',
                        date: dateStr,
                        startTime: '11:00',
                        endTime: '14:00',
                        status: 'confirmed'
                      });
                      setShowScheduleForm(true);
                    }}
                    scheduleConflicts={scheduleConflicts}
                  />
                ) : displayedSchedules.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                    <Calendar className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">No scheduled stops found</h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Add a stop or widen your date range to see upcoming routes.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {displayedSchedules.map((item) => {
                      const loc = locations.find((l) => l.id === item.locationId);
                      const itemConflict = scheduleConflicts.find(
                        (c) => c.bookingA.id === item.id || c.bookingB.id === item.id
                      );
                      const effStatus = getEffectiveStatus(item);
                      return (
                        <div
                          key={item.id}
                          className={`p-4 rounded-xl border transition-colors ${
                            itemConflict
                              ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-950/20'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBookingForModal(item);
                                setIsBookingModalOpen(true);
                              }}
                              className="text-left min-w-0 flex-1 group cursor-pointer"
                            >
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                {item.eventName ||
                                  new Date(item.date + 'T12:00:00').toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric'
                                  })}
                              </h4>
                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {item.startTime} – {item.endTime}
                                </span>
                                {item.spotNumber && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Spot #{item.spotNumber}</span>
                                  </>
                                )}
                              </div>
                            </button>
                            <span
                              className={`text-xs font-semibold capitalize shrink-0 ${
                                effStatus === 'confirmed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : effStatus === 'pending'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : effStatus === 'cancelled'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {effStatus}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate font-medium">{loc?.name || 'Parking Location'}</span>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBookingForModal(item);
                                setIsBookingModalOpen(true);
                              }}
                              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              View Details
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSchedule(item);
                                  setScheduleFormData(item);
                                  setShowScheduleForm(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors cursor-pointer"
                                title="Edit stop"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSchedule(item.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                title="Delete stop"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Add Custom Location Modal */}
            {showNewLocModal && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">Add Parking Location</h4>
                    <button
                      type="button"
                      onClick={() => setShowNewLocModal(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <XCircle className="h-5 w-5" />
                    </button>
                  </div>
                  <form onSubmit={handleCreateCustomLocation} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Location Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Bellevue Downtown Park"
                        value={newLocName}
                        onChange={(e) => setNewLocName(e.target.value)}
                        className="block w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Street Address
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 10201 NE 4th St, Bellevue, WA 98004"
                        value={newLocAddress}
                        onChange={(e) => setNewLocAddress(e.target.value)}
                        className="block w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowNewLocModal(false)}
                        className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingLocation}
                        className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
                      >
                        {creatingLocation ? 'Adding...' : 'Add Location'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Booking Details Modal */}
            <BookingDetailsModal
              isOpen={isBookingModalOpen}
              onClose={() => setIsBookingModalOpen(false)}
              booking={selectedBookingForModal}
              location={selectedBookingForModal ? locations.find((l) => l.id === selectedBookingForModal.locationId) : undefined}
              truck={truck}
              onStatusChange={handleUpdateBookingStatus}
              onSaveNotes={handleSaveBookingNotes}
              onEdit={(b) => {
                setIsBookingModalOpen(false);
                setEditingSchedule(b);
                setScheduleFormData(b);
                setShowScheduleForm(true);
              }}
              onDelete={(id) => {
                setIsBookingModalOpen(false);
                deleteSchedule(id);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default TruckWorkspaceEditors;
