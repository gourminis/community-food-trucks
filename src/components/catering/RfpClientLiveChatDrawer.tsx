import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MessageSquare, 
  Send, 
  X, 
  ShieldCheck, 
  Truck, 
  Clock, 
  Sparkles,
  AlertCircle,
  Zap,
  HelpCircle,
  Utensils,
  DollarSign,
  Users
} from 'lucide-react';
import { signInAnonymously } from 'firebase/auth';
import { auth } from '../../firebase';
import { 
  CateringRequest, 
  CateringBid, 
  DirectMessage, 
  Conversation, 
  CateringRFPMessage, 
  RFPMessageTopic 
} from '../../types';
import { PrivateChatManager } from '../../services/PrivateChatManager';
import { cateringService } from '../../services/cateringService';

interface RfpClientLiveChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest;
  initialTruckId?: string;
  initialTruckName?: string;
  bids?: CateringBid[];
}

const QUICK_PROMPTS = [
  "Can you accommodate dietary & allergy requests?",
  "What are your setup & power requirements?",
  "Could we adjust the service timeline?",
  "Looking forward to partnering for our event!"
];

const TOPIC_OPTIONS: { value: RFPMessageTopic; label: string; icon: React.ReactNode }[] = [
  { value: 'GENERAL', label: 'General', icon: <HelpCircle className="w-3 h-3" /> },
  { value: 'POWER_HOOKUP', label: 'Power & Generator', icon: <Zap className="w-3 h-3" /> },
  { value: 'PARKING_SPACE', label: 'Load-In & Parking', icon: <Truck className="w-3 h-3" /> },
  { value: 'DIETARY', label: 'Dietary & Allergies', icon: <Utensils className="w-3 h-3" /> },
  { value: 'TIMING', label: 'Timeline & Hours', icon: <Clock className="w-3 h-3" /> },
  { value: 'MENU', label: 'Menu & Pricing', icon: <DollarSign className="w-3 h-3" /> },
];

interface UnifiedChatMessage {
  id: string;
  text: string;
  isFromClient: boolean;
  senderDisplayName: string;
  truckId?: string;
  topicCategory?: RFPMessageTopic;
  timestampMs: number;
  timeDisplay: string;
}

export const RfpClientLiveChatDrawer: React.FC<RfpClientLiveChatDrawerProps> = ({
  isOpen,
  onClose,
  request,
  initialTruckId,
  initialTruckName,
  bids = []
}) => {
  // Deduplicate available trucks from bids + optional initialTruckId
  const availableTrucks = useMemo(() => {
    const map = new Map<string, { truckId: string; truckName: string; isBooked: boolean }>();
    bids.forEach((b) => {
      if (b.truckId) {
        map.set(b.truckId, {
          truckId: b.truckId,
          truckName: b.truckName || 'Food Truck Vendor',
          isBooked: b.status === 'SELECTED' || b.status === 'ACCEPTED' || request?.awardedBidId === b.id
        });
      }
    });
    if (initialTruckId && initialTruckId !== 'ALL' && !map.has(initialTruckId)) {
      map.set(initialTruckId, {
        truckId: initialTruckId,
        truckName: initialTruckName || 'Food Truck Vendor',
        isBooked: false
      });
    }
    return Array.from(map.values());
  }, [bids, initialTruckId, initialTruckName, request?.awardedBidId]);

  const [selectedTruckId, setSelectedTruckId] = useState<string>(initialTruckId || 'ALL');
  const [selectedTruckName, setSelectedTruckName] = useState<string>(
    initialTruckId && initialTruckId !== 'ALL'
      ? (initialTruckName || 'Food Truck Vendor')
      : 'All Participating Food Trucks'
  );
  const [selectedTopic, setSelectedTopic] = useState<RFPMessageTopic>('GENERAL');

  const [currentConv, setCurrentConv] = useState<Conversation | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [rfpMessages, setRfpMessages] = useState<CateringRFPMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingConv, setLoadingConv] = useState(false);
  const [sending, setSending] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync selected channel when drawer opens or initialTruckId changes
  useEffect(() => {
    if (!isOpen) return;
    if (initialTruckId && initialTruckId !== 'ALL') {
      setSelectedTruckId(initialTruckId);
      setSelectedTruckName(initialTruckName || 'Food Truck Vendor');
    } else {
      setSelectedTruckId('ALL');
      setSelectedTruckName('All Participating Food Trucks');
    }
  }, [isOpen, initialTruckId, initialTruckName]);

  // Ensure Firebase Auth session exists (anonymous sign-in if guest)
  useEffect(() => {
    if (!isOpen) return;

    let mounted = true;
    const ensureAuth = async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        if (mounted) setAuthReady(true);
      } catch (err) {
        console.warn('[RfpClientLiveChat] Auth initialization fallback:', err);
        if (mounted) setAuthReady(true);
      }
    };

    ensureAuth();
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  // Initialize or fetch Live Chat conversation for selected channel ('ALL' or specific truck)
  useEffect(() => {
    if (!isOpen || !request?.id || !authReady) return;

    let mounted = true;
    setLoadingConv(true);
    setError(null);

    const activeChannelId = selectedTruckId || 'ALL';
    const activeChannelName =
      activeChannelId === 'ALL'
        ? 'All Participating Food Trucks'
        : selectedTruckName || 'Food Truck Vendor';

    const initConversation = async () => {
      try {
        const clientUid = auth.currentUser?.uid || request.userId || request.clientAccessToken || 'client_guest';
        const dispatchedTruckIds = Array.from(
          new Set([
            ...(Array.isArray((request as any).dispatchedTruckIds) ? (request as any).dispatchedTruckIds : []),
            ...(Array.isArray((request as any).assigned_vendor_ids) ? (request as any).assigned_vendor_ids : []),
            ...(Array.isArray(request.selectedTruckIds) ? request.selectedTruckIds : []),
            ...availableTrucks.map(t => t.truckId)
          ].filter(Boolean))
        );

        const conv = await PrivateChatManager.createOrOpenCateringRFPConversation({
          cateringRequestId: request.id,
          clientName: request.clientName || 'Event Host',
          clientEmail: request.clientEmail || '',
          clientUid,
          guestAccessToken: request.clientAccessToken || '',
          truckId: activeChannelId,
          truckName: activeChannelName,
          truckOwnerUid: '',
          eventDate: request.eventDate || '',
          eventLocation: request.locationName || request.eventLocation || request.eventAddress || 'Bellevue, WA',
          dispatchedTruckIds
        });

        if (mounted) {
          setCurrentConv(conv);
          setLoadingConv(false);
        }
      } catch (err: any) {
        console.error('[RfpClientLiveChat] Failed to open conversation:', err);
        if (mounted) {
          setError('Could not connect to live vendor channel. Please try again.');
          setLoadingConv(false);
        }
      }
    };

    initConversation();

    return () => {
      mounted = false;
    };
  }, [isOpen, request?.id, selectedTruckId, selectedTruckName, authReady, availableTrucks]);

  // 1. Real-time subscribe to PrivateChatManager directMessages for current conversation
  useEffect(() => {
    if (!isOpen || !currentConv?.id) return;

    const clientUid = auth.currentUser?.uid || request.userId || request.clientAccessToken || 'client_guest';

    const unsubscribe = PrivateChatManager.subscribeToPrivateMessages(
      {
        conversationId: currentConv.id,
        currentUserUid: clientUid,
        userEmail: request.clientEmail || '',
        role: 'client',
        conversation: currentConv
      },
      (incomingMsgs) => {
        setDirectMessages(incomingMsgs);
      },
      (err) => {
        console.warn('[RfpClientLiveChat] Direct message subscription notice:', err);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isOpen, currentConv?.id, request.clientEmail, request.userId, request.clientAccessToken]);

  // 2. Real-time subscribe to catering_rfp_messages for this request (bridges all RFP inquiries & vendor replies)
  useEffect(() => {
    if (!isOpen || !request?.id) return;

    const unsubscribe = cateringService.subscribeToMessagesForRequest(request.id, (msgs) => {
      setRfpMessages(msgs);
    });

    // Mark vendor messages as read by CLIENT when drawer is open
    cateringService.markMessagesAsRead(request.id, 'CLIENT').catch(() => {});

    return () => {
      unsubscribe();
    };
  }, [isOpen, request?.id]);

  // Merge and deduplicate both message streams into a single chronological feed
  const unifiedMessages = useMemo<UnifiedChatMessage[]>(() => {
    const clientUid = auth.currentUser?.uid || request?.userId || request?.clientAccessToken || 'client_guest';
    const clientEmailClean = (request?.clientEmail || '').toLowerCase().trim();
    const list: UnifiedChatMessage[] = [];
    const seenIds = new Set<string>();
    const seenSignatures = new Set<string>();

    const formatTime = (ms: number) => {
      if (!ms || Number.isNaN(ms)) return 'Just now';
      return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    // Process PrivateChatManager directMessages first
    directMessages.forEach((dm) => {
      if (!dm.text?.trim()) return;
      const isFromClient =
        dm.senderRole === 'client' ||
        dm.senderRole === 'foodie' ||
        dm.senderId === clientUid ||
        (clientEmailClean !== '' && dm.senderId?.toLowerCase().trim() === clientEmailClean);

      const tsMs = dm.createdAt?.seconds
        ? dm.createdAt.seconds * 1000
        : typeof dm.createdAt === 'number'
        ? dm.createdAt
        : Date.now();

      const msgTruckId = dm.senderTruckId || dm.truckId || '';
      const senderLabel = isFromClient
        ? 'You (Event Host)'
        : dm.senderTruckName || dm.senderName || (selectedTruckId === 'ALL' ? 'Food Truck Vendor' : selectedTruckName);

      const sig = `${isFromClient ? 'C' : 'V'}:${dm.text.trim().toLowerCase()}:${Math.floor(tsMs / 15000)}`;
      seenIds.add(dm.id);
      seenSignatures.add(sig);

      list.push({
        id: dm.id,
        text: dm.text.trim(),
        isFromClient,
        senderDisplayName: senderLabel,
        truckId: msgTruckId,
        topicCategory: (dm as any).topicCategory as RFPMessageTopic | undefined,
        timestampMs: tsMs,
        timeDisplay: formatTime(tsMs)
      });
    });

    // Process catering_rfp_messages (including vendor questions from RFPInquiryMessagingModal or UniversalMessenger mirrors)
    rfpMessages.forEach((rm) => {
      if (!rm.messageBody?.trim()) return;
      if (seenIds.has(rm.id)) return;

      const rmTruckId = (rm as any).truckId || (rm.senderType === 'VENDOR' ? rm.senderId : 'ALL');
      // If viewing a specific truck channel, show messages from/to that truck or broadcast messages
      if (
        selectedTruckId !== 'ALL' &&
        rmTruckId &&
        rmTruckId !== 'ALL' &&
        rmTruckId !== 'all' &&
        rmTruckId !== selectedTruckId
      ) {
        return;
      }

      const isFromClient = rm.senderType === 'CLIENT';
      const tsMs = rm.createdAt ? new Date(rm.createdAt).getTime() : Date.now();
      const sig = `${isFromClient ? 'C' : 'V'}:${rm.messageBody.trim().toLowerCase()}:${Math.floor(tsMs / 15000)}`;
      if (seenSignatures.has(sig)) return;

      seenIds.add(rm.id);
      seenSignatures.add(sig);

      list.push({
        id: rm.id,
        text: rm.messageBody.trim(),
        isFromClient,
        senderDisplayName: isFromClient ? 'You (Event Host)' : (rm.senderDisplayName || 'Food Truck Vendor'),
        truckId: rmTruckId,
        topicCategory: rm.topicCategory,
        timestampMs: tsMs,
        timeDisplay: formatTime(tsMs)
      });
    });

    return list.sort((a, b) => a.timestampMs - b.timestampMs);
  }, [directMessages, rfpMessages, selectedTruckId, selectedTruckName, request?.userId, request?.clientAccessToken, request?.clientEmail]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen && unifiedMessages.length > 0) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  }, [unifiedMessages.length, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 200);
    }
  }, [isOpen, selectedTruckId]);

  if (!isOpen) return null;

  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const textToSend = customText || inputText;
    if (!textToSend.trim() || sending) return;

    const trimmed = textToSend.trim();
    setSending(true);
    setError(null);

    const clientUid = auth.currentUser?.uid || request.userId || request.clientAccessToken || 'client_guest';
    const activeChannelId = selectedTruckId || 'ALL';
    const activeChannelName =
      activeChannelId === 'ALL'
        ? 'All Participating Food Trucks'
        : selectedTruckName || 'Food Truck Vendor';

    try {
      let targetConv = currentConv;
      if (!targetConv?.id) {
        targetConv = await PrivateChatManager.createOrOpenCateringRFPConversation({
          cateringRequestId: request.id,
          clientName: request.clientName || 'Event Host',
          clientEmail: request.clientEmail || '',
          clientUid,
          guestAccessToken: request.clientAccessToken || '',
          truckId: activeChannelId,
          truckName: activeChannelName,
          truckOwnerUid: '',
          eventDate: request.eventDate || '',
          eventLocation: request.locationName || request.eventLocation || request.eventAddress || 'Bellevue, WA',
          dispatchedTruckIds: availableTrucks.map(t => t.truckId)
        });
        setCurrentConv(targetConv);
      }

      // Send via PrivateChatManager (which also mirrors to catering_rfp_messages automatically)
      await PrivateChatManager.sendPrivateMessage({
        conversationId: targetConv.id,
        text: trimmed,
        senderId: clientUid,
        senderName: request.clientName || 'Event Host',
        senderRole: 'client',
        recipientId: activeChannelId === 'ALL' ? 'all_owners' : activeChannelId,
        recipientName: activeChannelName,
        recipientEmail: request.clientEmail || '',
        truckId: activeChannelId,
        guestAccessToken: request.clientAccessToken || '',
        topicCategory: selectedTopic,
        skipRfpMirror: true
      });

      // Persist in cateringService local & Firestore RFP message store without duplicate live-chat write
      await cateringService.sendRFPMessage({
        requestId: request.id,
        senderType: 'CLIENT',
        senderId: request.clientEmail || clientUid,
        senderDisplayName: `${request.clientName || 'Event Host'} (Event Host)`,
        messageBody: trimmed,
        topicCategory: selectedTopic,
        truckId: activeChannelId,
        truckName: activeChannelName,
        clientName: request.clientName || 'Event Host',
        clientEmail: request.clientEmail || '',
        guestAccessToken: request.clientAccessToken || '',
        skipLiveChatMirror: true
      });

      if (!customText) {
        setInputText('');
      }
    } catch (err: any) {
      console.error('[RfpClientLiveChat] Failed to send message:', err);
      setError('Could not send message. Please verify network connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const handleSelectTruck = (truckId: string, truckName: string) => {
    if (truckId === selectedTruckId) return;
    setSelectedTruckId(truckId);
    setSelectedTruckName(truckName);
    setCurrentConv(null);
    setDirectMessages([]);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-slate-950/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm truncate text-white">Ask Trucks / Live RFP Chat</h3>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Live Sync
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {request.eventType || 'Event'} • {request.headcount || 0} Guests • {request.eventDate || 'Date TBD'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Channel Selector: Broadcast to All Trucks OR Select Specific Truck */}
        <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Truck className="w-3 h-3 text-amber-500" />
              <span>Recipient Channel:</span>
            </span>
            <span className="text-[10px] text-slate-400">
              {selectedTruckId === 'ALL' ? 'Broadcasts to all bidding trucks' : 'Direct 1-on-1 vendor chat'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => handleSelectTruck('ALL', 'All Participating Food Trucks')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                selectedTruckId === 'ALL'
                  ? 'bg-amber-400 text-slate-950 shadow-xs font-black'
                  : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>All Trucks ({availableTrucks.length || 'Broadcast'})</span>
            </button>

            {availableTrucks.map((truck) => {
              const isSelected = truck.truckId === selectedTruckId;
              return (
                <button
                  key={truck.truckId}
                  type="button"
                  onClick={() => handleSelectTruck(truck.truckId, truck.truckName)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950 shadow-xs font-black'
                      : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  <span>🌮 {truck.truckName}</span>
                  {truck.isBooked && (
                    <span className="text-[9px] bg-purple-600 text-white px-1 rounded font-black">Booked</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Channel Status Bar */}
        <div className="px-5 py-2 bg-amber-500/5 dark:bg-amber-950/20 border-b border-amber-500/10 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
            <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
              Channel: <span className="text-amber-600 dark:text-amber-400 font-black">{selectedTruckName}</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Live Messenger Linked
          </span>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="m-3 p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Live Messages Chat Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40">
          {loadingConv && unifiedMessages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-2">
              <Clock className="w-6 h-6 text-amber-500 animate-spin mx-auto" />
              <p>Connecting to {selectedTruckName}...</p>
            </div>
          ) : unifiedMessages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-3">
              <div className="w-12 h-12 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="font-bold text-slate-700 dark:text-slate-200">
                {selectedTruckId === 'ALL'
                  ? 'Ask Food Trucks a Question'
                  : `Start Chatting with ${selectedTruckName}`}
              </p>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                {selectedTruckId === 'ALL'
                  ? 'Your question is delivered directly to participating food trucks in their Live Chat & RFP Console.'
                  : `Ask ${selectedTruckName} about menu flexibility, electrical power, staging logistics, or service details.`}
              </p>
            </div>
          ) : (
            unifiedMessages.map((msg) => {
              const topicMeta = TOPIC_OPTIONS.find(t => t.value === msg.topicCategory);

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isFromClient ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      {msg.senderDisplayName}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono">{msg.timeDisplay}</span>
                  </div>
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                      msg.isFromClient
                        ? 'bg-amber-500 text-slate-950 font-medium rounded-tr-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-xs'
                    }`}
                  >
                    {topicMeta && msg.topicCategory && msg.topicCategory !== 'GENERAL' && (
                      <div
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider mb-1.5 ${
                          msg.isFromClient
                            ? 'bg-slate-950/15 text-slate-950'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {topicMeta.icon}
                        <span>{topicMeta.label}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Question Topic Tag Bar + Quick Suggestion Chips */}
        <div className="p-2.5 bg-slate-100 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1 shrink-0">
              Topic:
            </span>
            {TOPIC_OPTIONS.map((topic) => (
              <button
                key={topic.value}
                type="button"
                onClick={() => setSelectedTopic(topic.value)}
                className={`flex items-center gap-1 px-2 py-1 text-[10px] rounded-lg font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  selectedTopic === topic.value
                    ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-2xs'
                    : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {topic.icon}
                <span>{topic.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {QUICK_PROMPTS.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(undefined, prompt)}
                disabled={sending}
                className="px-2.5 py-1 bg-white dark:bg-slate-700 hover:bg-amber-50 dark:hover:bg-slate-600 text-[10px] font-semibold text-slate-700 dark:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-600 shrink-0 cursor-pointer transition-colors shadow-2xs"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Message Input Footer */}
        <form 
          onSubmit={(e) => handleSendMessage(e)} 
          className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            placeholder={
              selectedTruckId === 'ALL'
                ? 'Ask a question to all participating food trucks...'
                : `Type message to ${selectedTruckName}...`
            }
            className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || sending}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5 text-slate-950" />
            <span>{sending ? 'Sending...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
