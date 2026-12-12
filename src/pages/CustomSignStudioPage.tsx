import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, QrCode, Tag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase';
import { Truck } from '../types';
import { truckService } from '../services/truckService';
import { CustomSignStudio } from '../components/trucks/CustomSignStudio';

export function CustomSignStudioPage() {
  const { currentUser, isSuperAdmin } = useAuth();
  const navigate = useNavigate();

  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOwnerTrucks() {
      if (!currentUser) return;
      try {
        const loadedTrucks = isSuperAdmin
          ? await truckService.getAllTrucks()
          : await truckService.getTrucksByOwner(currentUser.uid);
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

  const activeTruck =
    trucks.find((t) => t.id === selectedTruckId) ||
    trucks[0] || {
      id: `truck_${currentUser?.uid || 'default'}`,
      name: 'My Food Truck',
      description: '',
      cuisine: 'Gourmet Street Kitchen',
      ownerId: currentUser?.uid || '',
      priceCategory: '$$',
      rating: 5.0,
      reviewCount: 10
    };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-16 px-4 sm:px-6 lg:px-8 pt-4">
      <Helmet>
        <title>Custom Menu &amp; Private Event Sign Studio | CommunityFoodTrucks.com</title>
        <meta
          name="description"
          content="Design print-calibrated 8.5x11 Letter, 8.5x14 Legal, and 11x17 Tabloid menu boards and co-branded private event signs."
        />
      </Helmet>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/portal"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Vendor Hub</span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to="/owner/qr-studio"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 text-slate-700 dark:text-slate-200 hover:text-slate-950 text-xs font-bold transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Code Studio →</span>
          </Link>
          <Link
            to="/owner/label-studio"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 text-slate-700 dark:text-slate-200 hover:text-white text-xs font-bold transition"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Kitchen Label Studio →</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-500">Loading Custom Sign Studio...</p>
        </div>
      ) : (
        <CustomSignStudio
          truck={activeTruck as Truck}
          trucks={trucks}
          onNavigateToQrStudio={() => navigate('/owner/qr-studio')}
          onNavigateToKitchenLabels={() => navigate('/owner/label-studio')}
        />
      )}
    </div>
  );
}
