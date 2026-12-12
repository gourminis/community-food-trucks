import React, { useState } from 'react';
import { ScheduleConflict, formatTimeString } from '../../utils/scheduleConflictChecker';
import { Schedule } from '../../types';
import { AlertTriangle, Clock, MapPin, Edit2, Trash2, ChevronDown, ChevronUp, ShieldAlert, ArrowRight } from 'lucide-react';

interface ScheduleConflictAlertProps {
  conflicts: ScheduleConflict[];
  onEditSchedule: (schedule: Schedule) => void;
  onDeleteSchedule: (scheduleId: string) => void;
}

export const ScheduleConflictAlert: React.FC<ScheduleConflictAlertProps> = ({
  conflicts,
  onEditSchedule,
  onDeleteSchedule
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  if (!conflicts || conflicts.length === 0) {
    return null;
  }

  const criticalCount = conflicts.filter(c => c.severity === 'critical').length;

  return (
    <div className="bg-rose-50 border-2 border-rose-300 rounded-xl shadow-md overflow-hidden transition-all duration-200">
      {/* ALERT BANNER HEADER */}
      <div className="p-4 bg-gradient-to-r from-rose-100 via-rose-50 to-amber-50 border-b border-rose-200 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-rose-600 text-white rounded-lg shadow-xs animate-bounce">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm sm:text-base font-extrabold text-rose-900 flex items-center gap-1.5">
                <span>Automated Schedule Conflict Checker:</span>
                <span className="underline decoration-rose-400">
                  {conflicts.length} Overlapping Booking{conflicts.length > 1 ? 's' : ''} Detected
                </span>
              </h4>
              {criticalCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-600 text-white shadow-2xs">
                  {criticalCount} Impossible Multi-Location
                </span>
              )}
            </div>
            <p className="text-xs text-rose-700 mt-0.5">
              Your truck has overlapping time commitments on the same date. Resolve conflicts below to prevent double-booking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-800 hover:text-rose-950 bg-white/80 hover:bg-white border border-rose-200 rounded-md transition-colors cursor-pointer"
          >
            <span>{isCollapsed ? `Show Details (${conflicts.length})` : 'Collapse'}</span>
            {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* DETAILED CONFLICT LIST */}
      {!isCollapsed && (
        <div className="p-4 space-y-3 divide-y divide-rose-200/60">
          {conflicts.map((conflict, index) => {
            const formattedDate = new Date(`${conflict.date}T00:00:00`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            });

            return (
              <div key={conflict.id} className={index > 0 ? 'pt-3' : ''}>
                <div className="bg-white border border-rose-200 rounded-lg p-3.5 shadow-2xs space-y-3">
                  {/* CONFLICT HEADER */}
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-slate-900 text-white text-xs font-bold rounded">
                        {formattedDate}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 ${
                        conflict.severity === 'critical'
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        <AlertTriangle className="h-3 w-3" />
                        <span>
                          {conflict.severity === 'critical'
                            ? 'Critical: Different Locations'
                            : 'Double-Booking: Same Location'}
                        </span>
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-rose-700 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-rose-500" />
                      <span>
                        Overlap Window: <strong>{conflict.overlapStartTime} – {conflict.overlapEndTime}</strong> ({conflict.overlapMinutes} mins)
                      </span>
                    </div>
                  </div>

                  {/* OVERLAPPING BOOKINGS COMPARISON CARDS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* BOOKING A */}
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex flex-col justify-between space-y-2">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Booking A
                          </span>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {formatTimeString(conflict.bookingA.startTime)} – {formatTimeString(conflict.bookingA.endTime)}
                          </span>
                        </div>
                        <h5 className="text-xs font-bold text-slate-900 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                          <span className="truncate">{conflict.locationA?.name || 'Location A'}</span>
                        </h5>
                        <p className="text-[11px] text-slate-500 pl-4 truncate">
                          {conflict.locationA?.address || 'Address unlisted'}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                        <span className="text-[10px] text-slate-400">
                          ID: {conflict.bookingA.id.slice(0, 8)}...
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditSchedule(conflict.bookingA)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>Edit Stop A</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* BOOKING B */}
                    <div className="p-3 bg-rose-50/50 border border-rose-200 rounded-md flex flex-col justify-between space-y-2">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                            Booking B (Conflicting)
                          </span>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                            {formatTimeString(conflict.bookingB.startTime)} – {formatTimeString(conflict.bookingB.endTime)}
                          </span>
                        </div>
                        <h5 className="text-xs font-bold text-slate-900 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                          <span className="truncate">{conflict.locationB?.name || 'Location B'}</span>
                        </h5>
                        <p className="text-[11px] text-slate-500 pl-4 truncate">
                          {conflict.locationB?.address || 'Address unlisted'}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-rose-200 flex items-center justify-between">
                        <span className="text-[10px] text-slate-400">
                          ID: {conflict.bookingB.id.slice(0, 8)}...
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditSchedule(conflict.bookingB)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 rounded border border-slate-300 transition-colors cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>Edit Stop B</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete conflicting stop at ${conflict.locationB?.name || 'Location'} to resolve this conflict?`)) {
                                onDeleteSchedule(conflict.bookingB.id);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-700 bg-rose-100 hover:bg-rose-200 rounded border border-rose-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete Stop B</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* EXPLANATION NOTE */}
                  <div className="p-2 bg-amber-50/80 border border-amber-200 rounded text-xs text-amber-900 flex items-start gap-2">
                    <ArrowRight className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                    <p className="leading-tight">
                      <strong>Recommended Resolution:</strong> Adjust the start/end time of either stop, or delete one booking if the truck was scheduled by mistake.
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
