import { BrowserRouter, Route, Routes, useLocation, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider, useAuth } from './firebase';
import { ThemeProvider } from './context/ThemeContext';
import { Navigation } from './components/Navigation';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { visitorTrackingService } from './services/visitorTrackingService';

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center px-4">
      <div className="flex flex-col items-center gap-3 text-stone-500 dark:text-slate-400">
        <div className="h-9 w-9 rounded-full border-2 border-stone-300 dark:border-slate-700 border-t-amber-500 animate-spin" />
        <span className="text-xs font-semibold tracking-wider uppercase">Loading...</span>
      </div>
    </div>
  );
}

function LegacyMobileTruckRedirect({ suffix = '' }: { suffix?: string }) {
  const { truckId } = useParams<{ truckId: string }>();
  const location = useLocation();
  const target = truckId ? `/trucks/${truckId}${suffix}${location.search}` : `/trucks${location.search}`;
  return <Navigate to={target} replace />;
}

function RouteVisitorTracker() {
  const location = useLocation();
  const { currentUser, role } = useAuth();

  useEffect(() => {
    visitorTrackingService.initOrUpdateSession(location.pathname, {
      uid: currentUser?.uid,
      email: currentUser?.email || undefined,
      role: role || undefined
    });
  }, [location.pathname, currentUser, role]);

  return null;
}

const LEGACY_TRUCK_TAB_MAP: Record<string, string> = {
  profile: 'profile',
  menu: 'menu',
  'special-offers': 'special-offers',
  offers: 'special-offers',
  media: 'media',
  media_vault: 'media',
  logos: 'media',
  schedule: 'schedule',
  stops: 'schedule',
  'qr-sign': 'qr_studio',
  qr: 'qr_studio',
  qr_studio: 'qr_studio',
  'menu-packages': 'packages',
  menu_packages: 'packages',
  saved_packages: 'packages',
  packages: 'packages',
  'label-studio': 'label_studio',
  labels: 'label_studio',
  'kitchen-labels': 'label_studio',
  label_studio: 'label_studio',
  'sign-studio': 'sign_studio',
  signs: 'sign_studio',
  menu_signs: 'sign_studio',
  sign_studio: 'sign_studio',
  subscribers: 'followers',
  crm: 'followers',
  marketing: 'followers',
  followers: 'followers',
  reviews: 'review_sync',
  review_sync: 'review_sync',
  'invoice-branding': 'invoice_branding',
  invoice_branding: 'invoice_branding',
  compliance: 'compliance',
  social: 'social',
  analytics: 'analytics'
};

function LegacyTruckPortalRedirect() {
  const { truckId } = useParams<{ truckId: string }>();
  const [searchParams] = useSearchParams();
  const rawTab = (searchParams.get('tab') || '').toLowerCase();
  const canonicalTab = LEGACY_TRUCK_TAB_MAP[rawTab] || 'profile';

  const nextParams = new URLSearchParams(searchParams);
  nextParams.set('tab', canonicalTab);
  if (truckId) {
    nextParams.set('truckId', truckId);
  }

  return <Navigate to={`/portal?${nextParams.toString()}`} replace />;
}
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { JsonLdSchema } from './components/seo/JsonLdSchema';
import { MessengerProvider } from './context/MessengerContext';
import { CmsEditModeProvider } from './context/CmsEditModeContext';
import { Breadcrumb } from './components/navigation/Breadcrumb';
import { SeoHeadManager } from './components/seo/SeoHeadManager';
import { MasterEntryPortal } from './pages/MasterEntryPortal';
import { LocationAdminNotificationToast } from './components/notifications/LocationAdminNotificationToast';
import { LiveMessengerPopupToast } from './components/notifications/LiveMessengerPopupToast';
import { MobileLayoutProvider } from './context/MobileLayoutContext';

const Home = lazy(() => import('./pages/Home').then(m => ({ default: m.Home })));
const Locations = lazy(() => import('./pages/Locations').then(m => ({ default: m.Locations })));
const Trucks = lazy(() => import('./pages/Trucks').then(m => ({ default: m.Trucks })));
const TruckDetails = lazy(() => import('./pages/TruckDetails').then(m => ({ default: m.TruckDetails })));
const TruckQrReviewCapturePage = lazy(() => import('./pages/TruckQrReviewCapturePage').then(m => ({ default: m.TruckQrReviewCapturePage })));
const OwnerPortal = lazy(() => import('./pages/OwnerPortal').then(m => ({ default: m.OwnerPortal })));
const AdminPortal = lazy(() => import('./pages/AdminPortal').then(m => ({ default: m.AdminPortal })));
const CrmAudiencePage = lazy(() => import('./pages/CrmAudiencePage').then(m => ({ default: m.CrmAudiencePage })));
const LocationsPortal = lazy(() => import('./pages/LocationsPortal').then(m => ({ default: m.LocationsPortal })));
const LocationManagerDashboard = lazy(() => import('./components/portal/LocationManagerDashboard').then(m => ({ default: m.LocationManagerDashboard })));
const CateringInquiry = lazy(() => import('./pages/CateringInquiry').then(m => ({ default: m.CateringInquiry })));
const CateringClientPortal = lazy(() => import('./pages/CateringClientPortal').then(m => ({ default: m.CateringClientPortal })));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage').then(m => ({ default: m.FavoritesPage })));
const CommunityFeedPage = lazy(() => import('./pages/CommunityFeedPage').then(m => ({ default: m.CommunityFeedPage })));
const ClassifiedsPage = lazy(() => import('./pages/ClassifiedsPage').then(m => ({ default: m.ClassifiedsPage })));
const MarketplaceLandingPortal = lazy(() => import('./components/landing/MarketplaceLandingPortal').then(m => ({ default: m.MarketplaceLandingPortal })));
const CityCateringLandingPage = lazy(() => import('./pages/CityCateringLandingPage').then(m => ({ default: m.CityCateringLandingPage })));
const FoodieProfilePage = lazy(() => import('./pages/FoodieProfilePage').then(m => ({ default: m.FoodieProfilePage })));
const AuthPortal = lazy(() => import('./pages/AuthPortal').then(m => ({ default: m.AuthPortal })));
const DriverBillingPortal = lazy(() => import('./components/DriverBillingPortal').then(m => ({ default: m.DriverBillingPortal })));
const AnalyticsDashboard = lazy(() => import('./components/admin/AnalyticsDashboard').then(m => ({ default: m.AnalyticsDashboard })));
const LedgerDashboardView = lazy(() => import('./components/admin/LedgerDashboardView').then(m => ({ default: m.LedgerDashboardView })));
const MessengerDashboard = lazy(() => import('./components/messaging/MessengerDashboard').then(m => ({ default: m.MessengerDashboard })));
const SalesTaxRateLookupTool = lazy(() => import('./components/portal/SalesTaxRateLookupTool').then(m => ({ default: m.SalesTaxRateLookupTool })));
const QrRedirectTracker = lazy(() => import('./pages/QrRedirectTracker').then(m => ({ default: m.QrRedirectTracker })));
const QrCodeStudioPage = lazy(() => import('./pages/QrCodeStudioPage').then(m => ({ default: m.QrCodeStudioPage })));
const LabelStudioPage = lazy(() => import('./pages/LabelStudioPage').then(m => ({ default: m.LabelStudioPage })));
const CustomSignStudioPage = lazy(() => import('./pages/CustomSignStudioPage').then(m => ({ default: m.CustomSignStudioPage })));
const HostPropertyPage = lazy(() => import('./pages/HostPropertyPage').then(m => ({ default: m.HostPropertyPage })));
const RegisterTruckPage = lazy(() => import('./pages/RegisterTruckPage').then(m => ({ default: m.RegisterTruckPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));

function AppLayout() {
  const location = useLocation();
  const isRoot = location.pathname === '/';
  const isFullWidthRoute = isRoot || 
    location.pathname.startsWith('/admin') || 
    location.pathname.startsWith('/portal') || 
    location.pathname.startsWith('/locations/manage') || 
    location.pathname.startsWith('/locations/dashboard') ||
    location.pathname.startsWith('/dashboard/foodie') ||
    location.pathname.startsWith('/profile') ||
    location.pathname.startsWith('/foodie') ||
    location.pathname.startsWith('/favorites') ||
    location.pathname.startsWith('/catering/view') ||
    location.pathname.startsWith('/catering/portal') ||
    location.pathname.startsWith('/catering/quote');

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-clip bg-[#FAFAF8] text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans flex flex-col transition-colors duration-200">
      <Navigation />
      <main
        className={
          isFullWidthRoute
            ? "flex-1 w-full max-w-[100vw] overflow-x-clip flex flex-col pb-20 lg:pb-0"
            : "flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-24 lg:pb-12"
        }
      >
        <div className="flex-1 w-full flex flex-col min-w-0">
          {!isFullWidthRoute && <Breadcrumb />}
          <ErrorBoundary>
          <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
          {/* Legacy Mobile (/m/*) Redirects -> Canonical Unified Responsive Routes */}
          <Route path="/m" element={<Navigate to="/" replace />} />
          <Route path="/m/explore" element={<Navigate to="/explore" replace />} />
          <Route path="/m/locations" element={<Navigate to="/locations" replace />} />
          <Route path="/m/trucks" element={<Navigate to="/trucks" replace />} />
          <Route path="/m/trucks/:truckId" element={<LegacyMobileTruckRedirect />} />
          <Route path="/m/trucks/:truckId/review" element={<LegacyMobileTruckRedirect suffix="/review" />} />
          <Route path="/m/catering" element={<Navigate to="/catering" replace />} />
          <Route path="/m/portal" element={<Navigate to="/portal" replace />} />

          {/* Public Consumer Facing Routes */}
          <Route path="/" element={<MasterEntryPortal />} />
          <Route path="/explore" element={<Home />} />
          <Route path="/host" element={<HostPropertyPage />} />
          <Route path="/host-signup" element={<HostPropertyPage />} />
          <Route path="/host-locations" element={<HostPropertyPage />} />
          <Route path="/register-truck" element={<RegisterTruckPage />} />
          <Route path="/register" element={<RegisterTruckPage />} />
          <Route path="/locations" element={<Locations />} />
          <Route path="/trucks" element={<Trucks />} />
          <Route path="/trucks/:truckId" element={<TruckDetails />} />
          <Route path="/trucks/:truckId/review" element={<TruckQrReviewCapturePage />} />
          <Route path="/classifieds" element={<ClassifiedsPage />} />
          <Route path="/classified-ads" element={<ClassifiedsPage />} />
          <Route path="/equipment" element={<ClassifiedsPage />} />
          <Route path="/community" element={<CommunityFeedPage />} />
              <Route path="/feed" element={<CommunityFeedPage />} />
              <Route 
                path="/favorites" 
                element={
                  <ProtectedRoute pageTitle="Saved Favorites">
                    <FavoritesPage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/profile" 
                element={
                  <ProtectedRoute pageTitle="My Foodie Profile & Dashboard">
                    <FoodieProfilePage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/foodie" 
                element={
                  <ProtectedRoute pageTitle="My Foodie Profile & Dashboard">
                    <FoodieProfilePage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/foodie-profile" 
                element={
                  <ProtectedRoute pageTitle="My Foodie Profile & Dashboard">
                    <FoodieProfilePage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/dashboard/foodie" 
                element={
                  <ProtectedRoute pageTitle="My Foodie Profile & Dashboard">
                    <FoodieProfilePage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/messenger" 
                element={
                  <ProtectedRoute pageTitle="Live Messenger">
                    <MessengerDashboard />
                  </ProtectedRoute>
                } 
              />
              <Route path="/auth" element={<AuthPortal />} />
              <Route path="/login" element={<AuthPortal />} />
              <Route path="/signup" element={<AuthPortal />} />
              <Route path="/signin" element={<AuthPortal />} />
              <Route path="/marketplace" element={<MarketplaceLandingPortal />} />
              <Route path="/catering" element={<CateringInquiry />} />
              <Route path="/catering/inquire" element={<CateringInquiry />} />
              <Route path="/catering-inquiry" element={<CateringInquiry />} />
              <Route path="/catering/view/:token" element={<CateringClientPortal />} />
              <Route path="/catering/portal/:token" element={<CateringClientPortal />} />
              <Route path="/catering/quote/:token" element={<CateringClientPortal />} />
              {/* Programmatic Local Landing Pages for High-Intent Regional SEO */}
              <Route path="/catering/:city" element={<CityCateringLandingPage />} />

              {/* Tier 1: Master Site Admin Portal (Super Admin only) */}
              <Route 
                path="/admin" 
                element={
                  <ProtectedRoute allowedRoles={['super_admin']} pageTitle="Master Site Admin Portal">
                    <AdminPortal />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/admin/crm" 
                element={
                  <ProtectedRoute allowedRoles={['super_admin']} pageTitle="CRM & Audience Management Console">
                    <CrmAudiencePage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/admin/analytics" 
                element={
                  <ProtectedRoute allowedRoles={['super_admin']} pageTitle="Programmatic SEO & Search Analytics">
                    <div className="space-y-6">
                      <AnalyticsDashboard />
                    </div>
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/admin/ledger" 
                element={
                  <ProtectedRoute allowedRoles={['super_admin', 'location_admin', 'truck_owner']} pageTitle="Financial Ledger & Payout Portal">
                    <div className="space-y-6">
                      <LedgerDashboardView />
                    </div>
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/ledger" 
                element={
                  <ProtectedRoute allowedRoles={['super_admin', 'location_admin', 'truck_owner']} pageTitle="Financial Ledger & Payout Portal">
                    <div className="space-y-6">
                      <LedgerDashboardView />
                    </div>
                  </ProtectedRoute>
                } 
              />


              {/* Tier 2: Location Admin Portal (Location Admin & Super Admin) */}
              <Route 
                path="/admin/locations" 
                element={
                  <ProtectedRoute allowedRoles={['location_admin', 'super_admin']} pageTitle="Location Admin Dashboard">
                    <LocationsPortal />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/locations/manage" 
                element={
                  <ProtectedRoute allowedRoles={['location_admin', 'super_admin']} pageTitle="Location Admin Dashboard">
                    <LocationsPortal />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/locations" 
                element={
                  <ProtectedRoute allowedRoles={['location_admin', 'super_admin']} pageTitle="Location Admin Dashboard">
                    <LocationsPortal />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/location-manager" 
                element={
                  <ProtectedRoute allowedRoles={['location_admin', 'super_admin']} pageTitle="Location Manager Dashboard">
                    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                      <LocationManagerDashboard />
                    </div>
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/locations/dashboard" 
                element={
                  <ProtectedRoute allowedRoles={['location_admin', 'super_admin']} pageTitle="Location Manager Dashboard">
                    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                      <LocationManagerDashboard />
                    </div>
                  </ProtectedRoute>
                } 
              />

              {/* Wallet & Billing Route (Protected) */}
              <Route
                path="/billing"
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="Wallet & Billing Portal">
                    <DriverBillingPortal />
                  </ProtectedRoute>
                }
              />

              {/* Tier 3: Food Truck Owner Portal (Strict single-tenant view) */}
              <Route 
                path="/portal" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="Food Truck Owner Portal">
                    <OwnerPortal />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/truck/:truckId" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="Food Truck Owner Portal">
                    <LegacyTruckPortalRedirect />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/sales-tax-lookup" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin', 'location_admin']} pageTitle="Sales Tax Rate Lookup Tool">
                    <div className="space-y-6">
                      <SalesTaxRateLookupTool />
                    </div>
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/owner/sales-tax-lookup" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin', 'location_admin']} pageTitle="Sales Tax Rate Lookup Tool">
                    <div className="space-y-6">
                      <SalesTaxRateLookupTool />
                    </div>
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/owner/qr-studio" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="QR Codes & Printable Signage Studio">
                    <QrCodeStudioPage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/qr-studio" 
                element={<Navigate to="/portal?tab=qr_studio" replace />} 
              />
              <Route 
                path="/qr-studio" 
                element={<Navigate to="/owner/qr-studio" replace />} 
              />

              {/* Back-of-House Kitchen Label Maker Studio Routes */}
              <Route 
                path="/owner/label-studio" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="Kitchen Label Maker Studio">
                    <LabelStudioPage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/label-studio" 
                element={<Navigate to="/portal?tab=label_studio" replace />} 
              />
              <Route 
                path="/label-studio" 
                element={<Navigate to="/owner/label-studio" replace />} 
              />

              {/* Custom Menu & Private Event Sign Studio Routes */}
              <Route 
                path="/owner/sign-studio" 
                element={
                  <ProtectedRoute allowedRoles={['truck_owner', 'super_admin']} pageTitle="Custom Menu & Private Event Sign Studio">
                    <CustomSignStudioPage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/portal/sign-studio" 
                element={<Navigate to="/portal?tab=sign_studio" replace />} 
              />
              <Route 
                path="/sign-studio" 
                element={<Navigate to="/owner/sign-studio" replace />} 
              />

              {/* QR Code Scan Location Tracking Route */}
              <Route path="/qr/scan" element={<QrRedirectTracker />} />
              <Route path="/qr" element={<QrRedirectTracker />} />

              {/* Catch-all 404 Not Found Page */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </div>
      </main>
      <LocationAdminNotificationToast />
      <LiveMessengerPopupToast />
    </div>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <ThemeProvider>
        <AuthProvider>
          <CmsEditModeProvider>
            <MobileLayoutProvider>
              <MessengerProvider>
                <BrowserRouter>
                  <SeoHeadManager />
                  <RouteVisitorTracker />
                  <JsonLdSchema />
                  <AppLayout />
                </BrowserRouter>
              </MessengerProvider>
            </MobileLayoutProvider>
          </CmsEditModeProvider>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  );
}
