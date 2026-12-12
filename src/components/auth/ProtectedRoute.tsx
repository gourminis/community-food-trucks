import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../firebase';
import { UserRole } from '../../types';
import { ShieldAlert, ArrowLeft, RefreshCw, KeyRound } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  pageTitle?: string;
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { currentUser, userProfile, role, isSuperAdmin, isLocationAdmin, isRealSuperAdmin, loading, setViewAsRole, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-3">
        <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs text-slate-500 font-medium">Verifying authorization credentials...</p>
      </div>
    );
  }

  // Not signed in at all -> redirect directly to auth portal with destination memory in 'next' query param & state
  if (!currentUser) {
    const destination = `${location.pathname}${location.search}`;
    const encodedDestination = encodeURIComponent(destination);
    return <Navigate to={`/auth?next=${encodedDestination}`} state={{ from: destination }} replace />;
  }

  // Suspended account check (Super Admins cannot be locked out of their own account)
  if (!isRealSuperAdmin && (userProfile?.isSuspended || userProfile?.status === 'suspended')) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center space-y-5">
        <div className="w-14 h-14 bg-rose-50 border border-rose-100 rounded-2xl flex items-center justify-center mx-auto text-rose-600 shadow-xs">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 mb-2">
            Account Suspended
          </span>
          <h2 className="text-xl font-bold text-slate-900">Your Account Access is Suspended</h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Your account (<strong className="font-semibold text-slate-900">{currentUser.email}</strong>) has been suspended by platform administration.
          </p>
          {userProfile?.suspensionReason && (
            <div className="mt-3 p-3 bg-rose-50/70 border border-rose-200/80 rounded-xl text-xs text-rose-900 font-medium">
              Reason: {userProfile.suspensionReason}
            </div>
          )}
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors w-full sm:w-auto justify-center"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Public Map
          </Link>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 text-white text-xs font-semibold rounded-xl hover:bg-rose-700 transition-colors w-full sm:w-auto justify-center cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Role validation
  if (allowedRoles && allowedRoles.length > 0) {
    let hasAccess = false;
    if (isSuperAdmin) {
      // Super Admin has universal access to all tiers
      hasAccess = true;
    } else if (allowedRoles.includes(role)) {
      hasAccess = true;
    } else if (allowedRoles.includes('location_admin') && isLocationAdmin) {
      hasAccess = true;
    }

    if (!hasAccess) {
      return (
        <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-amber-200 shadow-sm p-8 text-center space-y-5">
          <div className="w-14 h-14 bg-amber-50 border border-amber-100 rounded-2xl flex items-center justify-center mx-auto text-amber-600 shadow-xs">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 mb-2">
              Tier Permission Barrier
            </span>
            <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Your account (<strong className="font-semibold text-slate-900">{currentUser.email}</strong>) is currently categorized as <span className="font-semibold uppercase text-xs tracking-wider px-2 py-0.5 bg-slate-100 rounded-md text-slate-700">{role.replace('_', ' ')}</span>.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Required authorization tier: <strong className="font-medium text-slate-700">{allowedRoles.map(r => r.replace('_', ' ')).join(' or ')}</strong>.
            </p>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-left space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
              <span>RBAC Tier Separation Rules:</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600">
              <li><strong>Master Site Admin:</strong> Platform-wide master control.</li>
              <li><strong>Location Admin:</strong> Parking locations, amenities, capacity & logistics.</li>
              <li><strong>Food Truck Owner:</strong> Strict single-tenant access to their own truck.</li>
              <li><strong>Foodie Consumer:</strong> Public truck discovery, reviews, alerts & community feed only.</li>
            </ul>
          </div>

          {/* Role switcher for testing */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/portal"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors w-full sm:w-auto justify-center"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Return to My Portal
            </Link>
            {isRealSuperAdmin && (
              <button
                type="button"
                onClick={() => setViewAsRole(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors w-full sm:w-auto justify-center cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Exit View-As Mode & Restore Super Admin
              </button>
            )}
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
}
