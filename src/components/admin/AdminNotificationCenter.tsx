import React from 'react';
import { NotificationBell } from '../notifications/NotificationBell';

export interface AdminNotificationCenterProps {
  onSelectCateringRequest?: (requestId: string) => void;
  onSelectCancellation?: (requestId: string) => void;
  onSelectUserJoin?: (userId?: string, email?: string) => void;
  onNavigateToTab?: (tab: string, context?: { requestId?: string; userId?: string }) => void;
}

export function AdminNotificationCenter({
  onSelectCateringRequest,
  onSelectCancellation,
  onSelectUserJoin,
  onNavigateToTab
}: AdminNotificationCenterProps) {
  return (
    <NotificationBell
      role="super_admin"
      variant="pill"
      onSelectCateringRequest={onSelectCateringRequest}
      onSelectCancellation={onSelectCancellation}
      onSelectUserJoin={onSelectUserJoin}
      onNavigateToTab={onNavigateToTab}
    />
  );
}

