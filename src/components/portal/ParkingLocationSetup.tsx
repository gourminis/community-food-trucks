import React from 'react';
import { X } from 'lucide-react';
import { Location } from '../../types';
import { UnifiedLocationManager } from '../locations/UnifiedLocationManager';

export interface ParkingLocationSetupProps {
  locationId?: string;
  initialSpotNumber?: number;
  initialTab?: 'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation';
  onSaved?: (updatedLocation: Location) => void;
  onClose?: () => void;
}

export function ParkingLocationSetup({
  locationId,
  initialTab = 'stalls',
  onSaved,
  onClose
}: ParkingLocationSetupProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          title="Close Modal"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <UnifiedLocationManager
        initialLocationId={locationId}
        initialTab={initialTab}
        onSaved={onSaved}
      />
    </div>
  );
}

export default ParkingLocationSetup;
