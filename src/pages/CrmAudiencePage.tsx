import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, Users, Mail, Sparkles, Zap, BarChart3 } from 'lucide-react';
import { useAuth } from '../firebase';
import { MasterCrmMarketingConsole } from '../components/admin/MasterCrmMarketingConsole';

export function CrmAudiencePage() {
  const { userProfile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
        <div className="animate-pulse flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-amber-500 animate-spin" />
          <span>Authenticating Admin CRM Portal...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16 font-sans">
      {/* Top Navbar Header */}
      <div className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link
              to="/admin"
              className="flex items-center space-x-2 text-slate-400 hover:text-white transition text-xs font-semibold bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Admin Portal</span>
            </Link>
            <div className="h-4 w-px bg-slate-800" />
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              <span className="font-bold text-white text-base">CRM & Audience Management Console</span>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs text-slate-400">
            <span className="hidden sm:inline">LoggedIn: <strong className="text-white">{userProfile?.email || 'gourminis@gmail.com'}</strong></span>
            <span className="bg-amber-500/20 text-amber-400 border border-amber-500/40 px-2.5 py-1 rounded-full font-bold">
              SUPER ADMIN
            </span>
          </div>
        </div>
      </div>

      {/* Main CRM Console Component */}
      <main className="pt-6">
        <MasterCrmMarketingConsole />
      </main>
    </div>
  );
}
