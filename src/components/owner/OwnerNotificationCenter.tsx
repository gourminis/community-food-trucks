import React from 'react';
import { NotificationBell } from '../notifications/NotificationBell';
import { CateringNotification } from '../../services/notificationService';

export interface OwnerNotificationCenterProps {
  truckId?: string;
  onSelectRequest?: (requestId: string) => void;
  onSelectAwardedInvoice?: (requestId: string) => void;
  onSelectCancellation?: (requestId: string) => void;
  onSelectNotification?: (notification: CateringNotification) => void;
  onNavigateToTab?: (
    tab: string,
    context?: { requestId?: string; openCancellationModal?: boolean }
  ) => void;
}

export function OwnerNotificationCenter({
  truckId = 'truck-1',
  onSelectRequest,
  onSelectAwardedInvoice,
  onSelectCancellation,
  onSelectNotification,
  onNavigateToTab
}: OwnerNotificationCenterProps) {
  return (
    <NotificationBell
      recipientId={truckId}
      role="owner"
      variant="pill"
      onSelectRequest={onSelectRequest}
      onSelectAwardedInvoice={onSelectAwardedInvoice}
      onSelectCancellation={onSelectCancellation}
      onSelectNotification={onSelectNotification}
      onNavigateToTab={onNavigateToTab}
    />
  );
}

