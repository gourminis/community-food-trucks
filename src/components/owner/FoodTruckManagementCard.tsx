import { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  Truck, 
  MapPin, 
  Calendar, 
  Clock, 
  Utensils, 
  ExternalLink, 
  Settings, 
  Trash2, 
  Image as ImageIcon, 
  Globe, 
  Phone, 
  Instagram, 
  CheckCircle2, 
  AlertCircle,
  ChevronRight,
  Sparkles,
  Share2,
  ShieldCheck,
  Camera,
  Star,
  QrCode
} from 'lucide-react';
import { Truck as TruckType, Schedule, Location } from '../../types';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';

interface FoodTruckManagementCardProps {
  truck: TruckType;
  schedules?: Schedule[];
  locations?: Record<string, Location>;
  menuItemCount?: number;
  isActiveTruck?: boolean;
  onDelete: (truckId: string, truckName: string) => void;
  onOpenMediaVault?: (truck: TruckType) => void;
  onSelectTruckAndTab?: (truckId: string, tab: string) => void;
}

function formatPhoneNumber(phone?: string): string {
  if (!phone) return '';
  const cleaned = ('' + phone).replace(/\D/g, '');
  const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
  if (match) {
    return `(${match[1]}) ${match[2]}-${match[3]}`;
  }
  return phone;
}

function normalizeUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `https://${url}`;
}

export function FoodTruckManagementCard({
  truck,
  schedules = [],
  locations = {},
  menuItemCount,
  isActiveTruck = false,
  onDelete,
  onOpenMediaVault,
  onSelectTruckAndTab
}: FoodTruckManagementCardProps) {
  const [logoError, setLogoError] = useState(false);

  // Find upcoming schedules
  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingSchedules = schedules
    .filter(s => s.truckId === truck.id && s.date >= todayStr)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  const nextStop = upcomingSchedules[0];
  const nextLocation = nextStop ? locations[nextStop.locationId] : null;

  // Banner & logo image with cache-busting
  const bannerImage = getTruckCoverImage(truck);
  const displayLogo = getTruckLogoImage(truck);
  const hasLogo = Boolean(truck.logo && !logoError);
  const formattedPhone = formatPhoneNumber(truck.phone);
  const websiteUrl = normalizeUrl(truck.website || truck.socialMedia);

  const handlePortalJump = (e: React.MouseEvent, tab: string) => {
    if (onSelectTruckAndTab) {
      e.preventDefault();
      onSelectTruckAndTab(truck.id, tab);
    }
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between group ${
        isActiveTruck
          ? 'border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-400/40'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div>
        {/* Visual Header / Banner */}
        <div className="relative h-24 sm:h-28 bg-gradient-to-r from-slate-800 via-indigo-900 to-slate-800 overflow-hidden">
          {bannerImage ? (
            <>
              <img
                src={bannerImage}
                alt={`${truck.name} banner`}
                className="w-full h-full object-cover opacity-100 brightness-110 contrast-105 saturate-125 group-hover:scale-105 transition-all duration-500"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent pointer-events-none" />
            </>
          ) : (
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#818cf8_1px,transparent_1px)] [background-size:16px_16px]" />
          )}

          {/* Top Status Badges */}
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/90 text-white backdrop-blur-xs shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Active in Directory
            </span>
            {truck.priceCategory && (
              <span className="px-2 py-1 rounded-full text-xs font-bold bg-black/50 text-white backdrop-blur-xs border border-white/20">
                {truck.priceCategory}
              </span>
            )}
          </div>
        </div>

        {/* Identity & Logo Bar (Overlapping Banner) */}
        <div className="px-5 sm:px-6 pt-0 pb-4">
          <div className="flex items-end justify-between -mt-10 sm:-mt-12 mb-3">
            {/* Food Truck Logo Display */}
            <div className="relative">
              <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl bg-white p-1 shadow-md border-2 border-white overflow-hidden flex items-center justify-center flex-shrink-0">
                {hasLogo ? (
                  <img
                    src={displayLogo}
                    alt={`${truck.name} logo`}
                    className="w-full h-full object-cover rounded-xl"
                    onError={() => setLogoError(true)}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full rounded-xl bg-gradient-to-br from-indigo-50 to-indigo-100 border border-indigo-200/60 flex flex-col items-center justify-center text-indigo-700">
                    <span className="text-xl sm:text-2xl font-black tracking-tight">
                      {truck.name ? truck.name.charAt(0).toUpperCase() : 'T'}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-500 mt-0.5">
                      Logo
                    </span>
                  </div>
                )}
              </div>

              {!hasLogo && (
                <Link
                  to={`/portal?truckId=${truck.id}&tab=media`}
                  onClick={(e) => handlePortalJump(e, 'media')}
                  title="Click to add truck logo"
                  className="absolute -bottom-1 -right-1 p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-sm transition-colors"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {/* Quick Actions at Top Right */}
            <div className="flex items-center gap-1.5 pb-1">
              <Link
                to={`/trucks/${truck.id}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Preview public visitor page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-indigo-600 bg-slate-100 hover:bg-indigo-50 rounded-lg transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View Public</span>
              </Link>
              <button
                onClick={() => onDelete(truck.id, truck.name)}
                title="Delete this truck"
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Truck Name and Tags */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-slate-900 tracking-tight leading-tight">
                {truck.name}
              </h3>
              {truck.cuisine && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {truck.cuisine}
                </span>
              )}
            </div>

            <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed pt-1">
              {truck.description || 'No description provided yet. Update your truck details to let Bellevue diners know what makes your food special.'}
            </p>
          </div>

          {/* Operational Insights & Status Grid */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {/* Next Scheduled Stop */}
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-start gap-2.5">
              <div className="p-1.5 bg-indigo-100/70 text-indigo-700 rounded-lg flex-shrink-0 mt-0.5">
                <Calendar className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-700">Next Scheduled Stop</p>
                {nextStop ? (
                  <p className="text-slate-600 truncate mt-0.5">
                    <span className="font-medium text-slate-900">
                      {new Date(nextStop.date).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })}
                    </span>{' '}
                    • {nextLocation?.name || 'Bellevue Zone'}
                  </p>
                ) : (
                  <Link
                    to={`/portal?truckId=${truck.id}&tab=schedule`}
                    onClick={(e) => handlePortalJump(e, 'schedule')}
                    className="text-indigo-600 hover:text-indigo-800 font-medium inline-flex items-center gap-1 mt-0.5"
                  >
                    <span>+ Schedule a parking stop</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Menu Status */}
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-start gap-2.5">
              <div className="p-1.5 bg-emerald-100/70 text-emerald-700 rounded-lg flex-shrink-0 mt-0.5">
                <Utensils className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-700">Menu Offerings</p>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-slate-900 font-medium tabular-nums">
                    {menuItemCount !== undefined ? `${menuItemCount} dishes published` : 'Menu ready'}
                  </span>
                  <Link
                    to={`/portal?truckId=${truck.id}&tab=menu`}
                    onClick={(e) => handlePortalJump(e, 'menu')}
                    className="text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    Edit
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Details Pill Row */}
          {(formattedPhone || websiteUrl || truck.instagram) && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {formattedPhone && (
                <div className="inline-flex items-center gap-1 text-slate-600 font-medium">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{formattedPhone}</span>
                </div>
              )}
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 hover:underline truncate max-w-[160px]"
                >
                  <Globe className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{websiteUrl.replace(/^https?:\/\//, '')}</span>
                </a>
              )}
              {truck.instagram && (
                <a
                  href={`https://instagram.com/${truck.instagram.replace('@', '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-pink-600 hover:text-pink-700 hover:underline"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  <span>@{truck.instagram.replace('@', '')}</span>
                </a>
              )}
            </div>
          )}

          {/* Quick Navigation Actions */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
            <Link
              to={`/portal?truckId=${truck.id}&tab=qr_studio`}
              onClick={(e) => handlePortalJump(e, 'qr_studio')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors border border-amber-500 cursor-pointer"
            >
              <QrCode className="h-3 w-3 text-slate-950" />
              <span>QR Studio</span>
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=schedule`}
              onClick={(e) => handlePortalJump(e, 'schedule')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
            >
              <Calendar className="h-3 w-3 text-indigo-500" />
              <span>Stops</span>
              {upcomingSchedules.length > 0 && (
                <span className="ml-0.5 font-mono tabular-nums text-[11px] font-bold text-indigo-700">
                  ({upcomingSchedules.length})
                </span>
              )}
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=menu`}
              onClick={(e) => handlePortalJump(e, 'menu')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
            >
              <Utensils className="h-3 w-3 text-emerald-500" />
              <span>Menu</span>
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=special-offers`}
              onClick={(e) => handlePortalJump(e, 'special-offers')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors border border-amber-200/70"
            >
              <Sparkles className="h-3 w-3 text-amber-600" />
              <span>Offers</span>
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=media`}
              onClick={(e) => handlePortalJump(e, 'media')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
            >
              <ImageIcon className="h-3 w-3 text-amber-500" />
              <span>Logo & Photos</span>
            </Link>

            <button
              type="button"
              onClick={() => onOpenMediaVault?.(truck)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200/70 cursor-pointer"
            >
              <Camera className="h-3 w-3 text-indigo-600" />
              <span>Media Vault</span>
              {truck.mediaVault && truck.mediaVault.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold">
                  ({truck.mediaVault.length})
                </span>
              )}
            </button>

            <Link
              to={`/portal?truckId=${truck.id}&tab=social`}
              onClick={(e) => handlePortalJump(e, 'social')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors border border-purple-200/70"
            >
              <Share2 className="h-3 w-3 text-purple-600" />
              <span>Auto-Publish</span>
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=compliance`}
              onClick={(e) => handlePortalJump(e, 'compliance')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-200/70"
            >
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
              <span>Compliance</span>
            </Link>

            <Link
              to={`/portal?truckId=${truck.id}&tab=review_sync`}
              onClick={(e) => handlePortalJump(e, 'review_sync')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors border border-amber-200/80"
            >
              <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
              <span>Reviews</span>
              <span className="font-mono tabular-nums font-bold">
                {truck.rating ? truck.rating.toFixed(1) : '4.8'}
              </span>
            </Link>
          </div>
        </div>
      </div>

      {/* Card Primary Footer */}
      <div className="bg-slate-50/80 dark:bg-slate-950/60 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
          {isActiveTruck ? (
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">Selected in Portal</span>
          ) : (
            <>Updated {truck.updatedAt?.toDate ? truck.updatedAt.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Recently'}</>
          )}
        </span>

        <Link
          to={`/portal?truckId=${truck.id}&tab=profile`}
          onClick={(e) => handlePortalJump(e, 'profile')}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-xs transition-colors group-hover:shadow-sm whitespace-nowrap shrink-0"
        >
          <span>Manage Truck</span>
          <ChevronRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
    </div>
  );
}
