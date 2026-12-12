import React, { useState, useEffect } from 'react';
import { 
  Zap, Plus, Truck, FileText, BarChart3, UtensilsCrossed, 
  Calculator, Shield, X, Sparkles, ChevronUp, DollarSign
} from 'lucide-react';

export interface AdminQuickActionsFloatingMenuProps {
  onNavigateTab: (tabId: string) => void;
  onOpenCreateTruckModal?: () => void;
}

export const AdminQuickActionsFloatingMenu: React.FC<AdminQuickActionsFloatingMenuProps> = ({
  onNavigateTab,
  onOpenCreateTruckModal
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Keyboard shortcut listener: Alt + A or Ctrl + Space
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.key.toLowerCase() === 'a') || (e.ctrlKey && e.code === 'Space')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const quickActions = [
    {
      id: 'add-truck',
      label: 'Add New Food Truck',
      shortDesc: 'Create new truck profile & assign owner',
      icon: <Truck className="w-4 h-4 text-amber-400" />,
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      action: () => {
        if (onOpenCreateTruckModal) {
          onOpenCreateTruckModal();
        } else {
          onNavigateTab('trucks');
        }
        setIsOpen(false);
      }
    },
    {
      id: 'generate-invoice',
      label: 'Generate Invoice & Ledger',
      shortDesc: 'Create vendor payout or Stripe vault transfer',
      icon: <DollarSign className="w-4 h-4 text-emerald-400" />,
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      action: () => {
        onNavigateTab('ledger');
        setIsOpen(false);
      }
    },
    {
      id: 'view-analytics',
      label: 'View Traffic Analytics',
      shortDesc: 'SEO search impressions & visitor telemetry',
      icon: <BarChart3 className="w-4 h-4 text-sky-400" />,
      badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
      action: () => {
        onNavigateTab('analytics');
        setIsOpen(false);
      }
    },
    {
      id: 'catering-dispatch',
      label: 'Catering RFP Dispatch',
      shortDesc: 'Review active event bids & proposals',
      icon: <UtensilsCrossed className="w-4 h-4 text-rose-400" />,
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
      action: () => {
        onNavigateTab('catering');
        setIsOpen(false);
      }
    },
    {
      id: 'tax-diagnostic',
      label: 'Run WA DOR Tax Diagnostic',
      shortDesc: 'Department of Revenue rate sync report',
      icon: <Calculator className="w-4 h-4 text-purple-400" />,
      badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      action: () => {
        onNavigateTab('tax-diagnostic');
        setIsOpen(false);
      }
    },
    {
      id: 'user-rbac',
      label: 'User RBAC Directory',
      shortDesc: 'Audit role permissions & accounts',
      icon: <Shield className="w-4 h-4 text-indigo-400" />,
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
      action: () => {
        onNavigateTab('users');
        setIsOpen(false);
      }
    }
  ];

  return (
    <div className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-[70] flex flex-col items-end print:hidden">
      {/* Expanded Speed Dial Menu */}
      {isOpen && (
        <div className="mb-3 space-y-2 max-w-xs w-72 sm:w-80 bg-slate-900/95 backdrop-blur-md border border-slate-800 p-3 rounded-2xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 px-1">
            <div className="flex items-center space-x-1.5">
              <Zap className="w-4 h-4 text-amber-400 animate-pulse" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">Quick Actions</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Alt + A</span>
          </div>

          <div className="space-y-1.5">
            {quickActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={act.action}
                className="w-full p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 rounded-xl transition text-left cursor-pointer flex items-center justify-between group shadow-xs"
              >
                <div className="flex items-center space-x-2.5 truncate">
                  <div className={`p-2 rounded-lg border ${act.badgeColor} shrink-0`}>
                    {act.icon}
                  </div>
                  <div className="truncate">
                    <span className="text-xs font-bold text-slate-100 group-hover:text-amber-400 transition block truncate">
                      {act.label}
                    </span>
                    <span className="text-[10px] text-slate-400 block truncate">
                      {act.shortDesc}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Floating Action Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`px-4 py-3 rounded-2xl font-bold transition-all shadow-2xl flex items-center space-x-2 cursor-pointer border ${
          isOpen
            ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 shadow-rose-600/30'
            : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400 shadow-amber-500/30 ring-4 ring-amber-500/10'
        }`}
        title="Quick Actions Menu (Alt + A)"
      >
        {isOpen ? (
          <>
            <X className="w-5 h-5" />
            <span className="text-xs">Close Menu</span>
          </>
        ) : (
          <>
            <Zap className="w-5 h-5 text-slate-950" />
            <span className="text-xs font-black uppercase tracking-wide hidden sm:inline">Quick Actions</span>
            <span className="px-1.5 py-0.5 bg-slate-950/20 rounded text-[10px] font-mono text-slate-950">Alt+A</span>
          </>
        )}
      </button>
    </div>
  );
};
