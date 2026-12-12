import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { 
  Tag, ArrowLeft, QrCode, Shield, CheckCircle2, AlertCircle, Sparkles, ChevronRight
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase';
import { Truck } from '../types';
import { truckService } from '../services/truckService';
import { KitchenLabelStudio } from '../components/trucks/KitchenLabelStudio';
import { CustomLabelDesigner } from '../components/trucks/CustomLabelDesigner';
import {
  detectTextOverflow,
  fitTextToContainer,
  calculateFittedFontSize,
  autoReduceFontSizeToFit,
  useAutoFitText,
  AutoFitLabelText,
  type AutoFitOptions,
  type FitTextResult
} from '../utils/labelAutoscale';

// Exported utility functions for LabelStudioPage
export {
  detectTextOverflow,
  fitTextToContainer,
  calculateFittedFontSize,
  autoReduceFontSizeToFit,
  useAutoFitText,
  AutoFitLabelText,
  type AutoFitOptions,
  type FitTextResult
};

export function LabelStudioPage() {
  const { currentUser, isSuperAdmin } = useAuth();
  const navigate = useNavigate();

  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [studioMode, setStudioMode] = useState<'standard' | 'designer'>('standard');

  // Load trucks owned strictly by the logged-in user (or all trucks if super admin)
  useEffect(() => {
    async function loadOwnerTrucks() {
      if (!currentUser) return;
      try {
        let loadedTrucks: Truck[] = [];
        if (isSuperAdmin) {
          loadedTrucks = await truckService.getAllTrucks();
        } else {
          loadedTrucks = await truckService.getTrucksByOwner(currentUser.uid);
        }
        setTrucks(loadedTrucks);
        if (loadedTrucks.length > 0) {
          setSelectedTruckId(loadedTrucks[0].id);
        }
      } catch (err) {
        console.error('Failed to load owner trucks:', err);
      } finally {
        setLoading(false);
      }
    }

    loadOwnerTrucks();
  }, [currentUser, isSuperAdmin]);

  // Active food truck object
  const activeTruck = trucks.find(t => t.id === selectedTruckId) || trucks[0] || {
    id: `truck_${currentUser?.uid || 'default'}`,
    name: 'My Kitchen / Food Truck',
    cuisine: 'Gourmet Kitchen',
    ownerId: currentUser?.uid || '',
    priceCategory: '$$',
    rating: 5.0,
    reviewCount: 10
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-16 px-4 sm:px-6 lg:px-8 pt-4">
      <Helmet>
        <title>Kitchen &amp; Marketing Label Studio | CommunityFoodTrucks.com</title>
        <meta name="description" content="Print Avery 5160 (30-up), Avery 5163 (10-up), and Thermal Roll kitchen prep, wrap, tracked QR, and promo code labels." />
      </Helmet>

      {/* Slim Back Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/portal"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Vendor Hub</span>
        </Link>
        <Link
          to="/owner/qr-studio"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-slate-700 dark:text-slate-200 hover:text-white text-xs font-bold transition"
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>QR Code Studio &amp; Analytics →</span>
        </Link>
      </div>

      {/* Unified Kitchen & Marketing Label Studio */}
      {loading ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-500">Loading Kitchen &amp; Marketing Label Studio...</p>
        </div>
      ) : (
        <KitchenLabelStudio
          truck={activeTruck}
          trucks={trucks}
          onNavigateToQrStudio={() => navigate('/owner/qr-studio')}
        />
      )}
    </div>
  );
}
