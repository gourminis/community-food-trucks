import { useState, useEffect } from 'react';
import { useAuth } from '../../firebase';
import { Truck, Schedule, Location, TruckSocialLinks } from '../../types';
import { truckService } from '../../services/truckService';
import { scheduleService } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { menuItemService } from '../../services/menuItemService';
import { pingTruckProfilePublished } from '../../utils/sitemapGenerator';
import { Link } from 'react-router-dom';
import { Plus, Utensils, AlertTriangle, X, Image as ImageIcon, MapPin, Calendar, HelpCircle, Camera, QrCode, Layers, ExternalLink, Copy, Check } from 'lucide-react';
import { FoodTruckManagementCard } from './FoodTruckManagementCard';
import { PhoneInputMask } from '../common/PhoneInputMask';
import { TruckMediaVaultModal } from './TruckMediaVaultModal';

export interface TruckManagerProps {
  activeTruckId?: string;
  onSelectTruckAndTab?: (truckId: string, tab: string) => void;
  onTrucksChanged?: () => void;
}

export function TruckManager({ activeTruckId, onSelectTruckAndTab, onTrucksChanged }: TruckManagerProps = {}) {
  const { currentUser } = useAuth();
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [locations, setLocations] = useState<Record<string, Location>>({});
  const [menuCounts, setMenuCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [mediaVaultTruck, setMediaVaultTruck] = useState<Truck | null>(null);
  
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    cuisine: '',
    logo: '',
    phone: '',
    website: '',
    socialMedia: '',
    twitter: '',
    facebook: '',
    yelp: '',
    googleReviews: '',
    instagram: '',
  });

  useEffect(() => {
    if (!currentUser) return;
    loadDashboardData();
  }, [currentUser]);

  const loadDashboardData = async () => {
    try {
      if (!currentUser) return;
      setLoading(true);
      setError('');

      // 1. Fetch user's trucks
      const fetchedTrucks = await truckService.getTrucksByOwner(currentUser.uid);
      setTrucks(fetchedTrucks);

      // 2. Fetch all schedules and locations concurrently for context
      const [allSchedules, allLocations] = await Promise.all([
        scheduleService.getAllSchedules().catch(() => [] as Schedule[]),
        locationService.getAllLocations().catch(() => [] as Location[]),
      ]);

      setSchedules(allSchedules);

      const locMap: Record<string, Location> = {};
      allLocations.forEach(loc => {
        locMap[loc.id] = loc;
      });
      setLocations(locMap);

      // 3. Fetch menu item counts for each truck
      const counts: Record<string, number> = {};
      await Promise.all(
        fetchedTrucks.map(async (truck) => {
          try {
            const items = await menuItemService.getMenuByTruck(truck.id);
            counts[truck.id] = items.length;
          } catch {
            counts[truck.id] = 0;
          }
        })
      );
      setMenuCounts(counts);

    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setError('Failed to load your food trucks.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!currentUser) return;

    try {
      const socialLinks: TruckSocialLinks = {};
      if (formData.twitter.trim()) socialLinks.twitter = formData.twitter.trim();
      if (formData.facebook.trim()) socialLinks.facebook = formData.facebook.trim();
      if (formData.yelp.trim()) socialLinks.yelp = formData.yelp.trim();
      if (formData.googleReviews.trim()) socialLinks.googleReviews = formData.googleReviews.trim();
      if (formData.instagram.trim()) socialLinks.instagram = formData.instagram.trim();
      if (formData.website.trim()) socialLinks.website = formData.website.trim();

      const createdTruckId = await truckService.createTruck({
        name: formData.name.trim(),
        description: formData.description.trim(),
        cuisine: formData.cuisine.trim(),
        logo: formData.logo.trim() || undefined,
        phone: formData.phone.trim() || undefined,
        website: formData.website.trim() || undefined,
        socialMedia: formData.socialMedia.trim() || formData.instagram.trim() || undefined,
        instagram: formData.instagram.trim() || undefined,
        socialLinks: Object.keys(socialLinks).length > 0 ? socialLinks : undefined,
        ownerId: currentUser.uid,
      });

      // Notify Google Search Console of new published truck profile
      if (createdTruckId) {
        pingTruckProfilePublished(createdTruckId, formData.name.trim()).catch((err) => {
          console.warn('Search console ping for new truck profile non-critical notification:', err);
        });
      }

      setIsAdding(false);
      setFormData({
        name: '',
        description: '',
        cuisine: '',
        logo: '',
        phone: '',
        website: '',
        socialMedia: '',
        twitter: '',
        facebook: '',
        yelp: '',
        googleReviews: '',
        instagram: '',
      });
      await loadDashboardData();
      onTrucksChanged?.();
    } catch (err: any) {
      console.error('Error creating truck:', err);
      setError(err.message || 'Failed to create food truck.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await truckService.deleteTruck(deleteTarget.id);
      setDeleteTarget(null);
      await loadDashboardData();
      onTrucksChanged?.();
    } catch (err) {
      console.error('Error deleting truck:', err);
      setError('Failed to delete food truck.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 bg-slate-200 animate-pulse rounded w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-72 bg-slate-100 animate-pulse rounded-2xl border border-slate-200" />
          <div className="h-72 bg-slate-100 animate-pulse rounded-2xl border border-slate-200" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Dashboard Sub-Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">My Food Trucks</h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
              {trucks.length} {trucks.length === 1 ? 'Truck' : 'Trucks'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your profiles, brand logos, menu catalogs, and parking schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isAdding && (
            <button
              onClick={() => setIsAdding(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Register New Truck</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Register New Truck Modal / Card */}
      {isAdding && (
        <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-7 rounded-2xl border border-indigo-200 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-lg">Register New Food Truck</h3>
              <p className="text-xs text-slate-500 mt-0.5">Add your food truck details to publish it on the Bellevue network.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Truck Name *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="e.g. Seoul Street Bowls"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Cuisine Specialty *
              </label>
              <input
                type="text"
                required
                value={formData.cuisine}
                onChange={e => setFormData({...formData, cuisine: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="e.g. Korean Fusion & BBQ"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Brand Logo URL (Optional)
              </label>
              <input
                type="url"
                value={formData.logo}
                onChange={e => setFormData({...formData, logo: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="https://example.com/logo.png"
              />
              <p className="text-[11px] text-slate-500 mt-1">You can also upload high-res images in the Media Vault later.</p>
            </div>

            <div>
              <PhoneInputMask
                label="Direct Phone Line"
                value={formData.phone}
                onChange={formatted => setFormData({ ...formData, phone: formatted })}
                placeholder="(425) 555-0199"
                helpText="Auto-masked standard US phone number format for caller compliance."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Official Website (Optional)
              </label>
              <input
                type="url"
                value={formData.website}
                onChange={e => setFormData({...formData, website: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="https://yourtrucksite.com"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Instagram Profile / Handle
              </label>
              <input
                type="text"
                value={formData.instagram}
                onChange={e => setFormData({...formData, instagram: e.target.value, socialMedia: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="@yourtruck or https://instagram.com/yourtruck"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Twitter / X Handle (Optional)
              </label>
              <input
                type="text"
                value={formData.twitter}
                onChange={e => setFormData({...formData, twitter: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="@truck_tweets or https://x.com/truck"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Facebook Page URL (Optional)
              </label>
              <input
                type="url"
                value={formData.facebook}
                onChange={e => setFormData({...formData, facebook: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="https://facebook.com/yourfoodtruck"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Yelp Listing URL (Optional)
              </label>
              <input
                type="url"
                value={formData.yelp}
                onChange={e => setFormData({...formData, yelp: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="https://yelp.com/biz/your-food-truck"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Google Reviews / Maps URL (Optional)
              </label>
              <input
                type="url"
                value={formData.googleReviews}
                onChange={e => setFormData({...formData, googleReviews: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="https://maps.app.goo.gl/yourbusiness"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Truck Description *
              </label>
              <textarea
                required
                rows={3}
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                className="mt-1.5 block w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="Tell visitors about your flavors, signature dishes, and story..."
              />
            </div>
          </div>
          
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 shadow-xs transition-colors"
            >
              Save & Create Truck
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {!isAdding && trucks.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-10 text-center max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
            <Utensils className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">No Food Trucks Registered Yet</h3>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Register your food truck to start publishing parking schedules, showcasing your menu items, and attracting diners across Bellevue.
          </p>
          <button
            onClick={() => setIsAdding(true)}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 shadow-xs transition-colors"
          >
            <Plus className="h-4 w-4" />
            Register Your First Truck
          </button>
        </div>
      ) : (
        /* Upgraded Food Truck Management Cards Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {trucks.map(truck => (
            <FoodTruckManagementCard
              key={truck.id}
              truck={truck}
              schedules={schedules}
              locations={locations}
              menuItemCount={menuCounts[truck.id]}
              isActiveTruck={activeTruckId === truck.id}
              onDelete={(id, name) => setDeleteTarget({ id, name })}
              onOpenMediaVault={(t) => setMediaVaultTruck(t)}
              onSelectTruckAndTab={onSelectTruckAndTab}
            />
          ))}
        </div>
      )}

      {/* Truck Media Vault Modal */}
      {mediaVaultTruck && (
        <TruckMediaVaultModal
          truck={mediaVaultTruck}
          isOpen={Boolean(mediaVaultTruck)}
          onClose={() => setMediaVaultTruck(null)}
          onSaved={() => {
            setMediaVaultTruck(null);
            loadDashboardData();
            onTrucksChanged?.();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            
            <div>
              <h3 className="text-lg font-bold text-slate-900">Delete {deleteTarget.name}?</h3>
              <p className="text-sm text-slate-600 mt-1">
                Are you sure you want to delete this food truck? This action cannot be undone and will remove its public listing and schedules.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Truck'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
