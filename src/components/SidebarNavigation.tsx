import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  MapPin,
  Truck,
  Receipt,
  Settings,
  ShieldCheck,
  Calendar,
  Radio,
  Sparkles
} from 'lucide-react';

export interface SidebarLinkItem {
  title: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  exact?: boolean;
}

export const sidebarNavigationMatrix: SidebarLinkItem[] = [
  {
    title: 'Overview',
    path: '/portal',
    icon: LayoutDashboard,
    exact: true
  },
  {
    title: 'Wallet & Billing',
    path: '/billing',
    icon: Wallet,
    badge: 'PCI Vault'
  },
  {
    title: 'Schedules & Events',
    path: '/locations',
    icon: Calendar
  },
  {
    title: 'Parking Locations',
    path: '/locations',
    icon: MapPin
  },
  {
    title: 'Fleet Trucks',
    path: '/trucks',
    icon: Truck
  },
  {
    title: 'Financial Ledger',
    path: '/portal/ledger',
    icon: Receipt
  },
  {
    title: 'Community Feed',
    path: '/community',
    icon: Radio
  },
  {
    title: 'Marketplace Hub',
    path: '/marketplace',
    icon: Sparkles
  },
  {
    title: 'Account Settings',
    path: '/portal?tab=settings',
    icon: Settings
  }
];

export interface SidebarNavigationProps {
  className?: string;
  collapsed?: boolean;
  onSelectPath?: (path: string) => void;
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  className = '',
  collapsed = false,
  onSelectPath
}) => {
  const location = useLocation();

  return (
    <aside
      className={`bg-slate-900 border-r border-slate-800 text-slate-200 flex flex-col justify-between p-3 ${
        collapsed ? 'w-20' : 'w-64'
      } ${className}`}
    >
      <div className="space-y-4">
        {/* Header Branding */}
        <div className="flex items-center gap-3 px-3 py-2 border-b border-slate-800 pb-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-emerald-500 flex items-center justify-center text-white font-black shadow-md shrink-0">
            <Wallet className="w-5 h-5 text-white" />
          </div>
          {!collapsed && (
            <div>
              <h2 className="font-black text-sm text-white tracking-tight leading-none">
                Bellevue Fleet
              </h2>
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                Vendor Hub
              </span>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {sidebarNavigationMatrix.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? location.pathname === item.path
              : location.pathname.startsWith(item.path);

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => onSelectPath && onSelectPath(item.path)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all group ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                } ${collapsed ? 'justify-center' : ''}`}
                title={item.title}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                {!collapsed && (
                  <span className="flex-1 truncate">{item.title}</span>
                )}
                {!collapsed && item.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Security Badge */}
      {!collapsed && (
        <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-[11px] text-slate-400 space-y-1 mt-6">
          <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>PCI-DSS Compliant</span>
          </div>
          <p className="text-[10px] opacity-75">
            Encrypted off-session bank & card vault routing.
          </p>
        </div>
      )}
    </aside>
  );
};

export default SidebarNavigation;
