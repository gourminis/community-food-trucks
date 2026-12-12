import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  MapPin, 
  Truck as TruckIcon, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  RefreshCw, 
  Layers, 
  GripVertical, 
  Plus, 
  ArrowRight, 
  ShieldCheck, 
  Search, 
  Sparkles, 
  Phone, 
  Mail, 
  User, 
  Trash2,
  CalendarDays,
  Zap,
  Check
} from 'lucide-react';
import { Location, BookingRequest, Truck } from '../../types';
import { bookingRequestService } from '../../services/bookingRequestService';
import { locationService } from '../../services/locationService';
import { truckService } from '../../services/truckService';
import { audioChime } from '../../utils/audioChime';
import { isDateInPast } from '../../services/scheduleService';
import { useAuth } from '../../firebase';
import { formatTime12h } from '../common/SleekDatePicker';

interface LocationDragDropCalendarProps {
  initialLocationId?: string;
  onBookingUpdated?: () => void;
}

interface DraggedItemData {
  type: 'pending_request' | 'confirmed_booking';
  bookingId: string;
  truckId: string;
  truckName: string;
  locationId: string;
  currentDate: string;
  currentTimeSlot?: string;
  currentSpotNumber?: number | null;
}

interface ConflictDialogData {
  draggedItem: DraggedItemData;
  targetDate: string;
  targetSpotNumber: number;
  conflictingBooking: BookingRequest;
  availableSpots: number[];
}

export function LocationDragDropCalendar({
  initialLocationId,
  onBookingUpdated
}: LocationDragDropCalendarProps) {
  const { currentUser } = useAuth();

  // Primary Data States
  const [locations, setLocations] = useState<Location[]>([]);
  const [trucks, setTrucks] = useState<Record<string, Truck>>({});
  const [allRequests, setAllRequests] = useState<BookingRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || 'all');
  
  // Navigation & View States
  const [currentDate, setCurrentDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [shiftFilter, setShiftFilter] = useState<'all' | 'lunch' | 'dinner'>('all');
  const [showPendingDrawer, setShowPendingDrawer] = useState<boolean>(true);

  // Drag & Drop State
  const [draggedItem, setDraggedItem] = useState<DraggedItemData | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<boolean>(false);

  // Modal States
  const [conflictDialog, setConflictDialog] = useState<ConflictDialogData | null>(null);
  const [inspectBooking, setInspectBooking] = useState<{ booking: BookingRequest; truck?: Truck; location?: Location } | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Helper date values
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // Show Toast Auto-dismiss
  const showToast = useCallback((text: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(prev => prev?.text === text ? null : prev);
    }, 4500);
  }, []);

  // Load Locations & Trucks catalog
  useEffect(() => {
    let isMounted = true;
    const loadCatalogs = async () => {
      try {
        setLoading(true);
        const [locList, truckList] = await Promise.all([
          locationService.getAllLocations(),
          truckService.getAllTrucks().catch(() => [])
        ]);

        if (isMounted) {
          setLocations(locList);
          const tMap: Record<string, Truck> = {};
          truckList.forEach(t => { tMap[t.id] = t; });
          setTrucks(tMap);
        }
      } catch (err) {
        console.error('[LocationDragDropCalendar] Failed loading metadata:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadCatalogs();
    return () => { isMounted = false; };
  }, []);

  // Real-time Subscription to booking_requests
  useEffect(() => {
    const unsubscribe = bookingRequestService.subscribeToBookingRequests((items) => {
      setAllRequests(items);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    setSelectedLocationId(initialLocationId || 'all');
  }, [initialLocationId]);

  // Filtered Requests by selected property and shift
  const filteredRequests = useMemo(() => {
    return allRequests.filter(req => {
      if (selectedLocationId !== 'all' && req.locationId !== selectedLocationId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const truckName = req.truckName?.toLowerCase() || '';
        const notes = req.notes?.toLowerCase() || '';
        if (!truckName.includes(q) && !notes.includes(q)) return false;
      }
      if (shiftFilter !== 'all') {
        const slot = (req.targetTimeSlot || '').toLowerCase();
        if (shiftFilter === 'lunch' && !slot.includes('lunch') && !slot.includes('11:00')) return false;
        if (shiftFilter === 'dinner' && !slot.includes('dinner') && !slot.includes('17:00')) return false;
      }
      return true;
    });
  }, [allRequests, selectedLocationId, searchQuery, shiftFilter]);

  // Separate Pending vs Confirmed/Approved bookings
  const pendingRequests = useMemo(() => {
    return filteredRequests.filter(r => r.status === 'pending' && !isDateInPast(r.targetDate));
  }, [filteredRequests]);

  const confirmedBookings = useMemo(() => {
    return filteredRequests.filter(r => r.status === 'approved' || (r.status as string) === 'confirmed');
  }, [filteredRequests]);

  // Map of bookings by date
  const bookingsByDate = useMemo(() => {
    const map = new Map<string, BookingRequest[]>();
    confirmedBookings.forEach(b => {
      const date = b.targetDate || '';
      if (!date) return;
      const list = map.get(date) || [];
      list.push(b);
      map.set(date, list);
    });
    return map;
  }, [confirmedBookings]);

  // Selected Location object & capacity
  const selectedLocation = useMemo(() => {
    if (selectedLocationId === 'all') return null;
    return locations.find(l => l.id === selectedLocationId) || null;
  }, [locations, selectedLocationId]);

  const defaultCapacity = selectedLocation 
    ? (selectedLocation.maxTruckCapacity || selectedLocation.totalSpots || 4)
    : 4;

  // Calendar Grid calculations for currentMonthDate
  const calendarDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    // Monday-based index (0 = Monday, 6 = Sunday)
    let startDay = firstDayOfMonth.getDay() - 1;
    if (startDay === -1) startDay = 6;

    const days: Array<{
      date: Date;
      dateStr: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isPast: boolean;
      bookings: BookingRequest[];
      totalCapacity: number;
    }> = [];

    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDay - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        date: d,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        isPast: isDateInPast(dateStr),
        bookings: bookingsByDate.get(dateStr) || [],
        totalCapacity: defaultCapacity
      });
    }

    // Current month days
    for (let day = 1; day <= lastDayOfMonth.getDate(); day++) {
      const d = new Date(year, month, day);
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      days.push({
        date: d,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        isPast: isDateInPast(dateStr),
        bookings: bookingsByDate.get(dateStr) || [],
        totalCapacity: defaultCapacity
      });
    }

    // Next month padding days to complete full grid (multiple of 7)
    const totalSlots = Math.ceil(days.length / 7) * 7;
    const remaining = totalSlots - days.length;
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(year, month + 1, day);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        date: d,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        isPast: isDateInPast(dateStr),
        bookings: bookingsByDate.get(dateStr) || [],
        totalCapacity: defaultCapacity
      });
    }

    return days;
  }, [currentDate, bookingsByDate, todayStr, defaultCapacity]);

  // Month navigation helpers
  const handlePrevMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    setCurrentDate(d);
  };

  // Find next available stall number on a specific date for a location
  const getAvailableSpots = (dateStr: string, locationId: string, maxCap: number): number[] => {
    const existing = bookingsByDate.get(dateStr) || [];
    const locationBookings = existing.filter(b => b.locationId === locationId && (b.status === 'approved' || (b.status as string) === 'confirmed'));
    const occupied = new Set<number>();
    locationBookings.forEach(b => {
      if (b.parkingLocationNumber) occupied.add(Number(b.parkingLocationNumber));
    });

    const available: number[] = [];
    for (let spot = 1; spot <= maxCap; spot++) {
      if (!occupied.has(spot)) available.push(spot);
    }
    return available;
  };

  // Drag & Drop Handlers
  const handleDragStart = (e: React.DragEvent, item: DraggedItemData) => {
    e.dataTransfer.setData('text/plain', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedItem(item);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverDate(null);
  };

  const handleDragOver = (e: React.DragEvent, dateStr: string, isPast: boolean) => {
    e.preventDefault();
    if (isPast) {
      e.dataTransfer.dropEffect = 'none';
      return;
    }
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDate !== dateStr) {
      setDragOverDate(dateStr);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent, targetDateStr: string, isPast: boolean) => {
    e.preventDefault();
    setDragOverDate(null);

    if (isPast) {
      showToast('Cannot assign or reschedule bookings to past dates.', 'warning');
      return;
    }

    const rawData = e.dataTransfer.getData('text/plain');
    if (!rawData) return;

    let item: DraggedItemData;
    try {
      item = JSON.parse(rawData);
    } catch {
      return;
    }

    const targetLocationId = item.locationId || (selectedLocationId !== 'all' ? selectedLocationId : locations[0]?.id || '');
    const locObj = locations.find(l => l.id === targetLocationId);
    const maxCap = locObj?.maxTruckCapacity || locObj?.totalSpots || 4;

    const availableSpots = getAvailableSpots(targetDateStr, targetLocationId, maxCap);

    // Case 1: Dragging a pending request to assign & approve
    if (item.type === 'pending_request') {
      if (availableSpots.length === 0) {
        showToast(`All ${maxCap} parking spots are fully booked on ${targetDateStr}.`, 'warning');
        return;
      }

      const assignedSpot = availableSpots[0];
      setActionInProgress(true);

      try {
        await bookingRequestService.updateBookingRequestStatus(
          item.bookingId,
          'approved',
          assignedSpot,
          undefined,
          currentUser?.uid
        );

        // Update targetDate if dropped on a date different from original request
        if (item.currentDate !== targetDateStr) {
          await bookingRequestService.rescheduleBookingRequest(
            item.bookingId,
            targetDateStr,
            assignedSpot,
            item.currentTimeSlot
          );
        }

        audioChime.playApprovalChime();
        showToast(`Assigned ${item.truckName} to Stall #${assignedSpot} on ${targetDateStr} and approved!`, 'success');
        onBookingUpdated?.();
      } catch (err: any) {
        showToast(err.message || 'Failed to approve booking', 'error');
      } finally {
        setActionInProgress(false);
      }
      return;
    }

    // Case 2: Dragging a confirmed booking to reschedule date
    if (item.type === 'confirmed_booking') {
      if (item.currentDate === targetDateStr) {
        return; // Dropped on same date
      }

      const desiredSpot = item.currentSpotNumber || 1;
      const isDesiredSpotFree = availableSpots.includes(desiredSpot);

      if (!isDesiredSpotFree) {
        // Find existing booking occupying that spot
        const existingBookings = bookingsByDate.get(targetDateStr) || [];
        const conflict = existingBookings.find(b => b.locationId === targetLocationId && b.parkingLocationNumber === desiredSpot);

        if (conflict) {
          setConflictDialog({
            draggedItem: item,
            targetDate: targetDateStr,
            targetSpotNumber: desiredSpot,
            conflictingBooking: conflict,
            availableSpots
          });
          return;
        }
      }

      // No conflict or automatically assign next available spot
      const spotToUse = isDesiredSpotFree ? desiredSpot : (availableSpots[0] || 1);
      setActionInProgress(true);

      try {
        await bookingRequestService.rescheduleBookingRequest(
          item.bookingId,
          targetDateStr,
          spotToUse,
          item.currentTimeSlot
        );

        audioChime.playApprovalChime();
        showToast(`Rescheduled ${item.truckName} to ${targetDateStr} (Stall #${spotToUse})`, 'success');
        onBookingUpdated?.();
      } catch (err: any) {
        showToast(err.message || 'Failed to reschedule booking', 'error');
      } finally {
        setActionInProgress(false);
      }
    }
  };

  // Resolve Drag-and-Drop Conflict Action
  const handleResolveConflict = async (chosenSpot: number) => {
    if (!conflictDialog) return;
    const { draggedItem: item, targetDate } = conflictDialog;
    setConflictDialog(null);
    setActionInProgress(true);

    try {
      await bookingRequestService.rescheduleBookingRequest(
        item.bookingId,
        targetDate,
        chosenSpot,
        item.currentTimeSlot
      );
      audioChime.playApprovalChime();
      showToast(`Rescheduled ${item.truckName} to ${targetDate} in open Stall #${chosenSpot}`, 'success');
      onBookingUpdated?.();
    } catch (err: any) {
      showToast(err.message || 'Failed to resolve conflict', 'error');
    } finally {
      setActionInProgress(false);
    }
  };

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      {/* Toast Notification Alert */}
      {toastMessage && (
        <div 
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-2xl shadow-xl border flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-200 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-900/95 border-emerald-700 text-emerald-100'
              : toastMessage.type === 'warning'
              ? 'bg-amber-900/95 border-amber-700 text-amber-100'
              : 'bg-rose-900/95 border-rose-700 text-rose-100'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-semibold">{toastMessage.text}</span>
          <button 
            type="button" 
            onClick={() => setToastMessage(null)}
            className="p-1 hover:opacity-75 text-white/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Title & Property Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Drag & Drop Availability Calendar
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Spot Allocation & Shifts
              </h2>
            </div>

            {/* Location Selector */}
            <div className="sm:pl-4 sm:border-l sm:border-slate-200 dark:sm:border-slate-800">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Selected Property
              </label>
              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="all">All Managed Properties ({locations.length})</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.maxTruckCapacity || loc.totalSpots || 4} spots)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Month Navigation & Pending Queue Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Shift filter */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setShiftFilter('all')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  shiftFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Shifts
              </button>
              <button
                type="button"
                onClick={() => setShiftFilter('lunch')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  shiftFilter === 'lunch'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ☀️ Lunch
              </button>
              <button
                type="button"
                onClick={() => setShiftFilter('dinner')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  shiftFilter === 'dinner'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🌙 Dinner
              </button>
            </div>

            {/* Month Navigator */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-2xl p-1 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-black text-slate-800 dark:text-slate-200 min-w-[130px] text-center">
                {monthName}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToday}
              className="px-3.5 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              Today
            </button>

            {/* Pending Requests Drawer Toggle */}
            <button
              type="button"
              onClick={() => setShowPendingDrawer(prev => !prev)}
              className={`px-4 py-2 rounded-2xl font-black text-xs flex items-center gap-2 border transition-all cursor-pointer ${
                showPendingDrawer
                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
              <span>Pending Queue ({pendingRequests.length})</span>
            </button>
          </div>
        </div>

        {/* Pending Requests Drag Shelf / Drawer */}
        {showPendingDrawer && (
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Drag-to-Approve Shelf
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Drag any food truck card directly onto a calendar date to assign a stall and approve immediately.
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                {pendingRequests.length} Pending
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
                No pending booking requests. All shift requests for this property are processed!
              </div>
            ) : (
              <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin">
                {pendingRequests.map(req => {
                  const loc = locations.find(l => l.id === req.locationId);
                  const truck = trucks[req.truckId];

                  return (
                    <div
                      key={req.id}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, {
                        type: 'pending_request',
                        bookingId: req.id,
                        truckId: req.truckId,
                        truckName: req.truckName || truck?.name || 'Food Truck',
                        locationId: req.locationId,
                        currentDate: req.targetDate,
                        currentTimeSlot: req.targetTimeSlot,
                        currentSpotNumber: req.parkingLocationNumber
                      })}
                      onDragEnd={handleDragEnd}
                      className="shrink-0 w-72 p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border-2 border-dashed border-amber-300 dark:border-amber-700/80 hover:border-amber-500 dark:hover:border-amber-400 shadow-xs cursor-grab active:cursor-grabbing transition-all group"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            <TruckIcon className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h4 className="text-xs font-black text-slate-900 dark:text-white truncate max-w-[150px]">
                              {req.truckName || truck?.name || 'Food Truck Operator'}
                            </h4>
                            <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block">
                              {truck?.cuisine || 'Gourmet Cuisine'}
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                          Pending
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-600 dark:text-slate-400 my-2 pt-2 border-t border-amber-200/60 dark:border-amber-800/40">
                        <div className="flex items-center gap-1">
                          <CalendarIcon className="w-3 h-3 text-slate-400" />
                          <span className="font-bold">{req.targetDate || 'Flexible'}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{req.targetTimeSlot || 'Lunch Shift'}</span>
                        </div>
                      </div>

                      {loc && selectedLocationId === 'all' && (
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 truncate mb-2">
                          <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                          <span className="truncate">{loc.name}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 group-hover:text-amber-600">
                        <span className="flex items-center gap-1">
                          <GripVertical className="w-3.5 h-3.5 text-amber-500" />
                          Drag onto date to approve
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Month Drag-and-Drop Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        {/* Days of Week Header */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-center text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 py-3">
          <span>Mon</span>
          <span>Tue</span>
          <span>Wed</span>
          <span>Thu</span>
          <span>Fri</span>
          <span className="text-indigo-600 dark:text-indigo-400">Sat</span>
          <span className="text-indigo-600 dark:text-indigo-400">Sun</span>
        </div>

        {/* 7-Column Day Cells Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80 min-h-[600px]">
          {calendarDays.map((dayItem) => {
            const isDropTarget = dragOverDate === dayItem.dateStr;
            const bookedCount = dayItem.bookings.length;
            const maxCap = dayItem.totalCapacity;
            const isFull = bookedCount >= maxCap;
            const isAvailable = bookedCount < maxCap;

            return (
              <div
                key={dayItem.dateStr}
                onDragOver={(e) => handleDragOver(e, dayItem.dateStr, dayItem.isPast)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, dayItem.dateStr, dayItem.isPast)}
                className={`min-h-[140px] p-2 sm:p-2.5 transition-all flex flex-col justify-between relative group ${
                  !dayItem.isCurrentMonth
                    ? 'bg-slate-50/40 dark:bg-slate-950/40 opacity-40'
                    : dayItem.isPast
                    ? 'bg-slate-50/20 dark:bg-slate-900/20 opacity-70'
                    : 'bg-white dark:bg-slate-900'
                } ${
                  dayItem.isToday
                    ? 'ring-2 ring-inset ring-amber-500/50 dark:ring-amber-400/40 bg-amber-500/5'
                    : ''
                } ${
                  isDropTarget && !dayItem.isPast
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/60 ring-2 ring-inset ring-indigo-500 shadow-inner'
                    : ''
                }`}
              >
                {/* Date Header & Stall Capacity Badge */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-xs font-black inline-flex items-center justify-center rounded-lg ${
                        dayItem.isToday
                          ? 'w-6 h-6 bg-amber-500 text-slate-950 shadow-xs'
                          : dayItem.isCurrentMonth
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400'
                      }`}
                    >
                      {dayItem.date.getDate()}
                    </span>

                    {/* Capacity Indicator Pill */}
                    {!dayItem.isPast && dayItem.isCurrentMonth && (
                      <span
                        className={`text-[9px] font-black px-1.5 py-0.5 rounded-full border ${
                          bookedCount === 0
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                            : isFull
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        }`}
                        title={`${bookedCount} of ${maxCap} parking spots occupied`}
                      >
                        {bookedCount}/{maxCap} spots
                      </span>
                    )}
                  </div>

                  {/* Drop Guide Ghost Overlay */}
                  {isDropTarget && !dayItem.isPast && (
                    <div className="p-2 rounded-xl bg-indigo-500/10 border-2 border-dashed border-indigo-500 text-center text-[10px] font-black text-indigo-600 dark:text-indigo-400 mb-2 animate-pulse">
                      + Drop here to assign
                    </div>
                  )}

                  {/* Confirmed Food Truck Bookings in this Date */}
                  <div className="space-y-1.5">
                    {dayItem.bookings.map((booking) => {
                      const truck = trucks[booking.truckId];
                      const spotNum = booking.parkingLocationNumber || 1;

                      return (
                        <div
                          key={booking.id}
                          draggable={!dayItem.isPast}
                          onDragStart={(e) => handleDragStart(e, {
                            type: 'confirmed_booking',
                            bookingId: booking.id,
                            truckId: booking.truckId,
                            truckName: booking.truckName || truck?.name || 'Food Truck',
                            locationId: booking.locationId,
                            currentDate: booking.targetDate,
                            currentTimeSlot: booking.targetTimeSlot,
                            currentSpotNumber: booking.parkingLocationNumber
                          })}
                          onDragEnd={handleDragEnd}
                          onClick={() => setInspectBooking({ booking, truck, location: locations.find(l => l.id === booking.locationId) })}
                          className={`p-2 rounded-xl border text-xs transition-all shadow-2xs cursor-pointer group/card bg-white dark:bg-slate-900 text-slate-900 dark:text-white ${
                            booking.status === 'approved' || (booking.status as string) === 'confirmed'
                              ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-emerald-500 hover:border-emerald-400'
                              : 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 hover:border-amber-400'
                          } ${!dayItem.isPast ? 'hover:-translate-y-0.5 active:cursor-grabbing' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 font-black text-[9px] border border-slate-200 dark:border-slate-700 shrink-0">
                              Stall #{spotNum}
                            </span>
                            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate">
                              {booking.targetTimeSlot ? formatTime12h(booking.targetTimeSlot) : '11:00 AM - 2:30 PM'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-bold truncate text-[11px] text-slate-900 dark:text-white">
                            <TruckIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="truncate">
                              {booking.truckName || truck?.name || 'Food Truck'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Add Empty Slot Trigger for admins */}
                {!dayItem.isPast && dayItem.isCurrentMonth && isAvailable && (
                  <div className="pt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 text-center block">
                      {maxCap - bookedCount} open stall{maxCap - bookedCount > 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Conflict Resolution Modal */}
      {conflictDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Stall Conflict Detected
                </h3>
                <p className="text-xs text-slate-500">
                  Stall #{conflictDialog.targetSpotNumber} is already occupied on {conflictDialog.targetDate}.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Moving Truck:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{conflictDialog.draggedItem.truckName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Occupying Truck:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">{conflictDialog.conflictingBooking.truckName}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Select an Open Stall on {conflictDialog.targetDate}:
              </label>
              {conflictDialog.availableSpots.length === 0 ? (
                <p className="text-xs text-rose-500 font-bold">
                  No other stalls are available on this date.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {conflictDialog.availableSpots.map(spot => (
                    <button
                      key={spot}
                      type="button"
                      onClick={() => handleResolveConflict(spot)}
                      className="py-2.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-black text-xs border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer"
                    >
                      Stall #{spot}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConflictDialog(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel Move
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect / Edit Booking Modal */}
      {inspectBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/20">
                  <TruckIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {inspectBooking.booking.truckName || inspectBooking.truck?.name || 'Food Truck'}
                  </h3>
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                    {inspectBooking.truck?.cuisine || 'Gourmet Cuisine'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectBooking(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                  Scheduled Date
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {inspectBooking.booking.targetDate}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                  Assigned Stall
                </span>
                <span className="font-black text-indigo-600 dark:text-indigo-400">
                  Stall #{inspectBooking.booking.parkingLocationNumber || 1}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                  Shift Timing
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {inspectBooking.booking.targetTimeSlot || 'Lunch Shift (11:00 - 14:30)'}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">
                  Property
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate block">
                  {inspectBooking.location?.name || 'Property Hub'}
                </span>
              </div>
            </div>

            {inspectBooking.truck?.email && (
              <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-400">
                <Mail className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>Operator Contact: {inspectBooking.truck.email}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={async () => {
                  const bId = inspectBooking.booking.id;
                  setInspectBooking(null);
                  try {
                    await bookingRequestService.updateBookingRequestStatus(bId, 'cancelled');
                    showToast('Booking cancelled and spot released.', 'warning');
                    onBookingUpdated?.();
                  } catch (e: any) {
                    showToast(e.message || 'Error cancelling booking', 'error');
                  }
                }}
                className="px-3.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel Shift
              </button>

              <button
                type="button"
                onClick={() => setInspectBooking(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LocationDragDropCalendar;
