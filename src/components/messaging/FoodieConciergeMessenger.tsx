import React from 'react';
import { UniversalLiveMessenger } from './UniversalLiveMessenger';
import { Truck } from '../../types';

export interface FoodieConciergeMessengerProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  className?: string;
  isSidePanelMode?: boolean;
  onCloseSidePanel?: () => void;
}

/**
 * FoodieConciergeMessenger delegates directly to the flagship UniversalLiveMessenger
 * ensuring state-of-the-art chat architecture, full food truck discovery drawer,
 * submitted catering RFP negotiations, and two-step inline message & thread deletions.
 */
export function FoodieConciergeMessenger({
  truck,
  allTrucks = [],
  className = '',
}: FoodieConciergeMessengerProps) {
  return (
    <UniversalLiveMessenger
      truck={truck}
      allTrucks={allTrucks}
      initialTabType="trucks"
      className={className}
    />
  );
}

export default FoodieConciergeMessenger;
