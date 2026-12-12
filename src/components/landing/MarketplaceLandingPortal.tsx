import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Truck, 
  Building2, 
  CalendarDays, 
  Sparkles, 
  Utensils, 
  Users, 
  MapPin, 
  ChevronRight, 
  CheckCircle2, 
  ArrowRight, 
  Star, 
  ShieldCheck, 
  Clock, 
  MessageSquare, 
  Heart, 
  Bell, 
  LogIn, 
  X, 
  Send,
  Zap,
  Coffee,
  Globe,
  Award,
  Loader2,
  AlertCircle,
  Share2,
  Bookmark
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { marketplaceService } from '../../services/marketplaceService';
import { SEOContent } from './SEOContent';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { EditableText } from '../common/EditableText';

export function MarketplaceLandingPortal() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  // Active modal state for interactive funnels
  const [activeFunnelModal, setActiveFunnelModal] = useState<string | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Form submission & loading states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successResponse, setSuccessResponse] = useState<any | null>(null);

  // 1. Vendor Registration Form State
  const [vendorForm, setVendorForm] = useState({
    truckName: '',
    contactName: '',
    email: '',
    phone: '',
    cuisine: 'Tacos & Mexican',
    healthPermitNumber: '',
    website: '',
    description: ''
  });

  // 2. Location Hosting Form State
  const [hostForm, setHostForm] = useState({
    propertyName: '',
    address: '',
    contactName: '',
    email: '',
    phone: '',
    parkingSpacesCount: 2,
    targetRotationDays: ['Tuesday', 'Thursday'],
    notes: ''
  });

  // 3. Public Event Form State
  const [publicEventForm, setPublicEventForm] = useState({
    eventName: '',
    venueAddress: '',
    eventDate: '',
    expectedHeadcount: 500,
    truckCountNeeded: 3,
    organizerName: '',
    email: '',
    phone: '',
    details: ''
  });

  // 4. Custom Event Form State
  const [customEventForm, setCustomEventForm] = useState({
    title: '',
    clientName: '',
    email: '',
    phone: '',
    startDate: '',
    endDate: '',
    location: '',
    guestCount: 150,
    budgetEstimate: 3000,
    specialRequests: ''
  });

  // 5. Private Catering Form State
  const [cateringForm, setCateringForm] = useState({
    clientName: '',
    email: '',
    phone: '',
    eventDate: '',
    guestCount: 75,
    locationAddress: '',
    cuisinePreferences: ['Gourmet Fusion', 'Wood-Fired Pizza'],
    budgetPerPerson: 25,
    notes: ''
  });

  // 6. Consumer Foodie Hub Auth & Messenger State
  const [foodieAuthForm, setFoodieAuthForm] = useState({
    email: '',
    name: ''
  });
  const [foodieUserSession, setFoodieUserSession] = useState<{ id: string; email: string; name: string } | null>(null);

  // Social & Messenger State
  const [followedTrucks, setFollowedTrucks] = useState<Record<string, { isFollowing: boolean; count: number }>>({
    'truck-1': { isFollowing: true, count: 148 },
    'truck-2': { isFollowing: false, count: 96 }
  });

  const [activeMessengerTruck, setActiveMessengerTruck] = useState<string>('truck-1');
  const [messageInput, setMessageInput] = useState('');
  const [chatLog, setChatLog] = useState<Array<{ id: string; sender: string; text: string; timestamp: string; isMe: boolean }>>([
    {
      id: 'm1',
      sender: 'El Tacos Supreme (Owner)',
      text: 'Hi there! Welcome to Bellevue Food Trucks. Ask us anything about our upcoming daily menu or locations!',
      timestamp: '10:00 AM',
      isMe: false
    }
  ]);

  // Handle Funnel Form Submissions
  const handleFunnelSubmit = async (e: React.FormEvent, funnelType: string) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (funnelType === 'vendor_register') {
        const res = await marketplaceService.registerVendor(vendorForm);
        setSuccessResponse(res);
      } else if (funnelType === 'host_trucks') {
        const res = await marketplaceService.submitHostLocation(hostForm);
        setSuccessResponse(res);
      } else if (funnelType === 'public_events') {
        const res = await marketplaceService.submitPublicEvent(publicEventForm);
        setSuccessResponse(res);
      } else if (funnelType === 'custom_event') {
        const res = await marketplaceService.submitCustomEvent(customEventForm);
        setSuccessResponse(res);
      } else if (funnelType === 'catering_private') {
        const res = await marketplaceService.requestPrivateCatering(cateringForm);
        setSuccessResponse(res);
      } else if (funnelType === 'foodie_hub') {
        const res = await marketplaceService.authenticateFoodieUser(foodieAuthForm.email, foodieAuthForm.name);
        setFoodieUserSession(res.user);
        setSuccessResponse(res);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit request. Please verify details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Follower Toggle Handler
  const handleToggleFollow = async (truckId: string) => {
    const current = followedTrucks[truckId] || { isFollowing: false, count: 50 };
    const nextAction = current.isFollowing ? 'unfollow' : 'follow';

    // Optimistic UI update
    setFollowedTrucks(prev => ({
      ...prev,
      [truckId]: {
        isFollowing: !current.isFollowing,
        count: current.isFollowing ? Math.max(0, current.count - 1) : current.count + 1
      }
    }));

    try {
      const res = await marketplaceService.toggleFollowTruck({
        userId: foodieUserSession?.id || 'guest_user',
        truckId,
        action: nextAction
      });
      setFollowedTrucks(prev => ({
        ...prev,
        [truckId]: {
          isFollowing: res.isFollowing,
          count: res.followerCount
        }
      }));
    } catch (err) {
      console.error('Follow toggle error:', err);
    }
  };

  // Messenger Message Handler
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;

    const userText = messageInput.trim();
    const newMsg = {
      id: `m_${Date.now()}`,
      sender: foodieUserSession?.name || 'You',
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true
    };

    setChatLog(prev => [...prev, newMsg]);
    setMessageInput('');

    try {
      const res = await marketplaceService.sendMessageToTruck({
        userId: foodieUserSession?.id || 'guest_diner',
        truckId: activeMessengerTruck,
        message: userText,
        senderName: foodieUserSession?.name || 'Bellevue Foodie'
      });

      // Auto-reply mock from vendor
      setTimeout(() => {
        setChatLog(prev => [
          ...prev,
          {
            id: `reply_${Date.now()}`,
            sender: activeMessengerTruck === 'truck-1' ? 'El Tacos Supreme' : 'Seattle Roll Co',
            text: `Thanks for messaging us! Message delivered (${res.messageId}). Our chef will reply shortly!`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isMe: false
          }
        ]);
      }, 1000);
    } catch (err) {
      console.error('Send message error:', err);
    }
  };

  const closeModal = () => {
    setActiveFunnelModal(null);
    setSuccessResponse(null);
    setErrorMessage(null);
  };

  return (
    <div className="bg-slate-950 text-slate-100 min-h-screen font-sans selection:bg-amber-500 selection:text-slate-950">
      
      {/* =========================================================================
          1. HERO SECTION & TOP NAVIGATION BAR
         ========================================================================= */}
      <div className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-b border-slate-800/80">
        
        {/* Background Ambient Lighting FX */}
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-tr from-amber-500/15 via-orange-600/10 to-rose-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 -right-20 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* High-Impact Dual-Sided Hero Header */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-20">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
              <span>Bellevue's Premier Food Truck Marketplace & Booking Network</span>
            </div>

            {/* Headline */}
            <EditableText
              copyKey="marketplace.header_title"
              defaultText="Where Bellevue's Top Food Trucks Meet Corporate Hosts & Foodies"
              as="h1"
              className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight block"
              label="Marketplace Hero Title"
            />

            {/* Subheading */}
            <EditableText
              copyKey="marketplace.header_subtitle"
              defaultText="Book food truck rotations for your office park, license municipal public spots, request itemized catering proposals, or track your favorite local trucks live."
              as="p"
              className="text-base sm:text-lg text-slate-300 leading-relaxed font-normal block"
              multiline
              label="Marketplace Hero Subtitle"
            />

            {/* Primary Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={() => {
                  setSuccessResponse(null);
                  setActiveFunnelModal('host_trucks');
                }}
                className="px-6 py-3.5 rounded-2xl text-sm font-black text-slate-950 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 hover:brightness-110 shadow-xl shadow-amber-500/25 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Building2 className="w-4 h-4" />
                <span>Host Trucks at Your Property</span>
              </button>

              <button
                onClick={() => {
                  setSuccessResponse(null);
                  setActiveFunnelModal('vendor_register');
                }}
                className="px-6 py-3.5 rounded-2xl text-sm font-bold text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Truck className="w-4 h-4 text-amber-400" />
                <span>Register Your Food Truck</span>
              </button>
            </div>
          </div>

          {/* Network Metrics Bar */}
          <div className="mt-14 pt-8 border-t border-slate-800/80 grid grid-cols-2 md:grid-cols-4 gap-6 text-center max-w-4xl mx-auto">
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">50+</div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-1">Verified Trucks</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-amber-400">12+</div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-1">Bellevue Hubs</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">100%</div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-1">Itemized Quotes</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-orange-400">Real-Time</div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-1">GPS Location Tracking</div>
            </div>
          </div>

        </div>
      </div>

      {/* =========================================================================
          2. DUAL-ZONE STRATEGIC GRID (6 DISTINCT FUNNELS)
         ========================================================================= */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-16">
        
        {/* Section Header */}
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20">
            <Zap className="w-3.5 h-3.5" />
            <span>Marketplace Action Hub</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Choose Your Marketplace Gateway
          </h2>
          <p className="text-slate-400 text-sm">
            Tailored intake channels for food truck vendors, property hosts, event organizers, and local foodies.
          </p>
        </div>

        {/* 6 Grid Funnels */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          
          {/* Funnel 1: Vendor Registration */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('vendor_register');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-amber-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
                  <Truck className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Vendors
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-amber-300 transition-colors">
                  Register Your Food Truck
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Join Bellevue's top mobile culinary network. Access guaranteed office rotation spots, public festival permits, and direct catering leads.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Guaranteed high-traffic rotation slots</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Direct corporate catering inquiry leads</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-amber-400 group-hover:text-amber-300">
              <span>Apply as Vendor</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Funnel 2: Host Food Trucks */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('host_trucks');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-orange-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-orange-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-center text-orange-400 group-hover:scale-110 transition-transform">
                  <Building2 className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Hosts & Real Estate
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-orange-300 transition-colors">
                  Host Food Trucks at Your Property
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enhance tenant amenities at office parks, tech campuses, and residential complexes with scheduled gourmet truck rotations.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>Automated calendar schedule management</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>Pre-screened King County Health & Fire permits</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-orange-400 group-hover:text-orange-300">
              <span>Setup Location Hosting</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Funnel 3: Public Event Booking */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('public_events');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-purple-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-purple-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Public Festivals
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-purple-300 transition-colors">
                  Public Event & Festival Booking
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Book a curated fleet of high-volume food trucks for municipal festivals, sports tournaments, street fairs, and public gatherings.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Curated multi-cuisine vendor lineups</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Speed-optimized high-volume serving</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-purple-400 group-hover:text-purple-300">
              <span>Book Public Event Fleet</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Funnel 4: Custom Event Request */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('custom_event');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-emerald-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                  <Sparkles className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Custom Bespoke
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-emerald-300 transition-colors">
                  Custom Event Request
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tailored culinary configurations for unique activations, multi-day tech conferences, brand pop-ups, or film set catering.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Dedicated event logistics coordinator</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Custom branding & power support</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-emerald-400 group-hover:text-emerald-300">
              <span>Request Custom Activation</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Funnel 5: Private Catering Request */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('catering_private');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-cyan-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
                  <Utensils className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Private Catering
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-cyan-300 transition-colors">
                  Private Catering Request
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Launch an itemized bid request for weddings, corporate lunches, or private parties. Receive vector PDF proposals and tracking tokens.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Secure client tracking UUID token</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Transparent itemized quote generator</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-cyan-400 group-hover:text-cyan-300">
              <span>Launch Catering Request</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Funnel 6: Consumer Foodie Hub */}
          <div 
            onClick={() => {
              setSuccessResponse(null);
              setActiveFunnelModal('foodie_hub');
            }}
            className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-rose-500/50 rounded-3xl p-8 transition-all cursor-pointer shadow-lg hover:shadow-rose-500/10 relative overflow-hidden flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 group-hover:scale-110 transition-transform">
                  <Users className="w-6 h-6" />
                </div>
                <span className="text-[10px] uppercase font-extrabold tracking-widest px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                  Consumer Social
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-white group-hover:text-rose-300 transition-colors">
                  Join Bellevue Foodie Hub
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Follow favorite food trucks, receive email location alerts, interact in real-time vendor messenger chat rooms, and unlock secret daily specials.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>Follower state sync & alert notifications</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>Direct vendor messenger chat rooms</span>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-6 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-rose-400 group-hover:text-rose-300">
              <span>Join Foodie Hub</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

        </div>
      </div>

      {/* =========================================================================
          3. "HOW IT WORKS" PIPELINE (3-STEP HORIZONTAL TIMELINE)
         ========================================================================= */}
      <div className="bg-slate-900/60 border-y border-slate-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          
          <div className="text-center space-y-3 max-w-xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Unified Network Workflow</span>
            </div>
            <h2 className="text-3xl font-black tracking-tight text-white">How The Ecosystem Works</h2>
            <p className="text-slate-400 text-sm">
              Connecting gourmet food trucks, booking hosts, and hungry consumers in 3 simple steps.
            </p>
          </div>

          {/* 3 Step Pipeline Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div className="bg-slate-950 rounded-3xl p-8 border border-slate-800 space-y-4 relative">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20 font-black text-xl flex items-center justify-center">
                01
              </div>
              <h3 className="text-lg font-bold text-white">Discover & Connect</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Property managers request recurring lunch rotation slots, clients submit catering requests, and foodies view live parking maps.
              </p>
            </div>

            <div className="bg-slate-950 rounded-3xl p-8 border border-slate-800 space-y-4 relative">
              <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/20 font-black text-xl flex items-center justify-center">
                02
              </div>
              <h3 className="text-lg font-bold text-white">Match & Bid</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Food trucks submit transparent itemized bids or confirm spot reservations, locking in high-traffic Bellevue locations.
              </p>
            </div>

            <div className="bg-slate-950 rounded-3xl p-8 border border-slate-800 space-y-4 relative">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-400 border border-rose-500/20 font-black text-xl flex items-center justify-center">
                03
              </div>
              <h3 className="text-lg font-bold text-white">Roll Up & Enjoy</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Food trucks park on site with live GPS status updates while diners receive email location alerts and enjoy fresh gourmet meals.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          4. FOOTER
         ========================================================================= */}
      <footer className="bg-slate-950 border-t border-slate-800/60 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-black">
              <Truck className="h-4 w-4 text-slate-950" />
            </div>
            <span className="font-bold text-slate-200">Bellevue Food Trucks Marketplace</span>
            <span>© 2026 Bellevue, WA</span>
          </div>

          <div className="flex items-center gap-6">
            <Link to="/trucks" className="hover:text-amber-400 transition-colors">Directory</Link>
            <Link to="/locations" className="hover:text-amber-400 transition-colors">Bellevue Hubs</Link>
            <Link to="/catering" className="hover:text-amber-400 transition-colors">Catering</Link>
            <Link to="/favorites" className="hover:text-amber-400 transition-colors">My Favorites</Link>
            <Link to="/admin" className="hover:text-amber-400 transition-colors">Admin Portal</Link>
          </div>
        </div>
      </footer>

      {/* =========================================================================
          5. INTERACTIVE FUNNEL INTAKE MODALS / DRAWERS
         ========================================================================= */}
      {activeFunnelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 relative shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
            
            <button
              onClick={closeModal}
              className="absolute top-5 right-5 p-2 rounded-full bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Error Message Alert */}
            {errorMessage && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Success Confirmation View */}
            {successResponse ? (
              <div className="text-center space-y-5 py-6">
                <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-white">Submission Confirmed!</h3>
                  <p className="text-xs text-emerald-400 font-medium">
                    {successResponse.message || 'Your request has been saved to the marketplace database.'}
                  </p>
                </div>

                {/* Specific Tracking Details */}
                {successResponse.registrationId && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1">
                    <div className="text-slate-400">Registration ID: <span className="text-amber-400 font-mono font-bold">{successResponse.registrationId}</span></div>
                    <div className="text-slate-400">Status: <span className="text-emerald-400 font-bold">{successResponse.status}</span></div>
                  </div>
                )}

                {successResponse.hostRequestId && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1">
                    <div className="text-slate-400">Host Request ID: <span className="text-orange-400 font-mono font-bold">{successResponse.hostRequestId}</span></div>
                    <div className="text-slate-400">Property: <span className="text-white font-bold">{successResponse.data?.propertyName}</span></div>
                  </div>
                )}

                {successResponse.trackingToken && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-2">
                    <div className="text-slate-400">Catering Tracking Token: <span className="text-cyan-400 font-mono font-bold">{successResponse.trackingToken}</span></div>
                    <Link
                      to={successResponse.quotePortalUrl || `/catering/view/${successResponse.trackingToken}`}
                      onClick={closeModal}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 underline"
                    >
                      <span>Open Quote & Bidding Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {successResponse.user && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1">
                    <div className="text-slate-400">Foodie User ID: <span className="text-rose-400 font-mono font-bold">{successResponse.user.id}</span></div>
                    <div className="text-slate-400">Authenticated Email: <span className="text-white font-bold">{successResponse.user.email}</span></div>
                  </div>
                )}

                <button
                  onClick={closeModal}
                  className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition-all"
                >
                  Close Window
                </button>
              </div>
            ) : (
              <>
                {/* ---------------- FUNNEL 1: VENDOR REGISTER ---------------- */}
                {activeFunnelModal === 'vendor_register' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Vendor Network Onboarding</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Register Food Truck</h3>
                    </div>

                    <form onSubmit={(e) => handleFunnelSubmit(e, 'vendor_register')} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Food Truck Name *</label>
                        <input
                          type="text"
                          required
                          value={vendorForm.truckName}
                          onChange={(e) => setVendorForm({ ...vendorForm, truckName: e.target.value })}
                          placeholder="e.g. El Tacos Supreme"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Contact Name *</label>
                          <input
                            type="text"
                            required
                            value={vendorForm.contactName}
                            onChange={(e) => setVendorForm({ ...vendorForm, contactName: e.target.value })}
                            placeholder="Chef Carlos"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Email *</label>
                          <input
                            type="email"
                            required
                            value={vendorForm.email}
                            onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                            placeholder="carlos@eltacos.com"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Phone Number *</label>
                          <input
                            type="tel"
                            required
                            value={vendorForm.phone}
                            onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                            placeholder="(425) 555-0199"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Cuisine Category</label>
                          <select
                            value={vendorForm.cuisine}
                            onChange={(e) => setVendorForm({ ...vendorForm, cuisine: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
                          >
                            <option value="Tacos & Mexican">Tacos & Mexican</option>
                            <option value="Gourmet Burgers">Gourmet Burgers</option>
                            <option value="Asian Street Food">Asian Street Food</option>
                            <option value="Mediterranean">Mediterranean</option>
                            <option value="Wood-Fired Pizza">Wood-Fired Pizza</option>
                            <option value="Dessert & Coffee">Dessert & Coffee</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Health Permit #</label>
                        <input
                          type="text"
                          value={vendorForm.healthPermitNumber}
                          onChange={(e) => setVendorForm({ ...vendorForm, healthPermitNumber: e.target.value })}
                          placeholder="e.g. KC-HEALTH-2026-908"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-slate-950 font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20 text-xs"
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 fill-current" />}
                        <span>Submit Vendor Application</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* ---------------- FUNNEL 2: HOST TRUCKS ---------------- */}
                {activeFunnelModal === 'host_trucks' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Property Hosting Setup</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Host Trucks at Property</h3>
                    </div>

                    <form onSubmit={(e) => handleFunnelSubmit(e, 'host_trucks')} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Property Name *</label>
                        <input
                          type="text"
                          required
                          value={hostForm.propertyName}
                          onChange={(e) => setHostForm({ ...hostForm, propertyName: e.target.value })}
                          placeholder="Bellevue Technology Center Plaza"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                        />
                      </div>

                      <div>
                        <LiveAddressLookup
                          label="Property Address *"
                          required
                          value={hostForm.address}
                          placeholder="Enter property street address (e.g., 10800 NE 8th St, Bellevue, WA 98004)"
                          onAddressSelect={(suggestion: AddressSuggestion) => {
                            const addr = suggestion.formatted_address || suggestion.formatted || suggestion.fullAddress || suggestion.street_line || '';
                            setHostForm(prev => ({ ...prev, address: addr }));
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Contact Name *</label>
                          <input
                            type="text"
                            required
                            value={hostForm.contactName}
                            onChange={(e) => setHostForm({ ...hostForm, contactName: e.target.value })}
                            placeholder="Sarah Jenkins"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Contact Email *</label>
                          <input
                            type="email"
                            required
                            value={hostForm.email}
                            onChange={(e) => setHostForm({ ...hostForm, email: e.target.value })}
                            placeholder="sjenkins@bellevuetech.com"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Dedicated Parking Spaces</label>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={hostForm.parkingSpacesCount}
                            onChange={(e) => setHostForm({ ...hostForm, parkingSpacesCount: parseInt(e.target.value) || 1 })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-orange-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Phone Number</label>
                          <input
                            type="tel"
                            value={hostForm.phone}
                            onChange={(e) => setHostForm({ ...hostForm, phone: e.target.value })}
                            placeholder="(425) 555-0122"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 text-slate-950 font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-orange-500/20 text-xs"
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 fill-current" />}
                        <span>Register Hosting Site</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* ---------------- FUNNEL 3: PUBLIC EVENTS ---------------- */}
                {activeFunnelModal === 'public_events' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                        <CalendarDays className="w-3.5 h-3.5" />
                        <span>Public Event Booking</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Public Event Fleet Intake</h3>
                    </div>

                    <form onSubmit={(e) => handleFunnelSubmit(e, 'public_events')} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Event Name *</label>
                        <input
                          type="text"
                          required
                          value={publicEventForm.eventName}
                          onChange={(e) => setPublicEventForm({ ...publicEventForm, eventName: e.target.value })}
                          placeholder="Annual Community Food & Culture Festival"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <LiveAddressLookup
                          label="Venue / Public Event Address *"
                          required
                          value={publicEventForm.venueAddress}
                          placeholder="Enter festival or event grounds address (e.g., 100 100th Ave NE, Bellevue, WA 98004)"
                          onAddressSelect={(suggestion: AddressSuggestion) => {
                            const addr = suggestion.formatted_address || suggestion.formatted || suggestion.fullAddress || suggestion.street_line || '';
                            setPublicEventForm(prev => ({ ...prev, venueAddress: addr }));
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Event Date *</label>
                          <input
                            type="date"
                            required
                            value={publicEventForm.eventDate}
                            onChange={(e) => setPublicEventForm({ ...publicEventForm, eventDate: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Expected Attendees *</label>
                          <input
                            type="number"
                            required
                            min={50}
                            value={publicEventForm.expectedHeadcount}
                            onChange={(e) => setPublicEventForm({ ...publicEventForm, expectedHeadcount: parseInt(e.target.value) || 100 })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Organizer Email *</label>
                          <input
                            type="email"
                            required
                            value={publicEventForm.email}
                            onChange={(e) => setPublicEventForm({ ...publicEventForm, email: e.target.value })}
                            placeholder="events@bellevue.gov"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Trucks Needed</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={publicEventForm.truckCountNeeded}
                            onChange={(e) => setPublicEventForm({ ...publicEventForm, truckCountNeeded: parseInt(e.target.value) || 1 })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-gradient-to-r from-purple-500 via-pink-500 to-purple-600 text-white font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-500/20 text-xs"
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 fill-current" />}
                        <span>Submit Public Event Request</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* ---------------- FUNNEL 4: CUSTOM EVENT ---------------- */}
                {activeFunnelModal === 'custom_event' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Bespoke Activation Setup</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Custom Activation Intake</h3>
                    </div>

                    <form onSubmit={(e) => handleFunnelSubmit(e, 'custom_event')} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Activation Title *</label>
                        <input
                          type="text"
                          required
                          value={customEventForm.title}
                          onChange={(e) => setCustomEventForm({ ...customEventForm, title: e.target.value })}
                          placeholder="3-Day Tech Conference Food Truck Village"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <LiveAddressLookup
                          label="Activation Location Address *"
                          required
                          value={customEventForm.location}
                          placeholder="Enter activation venue address (e.g., 500 108th Ave NE, Bellevue, WA 98004)"
                          onAddressSelect={(suggestion: AddressSuggestion) => {
                            const addr = suggestion.formatted_address || suggestion.formatted || suggestion.fullAddress || suggestion.street_line || '';
                            setCustomEventForm(prev => ({ ...prev, location: addr }));
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Client Name *</label>
                          <input
                            type="text"
                            required
                            value={customEventForm.clientName}
                            onChange={(e) => setCustomEventForm({ ...customEventForm, clientName: e.target.value })}
                            placeholder="Alex Mercer"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Email *</label>
                          <input
                            type="email"
                            required
                            value={customEventForm.email}
                            onChange={(e) => setCustomEventForm({ ...customEventForm, email: e.target.value })}
                            placeholder="alex@techcorp.com"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Start Date *</label>
                          <input
                            type="date"
                            required
                            value={customEventForm.startDate}
                            onChange={(e) => setCustomEventForm({ ...customEventForm, startDate: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Budget Estimate ($)</label>
                          <input
                            type="number"
                            value={customEventForm.budgetEstimate}
                            onChange={(e) => setCustomEventForm({ ...customEventForm, budgetEstimate: parseInt(e.target.value) || 1000 })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-slate-950 font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20 text-xs"
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 fill-current" />}
                        <span>Log Custom Request</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* ---------------- FUNNEL 5: PRIVATE CATERING ---------------- */}
                {activeFunnelModal === 'catering_private' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                        <Utensils className="w-3.5 h-3.5" />
                        <span>Private Catering Flow</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Private Catering Bid Request</h3>
                    </div>

                    <form onSubmit={(e) => handleFunnelSubmit(e, 'catering_private')} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Your Name *</label>
                        <input
                          type="text"
                          required
                          value={cateringForm.clientName}
                          onChange={(e) => setCateringForm({ ...cateringForm, clientName: e.target.value })}
                          placeholder="David Miller"
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Email Address *</label>
                          <input
                            type="email"
                            required
                            value={cateringForm.email}
                            onChange={(e) => setCateringForm({ ...cateringForm, email: e.target.value })}
                            placeholder="david@example.com"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Event Date *</label>
                          <input
                            type="date"
                            required
                            value={cateringForm.eventDate}
                            onChange={(e) => setCateringForm({ ...cateringForm, eventDate: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Guest Count *</label>
                        <input
                          type="number"
                          required
                          min={10}
                          value={cateringForm.guestCount}
                          onChange={(e) => setCateringForm({ ...cateringForm, guestCount: parseInt(e.target.value) || 20 })}
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500"
                        />
                      </div>

                      <div>
                        <LiveAddressLookup
                          label="Catering Event Location Address *"
                          required
                          value={cateringForm.locationAddress}
                          placeholder="Enter catering service address (e.g., 100 100th Ave NE, Bellevue, WA 98004)"
                          onAddressSelect={(suggestion: AddressSuggestion) => {
                            const addr = suggestion.formatted_address || suggestion.formatted || suggestion.fullAddress || suggestion.street_line || '';
                            setCateringForm(prev => ({ ...prev, locationAddress: addr }));
                          }}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-gradient-to-r from-cyan-500 via-blue-500 to-cyan-600 text-slate-950 font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/20 text-xs"
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 fill-current" />}
                        <span>Generate Catering Token</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* ---------------- FUNNEL 6: FOODIE HUB & MESSENGER ---------------- */}
                {activeFunnelModal === 'foodie_hub' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        <Users className="w-3.5 h-3.5" />
                        <span>Consumer Community Hub</span>
                      </div>
                      <h3 className="text-2xl font-black text-white">Bellevue Foodie Workspace</h3>
                    </div>

                    {!foodieUserSession ? (
                      <form onSubmit={(e) => handleFunnelSubmit(e, 'foodie_hub')} className="space-y-3 pt-2">
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Authenticate your foodie profile to activate real-time truck messenger rooms and follower sync notifications.
                        </p>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Your Foodie Name</label>
                          <input
                            type="text"
                            value={foodieAuthForm.name}
                            onChange={(e) => setFoodieAuthForm({ ...foodieAuthForm, name: e.target.value })}
                            placeholder="Alex Gourmet"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Email Address *</label>
                          <input
                            type="email"
                            required
                            value={foodieAuthForm.email}
                            onChange={(e) => setFoodieAuthForm({ ...foodieAuthForm, email: e.target.value })}
                            placeholder="alex@foodie.com"
                            className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="w-full py-3 bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 text-white font-black rounded-xl hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-500/20 text-xs"
                        >
                          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                          <span>Authenticate Foodie Profile</span>
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-4 pt-2">
                        {/* Foodie Header */}
                        <div className="p-3 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-rose-500/20 text-rose-400 font-bold flex items-center justify-center border border-rose-500/30">
                              {foodieUserSession.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-white">{foodieUserSession.name}</div>
                              <div className="text-[10px] text-slate-400">{foodieUserSession.email}</div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-bold">
                            Active Session
                          </span>
                        </div>

                        {/* Social Follower Sync Widgets */}
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Featured Bellevue Trucks</div>
                          <div className="grid grid-cols-2 gap-2">
                            {/* Truck 1 */}
                            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                              <div className="font-bold text-white text-xs">El Tacos Supreme</div>
                              <button
                                onClick={() => handleToggleFollow('truck-1')}
                                className={`w-full py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                  followedTrucks['truck-1']?.isFollowing
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                }`}
                              >
                                <Heart className={`w-3 h-3 ${followedTrucks['truck-1']?.isFollowing ? 'fill-current text-rose-400' : ''}`} />
                                <span>{followedTrucks['truck-1']?.isFollowing ? 'Following' : 'Follow'} ({followedTrucks['truck-1']?.count || 148})</span>
                              </button>
                            </div>

                            {/* Truck 2 */}
                            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                              <div className="font-bold text-white text-xs">Seattle Roll Co</div>
                              <button
                                onClick={() => handleToggleFollow('truck-2')}
                                className={`w-full py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                  followedTrucks['truck-2']?.isFollowing
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                }`}
                              >
                                <Heart className={`w-3 h-3 ${followedTrucks['truck-2']?.isFollowing ? 'fill-current text-rose-400' : ''}`} />
                                <span>{followedTrucks['truck-2']?.isFollowing ? 'Following' : 'Follow'} ({followedTrucks['truck-2']?.count || 96})</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Active Messenger Chat Console */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            <span>Direct Vendor Messenger</span>
                            <span className="text-emerald-400 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>Live Room</span>
                            </span>
                          </div>

                          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 h-40 overflow-y-auto space-y-2">
                            {chatLog.map((msg) => (
                              <div
                                key={msg.id}
                                className={`p-2.5 rounded-xl text-xs max-w-[85%] ${
                                  msg.isMe
                                    ? 'bg-rose-500/20 text-white border border-rose-500/30 ml-auto text-right'
                                    : 'bg-slate-900 text-slate-200 border border-slate-800 mr-auto'
                                }`}
                              >
                                <div className="text-[10px] font-bold text-slate-400">{msg.sender} • {msg.timestamp}</div>
                                <div className="mt-0.5">{msg.text}</div>
                              </div>
                            ))}
                          </div>

                          <form onSubmit={handleSendMessage} className="flex gap-2">
                            <input
                              type="text"
                              value={messageInput}
                              onChange={(e) => setMessageInput(e.target.value)}
                              placeholder="Type direct message to truck owner..."
                              className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                            />
                            <button
                              type="submit"
                              className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <Send className="w-3.5 h-3.5 fill-current" />
                              <span>Send</span>
                            </button>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

          </div>
        </div>
      )}

      {/* Authoritative SEO Directory & Compliance Content */}
      <SEOContent />

      {/* Simple Role-Based Login Modal */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-6 space-y-6 relative text-center">
            <button
              onClick={() => setShowLoginModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-white">Log In to Bellevue Trucks</h3>
              <p className="text-xs text-slate-400">Select your portal role access:</p>
            </div>
            <div className="space-y-2.5">
              <Link
                to="/portal"
                onClick={() => setShowLoginModal(false)}
                className="w-full py-2.5 px-4 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-bold rounded-xl border border-amber-500/30 flex items-center justify-center gap-2 text-xs"
              >
                <Truck className="w-4 h-4" />
                <span>Food Truck Owner Portal</span>
              </Link>
              <Link
                to="/admin/locations"
                onClick={() => setShowLoginModal(false)}
                className="w-full py-2.5 px-4 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 font-bold rounded-xl border border-orange-500/30 flex items-center justify-center gap-2 text-xs"
              >
                <Building2 className="w-4 h-4" />
                <span>Location Admin Portal</span>
              </Link>
              <Link
                to="/admin"
                onClick={() => setShowLoginModal(false)}
                className="w-full py-2.5 px-4 bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 font-bold rounded-xl border border-purple-500/30 flex items-center justify-center gap-2 text-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Master Admin Portal</span>
              </Link>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
