import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updatePassword, 
  updateEmail,
  AuthError 
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { 
  AlertTriangle, 
  LogIn, 
  UserPlus, 
  LogOut, 
  Settings, 
  Shield, 
  User, 
  MapPin, 
  KeyRound, 
  Mail, 
  CheckCircle2, 
  ArrowLeft, 
  Share2, 
  ShieldCheck,
  Truck,
  UtensilsCrossed, 
  MessageSquare, 
  CreditCard, 
  Calendar, 
  CalendarDays,
  Compass, 
  Receipt,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  Bell,
  Archive,
  Trash2,
  History,
  Inbox,
  GripVertical,
  MoveLeft,
  MoveRight,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Zap,
  BarChart2,
  TrendingUp,
  Lock,
  Users,
  ArrowUpRight,
  Calculator,
  QrCode,
  Tag,
  Star,
  IdCard,
  Utensils,
  Image as ImageIcon,
  Palette,
  Store,
  FileSpreadsheet
} from 'lucide-react';
import { auth, db, useAuth, markSessionEstablished } from '../firebase';
import { useProMembership } from '../hooks/useProMembership';
import { truckService } from '../services/truckService';
import { AnalyticsDashboardTab } from '../components/owner/AnalyticsDashboardTab';
import { OwnerReviewSyncTab } from '../components/owner/OwnerReviewSyncTab';
import { EmbeddedQrCodeStudio } from '../components/trucks/EmbeddedQrCodeStudio';
import { OwnerQrStudioHub } from '../components/owner/OwnerQrStudioHub';
import { adminNotificationService } from '../services/adminNotificationService';
import { KitchenLabelStudio } from '../components/trucks/KitchenLabelStudio';
import { CustomSignStudio } from '../components/trucks/CustomSignStudio';
import { TruckManager } from '../components/owner/TruckManager';
import { TruckWorkspaceEditors, TruckEditorTab } from '../components/owner/TruckWorkspaceEditors';
import { AccountSettings } from '../components/owner/AccountSettings';
import { SocialPublisher } from '../components/owner/SocialPublisher';
import { OwnerComplianceVault } from '../components/owner/OwnerComplianceVault';
import { OwnerCateringBiddingTab } from '../components/owner/OwnerCateringBiddingTab';
import { OwnerNotificationCenter } from '../components/owner/OwnerNotificationCenter';
import { OwnerMessagingHubTab } from '../components/owner/OwnerMessagingHubTab';
import { FollowersCrmPortal } from '../components/owner/FollowersCrmPortal';
import { OwnerSquareIntegrationTab } from '../components/owner/OwnerSquareIntegrationTab';
import { TruckOwnerStripeBillingPortal } from '../components/owner/TruckOwnerStripeBillingPortal';
import { DriverBillingDashboard } from '../components/owner/DriverBillingDashboard';
import { OwnerMasterPaymentPortal } from '../components/owner/OwnerMasterPaymentPortal';
import { OwnerCalendarDashboard } from '../components/owner/OwnerCalendarDashboard';
import { LocationInstructionDetail } from '../components/owner/LocationInstructionDetail';
import { LedgerDashboardView } from '../components/admin/LedgerDashboardView';
import { VendorSidebarNav } from '../components/navigation/VendorSidebarNav';
import { SalesTaxRateLookupTool } from '../components/portal/SalesTaxRateLookupTool';
import { ManualLeadsPipelineTab } from '../components/catering/ManualLeadsPipelineTab';
import { SavedPackagesCRUDManager } from '../components/catering/SavedPackagesCRUDManager';
import { InvoiceVisualCustomizerModal } from '../components/catering/InvoiceVisualCustomizerModal';
import { ownerNotificationService } from '../services/ownerNotificationService';
import { GoogleCalendarQuickButton, GoogleCalendarSyncPanel } from '../components/owner/GoogleCalendarSyncPanel';
import { getTruckLogoImage } from '../utils/defaultImages';
import { OwnerNotification } from '../types';

const DEFAULT_TILE_ORDER = ['trucks', 'profile', 'menu', 'special-offers', 'media', 'schedule', 'messaging', 'calendar', 'monthly_calendar', 'catering', 'review_sync', 'sales_tax_lookup', 'qr_studio', 'label_studio', 'sign_studio', 'followers', 'social', 'analytics', 'billing_vault', 'compliance'];

interface TileConfigItem {
  id: string;
  label: string;
  icon: any;
  activeColorClass: string;
  inactiveColorClass: string;
  iconContainerClass: string;
  isActive: (tab: string) => boolean;
  badge?: React.ReactNode;
  defaultTab: string;
}

const TILE_CONFIGS: Record<string, TileConfigItem> = {
  review_sync: {
    id: 'review_sync',
    label: 'Review Sync',
    defaultTab: 'review_sync',
    icon: Star,
    activeColorClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-400 font-extrabold shadow-lg ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-amber-300/60 dark:border-amber-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600',
    isActive: (tab) => tab === 'review_sync' || tab === 'reviews',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
        ★ SYNC
      </span>
    )
  },
  qr_studio: {
    id: 'qr_studio',
    label: 'QR Codes & Signage',
    defaultTab: 'qr_studio',
    icon: QrCode,
    activeColorClass: 'bg-amber-500 text-slate-950 border-amber-400 font-extrabold shadow-lg ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-amber-300/60 dark:border-amber-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600',
    isActive: (tab) => tab === 'qr_studio' || tab === 'qr' || tab === 'qr-sign',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
        PRO
      </span>
    )
  },
  label_studio: {
    id: 'label_studio',
    label: 'Kitchen Label Studio',
    defaultTab: 'label_studio',
    icon: Tag,
    activeColorClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-emerald-500 font-extrabold shadow-lg ring-2 ring-emerald-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-emerald-300/60 dark:border-emerald-800 text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600',
    isActive: (tab) => tab === 'label_studio' || tab === 'labels' || tab === 'kitchen-labels',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500 text-slate-950 shadow-xs font-mono">
        KITCHEN
      </span>
    )
  },
  sign_studio: {
    id: 'sign_studio',
    label: 'Custom Sign Studio',
    defaultTab: 'sign_studio',
    icon: FileSpreadsheet,
    activeColorClass: 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white border-indigo-500 font-extrabold shadow-lg ring-2 ring-indigo-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-indigo-300/60 dark:border-indigo-800 text-slate-800 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600',
    isActive: (tab) => tab === 'sign_studio' || tab === 'signs' || tab === 'sign-studio' || tab === 'menu_signs',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-xs font-mono">
        NEW
      </span>
    )
  },
  trucks: {
    id: 'trucks',
    label: 'My Trucks',
    defaultTab: 'trucks',
    icon: Settings,
    activeColorClass: 'bg-gradient-to-br from-emerald-600 to-emerald-700 text-white border-emerald-500 shadow-lg ring-2 ring-emerald-400/50 scale-[1.03]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-emerald-400/60 dark:border-emerald-800 text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600',
    isActive: (tab) => tab === 'trucks',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500 text-white shadow-xs">
        ⭐ Primary
      </span>
    )
  },
  messaging: {
    id: 'messaging',
    label: 'Live Chat',
    defaultTab: 'messaging',
    icon: MessageSquare,
    activeColorClass: 'bg-sky-600 text-white border-sky-500 shadow-md ring-2 ring-sky-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-sky-100 dark:bg-sky-950/60 text-sky-600',
    isActive: (tab) => tab === 'messaging',
    badge: (
      <span className="absolute top-2 right-2 flex h-2.5 w-2.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
      </span>
    )
  },
  calendar: {
    id: 'calendar',
    label: 'Book Spots',
    defaultTab: 'calendar',
    icon: Calendar,
    activeColorClass: 'bg-purple-600 text-white border-purple-500 shadow-md ring-2 ring-purple-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-purple-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-purple-100 dark:bg-purple-950/60 text-purple-600',
    isActive: (tab) => tab === 'calendar' || tab === 'briefing'
  },
  monthly_calendar: {
    id: 'monthly_calendar',
    label: 'Monthly Calendar',
    defaultTab: 'monthly_calendar',
    icon: CalendarDays,
    activeColorClass: 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white border-indigo-400 font-extrabold shadow-lg ring-2 ring-indigo-400/50 scale-[1.03]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-indigo-300/80 dark:border-indigo-700 text-slate-900 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-slate-800 shadow-2xs',
    iconContainerClass: 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400',
    isActive: (tab) => tab === 'monthly_calendar' || tab === 'monthly-calendar' || tab === 'commitment_calendar'
  },
  catering: {
    id: 'catering',
    label: 'Catering & Bids',
    defaultTab: 'catering',
    icon: UtensilsCrossed,
    activeColorClass: 'bg-amber-600 text-white border-amber-500 shadow-md ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600',
    isActive: (tab) => tab === 'catering'
  },
  followers: {
    id: 'followers',
    label: 'Foodie Followers & CRM',
    defaultTab: 'followers',
    icon: Users,
    activeColorClass: 'bg-gradient-to-br from-purple-600 to-indigo-700 text-white border-purple-500 shadow-lg ring-2 ring-purple-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-purple-300/60 dark:border-purple-800 text-slate-700 dark:text-slate-300 hover:bg-purple-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-purple-100 dark:bg-purple-950/60 text-purple-600',
    isActive: (tab) => tab === 'followers' || tab === 'subscribers' || tab === 'crm' || tab === 'marketing',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-purple-600 text-white shadow-xs">
        🎯 CRM
      </span>
    )
  },
  social: {
    id: 'social',
    label: 'Social Publisher',
    defaultTab: 'social',
    icon: Share2,
    activeColorClass: 'bg-fuchsia-600 text-white border-fuchsia-500 shadow-md ring-2 ring-fuchsia-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-fuchsia-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-fuchsia-100 dark:bg-fuchsia-950/60 text-fuchsia-600',
    isActive: (tab) => tab === 'social'
  },
  analytics: {
    id: 'analytics',
    label: 'Advanced Analytics',
    defaultTab: 'analytics',
    icon: BarChart2,
    activeColorClass: 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white border-indigo-500 shadow-lg ring-2 ring-indigo-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-indigo-300/60 dark:border-indigo-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600',
    isActive: (tab) => tab === 'analytics',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-xs">
        ⚡ PRO
      </span>
    )
  },
  sales_tax_lookup: {
    id: 'sales_tax_lookup',
    label: 'Sales Tax Lookup',
    defaultTab: 'sales_tax_lookup',
    icon: Calculator,
    activeColorClass: 'bg-indigo-600 text-white border-indigo-500 shadow-md ring-2 ring-indigo-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-900 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600',
    isActive: (tab) => tab === 'sales_tax_lookup' || tab === 'tax_lookup' || tab === 'tax_overrides',
    badge: (
      <span className="absolute -top-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-xs">
        WA DOR
      </span>
    )
  },
  billing_vault: {
    id: 'billing_vault',
    label: 'Master Payment Portal',
    defaultTab: 'billing_vault',
    icon: CreditCard,
    activeColorClass: 'bg-indigo-600 text-white border-indigo-500 shadow-md ring-2 ring-indigo-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600',
    isActive: (tab) => tab === 'billing_vault' || tab === 'stripe_billing' || tab === 'square'
  },
  profile: {
    id: 'profile',
    label: 'Profile & Identity',
    defaultTab: 'profile',
    icon: IdCard,
    activeColorClass: 'bg-slate-900 text-white border-slate-700 font-extrabold shadow-md ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600',
    isActive: (tab) => tab === 'profile'
  },
  menu: {
    id: 'menu',
    label: 'Menu Catalog',
    defaultTab: 'menu',
    icon: Utensils,
    activeColorClass: 'bg-amber-600 text-white border-amber-500 font-extrabold shadow-md ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-orange-100 dark:bg-orange-950/60 text-orange-600',
    isActive: (tab) => tab === 'menu'
  },
  'special-offers': {
    id: 'special-offers',
    label: 'Special Offers',
    defaultTab: 'special-offers',
    icon: Sparkles,
    activeColorClass: 'bg-amber-500 text-slate-950 border-amber-400 font-extrabold shadow-md ring-2 ring-amber-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600',
    isActive: (tab) => tab === 'special-offers'
  },
  media: {
    id: 'media',
    label: 'Media & Logos',
    defaultTab: 'media',
    icon: ImageIcon,
    activeColorClass: 'bg-sky-600 text-white border-sky-500 font-extrabold shadow-md ring-2 ring-sky-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-sky-100 dark:bg-sky-950/60 text-sky-600',
    isActive: (tab) => tab === 'media' || tab === 'media_vault'
  },
  schedule: {
    id: 'schedule',
    label: 'Operating Stops',
    defaultTab: 'schedule',
    icon: MapPin,
    activeColorClass: 'bg-emerald-600 text-white border-emerald-500 font-extrabold shadow-md ring-2 ring-emerald-400/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600',
    isActive: (tab) => tab === 'schedule'
  },
  compliance: {
    id: 'compliance',
    label: 'Tools & Settings',
    defaultTab: 'compliance',
    icon: ShieldCheck,
    activeColorClass: 'bg-slate-800 text-white border-slate-700 shadow-md ring-2 ring-slate-500/50 scale-[1.02]',
    inactiveColorClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
    iconContainerClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700',
    isActive: (tab) => tab === 'compliance' || tab === 'account' || tab === 'google_calendar'
  }
};

export function OwnerPortal() {
  const { currentUser, loading, role, isSuperAdmin, isLocationAdmin, userProfile, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetSuccessEmail, setResetSuccessEmail] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Expanded tab identifiers to accommodate modern sidebar architecture
  const [activeTab, setActiveTab] = useState<string>('trucks');
  const [isOnline, setIsOnline] = useState(true);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('vendor_sidebar_collapsed') === 'true';
    }
    return false;
  });

  // PRO Membership Service Hook & Secure Subscription Toggle Logic
  const { isPro, flags: proFlags, toggleProSubscription, toggleFlag } = useProMembership(currentUser?.uid);
  const [isTogglingPro, setIsTogglingPro] = useState(false);
  const [proToggleMessage, setProToggleMessage] = useState<string | null>(null);
  const [ownerTruck, setOwnerTruck] = useState<any>(null);
  const [ownerTrucksList, setOwnerTrucksList] = useState<any[]>([]);
  const [invoiceBrandingOpen, setInvoiceBrandingOpen] = useState<boolean>(false);

  const isRegisteredTruck = (t: any): boolean => {
    return Boolean(t && t.id && t.id !== 'truck-1' && !String(t.id).startsWith('truck_'));
  };

  const handleSelectOwnerTruck = (truckOrId: any, nextTab?: string) => {
    if (!truckOrId) return;
    const resolved = typeof truckOrId === 'string'
      ? ownerTrucksList.find((t: any) => t.id === truckOrId) || ownerTruck
      : truckOrId;
    if (resolved) {
      setOwnerTruck(resolved);
      if (currentUser?.uid) {
        try {
          localStorage.setItem(`bellevue_active_owner_truck_${currentUser.uid}`, resolved.id);
        } catch (err) {
          console.warn('Could not save active truck preference:', err);
        }
      }
      const targetTab = nextTab || activeTab;
      if (nextTab) {
        setActiveTab(nextTab);
      }
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tab', targetTab);
      if (isRegisteredTruck(resolved)) {
        nextParams.set('truckId', resolved.id);
      }
      setSearchParams(nextParams, { replace: !nextTab });
    }
  };

  const handleTruckUpdated = (updatedTruck: any) => {
    if (!updatedTruck?.id) return;
    setOwnerTruck((prev: any) => (prev?.id === updatedTruck.id ? updatedTruck : prev));
    setOwnerTrucksList((prev: any[]) =>
      prev.map((t: any) => (t.id === updatedTruck.id ? updatedTruck : t))
    );
  };

  const fetchOwnerTrucks = useCallback(async () => {
    if (!currentUser) return;
    try {
      const userTrucks = (await truckService.getTrucksByOwner(currentUser.uid)) || [];
      let resolvedList = [...userTrucks];
      const urlTruckId = searchParams.get('truckId');

      if (urlTruckId && !resolvedList.some((t: any) => t.id === urlTruckId) && isSuperAdmin) {
        try {
          const inspectedTruck = await truckService.getTruckById(urlTruckId);
          if (inspectedTruck) {
            resolvedList = [inspectedTruck, ...resolvedList];
          }
        } catch (inspectErr) {
          console.warn('Could not fetch inspected truck for super admin:', inspectErr);
        }
      }

      setOwnerTrucksList(resolvedList);
      if (resolvedList.length > 0) {
        let savedTruckId: string | null = null;
        try {
          savedTruckId = localStorage.getItem(`bellevue_active_owner_truck_${currentUser.uid}`);
        } catch {}
        const urlMatch = urlTruckId ? resolvedList.find((t: any) => t.id === urlTruckId) : null;
        const preferredTruck = savedTruckId ? resolvedList.find((t: any) => t.id === savedTruckId) : null;
        const selected = urlMatch || preferredTruck || resolvedList[0];
        setOwnerTruck(selected);
        if (urlMatch && currentUser.uid) {
          try {
            localStorage.setItem(`bellevue_active_owner_truck_${currentUser.uid}`, urlMatch.id);
          } catch {}
        }
      } else {
        setOwnerTruck({
          id: 'truck-1',
          name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
          ownerId: currentUser.uid,
          cuisine: 'Gourmet Street Food & Mobile Catering',
          priceCategory: '$$',
          rating: 5.0,
          reviewCount: 38
        });
      }
    } catch (e) {
      console.warn('Could not load owner trucks:', e);
    }
  }, [currentUser, userProfile, isSuperAdmin]);

  useEffect(() => {
    fetchOwnerTrucks();
  }, [fetchOwnerTrucks]);

  // Keep global truck selection synced when ?truckId=... changes via navigation or legacy redirects
  useEffect(() => {
    const urlTruckId = searchParams.get('truckId');
    if (!urlTruckId || !currentUser) return;
    if (ownerTruck?.id === urlTruckId) return;

    const existing = ownerTrucksList.find((t: any) => t.id === urlTruckId);
    if (existing) {
      setOwnerTruck(existing);
      try {
        localStorage.setItem(`bellevue_active_owner_truck_${currentUser.uid}`, existing.id);
      } catch {}
    } else if (isSuperAdmin) {
      truckService.getTruckById(urlTruckId).then((fetched) => {
        if (fetched) {
          setOwnerTrucksList((prev) => (prev.some((t: any) => t.id === fetched.id) ? prev : [fetched, ...prev]));
          setOwnerTruck(fetched);
        }
      }).catch((err) => {
        console.warn('Super admin deep-link truck lookup note:', err);
      });
    }
  }, [searchParams, ownerTrucksList, ownerTruck?.id, currentUser, isSuperAdmin]);

  const handleToggleProSubscription = async () => {
    if (!currentUser) return;
    setIsTogglingPro(true);
    setProToggleMessage(null);
    try {
      const nextState = !isPro;
      await toggleProSubscription(nextState);
      await refreshProfile();
      setProToggleMessage(
        nextState 
          ? '⚡ PRO Subscription Activated! 100% Fee-Waiver ($0.00) & Advanced Analytics are now live.' 
          : 'PRO Subscription paused. Switched to Starter Free tier.'
      );
      setTimeout(() => setProToggleMessage(null), 6000);
    } catch (err: any) {
      console.error('Error toggling PRO:', err);
      setError(err?.message || 'Could not update PRO membership status in Firestore.');
    } finally {
      setIsTogglingPro(false);
    }
  };

  // Re-arrangeable Tile State (non-destructively merges newly introduced tiles into saved custom orders)
  const [tileOrder, setTileOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('owner_portal_tile_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validSaved = parsed.filter((id: unknown): id is string => typeof id === 'string' && Boolean(TILE_CONFIGS[id]));
          const merged = [...validSaved];
          for (const defaultId of DEFAULT_TILE_ORDER) {
            if (!merged.includes(defaultId)) {
              if (defaultId === 'monthly_calendar') {
                const calIdx = merged.indexOf('calendar');
                if (calIdx !== -1) {
                  merged.splice(calIdx + 1, 0, defaultId);
                } else {
                  merged.unshift(defaultId);
                }
              } else {
                merged.push(defaultId);
              }
            }
          }
          if (merged.length === DEFAULT_TILE_ORDER.length) {
            return merged;
          }
        }
      }
    } catch (e) {
      console.warn('Failed to parse tile order from localStorage', e);
    }
    return DEFAULT_TILE_ORDER;
  });

  const [isTilesExpanded, setIsTilesExpanded] = useState<boolean>(false);
  const [isReordering, setIsReordering] = useState<boolean>(false);
  const [draggedTileIndex, setDraggedTileIndex] = useState<number | null>(null);

  const saveTileOrder = (newOrder: string[]) => {
    setTileOrder(newOrder);
    try {
      localStorage.setItem('owner_portal_tile_order', JSON.stringify(newOrder));
    } catch (e) {
      console.warn('Failed to save tile order', e);
    }
  };

  const handleMoveTile = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= tileOrder.length) return;
    const newOrder = [...tileOrder];
    const [movedItem] = newOrder.splice(index, 1);
    newOrder.splice(targetIndex, 0, movedItem);
    saveTileOrder(newOrder);
  };

  const handleResetTileOrder = () => {
    saveTileOrder(DEFAULT_TILE_ORDER);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedTileIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedTileIndex === null || draggedTileIndex === dropIndex) return;
    const newOrder = [...tileOrder];
    const [draggedItem] = newOrder.splice(draggedTileIndex, 1);
    newOrder.splice(dropIndex, 0, draggedItem);
    saveTileOrder(newOrder);
    setDraggedTileIndex(null);
  };

  // Persistent Alert Box & History Log State
  type PortalAlertStatus = 'active' | 'archived' | 'deleted';
  interface PortalAlertItem {
    id: string;
    title: string;
    message: string;
    timeAgo: string;
    createdAtMs: number;
    type: 'chat' | 'booking' | 'catering' | 'cancellation' | 'alert';
    targetTab: string;
    actionLabel: string;
    requestId?: string;
    status: PortalAlertStatus;
    relatedIds?: string[];
  }

  const ALERT_STORAGE_KEY = `bellevue_owner_alert_box_v2_${currentUser?.uid || 'default'}`;

  const [alertStatusMap, setAlertStatusMap] = useState<Record<string, PortalAlertStatus>>(() => {
    try {
      const saved = localStorage.getItem(`bellevue_owner_alert_box_v2_${currentUser?.uid || 'default'}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.statusMap === 'object') {
          return parsed.statusMap;
        }
      }
    } catch (e) {
      console.warn('Could not read alert status map from localStorage:', e);
    }
    return {};
  });

  const statusMapRef = useRef<Record<string, PortalAlertStatus>>(alertStatusMap);
  useEffect(() => {
    statusMapRef.current = alertStatusMap;
  }, [alertStatusMap]);

  const [alertLogItems, setAlertLogItems] = useState<PortalAlertItem[]>(() => {
    try {
      const saved = localStorage.getItem(`bellevue_owner_alert_box_v2_${currentUser?.uid || 'default'}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.items)) {
          return parsed.items;
        }
      }
    } catch (e) {
      console.warn('Could not read alert log items from localStorage:', e);
    }
    return [];
  });

  const [isHistoryLogOpen, setIsHistoryLogOpen] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<'unarchived' | 'archived'>('unarchived');
  const [alertBoxError, setAlertBoxError] = useState<string | null>(null);

  // Sync alert status map & history log from localStorage / Firestore when user changes
  useEffect(() => {
    if (!currentUser) return;
    const storageKey = `bellevue_owner_alert_box_v2_${currentUser.uid}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.statusMap) {
          statusMapRef.current = parsed.statusMap;
          setAlertStatusMap(parsed.statusMap);
        }
        if (Array.isArray(parsed?.items)) {
          setAlertLogItems(parsed.items);
        }
      }
    } catch (e) {
      console.warn('Local alert history load note:', e);
    }

    const loadRemoteAlertState = async () => {
      try {
        const docRef = doc(db, 'owners', currentUser.uid, 'private_configs', 'alert_banner_log');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data?.statusMap && typeof data.statusMap === 'object') {
            const mergedMap: Record<string, PortalAlertStatus> = {
              ...data.statusMap,
              ...statusMapRef.current
            };
            statusMapRef.current = mergedMap;
            setAlertStatusMap(mergedMap);
            setAlertLogItems(prev => {
              const updated = prev.map(item => ({
                ...item,
                status: mergedMap[item.id] || item.status
              }));
              try {
                localStorage.setItem(storageKey, JSON.stringify({ statusMap: mergedMap, items: updated }));
              } catch {
                // ignore quota errors
              }
              return updated;
            });
          }
        }
      } catch (err: any) {
        console.warn('Could not fetch remote alert state:', err);
      }
    };
    loadRemoteAlertState();
  }, [currentUser?.uid]);

  const persistAlertState = async (
    nextMap: Record<string, PortalAlertStatus>,
    nextItems: PortalAlertItem[]
  ) => {
    statusMapRef.current = nextMap;
    setAlertStatusMap(nextMap);
    setAlertLogItems(nextItems);

    try {
      localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify({
        statusMap: nextMap,
        items: nextItems.slice(0, 60)
      }));
    } catch (e) {
      console.warn('Local storage save warning for alert log:', e);
    }

    if (currentUser?.uid) {
      try {
        setAlertBoxError(null);
        const docRef = doc(db, 'owners', currentUser.uid, 'private_configs', 'alert_banner_log');
        await setDoc(
          docRef,
          {
            statusMap: nextMap,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );
      } catch (err: any) {
        console.error('Failed to persist alert state to Firestore:', err);
        setAlertBoxError(err?.message || 'Could not sync alert status to database.');
      }
    }
  };

  const upsertIncomingAlerts = (incomingList: Omit<PortalAlertItem, 'status'>[]) => {
    if (!incomingList.length) return;
    setAlertLogItems(prev => {
      const currentMap = statusMapRef.current;
      const byId = new Map<string, PortalAlertItem>();
      prev.forEach(item => {
        const resolvedStatus = currentMap[item.id] || item.status;
        byId.set(item.id, { ...item, status: resolvedStatus });
      });

      incomingList.forEach(inc => {
        const existing = byId.get(inc.id);
        // Check if either the alert ID or all of its relatedIds were already archived/deleted
        let resolvedStatus: PortalAlertStatus = currentMap[inc.id] || existing?.status || 'active';
        if (
          resolvedStatus === 'active' &&
          inc.relatedIds &&
          inc.relatedIds.length > 0 &&
          inc.relatedIds.every(rid => currentMap[rid] === 'deleted' || currentMap[rid] === 'archived')
        ) {
          resolvedStatus = currentMap[inc.relatedIds[0]] || 'archived';
        }

        byId.set(inc.id, {
          ...inc,
          status: resolvedStatus
        });
      });

      const merged = Array.from(byId.values()).sort((a, b) => {
        if (a.type === 'cancellation' && b.type !== 'cancellation') return -1;
        if (b.type === 'cancellation' && a.type !== 'cancellation') return 1;
        return b.createdAtMs - a.createdAtMs;
      }).slice(0, 60);

      try {
        localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify({
          statusMap: currentMap,
          items: merged
        }));
      } catch {
        // ignore
      }
      return merged;
    });
  };

  const handleUpdateAlertStatus = async (alertItem: PortalAlertItem, targetStatus: PortalAlertStatus) => {
    const nextMap: Record<string, PortalAlertStatus> = {
      ...statusMapRef.current,
      [alertItem.id]: targetStatus
    };
    if (alertItem.relatedIds && alertItem.relatedIds.length > 0) {
      alertItem.relatedIds.forEach(rid => {
        nextMap[rid] = targetStatus;
      });
    }

    const nextItems = alertLogItems.map(item =>
      item.id === alertItem.id ? { ...item, status: targetStatus } : item
    );

    await persistAlertState(nextMap, nextItems);

    try {
      if (targetStatus === 'archived') {
        await ownerNotificationService.markAsRead(alertItem.id);
      } else if (targetStatus === 'deleted') {
        await ownerNotificationService.deleteNotification(alertItem.id);
      }
    } catch (err: any) {
      console.warn('Notification service sync note:', err);
    }
  };

  const handleBulkUpdateAlerts = async (fromStatus: PortalAlertStatus, toStatus: PortalAlertStatus) => {
    const nextMap: Record<string, PortalAlertStatus> = { ...statusMapRef.current };
    const affectedItems = alertLogItems.filter(i => i.status === fromStatus);
    affectedItems.forEach(item => {
      nextMap[item.id] = toStatus;
      if (item.relatedIds) {
        item.relatedIds.forEach(rid => {
          nextMap[rid] = toStatus;
        });
      }
    });

    const nextItems = alertLogItems.map(item =>
      item.status === fromStatus ? { ...item, status: toStatus } : item
    );

    await persistAlertState(nextMap, nextItems);
  };

  const formatTimeAgoLabel = (ms: number): string => {
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(ms).toLocaleDateString();
  };

  useEffect(() => {
    if (!currentUser) return;
    
    // Real-time snapshot listener for direct chat messages
    const msgQuery = query(collection(db, 'directMessages'), orderBy('createdAt', 'desc'), limit(10));
    const unsubMsg = onSnapshot(msgQuery, (snap) => {
      if (!snap.empty) {
        const incomingMessages = snap.docs.map(d => {
          const data = d.data();
          const timeVal = data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt ? new Date(data.createdAt).getTime() : Date.now());
          return {
            id: d.id,
            ...data,
            timeVal
          } as any;
        }).filter(m => m.senderId !== currentUser.uid && (!ownerTruck?.id || m.senderId !== ownerTruck.id));

        if (incomingMessages.length > 0) {
          incomingMessages.sort((a, b) => b.timeVal - a.timeVal);
          const chatAlerts: Omit<PortalAlertItem, 'status'>[] = incomingMessages.slice(0, 5).map(msg => ({
            id: `chat-alert-${msg.id}`,
            relatedIds: [msg.id],
            title: `Live Chat Alert (${msg.senderName || 'Customer'})`,
            message: `"${msg.text || 'New message received.'}"`,
            timeAgo: formatTimeAgoLabel(msg.timeVal),
            createdAtMs: msg.timeVal,
            type: 'chat',
            targetTab: 'messaging',
            actionLabel: 'Open Live Chat'
          }));
          upsertIncomingAlerts(chatAlerts);
        }
      }
    }, (err) => {
      console.warn('[Notification Listener] Chat query note:', err);
    });

    // Real-time snapshot listener for newly opened available spots / shift schedules
    const shiftQuery = query(collection(db, 'shift_schedules'), where('status', '==', 'available'));
    const unsubShifts = onSnapshot(shiftQuery, (snap) => {
      if (!snap.empty) {
        const todayStr = new Date().toISOString().split('T')[0];
        const allOpenShifts = snap.docs
          .map(d => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              createdAtTime: data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt ? new Date(data.createdAt).getTime() : Date.now())
            } as any;
          })
          .filter(s => s.isAvailable !== false && (!s.date || s.date >= todayStr))
          .sort((a, b) => b.createdAtTime - a.createdAtTime);

        // Filter out shifts that the user has already archived or deleted
        const currentMap = statusMapRef.current;
        const activeOpenShifts = allOpenShifts.filter(
          s => currentMap[s.id] !== 'archived' && currentMap[s.id] !== 'deleted'
        );

        if (activeOpenShifts.length > 0) {
          const count = activeOpenShifts.length;
          const sample = activeOpenShifts.slice(0, 2);
          const sampleDesc = sample.map(s => `Spot #${s.stallNumber || s.spotNumber || 1} (${s.date || 'Upcoming'})`).join(', ');
          const message = count === 1
            ? `New spot opened: ${sampleDesc}. Click to open Spot Booker.`
            : `${count} new spots opened: ${sampleDesc}... Click to view & book in Spot Booker.`;

          const primaryShiftId = activeOpenShifts[0].id;
          const alertId = `spot-alert-${primaryShiftId}`;

          upsertIncomingAlerts([
            {
              id: alertId,
              relatedIds: activeOpenShifts.map(s => s.id),
              title: 'Spot Request Alert',
              message,
              timeAgo: formatTimeAgoLabel(activeOpenShifts[0].createdAtTime || Date.now()),
              createdAtMs: activeOpenShifts[0].createdAtTime || Date.now(),
              type: 'booking',
              targetTab: 'calendar',
              actionLabel: 'Open Spot Booker'
            }
          ]);
        }
      }
    }, (err) => {
      console.warn('[Notification Listener] Shift schedules query note:', err);
    });

    // Real-time listener for owner notifications (including urgent cancellations & RFPs)
    const truckIdForNotif = ownerTruck?.id || 'truck-1';
    const unsubOwnerNotif = ownerNotificationService.subscribeToNotifications(truckIdForNotif, (notifs: OwnerNotification[]) => {
      if (notifs && notifs.length > 0) {
        const mappedNotifs: Omit<PortalAlertItem, 'status'>[] = notifs.slice(0, 15).map(n => {
          const createdMs = n.createdAt ? new Date(n.createdAt).getTime() : Date.now();
          const isCancel = n.type === 'CANCELLATION_REQUESTED';
          return {
            id: n.id,
            relatedIds: [n.id],
            title: isCancel ? '🚨 Urgent: Event Cancellation Requested' : n.title,
            message: isCancel
              ? `${n.message} - Click to review refund options and approve or retain fee.`
              : n.message,
            timeAgo: formatTimeAgoLabel(createdMs),
            createdAtMs: createdMs,
            type: isCancel ? 'cancellation' : 'catering',
            targetTab: 'catering',
            actionLabel: isCancel ? 'Review Cancellation' : 'View Catering RFP',
            requestId: n.requestId
          };
        });
        upsertIncomingAlerts(mappedNotifs);
      }
    });

    const handleCancellationResolved = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const resolvedRequestId = detail?.requestId;
      if (!resolvedRequestId) return;
      setAlertLogItems(prev => {
        const nextMap = { ...statusMapRef.current };
        let changed = false;
        const nextItems = prev.map(item => {
          if (item.type === 'cancellation' && item.requestId === resolvedRequestId && item.status === 'active') {
            changed = true;
            nextMap[item.id] = 'archived';
            (item.relatedIds || []).forEach(rid => { nextMap[rid] = 'archived'; });
            return { ...item, status: 'archived' as PortalAlertStatus };
          }
          return item;
        });
        if (changed) {
          statusMapRef.current = nextMap;
          try {
            localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify({ statusMap: nextMap, items: nextItems }));
          } catch {
            // ignore
          }
        }
        return changed ? nextItems : prev;
      });
    };
    window.addEventListener('owner_cancellation_resolved', handleCancellationResolved);

    return () => {
      unsubMsg();
      unsubShifts();
      unsubOwnerNotif();
      window.removeEventListener('owner_cancellation_resolved', handleCancellationResolved);
    };
  }, [currentUser, ownerTruck]);

  const activeAlerts = alertLogItems.filter(a => a.status === 'active');
  const archivedAlerts = alertLogItems.filter(a => a.status === 'archived');
  const latestNotification = activeAlerts.length > 0 ? activeAlerts[0] : null;

  useEffect(() => {
    if (searchParams.get('forgot') === 'true' || searchParams.get('reset') === 'true') {
      setIsForgotPassword(true);
    }
    const emailParam = searchParams.get('email');
    if (emailParam) {
      setEmail(emailParam);
    }
    const tabParam = searchParams.get('tab');
    if (tabParam === 'overview' || tabParam === 'trucks') {
      setActiveTab(tabParam);
    } else if (tabParam === 'profile') {
      setActiveTab('profile');
    } else if (tabParam === 'menu') {
      setActiveTab('menu');
    } else if (tabParam === 'special-offers' || tabParam === 'offers') {
      setActiveTab('special-offers');
    } else if (tabParam === 'media' || tabParam === 'media_vault' || tabParam === 'logos') {
      setActiveTab('media');
    } else if (tabParam === 'schedule' || tabParam === 'stops' || tabParam === 'operating_stops') {
      setActiveTab('schedule');
    } else if (tabParam === 'qr_studio' || tabParam === 'qr' || tabParam === 'qr-sign') {
      setActiveTab('qr_studio');
    } else if (tabParam === 'label_studio' || tabParam === 'labels' || tabParam === 'kitchen-labels') {
      setActiveTab('label_studio');
    } else if (tabParam === 'sign_studio' || tabParam === 'signs' || tabParam === 'sign-studio' || tabParam === 'menu_signs') {
      setActiveTab('sign_studio');
    } else if (tabParam === 'review_sync' || tabParam === 'reviews') {
      setActiveTab('review_sync');
    } else if (tabParam === 'invoice_branding' || tabParam === 'invoice-branding') {
      setActiveTab('invoice_branding');
    } else if (tabParam === 'messaging' || tabParam === 'messenger' || tabParam === 'chat' || tabParam === 'messages') {
      setActiveTab(tabParam === 'messenger' ? 'messenger' : 'messaging');
    } else if (tabParam === 'catering' || tabParam === 'rfps' || tabParam === 'bids' || tabParam === 'rfp') {
      setActiveTab(tabParam === 'rfps' ? 'rfps' : 'catering');
    } else if (tabParam === 'followers' || tabParam === 'subscribers' || tabParam === 'crm' || tabParam === 'marketing') {
      setActiveTab('followers');
    } else if (tabParam === 'compliance' || tabParam === 'vault' || tabParam === 'documents') {
      setActiveTab('compliance');
    } else if (tabParam === 'social') {
      setActiveTab('social');
    } else if (tabParam === 'locations') {
      setActiveTab('locations');
    } else if (tabParam === 'packages' || tabParam === 'saved_packages' || tabParam === 'menu_packages' || tabParam === 'menu-packages') {
      setActiveTab('packages');
    } else if (tabParam === 'manual_leads' || tabParam === 'manual_bidding' || tabParam === 'lead_intake') {
      setActiveTab(tabParam);
    } else if (tabParam === 'sales_tax_lookup' || tabParam === 'tax_lookup' || tabParam === 'tax_overrides') {
      setActiveTab(tabParam);
    } else if (tabParam === 'square' || tabParam === 'invoices' || tabParam === 'pos') {
      setActiveTab(tabParam === 'invoices' ? 'invoices' : 'square');
    } else if (tabParam === 'billing_vault') {
      setActiveTab('billing_vault');
    } else if (tabParam === 'stripe' || tabParam === 'stripe_billing' || tabParam === 'payments' || tabParam === 'spot_fees') {
      setActiveTab('stripe_billing');
    } else if (tabParam === 'ledger' || tabParam === 'payouts' || tabParam === 'accounting' || tabParam === 'transactions') {
      setActiveTab('locations');
    } else if (tabParam === 'monthly_calendar' || tabParam === 'monthly-calendar' || tabParam === 'commitment_calendar') {
      setActiveTab('monthly_calendar');
    } else if (tabParam === 'calendar' || tabParam === 'booking' || tabParam === 'events') {
      setActiveTab('calendar');
    } else if (tabParam === 'briefing' || tabParam === 'instructions' || tabParam === 'dispatch') {
      setActiveTab('briefing');
    } else if (tabParam === 'analytics' || tabParam === 'reports' || tabParam === 'telemetry' || tabParam === 'bi') {
      setActiveTab('analytics');
    } else if (tabParam === 'account' || tabParam === 'settings' || tabParam === 'bug_reporter' || tabParam === 'google_calendar') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  if (loading) {
    return <div className="flex justify-center items-center h-64">Loading...</div>;
  }

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Please enter your email address to receive a password reset link.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSuccessEmail(email.trim());
      setResetSent(true);
    } catch (err: unknown) {
      const authError = err as AuthError;
      switch (authError.code) {
        case 'auth/user-not-found':
          setError('No food truck owner account was found with that email address.');
          break;
        case 'auth/invalid-email':
          setError('Please enter a valid email address.');
          break;
        case 'auth/too-many-requests':
          setError('Too many requests. Please wait a moment before trying again.');
          break;
        default:
          console.error('Password reset error:', err);
          setError(authError.message || 'Failed to send password reset email. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isLogin) {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        if (userCredential.user) {
          markSessionEstablished(userCredential.user.uid);
        }
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        markSessionEstablished(user.uid);
        
        // Create initial owner profile in Firestore with proper RBAC role
        const initialRole = user.email?.toLowerCase() === 'gourminis@gmail.com' ? 'super_admin' : 'truck_owner';
        const resolvedName = name || user.email?.split('@')[0] || 'Unknown';
        await setDoc(doc(db, 'owners', user.uid), {
          uid: user.uid,
          email: user.email,
          name: resolvedName,
          role: initialRole,
          isAdmin: initialRole === 'super_admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        adminNotificationService.triggerNotification({
          id: `admin-user-join-${user.uid}`,
          type: 'NEW_USER_JOIN',
          title: `👤 New Truck Owner Joined: ${resolvedName}`,
          message: `${resolvedName} (${user.email || 'No email'}) registered a new Food Truck Owner account.`,
          userId: user.uid,
          eventDetails: {
            userName: resolvedName,
            userEmail: user.email || '',
            userRole: initialRole
          }
        }).catch(() => {});
      }
    } catch (err: unknown) {
      const authError = err as AuthError;
      const code = authError?.code || '';
      const msg = authError?.message || '';

      if (code.includes('requests-from-referer') || msg.includes('requests-from-referer')) {
        setError('REFERER_BLOCKED');
        return;
      }
      
      switch (authError.code) {
        case 'auth/operation-not-allowed':
          setError('EMAIL_PROVIDER_DISABLED');
          break;
        case 'auth/invalid-credential':
        case 'auth/user-not-found':
        case 'auth/wrong-password':
          setError('Invalid email or password. Please try again.');
          break;
        case 'auth/email-already-in-use':
          setError('This email is already registered. Please log in instead.');
          break;
        case 'auth/weak-password':
          setError('Password is too weak. Please use at least 6 characters.');
          break;
        default:
          console.error('Auth error:', err);
          setError(authError.message || 'An unexpected error occurred during authentication.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      markSessionEstablished(user.uid);

      const docRef = doc(db, 'owners', user.uid);
      const existingSnap = await getDoc(docRef);
      const existingData = existingSnap.exists() ? existingSnap.data() : null;
      const isSuperAdminEmail = user.email?.toLowerCase() === 'gourminis@gmail.com';
      const resolvedRole = isSuperAdminEmail
        ? 'super_admin'
        : (existingData?.role || 'truck_owner');
      const resolvedName = existingData?.name || user.displayName || user.email?.split('@')[0] || 'Truck Owner';

      await setDoc(docRef, {
        uid: user.uid,
        email: user.email || '',
        name: resolvedName,
        photoURL: user.photoURL || existingData?.photoURL || '',
        role: resolvedRole,
        isAdmin: resolvedRole === 'super_admin',
        updatedAt: serverTimestamp(),
        ...(existingData ? {} : { createdAt: serverTimestamp() })
      }, { merge: true });

      await refreshProfile();
    } catch (err: unknown) {
      const authError = err as AuthError;
      if (authError.code === 'auth/popup-closed-by-user' || authError.code === 'auth/cancelled-popup-request') {
        return;
      }
      if (authError?.code?.includes('requests-from-referer') || authError?.message?.includes('requests-from-referer')) {
        setError('REFERER_BLOCKED');
        return;
      }
      setError(authError.message || 'Google Sign-In failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  // RESTRICT FOODIE ACCOUNTS: Block foodies from accessing food truck owner dashboard
  if (currentUser && role === 'foodie' && !isSuperAdmin) {
    return (
      <div className="max-w-md mx-4 sm:mx-auto my-8 sm:my-12 bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-300 dark:border-amber-800 shadow-xl p-6 sm:p-8 text-center space-y-5">
        <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 rounded-2xl flex items-center justify-center mx-auto text-amber-600 shadow-xs">
          <Shield className="h-8 w-8" />
        </div>
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 mb-2">
            Foodie Account Detected
          </span>
          <h2 className="text-xl font-black text-slate-900 dark:text-white">Vendor Portal Restricted</h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
            Your account (<strong className="text-slate-900 dark:text-white">{currentUser.email}</strong>) is registered as a <strong>Foodie Diner</strong>. The Food Truck Owner Portal is reserved for verified food truck operators.
          </p>
        </div>
        <div className="pt-2 flex flex-col gap-2.5">
          <button
            onClick={() => navigate('/dashboard/foodie')}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Go to My Foodie Hub</span>
          </button>
          <button
            onClick={handleSignOut}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition-all cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (currentUser) {
    // Map sidebar route IDs directly to activeTab keys and preserve active truckId in search params
    const handleSidebarRouteChange = (routeId: string) => {
      setActiveTab(routeId);
      const nextParams: Record<string, string> = { tab: routeId };
      if (isRegisteredTruck(ownerTruck)) {
        nextParams.truckId = ownerTruck.id;
      }
      setSearchParams(nextParams);
    };

    const hasRegisteredTruck = isRegisteredTruck(ownerTruck);

    return (
      <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row lg:items-start overflow-x-clip">
        {/* Responsive Vertical Sidebar with Global Truck Selector */}
        <VendorSidebarNav
          activeRoute={activeTab}
          isSuperAdmin={isSuperAdmin}
          isLocationAdmin={isLocationAdmin}
          isPro={isPro}
          onRouteChange={handleSidebarRouteChange}
          trucks={ownerTrucksList}
          selectedTruck={ownerTruck}
          onSelectTruck={(tid) => handleSelectOwnerTruck(tid)}
          vendorProfile={{
            truckName: ownerTruck?.name || userProfile?.name || currentUser.email?.split('@')[0] || 'My Food Truck',
            cuisine: ownerTruck?.cuisine || 'Gourmet Catering & Mobile Street Food',
            avatarUrl: ownerTruck ? getTruckLogoImage(ownerTruck) : '',
            isOnline: isOnline,
            ownerEmail: currentUser.email || 'vendor@bellevue.io'
          }}
          onToggleOnlineStatus={() => setIsOnline(!isOnline)}
          onLogout={handleSignOut}
          badgeCounts={{ rfps: 3, messenger: 2, compliance: 0 }}
          onOpenPublicTruckPage={() => navigate(hasRegisteredTruck ? `/trucks/${ownerTruck.id}` : '/trucks')}
        />

        {/* Main Content Pane */}
        <main className="flex-1 w-full min-w-0 px-3.5 py-4 sm:px-6 sm:py-6 lg:p-8 space-y-6 max-w-7xl mx-auto overflow-x-clip">
          <header className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs">
            {/* Row 1: Condensed Identity, Active Truck Switcher & Global Menu Controls */}
            <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 rounded-t-2xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 overflow-hidden flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  {ownerTruck ? (
                    <img
                      src={getTruckLogoImage(ownerTruck)}
                      alt={ownerTruck.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Truck className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 leading-none">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 shrink-0">
                      <Shield className="h-3 w-3" />
                      Vendor Hub
                    </span>
                    <span className="text-slate-300 dark:text-slate-700 text-[10px]">•</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate max-w-[150px] sm:max-w-[220px]">
                      {userProfile?.name || currentUser.email}
                    </span>
                  </div>
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate leading-snug">
                    {hasRegisteredTruck ? ownerTruck.name : 'Food Truck Management'}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {/* Synchronized Active Truck Switcher */}
                {ownerTrucksList.length > 0 ? (
                  <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0 hidden sm:inline tabular-nums">
                      Truck ({ownerTrucksList.length}):
                    </span>
                    <select
                      value={ownerTruck?.id || ownerTrucksList[0]?.id || ''}
                      onChange={(e) => handleSelectOwnerTruck(e.target.value)}
                      aria-label="Switch Active Truck"
                      className="bg-transparent text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer pr-6 max-w-[165px] sm:max-w-[200px] truncate"
                    >
                      {ownerTrucksList.map((t: any) => (
                        <option key={t.id} value={t.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                          {t.name}{t.cuisine ? ` (${t.cuisine})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSidebarRouteChange('trucks')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5" />
                    Register Truck
                  </button>
                )}

                {/* Real-time Owner Notification Center with Audio Alerts & Deep Linking */}
                <OwnerNotificationCenter
                  truckId={ownerTruck?.id || 'truck-1'}
                  onSelectRequest={(reqId) => {
                    setActiveTab('catering');
                    setSearchParams({ tab: 'catering', requestId: reqId, ...(hasRegisteredTruck ? { truckId: ownerTruck.id } : {}) });
                  }}
                  onSelectCancellation={(reqId) => {
                    setActiveTab('catering');
                    setSearchParams({ tab: 'catering', requestId: reqId, cancellation: 'true', ...(hasRegisteredTruck ? { truckId: ownerTruck.id } : {}) });
                  }}
                  onNavigateToTab={(tab, ctx) => {
                    setActiveTab(tab);
                    const params: Record<string, string> = { tab };
                    if (hasRegisteredTruck) params.truckId = ownerTruck.id;
                    if (ctx?.requestId) params.requestId = ctx.requestId;
                    if (ctx?.openCancellationModal) params.cancellation = 'true';
                    setSearchParams(params);
                  }}
                />

                <GoogleCalendarQuickButton
                  ownerId={currentUser?.uid}
                  trucks={ownerTrucksList.length > 0 ? ownerTrucksList : (ownerTruck ? [ownerTruck] : [])}
                  activeTruckId={ownerTruck?.id}
                  variant="compact"
                />

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            </div>

            {/* Row 2: Condensed PRO Membership & Fee-Waiver Bar (compact on mobile to avoid header bloat) */}
            <div
              className={`hidden sm:flex px-3.5 py-1.5 sm:px-4 border-t flex-wrap items-center justify-between gap-2 text-xs ${
                isPro
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200/70 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-100'
                  : 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-200/70 dark:border-indigo-800/60 text-indigo-950 dark:text-indigo-100'
              }`}
            >
              {isPro ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-current shrink-0" />
                    <span className="font-extrabold uppercase tracking-wider text-[11px] text-emerald-800 dark:text-emerald-300">
                      PRO Active · $0.00 Spot Fees
                    </span>
                    <span className="hidden md:inline text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                      • 100% fee waiver (~$140/mo saved)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('calendar');
                        setSearchParams({ tab: 'calendar', ...(hasRegisteredTruck ? { truckId: ownerTruck.id } : {}) });
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" />
                      <span>Book Spots ($0)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('analytics');
                        setSearchParams({ tab: 'analytics', ...(hasRegisteredTruck ? { truckId: ownerTruck.id } : {}) });
                      }}
                      className="px-2.5 py-1 bg-white/80 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px] rounded-lg border border-emerald-200/80 dark:border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <BarChart2 className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                      <span>Analytics</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleProSubscription}
                      disabled={isTogglingPro}
                      className="px-2 py-1 text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-300/80 hover:text-emerald-950 dark:hover:text-white hover:bg-emerald-200/50 dark:hover:bg-emerald-900/50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      title="Click to pause PRO subscription"
                    >
                      {isTogglingPro ? 'Syncing...' : 'Pause PRO'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <CreditCard className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="font-extrabold uppercase tracking-wider text-[11px] text-indigo-900 dark:text-indigo-200">
                      Free Plan · $35.00/spot
                    </span>
                    <span className="hidden md:inline text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                      • Waive spot fees to $0.00 & unlock live analytics
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleProSubscription}
                    disabled={isTogglingPro}
                    className="px-3 py-1 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-[11px] rounded-lg shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    title="Click to activate PRO subscription"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300 fill-amber-300" />
                    <span>{isTogglingPro ? 'Activating PRO...' : 'Activate PRO ($0 Fees)'}</span>
                  </button>
                </>
              )}
            </div>

            {/* Inline PRO Toggle Feedback Notice */}
            {proToggleMessage && (
              <div className="px-3.5 py-1.5 sm:px-4 border-t border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{proToggleMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setProToggleMessage(null)}
                  className="p-0.5 text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 rounded cursor-pointer shrink-0"
                  aria-label="Dismiss PRO status message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Inline Alert Box Error Notice */}
            {alertBoxError && (
              <div className="px-3.5 py-1.5 sm:px-4 border-t border-rose-500/40 bg-rose-950/90 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  {alertBoxError}
                </span>
                <button
                  type="button"
                  onClick={() => setAlertBoxError(null)}
                  className="text-rose-300 hover:text-white p-0.5 cursor-pointer shrink-0"
                  aria-label="Dismiss alert error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Row 3: Condensed Live Message & Notification Alert Ticker Strip */}
            <div
              className={`border-t transition-colors ${!isHistoryLogOpen ? 'rounded-b-2xl' : ''} ${
                latestNotification
                  ? latestNotification.type === 'cancellation'
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                    : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/60 text-slate-900 dark:text-slate-100'
                  : 'bg-slate-50/80 dark:bg-slate-950/50 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {latestNotification ? (
                <div className="px-3.5 py-2 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 flex items-center justify-center relative ${
                        latestNotification.type === 'cancellation'
                          ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                          : latestNotification.type === 'booking'
                          ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                          : latestNotification.type === 'catering'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {latestNotification.type === 'cancellation' ? (
                        <AlertTriangle className="w-3.5 h-3.5 animate-bounce" />
                      ) : latestNotification.type === 'booking' ? (
                        <Calendar className="w-3.5 h-3.5" />
                      ) : latestNotification.type === 'catering' ? (
                        <UtensilsCrossed className="w-3.5 h-3.5" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                      <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                        <span
                          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                            latestNotification.type === 'cancellation' ? 'bg-red-400' : 'bg-emerald-400'
                          }`}
                        ></span>
                        <span
                          className={`relative inline-flex rounded-full h-2 w-2 ${
                            latestNotification.type === 'cancellation' ? 'bg-red-500' : 'bg-emerald-500'
                          }`}
                        ></span>
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span
                        className={`font-black uppercase tracking-wider text-[11px] flex items-center gap-1 shrink-0 ${
                          latestNotification.type === 'cancellation'
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        <Bell className="w-3 h-3" />
                        {latestNotification.title}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {latestNotification.timeAgo}
                      </span>
                      {activeAlerts.length > 1 && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                          (+{activeAlerts.length - 1})
                        </span>
                      )}
                      <span className="text-slate-600 dark:text-slate-300 truncate min-w-0">
                        — {latestNotification.message}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end lg:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        const targetTab = latestNotification.targetTab;
                        setActiveTab(targetTab);
                        const params: Record<string, string> = { tab: targetTab };
                        if (latestNotification.requestId) {
                          params.requestId = latestNotification.requestId;
                          if (latestNotification.type === 'cancellation') {
                            params.cancellation = 'true';
                          }
                        }
                        setSearchParams(params);
                      }}
                      className={`px-2.5 py-1 text-white font-bold text-[11px] rounded-lg transition-colors flex items-center gap-0.5 cursor-pointer ${
                        latestNotification.type === 'cancellation'
                          ? 'bg-red-600 hover:bg-red-500'
                          : 'bg-sky-600 hover:bg-sky-500'
                      }`}
                    >
                      <span>{latestNotification.actionLabel || 'View'}</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateAlertStatus(latestNotification, 'archived')}
                      className="px-2 py-1 bg-white/80 dark:bg-slate-800 hover:bg-amber-500 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                      title="Archive this alert so it does not return"
                    >
                      <Archive className="w-3 h-3 text-amber-500" />
                      <span className="hidden sm:inline">Archive</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateAlertStatus(latestNotification, 'deleted')}
                      className="px-2 py-1 bg-white/80 dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                      title="Permanently delete and clear this alert"
                    >
                      <Trash2 className="w-3 h-3 text-rose-500" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsHistoryLogOpen(prev => !prev)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
                        isHistoryLogOpen
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Toggle Alert History Log"
                    >
                      <History className="w-3 h-3" />
                      <span>History ({activeAlerts.length})</span>
                      {isHistoryLogOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-1.5 sm:px-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="font-bold text-slate-700 dark:text-slate-200 text-[11px]">Alerts Cleared</span>
                    <span className="text-slate-500 dark:text-slate-400 text-[11px] hidden sm:inline truncate">
                      • Closed, archived, and deleted alerts will not return.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsHistoryLogOpen(prev => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      isHistoryLogOpen
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <History className="w-3 h-3 text-sky-500 dark:text-sky-400" />
                    <span>
                      History ({activeAlerts.length} Active · {archivedAlerts.length} Archived)
                    </span>
                    {isHistoryLogOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>
              )}
            </div>

            {/* Collapsible Alert History Log Drawer */}
            {isHistoryLogOpen && (
              <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/90 px-3.5 py-3 sm:px-4 space-y-2.5 rounded-b-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                      Alert History Log
                    </span>
                    <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('unarchived')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                          historyFilter === 'unarchived'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Active ({activeAlerts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('archived')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                          historyFilter === 'archived'
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        Archived ({archivedAlerts.length})
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {historyFilter === 'unarchived' && activeAlerts.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleBulkUpdateAlerts('active', 'archived')}
                          className="px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          <span>Archive All ({activeAlerts.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkUpdateAlerts('active', 'deleted')}
                          className="px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete All</span>
                        </button>
                      </>
                    )}
                    {historyFilter === 'archived' && archivedAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleBulkUpdateAlerts('archived', 'deleted')}
                        className="px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear Archived ({archivedAlerts.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {(historyFilter === 'unarchived' ? activeAlerts : archivedAlerts).length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center gap-1">
                      <Inbox className="w-4 h-4 text-slate-400" />
                      <span>
                        {historyFilter === 'unarchived'
                          ? 'No active alerts remaining. All alerts have been archived or cleared.'
                          : 'No archived alerts in your history log.'}
                      </span>
                    </div>
                  ) : (
                    (historyFilter === 'unarchived' ? activeAlerts : archivedAlerts).map(item => (
                      <div
                        key={item.id}
                        className="p-2 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 font-mono">
                              {item.timeAgo}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                item.status === 'active'
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {item.status === 'active' ? 'Active' : 'Archived'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">{item.message}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab(item.targetTab);
                              const params: Record<string, string> = { tab: item.targetTab };
                              if (item.requestId) params.requestId = item.requestId;
                              setSearchParams(params);
                            }}
                            className="px-2 py-1 bg-sky-50 dark:bg-sky-600/20 hover:bg-sky-600 text-sky-700 dark:text-sky-300 hover:text-white border border-sky-200 dark:border-sky-500/30 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            {item.actionLabel || 'Open'}
                          </button>
                          {item.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateAlertStatus(item, 'archived')}
                              className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-600 text-slate-700 dark:text-slate-300 hover:text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                              title="Archive alert"
                            >
                              <Archive className="w-3 h-3" />
                              <span>Archive</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleUpdateAlertStatus(item, 'active')}
                              className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 text-slate-700 dark:text-slate-300 hover:text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                              title="Restore alert to active"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUpdateAlertStatus(item, 'deleted')}
                            className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 text-slate-700 dark:text-slate-300 hover:text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                            title="Delete alert permanently"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </header>

          {/* ========================================================================= */}
          {/* COLLAPSIBLE QUICK TILES BAR (HIDDEN ON FOCUSED CATERING WORKSPACE)        */}
          {/* ========================================================================= */}
          {activeTab !== 'catering' && activeTab !== 'rfps' && (
          <div className="mb-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setIsTilesExpanded((prev) => {
                    const next = !prev;
                    if (!next) setIsReordering(false);
                    return next;
                  });
                }}
                aria-expanded={isTilesExpanded}
                className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500 dark:text-amber-400 shrink-0" />
                <span className="uppercase tracking-wider">Quick Tiles</span>
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {isTilesExpanded ? 'Expanded' : 'Collapsed · Use sidebar or expand'}
                </span>
                {isTilesExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              <div className="flex items-center gap-2">
                {isTilesExpanded && isReordering && (
                  <button
                    type="button"
                    onClick={handleResetTileOrder}
                    className="px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                    title="Reset to default tile arrangement"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
                {isTilesExpanded && (
                  <button
                    type="button"
                    onClick={() => setIsReordering(!isReordering)}
                    className={`px-3 py-1 text-[11px] font-extrabold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isReordering
                        ? 'bg-amber-600 text-white border-amber-500 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                    <span>{isReordering ? 'Done Reordering' : 'Reorder Tiles'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsTilesExpanded((prev) => {
                      const next = !prev;
                      if (!next) setIsReordering(false);
                      return next;
                    });
                  }}
                  className="px-3 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isTilesExpanded ? 'Hide Quick Tiles' : 'Show Quick Tiles'}
                </button>
              </div>
            </div>

            {isTilesExpanded && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-2 sm:gap-3 pt-1">
                {tileOrder.map((tileId, index) => {
                  const config = TILE_CONFIGS[tileId];
                  if (!config) return null;
                  const IconComponent = config.icon;
                  const active = config.isActive(activeTab);

                  return (
                    <div
                      key={config.id}
                      draggable={isReordering}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, index)}
                      className={`relative group rounded-2xl transition-all ${
                        isReordering ? 'ring-2 ring-dashed ring-amber-400 dark:ring-amber-500/60 p-1 bg-amber-50/30 dark:bg-amber-950/20' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!isReordering) {
                            handleSidebarRouteChange(config.defaultTab);
                          }
                        }}
                        className={`w-full h-full p-2.5 sm:p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1.5 sm:gap-2 relative ${
                          isReordering ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                        } ${
                          active
                            ? config.activeColorClass
                            : config.inactiveColorClass
                        }`}
                      >
                        {config.badge}

                        {isReordering && (
                          <div className="absolute top-1.5 left-1.5 p-1 bg-black/40 text-white rounded-md backdrop-blur-xs">
                            <GripVertical className="w-3 h-3" />
                          </div>
                        )}

                        <div className={`p-2 rounded-xl ${active ? 'bg-white/20' : config.iconContainerClass}`}>
                          <IconComponent className="h-5 w-5" />
                        </div>
                        <span className="text-[11px] sm:text-xs font-black tracking-tight text-center break-words leading-tight">{config.label}</span>
                      </button>

                      {isReordering && (
                        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900 border border-slate-700 text-white p-0.5 rounded-full shadow-md z-10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveTile(index, 'left');
                            }}
                            disabled={index === 0}
                            className="p-1 hover:bg-slate-700 rounded-full disabled:opacity-30 cursor-pointer"
                            title="Move left"
                          >
                            <MoveLeft className="w-3 h-3" />
                          </button>
                          <span className="text-[9px] font-mono px-1">{index + 1}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveTile(index, 'right');
                            }}
                            disabled={index === tileOrder.length - 1}
                            className="p-1 hover:bg-slate-700 rounded-full disabled:opacity-30 cursor-pointer"
                            title="Move right"
                          >
                            <MoveRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* SUB-CATEGORY CHIPS: TOOLS & SETTINGS */}
            {(activeTab === 'compliance' || activeTab === 'account' || activeTab === 'google_calendar') && (
              <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2 animate-in fade-in">
                <button
                  type="button"
                  onClick={() => handleSidebarRouteChange('compliance')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    activeTab === 'compliance'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Document Vault
                </button>
                <button
                  type="button"
                  onClick={() => handleSidebarRouteChange('google_calendar')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    activeTab === 'google_calendar'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Google Calendar Sync
                </button>
                <button
                  type="button"
                  onClick={() => handleSidebarRouteChange('account')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    activeTab === 'account'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Account Settings
                </button>
              </div>
            )}
          </div>
          )}

          {activeTab === 'profile' || activeTab === 'menu' || activeTab === 'special-offers' || activeTab === 'media' || activeTab === 'media_vault' || activeTab === 'schedule' ? (
            hasRegisteredTruck ? (
              <TruckWorkspaceEditors
                key={ownerTruck.id}
                truck={ownerTruck}
                activeTab={(activeTab === 'media_vault' ? 'media' : activeTab) as TruckEditorTab}
                onTruckUpdated={handleTruckUpdated}
                onNavigateTab={(tab) => handleSidebarRouteChange(tab)}
              />
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center max-w-xl mx-auto space-y-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
                  <Store className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Register a Food Truck First</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Add your food truck under My Trucks to customize its profile, menu catalog, special offers, logos, and operating stops.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSidebarRouteChange('trucks')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  Go to My Trucks
                </button>
              </div>
            )
          ) : activeTab === 'invoice_branding' ? (
            hasRegisteredTruck ? (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                      <Palette className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        Catering Invoice Branding · {ownerTruck.name}
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
                        Customize colors, header layout, logo placement, payment terms, and PDF invoice styling for quotes and catering invoices sent from this truck.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInvoiceBrandingOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Palette className="w-4 h-4" />
                      Open Invoice Designer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSidebarRouteChange('billing_vault')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                      Invoices & Payments
                    </button>
                  </div>
                </div>

                <InvoiceVisualCustomizerModal
                  isOpen={invoiceBrandingOpen}
                  onClose={() => setInvoiceBrandingOpen(false)}
                  truckId={ownerTruck.id}
                  truckName={ownerTruck.name}
                />
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center max-w-xl mx-auto space-y-4">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Select or Register a Truck</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Register a truck under My Trucks before customizing catering invoice branding.
                </p>
                <button
                  type="button"
                  onClick={() => handleSidebarRouteChange('trucks')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                >
                  Go to My Trucks
                </button>
              </div>
            )
          ) : activeTab === 'followers' || activeTab === 'subscribers' || activeTab === 'crm' || activeTab === 'marketing' ? (
            <FollowersCrmPortal
              key={ownerTruck?.id || 'followers'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              }}
              locations={[]}
              ownerEmail={currentUser?.email}
              onNavigateToTab={(tab, params) => {
                setActiveTab(tab);
                if (params) {
                  const newParams = new URLSearchParams(searchParams);
                  Object.entries(params).forEach(([k, v]) => newParams.set(k, v));
                  setSearchParams(newParams);
                }
              }}
            />
          ) : activeTab === 'qr_studio' || activeTab === 'qr' || activeTab === 'qr-sign' ? (
            <OwnerQrStudioHub
              key={ownerTruck?.id || 'qr_studio'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              }}
              trucks={ownerTrucksList}
              onNavigateToKitchenLabels={() => handleSidebarRouteChange('label_studio')}
            />
          ) : activeTab === 'label_studio' || activeTab === 'labels' || activeTab === 'kitchen-labels' ? (
            <KitchenLabelStudio
              key={ownerTruck?.id || 'label_studio'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              }}
              trucks={ownerTrucksList}
              onNavigateToQrStudio={() => handleSidebarRouteChange('qr_studio')}
            />
          ) : activeTab === 'sign_studio' || activeTab === 'signs' || activeTab === 'sign-studio' || activeTab === 'menu_signs' ? (
            <CustomSignStudio
              key={ownerTruck?.id || 'sign_studio'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                description: '',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              } as any}
              trucks={ownerTrucksList}
              onNavigateToQrStudio={() => handleSidebarRouteChange('qr_studio')}
              onNavigateToKitchenLabels={() => handleSidebarRouteChange('label_studio')}
            />
          ) : activeTab === 'review_sync' || activeTab === 'reviews' ? (
            <OwnerReviewSyncTab
              key={ownerTruck?.id || 'review_sync'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              }}
              onTruckUpdated={(updatedTruck) => {
                handleTruckUpdated(updatedTruck);
              }}
            />
          ) : activeTab === 'trucks' || activeTab === 'overview' ? (
            <TruckManager
              activeTruckId={ownerTruck?.id}
              onSelectTruckAndTab={(tid, tab) => handleSelectOwnerTruck(tid, tab)}
              onTrucksChanged={fetchOwnerTrucks}
            />
          ) : activeTab === 'messaging' || activeTab === 'messenger' ? (
            <OwnerMessagingHubTab
              key={ownerTruck?.id || 'messaging'}
              truck={ownerTruck || {
                id: `truck_${currentUser.uid}`,
                name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                cuisine: 'Gourmet Street Food & Mobile Catering',
                ownerId: currentUser.uid,
                priceCategory: '$$',
                rating: 5.0,
                reviewCount: 38
              }}
              initialRecipientEmail={searchParams.get('recipientEmail') || searchParams.get('email') || undefined}
              initialRecipientName={searchParams.get('recipientName') || searchParams.get('name') || undefined}
              initialRecipientId={searchParams.get('recipientId') || searchParams.get('foodieId') || searchParams.get('userId') || undefined}
              initialRecipientAvatar={searchParams.get('recipientAvatar') || searchParams.get('avatar') || undefined}
              initialConvId={searchParams.get('convId') || searchParams.get('conversationId') || undefined}
              initialTabType={(searchParams.get('type') as any) || undefined}
              onNavigateToFollowers={() => {
                handleSidebarRouteChange('followers');
              }}
            />
          ) : activeTab === 'sales_tax_lookup' || activeTab === 'tax_lookup' || activeTab === 'tax_overrides' ? (
            <SalesTaxRateLookupTool />
          ) : activeTab === 'monthly_calendar' || activeTab === 'monthly-calendar' || activeTab === 'commitment_calendar' ? (
            <OwnerCateringBiddingTab
              key={`standalone-monthly-calendar-${ownerTruck?.id || 'default'}`}
              truckId={ownerTruck?.id || 'truck-1'}
              ownerId={currentUser?.uid}
              trucks={ownerTrucksList}
              onSelectTruck={(tid) => handleSelectOwnerTruck(tid)}
              standaloneCalendarMode={true}
              onNavigateToBookSpots={() => {
                handleSidebarRouteChange('calendar');
              }}
              onNavigateToCateringPipeline={(mode) => {
                setActiveTab('catering');
                const params: Record<string, string> = { tab: 'catering' };
                if (hasRegisteredTruck) params.truckId = ownerTruck.id;
                if (mode && mode !== 'MARKETPLACE') params.portalMode = mode;
                setSearchParams(params);
              }}
              onNavigateToBriefing={(locationId, bookingId) => {
                const params: Record<string, string> = { tab: 'briefing' };
                if (hasRegisteredTruck) params.truckId = ownerTruck.id;
                if (locationId) params.locationId = locationId;
                if (bookingId) params.bookingId = bookingId;
                setActiveTab('briefing');
                setSearchParams(params);
              }}
            />
          ) : activeTab === 'catering' || activeTab === 'rfps' ? (
            <OwnerCateringBiddingTab
              key={`catering-bidding-hub-${ownerTruck?.id || 'default'}`}
              truckId={ownerTruck?.id || 'truck-1'}
              ownerId={currentUser?.uid}
              trucks={ownerTrucksList}
              onSelectTruck={(tid) => handleSelectOwnerTruck(tid)}
              initialSelectedRequestId={searchParams.get('requestId') || undefined}
              onNavigateToBookSpots={() => {
                handleSidebarRouteChange('calendar');
              }}
              onNavigateToBriefing={(locationId, bookingId) => {
                const params: Record<string, string> = { tab: 'briefing' };
                if (hasRegisteredTruck) params.truckId = ownerTruck.id;
                if (locationId) params.locationId = locationId;
                if (bookingId) params.bookingId = bookingId;
                setActiveTab('briefing');
                setSearchParams(params);
              }}
            />
          ) : activeTab === 'manual_leads' || activeTab === 'manual_bidding' || activeTab === 'lead_intake' ? (
            <ManualLeadsPipelineTab key={ownerTruck?.id || 'manual_leads'} truckId={ownerTruck?.id || 'truck-1'} />
          ) : activeTab === 'packages' || activeTab === 'saved_packages' || activeTab === 'menu_packages' || activeTab === 'fee_presets' || activeTab === 'travel_fees' || activeTab === 'adjusters' ? (
            <SavedPackagesCRUDManager
              key={ownerTruck?.id || 'packages'}
              truckId={ownerTruck?.id || 'truck-1'}
              trucks={ownerTrucksList}
              onSelectTruck={(tid) => handleSelectOwnerTruck(tid)}
              isOpen={true}
              isStandalonePage={true}
              onClose={() => {}}
            />
          ) : activeTab === 'compliance' ? (
            <OwnerComplianceVault
              key={ownerTruck?.id || 'compliance'}
              initialTruckId={ownerTruck?.id || searchParams.get('truckId') || undefined}
            />
          ) : activeTab === 'social' ? (
            <SocialPublisher
              key={ownerTruck?.id || 'social'}
              initialTruckId={ownerTruck?.id || searchParams.get('truckId') || undefined}
              initialScheduleId={searchParams.get('scheduleId') || undefined}
            />
          ) : activeTab === 'calendar' ? (
            <OwnerCalendarDashboard
              ownerId={currentUser?.uid}
              activeTruckId={ownerTruck?.id}
              onSelectTruck={(tid) => handleSelectOwnerTruck(tid)}
              onOpenRfpInBiddingPortal={(requestId) => {
                setSearchParams({ tab: 'catering', requestId, openProposal: 'true', ...(hasRegisteredTruck ? { truckId: ownerTruck.id } : {}) });
                setActiveTab('catering');
              }}
            />
          ) : activeTab === 'briefing' ? (
            <LocationInstructionDetail 
              locationId={searchParams.get('locationId') || undefined}
              bookingId={searchParams.get('bookingId') || undefined}
              onBack={() => handleSidebarRouteChange('calendar')}
            />
          ) : activeTab === 'locations' ? (
            <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">Location Management & Shift Configuration</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Configure Location Shifts and property management are now managed exclusively in the dedicated <strong>Location Admin Portal</strong>.
              </p>
              {(isLocationAdmin || isSuperAdmin) ? (
                <button
                  onClick={() => navigate('/admin/locations')}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-sm transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Go to Location Admin Portal</span>
                </button>
              ) : (
                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-3 rounded-xl max-w-md mx-auto">
                  Location management requires Location Admin or Super Admin permissions.
                </p>
              )}
            </div>
          ) : activeTab === 'analytics' ? (
            <div className="space-y-6">
              {isPro ? (
                <AnalyticsDashboardTab
                  key={ownerTruck?.id || 'analytics'}
                  truck={ownerTruck || {
                    id: `truck_${currentUser.uid}`,
                    name: userProfile?.name ? `${userProfile.name}'s Food Truck` : 'My Food Truck',
                    cuisine: 'Gourmet Street Food & Mobile Catering',
                    ownerId: currentUser.uid,
                    priceCategory: '$$',
                    rating: 5.0,
                    reviewCount: 38
                  }}
                  onNavigateTab={(tab) => handleSidebarRouteChange(tab as string)}
                />
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-12 border border-slate-200 dark:border-slate-800 text-center max-w-2xl mx-auto shadow-sm space-y-6">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center mx-auto text-indigo-600 dark:text-indigo-400 shadow-2xs">
                    <BarChart2 className="w-8 h-8" />
                  </div>
                  <div className="space-y-2">
                    <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
                      Food Truck PRO Feature
                    </span>
                    <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                      Unlock Advanced Owner Analytics & Revenue Forecasting
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      Access real-time sales telemetry, hourly peak foot-traffic surges, order ticket sizes, customer SMS follower expansion, and catering revenue share charts.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Revenue Velocity</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">30-day run-rate predictions</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">$0.00 Spot Fees</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">100% location booking waiver</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-xs font-bold text-amber-600 dark:text-amber-400">Surge Heatmaps</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Peak lunch & dinner volume</div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={handleToggleProSubscription}
                      disabled={isTogglingPro}
                      className="px-6 py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4 fill-white" />
                      <span>{isTogglingPro ? 'Activating PRO...' : 'Activate PRO Subscription & Unlock Analytics'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'square' || activeTab === 'invoices' ? (
            <OwnerMasterPaymentPortal ownerId={currentUser?.uid} initialTab="square_catering" />
          ) : activeTab === 'stripe_billing' ? (
            <OwnerMasterPaymentPortal ownerId={currentUser?.uid} initialTab="spot_fees" />
          ) : activeTab === 'billing_vault' ? (
            <OwnerMasterPaymentPortal ownerId={currentUser?.uid} initialTab="spot_fees" />
          ) : activeTab === 'google_calendar' ? (
            <GoogleCalendarSyncPanel
              ownerId={currentUser?.uid}
              trucks={ownerTrucksList.length > 0 ? ownerTrucksList : (ownerTruck ? [ownerTruck] : [])}
              activeTruckId={ownerTruck?.id}
              mode="inline"
            />
          ) : (
            <AccountSettings />
          )}
        </main>
      </div>
    );
  }

  if (isForgotPassword) {
    return (
      <div className="max-w-md mx-auto w-full space-y-8 mt-12">
        <div className="text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-3 shadow-2xs">
            <KeyRound className="h-6 w-6 text-indigo-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Reset Owner Password
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Enter your food truck owner email address and we will send you a secure Firebase link to reset your password.
          </p>
        </div>

        <div className="bg-white py-8 px-4 shadow-sm sm:rounded-xl border border-slate-200 sm:px-10">
          {resetSent ? (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <h4 className="font-semibold text-emerald-900">Password Reset Link Sent!</h4>
                  <p className="text-emerald-700 mt-1">
                    We sent a password reset email to <strong className="font-semibold">{resetSuccessEmail}</strong>. Please check your inbox (and spam/junk folder) for instructions to set your new password.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setResetSent(false);
                    setError('');
                  }}
                  className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
                >
                  Return to Sign In
                </button>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={submitting}
                  className="w-full text-center text-xs font-medium text-slate-500 hover:text-indigo-600 py-1 transition-colors"
                >
                  {submitting ? 'Sending...' : "Didn't receive the email? Resend reset link"}
                </button>
              </div>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handlePasswordReset}>
              {error && (
                <div className="bg-red-50 border border-red-200 p-4 rounded-md flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700">
                  Email address
                </label>
                <div className="mt-1 relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Mail className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Sending reset link...' : 'Send Password Reset Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setError('');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-4 border border-slate-300 rounded-md text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
                >
                  <ArrowLeft className="h-4 w-4 text-slate-500" />
                  <span>Back to sign in</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto w-full px-4 sm:px-6 space-y-8 mt-8 sm:mt-12">
      <div className="text-center">
        <h2 className="mt-6 text-3xl font-bold tracking-tight text-slate-900">
          {isLogin ? 'Sign in to your account' : 'Register as an owner'}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {isLogin ? 'Or ' : 'Already have an account? '}
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              setError('');
            }}
            className="font-medium text-indigo-600 hover:text-indigo-500 focus:outline-none"
          >
            {isLogin ? 'register a new account' : 'sign in instead'}
          </button>
        </p>
      </div>

      <div className="bg-white py-8 px-4 shadow-sm sm:rounded-xl border border-slate-200 sm:px-10 space-y-6">
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-md shadow-xs transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200"></div>
            <span className="flex-shrink mx-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Or with email
            </span>
            <div className="flex-grow border-t border-slate-200"></div>
          </div>
        </div>

        <form className="space-y-6" onSubmit={handleAuth}>
          {error === 'REFERER_BLOCKED' ? (
            <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-xl text-left space-y-3 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 text-xs">
                  <h4 className="font-bold text-amber-900 text-sm">
                    Google Cloud API Key Restriction Blocked
                  </h4>
                  <p className="text-amber-800 mt-1 leading-relaxed">
                    Google Cloud blocked requests from this preview URL due to API key website (HTTP referrer) restrictions.
                  </p>
                  
                  <div className="mt-3 p-3 bg-white rounded-xl border border-amber-200 text-[11px] text-slate-700 space-y-2">
                    <p className="font-bold text-slate-900">How to resolve in Google Cloud Console:</p>
                    <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                      <li>
                        Open <a href={`https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`} target="_blank" rel="noopener noreferrer" className="font-bold text-indigo-600 underline hover:text-indigo-800">Google Cloud Console &gt; Credentials</a>.
                      </li>
                      <li>Edit key: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-[10px] text-indigo-700">{firebaseConfig.apiKey}</code>.</li>
                      <li>
                        <strong>Recommended:</strong> Set <em>Application restrictions</em> to <strong>None</strong>. (Firebase Web API keys are public client IDs; Firestore rules protect your data).
                      </li>
                      <li>
                        <strong>Or if using Websites:</strong> Ensure trailing <code className="font-mono">/*</code> is present: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[10px]">*.run.app/*</code>.
                      </li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setError('')}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-xs transition-all cursor-pointer"
                      >
                        Retry Sign-In
                      </button>
                      <a
                        href={`https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold text-xs transition-colors flex items-center gap-1"
                      >
                        Open GCP Credentials &rarr;
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : error === 'EMAIL_PROVIDER_DISABLED' ? (
            <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-xl text-left space-y-2.5 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 text-xs space-y-2">
                  <h4 className="font-bold text-amber-900 text-sm">
                    Email/Password Sign-In Is Not Enabled Yet
                  </h4>
                  <p className="text-amber-800 leading-relaxed">
                    Firebase Authentication only enables <strong>Google Sign-In</strong> by default. Click <strong>Continue with Google</strong> above to sign in immediately, or enable Email/Password in Firebase Console.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-xs transition-all cursor-pointer"
                    >
                      Continue with Google
                    </button>
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold text-xs transition-colors"
                    >
                      Enable in Firebase Console &rarr;
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 p-4 rounded-md flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          ) : null}

          {!isLogin && (
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                Full Name or Business Name
              </label>
              <div className="mt-1">
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email address
            </label>
            <div className="mt-1">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              {isLogin && (
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(true);
                    setError('');
                    setResetSent(false);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 focus:outline-none"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="mt-1">
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Please wait...' : (isLogin ? (
                <>
                  <LogIn className="h-5 w-5 mr-2" />
                  Sign in
                </>
              ) : (
                <>
                  <UserPlus className="h-5 w-5 mr-2" />
                  Register
                </>
              ))}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
