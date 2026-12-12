import React from 'react';
import { UniversalLiveMessenger } from '../messaging/UniversalLiveMessenger';
import { Truck } from '../../types';

export interface OwnerMessagingHubTabProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  initialRecipientEmail?: string;
  initialRecipientName?: string;
  initialRecipientId?: string;
  initialRecipientAvatar?: string;
  initialConvId?: string;
  initialTabType?: 'all' | 'foodies' | 'vendors' | 'broadcast';
  onNavigateToFollowers?: () => void;
}

export function OwnerMessagingHubTab({
  truck,
  allTrucks = [],
  initialRecipientEmail,
  initialRecipientName,
  initialRecipientId,
  initialRecipientAvatar,
  initialConvId,
  initialTabType = 'all',
  onNavigateToFollowers
}: OwnerMessagingHubTabProps) {
  const mappedTab =
    initialTabType === 'broadcast' || initialTabType === 'vendors'
      ? 'groups'
      : initialTabType === 'foodies'
      ? 'foodies'
      : 'all';

  return (
    <UniversalLiveMessenger
      truck={truck}
      allTrucks={allTrucks}
      initialRecipientEmail={initialRecipientEmail}
      initialRecipientName={initialRecipientName}
      initialRecipientId={initialRecipientId}
      initialRecipientAvatar={initialRecipientAvatar}
      initialConvId={initialConvId}
      initialTabType={mappedTab}
      onNavigateToFollowers={onNavigateToFollowers}
    />
  );
}
