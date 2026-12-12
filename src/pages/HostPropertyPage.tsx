import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Building2, 
  CheckCircle2, 
  ArrowLeft, 
  ShieldCheck, 
  CalendarCheck, 
  Users, 
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { HostLocationForm } from '../components/portal/HostLocationForm';

export function HostPropertyPage() {
  const navigate = useNavigate();
  const [registeredLocation, setRegisteredLocation] = useState<any | null>(null);

  const handleSuccess = (locationResult: any) => {
    setRegisteredLocation(locationResult);
  };

  return (
    <div className="w-full max-w-4xl mx-auto py-6 sm:py-10 px-4">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white mb-6 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Starting Portal</span>
      </button>

      {/* Header Banner */}
      <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
        <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto border border-emerald-300/40">
          <Building2 className="w-7 h-7" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
          Host Trucks at Your Property
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Activate your office park, apartment complex, retail center, or church lot with rotating, high-quality local food trucks.
        </p>
      </div>

      {/* 3 Core Benefits */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-2">
          <div className="p-2 w-fit rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Zero Cost to Property</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Free onboarding and automated scheduling. Trucks manage their own permits and power.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-2">
          <div className="p-2 w-fit rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Fully Vetted & Insured</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Every vendor is required to maintain active health department permits and general liability insurance.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-2">
          <div className="p-2 w-fit rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
            <Users className="w-4 h-4" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">Tenant & Community Perk</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Delight employees and residents with fresh culinary options right in your parking lot.
          </p>
        </div>
      </div>

      {/* Success Notification if submitted */}
      {registeredLocation ? (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-3xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            Property Registration Received!
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
            Thank you for registering <strong className="text-slate-900 dark:text-white">{registeredLocation.name || 'your property'}</strong>. Our scheduling team will review parking parameters and begin coordinating rotation schedules.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/locations')}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Explore Current Participating Locations
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Return to Starting Portal
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <HostLocationForm 
            onSubmitSuccess={handleSuccess}
            onCancel={() => navigate('/')}
          />
        </div>
      )}
    </div>
  );
}
