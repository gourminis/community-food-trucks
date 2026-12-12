import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, 
  X, 
  Send, 
  Zap, 
  Truck, 
  Utensils, 
  Clock, 
  HelpCircle, 
  DollarSign, 
  CheckCircle2, 
  ShieldCheck,
  MapPin,
  Users,
  Calendar,
  Sparkles,
  Info,
  ArrowRight,
  RefreshCw,
  FileText,
  Building2,
  ChevronRight,
  Filter
} from 'lucide-react';
import { 
  CateringRequest, 
  RFPMessageTopic, 
  CateringRFPMessage, 
  RFPMessageSenderType 
} from '../../types';
import { cateringService } from '../../services/cateringService';

interface RFPInquiryMessagingModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest | null;
  truckId: string;
  truckName: string;
  onOpenProposalBuilder?: (request: CateringRequest) => void;
  onMessageSent?: () => void;
}

interface QuestionPreset {
  id: string;
  topic: RFPMessageTopic;
  title: string;
  tagline: string;
  icon: React.ReactNode;
  recommendedReason?: string;
  templateText: (req: CateringRequest, truck: string) => string;
}

const QUESTION_PRESETS: QuestionPreset[] = [
  {
    id: 'power',
    topic: 'POWER_HOOKUP',
    title: 'Shore Power vs. Generator',
    tagline: '50A/30A Hookup & Noise Ordinance',
    icon: <Zap className="w-4 h-4 text-amber-500" />,
    recommendedReason: 'Recommended if shore power is unconfirmed in host notes',
    templateText: (_req, truck) => 
      `Hi there! This is ${truck}. We are reviewing your event details and getting ready to submit our catering proposal. Could you please confirm if dedicated 50A or 30A NEMA shore power hookups are accessible within 50ft of the food truck parking bay, or should we include our quiet onboard inverter generator in our proposal?`
  },
  {
    id: 'parking',
    topic: 'PARKING_SPACE',
    title: 'Load-In & Bay Clearance',
    tagline: 'Vehicle Length, Width & Tree Clearance',
    icon: <Truck className="w-4 h-4 text-blue-500" />,
    recommendedReason: 'Recommended for tight urban locations or private venues',
    templateText: (_req, truck) => 
      `Hello! Our mobile kitchen is approximately 26ft long by 8.5ft wide and requires 13ft vertical overhead clearance. Could you confirm that the ingress driveway and designated service spot can accommodate these dimensions, and if there are any specific gate access codes for load-in?`
  },
  {
    id: 'dietary',
    topic: 'DIETARY',
    title: 'Allergen Protocols & Cross-Contact',
    tagline: 'Dedicated Fryers, Gluten-Free & Vegan',
    icon: <Utensils className="w-4 h-4 text-emerald-500" />,
    recommendedReason: 'Recommended when dietary preferences are listed',
    templateText: (req, _truck) => {
      const prefs = req.dietaryPreferences?.length > 0 ? req.dietaryPreferences.join(', ') : 'gluten-free and vegetarian';
      return `Hi! We noticed your event specifies dietary needs (${prefs}). We take food sensitivities very seriously and can offer certified allergen-isolated items. Are there any severe anaphylactic allergies (such as severe peanut or shellfish airborne contact) we should factor into our service stations?`;
    }
  },
  {
    id: 'timing',
    topic: 'TIMING',
    title: 'Service Flow & Staggered Waves',
    tagline: 'Throughput Speed & Peak Rush Waves',
    icon: <Clock className="w-4 h-4 text-purple-500" />,
    recommendedReason: 'Recommended for corporate groups over 75 attendees',
    templateText: (req, _truck) => 
      `Hello! To ensure your ${req.headcount} guests have zero wait times, could you let us know if guests will arrive all at once at the start of service, or if service will be staggered in waves throughout the scheduled window? We can configure double-expediting stations accordingly!`
  },
  {
    id: 'menu',
    topic: 'MENU',
    title: 'Drink Pairings & Add-On Packages',
    tagline: 'Beverage Service, Appetizers & Desserts',
    icon: <DollarSign className="w-4 h-4 text-rose-500" />,
    templateText: (req, _truck) => 
      `Hi! We would love to tailor our menu options for your ${req.eventType}. In addition to our signature entrees, would you like us to include our handcrafted artisanal beverage package or mini dessert bites in our proposal?`
  },
  {
    id: 'logistics',
    topic: 'LOGISTICS',
    title: 'Trash, Compost & Graywater Protocols',
    tagline: 'Site Waste Management & Water',
    icon: <HelpCircle className="w-4 h-4 text-cyan-500" />,
    templateText: (_req, _truck) => 
      `Hello! We provide our own compostable service ware and front-of-truck waste bins. Does the venue provide commercial dumpster/compost receptacles on site for end-of-event disposal, or should our team haul away all collective waste?`
  }
];

export const RFPInquiryMessagingModal: React.FC<RFPInquiryMessagingModalProps> = ({
  isOpen,
  onClose,
  request,
  truckId,
  truckName,
  onOpenProposalBuilder,
  onMessageSent
}) => {
  const [activeTab, setActiveTab] = useState<'COMPOSE' | 'THREAD'>('COMPOSE');
  const [selectedTopic, setSelectedTopic] = useState<RFPMessageTopic>('POWER_HOOKUP');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('power');
  const [messageBody, setMessageBody] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [messages, setMessages] = useState<CateringRFPMessage[]>([]);
  const [threadFilter, setThreadFilter] = useState<string>('ALL');
  const [loadingMessages, setLoadingMessages] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initialize or update template when modal opens or request changes
  useEffect(() => {
    if (request && isOpen) {
      // Find smart recommended default
      let defaultPreset = QUESTION_PRESETS[0];
      if (request.dietaryPreferences && request.dietaryPreferences.length > 0) {
        defaultPreset = QUESTION_PRESETS.find(p => p.id === 'dietary') || defaultPreset;
      } else if (request.headcount > 100) {
        defaultPreset = QUESTION_PRESETS.find(p => p.id === 'timing') || defaultPreset;
      }

      setSelectedPresetId(defaultPreset.id);
      setSelectedTopic(defaultPreset.topic);
      setMessageBody(defaultPreset.templateText(request, truckName));
      setSendSuccess(false);
    }
  }, [isOpen, request, truckName]);

  // Subscribe to real-time messages for this request (read-only real-time stream)
  useEffect(() => {
    if (!isOpen || !request?.id) return;

    setLoadingMessages(true);
    const unsubscribe = cateringService.subscribeToMessagesForRequest(request.id, (msgs) => {
      setMessages(msgs);
      setLoadingMessages(false);
    });

    return () => {
      unsubscribe();
    };
  }, [isOpen, request?.id]);

  // Scroll to bottom when thread updates
  useEffect(() => {
    if (activeTab === 'THREAD') {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }, [messages, activeTab]);

  if (!isOpen || !request) return null;

  const handleSelectPreset = (preset: QuestionPreset) => {
    setSelectedPresetId(preset.id);
    setSelectedTopic(preset.topic);
    setMessageBody(preset.templateText(request, truckName));
  };

  const handleInsertSnippet = (snippet: string) => {
    setMessageBody(prev => `${prev.trim()}\n\n${snippet}`);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageBody.trim() || isSending) return;

    setIsSending(true);
    try {
      await cateringService.sendRFPMessage({
        requestId: request.id,
        senderType: 'VENDOR',
        senderId: truckId,
        senderDisplayName: `${truckName} (Chef & Events)`,
        messageBody: messageBody.trim(),
        topicCategory: selectedTopic,
        truckId,
        truckName,
        clientName: request.clientName || 'Event Host',
        clientEmail: request.clientEmail || '',
        guestAccessToken: request.clientAccessToken || '',
      });

      setSendSuccess(true);
      onMessageSent?.();

      // Reset composer & switch to thread after brief acknowledgement
      setTimeout(() => {
        setActiveTab('THREAD');
        setMessageBody('');
        setSendSuccess(false);
      }, 900);
    } catch (err) {
      console.error('Failed to send clarification message:', err);
    } finally {
      setIsSending(false);
    }
  };

  const filteredMessages = threadFilter === 'ALL' 
    ? messages 
    : messages.filter(m => m.topicCategory === threadFilter);

  const vendorMessagesCount = messages.filter(m => m.senderType === 'VENDOR').length;
  const clientMessagesCount = messages.filter(m => m.senderType === 'CLIENT').length;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/70 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header with Luxury Dark Aesthetic */}
        <div className="bg-neutral-900 text-white p-5 sm:p-6 border-b border-neutral-800 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap items-start justify-between gap-4 pr-10">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-amber-400/15 text-amber-400 rounded-2xl border border-amber-400/25 shrink-0 shadow-inner">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-extrabold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-amber-400 text-neutral-950 font-mono">
                    RFP Inquiry Channel
                  </span>
                  <span className="text-xs text-neutral-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Anonymous Client Proxy Active
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight mt-1">
                  Send Clarifying Questions to Event Host
                </h2>
              </div>
            </div>

            {/* Quick Proposal Action Button */}
            {onOpenProposalBuilder && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProposalBuilder(request);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-amber-300 rounded-xl text-xs font-bold border border-neutral-700 transition-all shadow-xs"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Build Proposal Now</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Event Context Strip */}
          <div className="mt-4 pt-3.5 border-t border-neutral-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="flex items-center gap-2 text-neutral-300">
              <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="truncate">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block leading-tight">Event / Host</span>
                <span className="font-semibold text-neutral-200 truncate block">{request.eventType}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-neutral-300">
              <Users className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-neutral-500 block leading-tight">Headcount</span>
                <span className="font-semibold text-neutral-200">{request.headcount} Guests</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-neutral-300">
              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="truncate">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block leading-tight">Window</span>
                <span className="font-semibold text-neutral-200 truncate block">
                  {request.serviceStartTime?.replace('T', ' ')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-neutral-300">
              <DollarSign className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-bold text-neutral-500 block leading-tight">Client Budget</span>
                <span className="font-semibold text-amber-300">
                  ${request.budgetAmount}{request.budgetType === 'PER_PERSON' ? '/guest' : ' total'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation Header */}
        <div className="px-6 py-2.5 bg-neutral-100 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('COMPOSE')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'COMPOSE'
                  ? 'bg-white text-neutral-900 shadow-xs border border-neutral-200'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Compose Clarification</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('THREAD')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all relative ${
                activeTab === 'THREAD'
                  ? 'bg-white text-neutral-900 shadow-xs border border-neutral-200'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                <span>Conversation Thread ({messages.length})</span>
                {clientMessagesCount > 0 && (
                  <span className="px-1.5 py-0.2 bg-emerald-500 text-white text-[10px] rounded-full font-mono">
                    {clientMessagesCount} reply
                  </span>
                )}
              </span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-2xs text-neutral-500 font-medium">
            <Info className="w-3.5 h-3.5 text-neutral-400" />
            <span>Questions boost your win probability by 3.4x</span>
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-neutral-50/60 space-y-5">
          
          {/* Host Special Requests Callout */}
          {request.specialRequests && (
            <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl flex items-start gap-3">
              <Info className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <div className="text-xs">
                <span className="font-bold text-amber-950 block">Organizer's Event Notes:</span>
                <p className="text-amber-900/90 mt-0.5 leading-relaxed">{request.specialRequests}</p>
              </div>
            </div>
          )}

          {activeTab === 'COMPOSE' ? (
            <div className="space-y-5">
              
              {/* 1-Click Smart Templates Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-2xs font-extrabold uppercase tracking-wider text-neutral-500">
                    1-Click Question Presets
                  </label>
                  <span className="text-2xs text-neutral-400">Click to load pre-formatted inquiry</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {QUESTION_PRESETS.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`p-3 rounded-2xl text-left border transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-amber-50/90 border-amber-400 shadow-sm ring-1 ring-amber-400/50'
                            : 'bg-white border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className={`p-2 rounded-xl shrink-0 ${isSelected ? 'bg-amber-100' : 'bg-neutral-100'}`}>
                            {preset.icon}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-neutral-900 leading-snug truncate">
                              {preset.title}
                            </h4>
                            <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                              {preset.tagline}
                            </p>
                          </div>
                        </div>

                        {preset.recommendedReason && isSelected && (
                          <span className="mt-2 text-[10px] font-semibold text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-md inline-block">
                            {preset.recommendedReason}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Message Composer Form */}
              <form onSubmit={handleSendMessage} className="space-y-4">
                
                {/* Topic Selector Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-2xs font-bold text-neutral-500 uppercase tracking-wider">Topic Tag:</span>
                  {(['POWER_HOOKUP', 'PARKING_SPACE', 'DIETARY', 'TIMING', 'MENU', 'LOGISTICS', 'GENERAL'] as RFPMessageTopic[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSelectedTopic(t)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg font-bold transition-colors ${
                        selectedTopic === t
                          ? 'bg-neutral-900 text-amber-300'
                          : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      {t.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                {/* Textarea */}
                <div className="relative">
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-2xs font-extrabold uppercase tracking-wider text-neutral-700">
                      Message Content
                    </label>
                    <span className="text-2xs text-neutral-400 font-mono">
                      {messageBody.length} / 3000 chars
                    </span>
                  </div>

                  <textarea
                    rows={6}
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    placeholder="Type your technical or logistical clarification question here..."
                    className="w-full text-xs sm:text-sm p-4 bg-white border border-neutral-300 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-hidden resize-y leading-relaxed font-sans"
                  />
                </div>

                {/* Quick Snippet Inserts */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-2xs font-bold text-neutral-400 uppercase">Quick Add:</span>
                  <button
                    type="button"
                    onClick={() => handleInsertSnippet('Note: Our food truck is King County Board of Health Gold-tier certified with active Bellevue Fire permits.')}
                    className="text-[11px] px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg border border-neutral-200 transition-colors"
                  >
                    + Health & Fire Permits
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertSnippet('Our serving speed reaches 90-110 hot plates per hour with dual POS expediting.')}
                    className="text-[11px] px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg border border-neutral-200 transition-colors"
                  >
                    + 90-110 Guests/Hr Speed
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertSnippet('We supply 100% BPI-certified compostable service boats, forks, and napkins.')}
                    className="text-[11px] px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg border border-neutral-200 transition-colors"
                  >
                    + Compostable Ware
                  </button>
                </div>

                {/* Send Footer */}
                <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-3">
                  <div className="text-2xs text-neutral-500">
                    Host receives instant notification via collective email dispatch.
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-xs font-bold text-neutral-600 hover:text-neutral-900 transition-colors"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={isSending || !messageBody.trim() || sendSuccess}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 disabled:opacity-50"
                    >
                      {sendSuccess ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span>Question Sent to Host!</span>
                        </>
                      ) : isSending ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Send Clarifying Question</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : (
            /* THREAD TAB */
            <div className="space-y-4">
              {/* Thread Filter Bar */}
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
                <div className="flex items-center gap-2 text-xs font-bold text-neutral-700">
                  <Filter className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Filter by Topic:</span>
                  <select
                    value={threadFilter}
                    onChange={(e) => setThreadFilter(e.target.value)}
                    className="text-xs bg-white border border-neutral-200 rounded-lg px-2.5 py-1 font-semibold text-neutral-800 focus:ring-1 focus:ring-amber-400 outline-hidden"
                  >
                    <option value="ALL">All Topics ({messages.length})</option>
                    <option value="POWER_HOOKUP">Power Hookup</option>
                    <option value="PARKING_SPACE">Parking Space</option>
                    <option value="DIETARY">Dietary & Allergies</option>
                    <option value="TIMING">Timing & Waves</option>
                    <option value="MENU">Menu Customization</option>
                    <option value="LOGISTICS">Logistics</option>
                    <option value="GENERAL">General</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('COMPOSE')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-xl text-xs transition-colors shadow-2xs"
                >
                  <Send className="w-3 h-3" />
                  <span>Ask Another Question</span>
                </button>
              </div>

              {/* Message List */}
              {loadingMessages ? (
                <div className="py-12 flex flex-col items-center justify-center text-center text-neutral-400 space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-amber-500" />
                  <p className="text-xs font-medium">Loading conversation messages...</p>
                </div>
              ) : filteredMessages.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-neutral-200 p-8 space-y-3">
                  <MessageSquare className="w-10 h-10 text-neutral-300 stroke-1" />
                  <h4 className="text-sm font-bold text-neutral-800">No questions sent yet for this RFP</h4>
                  <p className="text-xs text-neutral-500 max-w-sm">
                    Initiate an inquiry regarding power hookups, loading docks, or dietary needs to stand out to the client.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('COMPOSE')}
                    className="mt-2 px-4 py-2 bg-neutral-900 text-amber-400 rounded-xl text-xs font-bold hover:bg-neutral-800 transition-colors"
                  >
                    Start with a 1-Click Template
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredMessages.map((msg) => {
                    const isFromMe = msg.senderType === 'VENDOR' && msg.senderId === truckId;
                    const isClient = msg.senderType === 'CLIENT';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isFromMe ? 'items-end' : 'items-start'}`}
                      >
                        {/* Sender Label */}
                        <div className="flex items-center gap-1.5 mb-1 px-1 text-2xs text-neutral-400">
                          <span className={`font-bold ${isClient ? 'text-blue-700' : isFromMe ? 'text-amber-700' : 'text-purple-700'}`}>
                            {msg.senderDisplayName}
                          </span>
                          <span>•</span>
                          <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}</span>
                        </div>

                        {/* Speech Bubble */}
                        <div
                          className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm shadow-xs ${
                            isFromMe
                              ? 'bg-neutral-900 text-white rounded-br-xs'
                              : isClient
                              ? 'bg-blue-50/90 text-blue-950 border border-blue-200 rounded-bl-xs'
                              : 'bg-white text-neutral-800 border border-neutral-200 rounded-bl-xs'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              isFromMe
                                ? 'bg-neutral-800 text-amber-300'
                                : 'bg-neutral-200/80 text-neutral-700'
                            }`}>
                              {msg.topicCategory.replace('_', ' ')}
                            </span>
                            
                            {isFromMe && (
                              <span className="text-[10px] text-neutral-400">
                                {msg.isRead ? '✓ Read by Client' : '✓ Delivered'}
                              </span>
                            )}
                          </div>

                          <p className="whitespace-pre-wrap leading-relaxed">
                            {msg.messageBody}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}

              {/* Quick Reply Form inside thread */}
              <form onSubmit={handleSendMessage} className="mt-4 p-3 bg-white rounded-2xl border border-neutral-200 flex items-center gap-2">
                <input
                  type="text"
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  placeholder="Type a follow-up question or clarification..."
                  className="flex-1 text-xs px-3 py-2 bg-neutral-50 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={!messageBody.trim() || isSending}
                  className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-bold transition-all disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Modal Bottom Fixed Action Bar */}
        <div className="p-4 bg-white border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-neutral-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-neutral-800">
              {messages.length} message{messages.length !== 1 ? 's' : ''} in thread
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-neutral-600 hover:text-neutral-900 transition-colors"
            >
              Close
            </button>

            {onOpenProposalBuilder && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProposalBuilder(request);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-xl text-xs font-extrabold shadow-sm transition-all active:scale-95"
              >
                <FileText className="w-4 h-4" />
                <span>Build / Update Bid Proposal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
