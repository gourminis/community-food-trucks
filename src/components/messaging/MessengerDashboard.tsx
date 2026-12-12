import React from 'react';
import { UniversalLiveMessenger } from './UniversalLiveMessenger';
import { Truck } from '../../types';
import { useAuth } from '../../firebase';
import { ShieldAlert } from 'lucide-react';

export interface MessengerDashboardProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  initialChannelId?: string;
  className?: string;
}

// Restricted string keywords for hardcoded security interceptor
const RESTRICTED_ADMIN_KEYWORDS = ['owner', 'broadcast', 'truck to truck', 'vendor', 'admin'];

export function isRestrictedAdminChannel(item: any): boolean {
  if (!item) return false;
  const textToCheck = [
    typeof item === 'string' ? item : '',
    item?.id,
    item?.type,
    item?.name,
    item?.title,
    item?.truckName,
    item?.recipientName,
    item?.senderName,
    item?.groupName,
    item?.header
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return RESTRICTED_ADMIN_KEYWORDS.some((keyword) => textToCheck.includes(keyword));
}

export function MessengerDashboard({
  truck,
  allTrucks = [],
  initialChannelId,
  className = ''
}: MessengerDashboardProps) {
  // 1. DECLARE ACCESS CONTROLS AT TOP
  const { userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');
  const isFoodie = currentUserRole === 'foodie';

  // 2. HARDCODED STRING COMPLIANCE INTERCEPTOR FOR PROPS / INITIAL CHANNEL
  const isInitialChannelRestricted = isFoodie && isRestrictedAdminChannel(initialChannelId);

  // 3. OVERRIDE VISUAL SAFETY TRAP
  if (isInitialChannelRestricted) {
    return (
      <div className={`p-6 bg-slate-900 border border-red-500/30 rounded-2xl text-slate-100 flex flex-col items-center justify-center min-h-[450px] text-center ${className}`}>
        <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-red-500">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-base font-bold text-red-400 mb-2">
          Access Authorization Failure: Private Administrative Workspace.
        </h2>
        <p className="text-xs text-slate-400 max-w-md leading-relaxed mb-6">
          Your current foodie user profile does not hold clearance for administrative channels or vendor group workspaces. Access has been halted and logged.
        </p>
        <button
          onClick={() => {
            window.location.search = '';
          }}
          className="px-4 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition-colors cursor-pointer"
        >
          Return to Foodie Support Workspace
        </button>
      </div>
    );
  }

  // 4. UNIFIED LIVE MESSENGER INTERFACE
  return (
    <UniversalLiveMessenger
      truck={truck}
      allTrucks={allTrucks}
      initialTabType={isFoodie ? 'trucks' : 'all'}
      className={className}
    />
  );
}

export default MessengerDashboard;
