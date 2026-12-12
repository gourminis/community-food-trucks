import React from 'react';
import { Location } from '../../types';
import { UnifiedLocationManager } from '../locations/UnifiedLocationManager';

export interface LocationManagerProps {
  initialLocationId?: string;
  onSaved?: (location: Location) => void;
}

export function LocationManager({ initialLocationId, onSaved }: LocationManagerProps) {
  return (
    <UnifiedLocationManager
      initialLocationId={initialLocationId}
      onSaved={onSaved}
    />
  );
}

export default LocationManager;
