import React, { useState, useEffect, useMemo } from 'react';
import { Trash2, Calendar, MapPin, AlertTriangle, Plus, Sparkles, Filter, CheckCircle2, Ban, Layers, RefreshCw } from 'lucide-react';
import { ShiftSchedule, Location } from '../../types';
import { shiftScheduleService } from '../../services/shiftScheduleService';
import { SpotManagementCalendar } from './SpotManagementCalendar';

interface SpotManagementProps {
  locationId?: string;
  locations?: Location[];
  onNavigateToShiftCoordinator?: () => void;
}

export const SpotManagement: React.FC<SpotManagementProps> = ({ 
  locationId = 'all', 
  locations = [],
  onNavigateToShiftCoordinator 
}) => {
  const [selectedFilterLoc, setSelectedFilterLoc] = useState<string>(locationId);
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Keep filter in sync if prop changes
  useEffect(() => {
    setSelectedFilterLoc(locationId);
  }, [locationId]);

  // Subscribe to real-time shift schedules
  useEffect(() => {
    setLoading(true);
    const targetLoc = selectedFilterLoc === 'all' ? '' : selectedFilterLoc;
    const unsub = shiftScheduleService.subscribeShiftSchedules(targetLoc, (data) => {
      if (selectedFilterLoc && selectedFilterLoc !== 'all') {
        setSchedules(data.filter(s => s.locationId === selectedFilterLoc));
      } else {
        setSchedules(data);
      }
      setLoading(false);
    }, (err) => {
      console.error('Error loading shift schedules:', err);
      setLoading(false);
    });
    return () => unsub();
  }, [selectedFilterLoc]);

  const locationsMap = useMemo(() => {
    const map = new Map<string, string>();
    locations.forEach(l => map.set(l.id, l.name));
    return map;
  }, [locations]);

  // Metrics
  const stats = useMemo(() => {
    const total = schedules.length;
    const available = schedules.filter(s => s.isAvailable && s.status === 'available').length;
    const blocked = schedules.filter(s => !s.isAvailable || s.status === 'blocked').length;
    const uniqueDates = new Set(schedules.map(s => s.date)).size;
    return { total, available, blocked, uniqueDates };
  }, [schedules]);

  // Filtered list for table/cards
  const filteredSchedules = useMemo(() => {
    return schedules.filter(s => {
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matchesName = (s.shiftName || '').toLowerCase().includes(q);
        const matchesDate = (s.date || '').includes(q);
        const matchesStall = `bay #${s.stallNumber}`.toLowerCase().includes(q) || `stall #${s.stallNumber}`.toLowerCase().includes(q);
        const locName = (locationsMap.get(s.locationId) || '').toLowerCase();
        if (!matchesName && !matchesDate && !matchesStall && !locName.includes(q)) return false;
      }
      return true;
    });
  }, [schedules, searchTerm, locationsMap]);

  // Delete single schedule block
  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to purge this spot schedule block?')) {
      await shiftScheduleService.deleteShiftSchedulesBatch([id]);
    }
  };

  // Toggle single spot availability
  const handleToggleAvailability = async (schedule: ShiftSchedule) => {
    await shiftScheduleService.updateSpotAvailability(schedule.id, !schedule.isAvailable);
  };

  // Bulk toggle for a specific date
  const handleBulkToggleDate = async (dateStr: string, setAvailable: boolean) => {
    const matching = schedules.filter(s => s.date === dateStr);
    if (matching.length === 0) return;
    for (const item of matching) {
      await shiftScheduleService.updateSpotAvailability(item.id, setAvailable);
    }
  };

  // Bulk purge all blocked spots
  const handlePurgeBlockedSpots = async () => {
    const blockedIds = schedules.filter(s => !s.isAvailable || s.status === 'blocked').map(s => s.id);
    if (blockedIds.length === 0) {
      alert('No blocked spots to purge.');
      return;
    }
    if (window.confirm(`Are you sure you want to permanently purge all ${blockedIds.length} blocked spot(s)?`)) {
      setIsDeleting(true);
      try {
        await shiftScheduleService.deleteShiftSchedulesBatch(blockedIds);
      } finally {
        setIsDeleting(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Location Hub Filter */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-black uppercase tracking-wider border border-indigo-500/30">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Master Inventory & Availability</span>
          </div>
          <h2 className="text-2xl font-black text-white">Defined Bookable Spots</h2>
          <p className="text-xs text-slate-300 max-w-xl font-medium">
            Review, block/unblock, and purge operating shifts created via the Shift Coordinator. Food trucks can only book dates and spots managed here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {locations.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-800/90 border border-slate-700 p-1.5 rounded-2xl">
              <MapPin className="w-4 h-4 text-amber-400 ml-2" />
              <select
                value={selectedFilterLoc}
                onChange={(e) => setSelectedFilterLoc(e.target.value)}
                className="bg-transparent text-xs font-bold text-white pr-4 focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-slate-900 text-white">All Regional Hubs</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id} className="bg-slate-900 text-white">
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {onNavigateToShiftCoordinator && (
            <button
              type="button"
              onClick={onNavigateToShiftCoordinator}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black rounded-2xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Shift Coordinator</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-1">
            Total Shift Spots
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {stats.total}
          </div>
          <span className="text-[11px] text-slate-500 font-medium">Across {stats.uniqueDates} dates</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider block mb-1">
            🟢 Active Bookable
          </span>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {stats.available}
          </div>
          <span className="text-[11px] text-slate-500 font-medium">Open for trucks to book</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <span className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400 tracking-wider block mb-1">
            🚫 Blocked / Closed
          </span>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
            {stats.blocked}
          </div>
          <span className="text-[11px] text-slate-500 font-medium">Holidays / maintenance</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
          <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-1">
            Actions
          </span>
          <button
            type="button"
            disabled={stats.blocked === 0 || isDeleting}
            onClick={handlePurgeBlockedSpots}
            className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Purge Blocked ({stats.blocked})</span>
          </button>
        </div>
      </div>

      {/* Empty State Banner if No Shifts Created */}
      {!loading && schedules.length === 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-3xl p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto font-black">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-black text-amber-900 dark:text-amber-200">
              No Bookable Spots Created Yet
            </h3>
            <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
              Currently all dates are restricted from booking. Location managers must first create operating shifts (hours, stalls, and rates) using the Shift Coordinator feature.
            </p>
          </div>
          {onNavigateToShiftCoordinator && (
            <button
              type="button"
              onClick={onNavigateToShiftCoordinator}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-2xl shadow-md transition-all inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Launch Shift Coordinator</span>
            </button>
          )}
        </div>
      )}

      {/* Calendar View */}
      <SpotManagementCalendar 
        schedules={schedules} 
        locations={locations}
        onToggle={handleToggleAvailability}
        onBulkToggleDate={handleBulkToggleDate}
      />

      {/* List View with Search & Quick Filters */}
      <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Inventory Detail List ({filteredSchedules.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Granular view of all created stalls and operational shifts
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search date, stall, shift..."
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />
            <span>Loading defined spot schedules...</span>
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            {searchTerm ? 'No spot schedules match your search query.' : 'No spot schedules available.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredSchedules.map(s => {
              const locName = locationsMap.get(s.locationId) || 'Regional Hub';
              const isOpen = s.isAvailable && s.status === 'available';

              return (
                <div 
                  key={s.id} 
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    isOpen 
                      ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300' 
                      : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg uppercase tracking-wider ${
                        isOpen
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      }`}>
                        {isOpen ? '🟢 Available' : '🚫 Blocked'}
                      </span>

                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {s.date}
                      </span>
                    </div>

                    <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Bay #{s.stallNumber} • {s.shiftName}
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{locName}</span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-700/60 font-semibold">
                      <span>{s.startTime} – {s.endTime}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {s.dailyFee ? `$${s.dailyFee.toFixed(2)}/day` : 'Standard Rate'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700/60">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(s)}
                      className={`text-xs font-bold px-3 py-1 rounded-xl transition-colors cursor-pointer ${
                        isOpen
                          ? 'text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                          : 'text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                      }`}
                    >
                      {isOpen ? 'Block Spot' : 'Set Available'}
                    </button>

                    <button 
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-xl transition-colors cursor-pointer"
                      title="Purge / Delete Spot"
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
    </div>
  );
};
