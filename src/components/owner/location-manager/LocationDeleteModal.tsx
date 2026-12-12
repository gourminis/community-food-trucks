import React, { useState } from 'react';
import { AlertTriangle, Archive, Trash2, X, RefreshCw, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Location } from '../../../types';
import { locationService } from '../../../services/locationService';

interface LocationDeleteModalProps {
  location: Location | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function LocationDeleteModal({ location, onClose, onSuccess }: LocationDeleteModalProps) {
  const [deleteMode, setDeleteMode] = useState<'archive' | 'purge'>('archive');
  const [confirmInput, setConfirmInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!location) return null;

  const handleExecute = async () => {
    setError(null);
    setLoading(true);

    try {
      if (deleteMode === 'archive') {
        await locationService.archiveLocation(location.id);
        onSuccess(`"${location.name}" has been safely archived and hidden from public search.`);
        onClose();
      } else {
        if (confirmInput.trim().toUpperCase() !== 'DELETE') {
          setError('Please type DELETE in capital letters to confirm permanent purge.');
          setLoading(false);
          return;
        }
        const res = await locationService.deleteLocationAndPurge(location.id);
        onSuccess(`Permanently purged "${location.name}" and cascade-deleted ${res.schedulesDeleted} schedules and ${res.bookingRequestsDeleted} bookings.`);
        onClose();
      }
    } catch (err: any) {
      console.error('Delete/Archive location failed:', err);
      setError(err.message || 'Operation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              deleteMode === 'archive' ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/50' : 'bg-rose-100 text-rose-600 dark:bg-rose-950/50'
            }`}>
              {deleteMode === 'archive' ? <Archive className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {deleteMode === 'archive' ? 'Archive Hub Location' : 'Permanently Purge Hub'}
              </h3>
              <p className="text-xs text-slate-500 truncate max-w-xs">{location.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-xs">
          {/* Choice Segmented Control */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setDeleteMode('archive');
                setError(null);
              }}
              className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                deleteMode === 'archive'
                  ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-xs font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Archive className="w-4 h-4" />
              <span>Archive (Soft)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteMode('purge');
                setError(null);
              }}
              className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                deleteMode === 'purge'
                  ? 'bg-white dark:bg-slate-700 text-rose-700 dark:text-rose-300 shadow-xs font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>Purge (Permanent)</span>
            </button>
          </div>

          {deleteMode === 'archive' ? (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-4 text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Recommended: Safe Archival</span>
              </div>
              <p className="leading-relaxed">
                Archiving removes <strong>{location.name}</strong> from the public diner discovery app and prevents new food truck bookings, but safely preserves all historical receipts, shifts, and financial reports. You can restore this location at any time.
              </p>
            </div>
          ) : (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 rounded-2xl p-4 text-rose-900 dark:text-rose-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Permanent Database Cascade</span>
              </div>
              <p className="leading-relaxed">
                This will permanently delete the location record from Firestore and cascade-delete all linked schedules, shift bookings, and booking requests. This cannot be undone.
              </p>
              <div className="pt-2">
                <label className="block text-[11px] font-bold text-rose-800 dark:text-rose-300 mb-1">
                  Type <span className="font-mono font-black text-rose-950 dark:text-white bg-rose-200/60 dark:bg-rose-900/60 px-1 py-0.5 rounded">DELETE</span> to confirm:
                </label>
                <input
                  type="text"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder="DELETE"
                  className="w-full bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExecute}
            disabled={loading || (deleteMode === 'purge' && confirmInput.trim().toUpperCase() !== 'DELETE')}
            className={`px-5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              deleteMode === 'archive'
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : 'bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 disabled:cursor-not-allowed'
            }`}
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : deleteMode === 'archive' ? (
              <>
                <Archive className="w-3.5 h-3.5" />
                <span>Archive Hub</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Permanently Purge</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
