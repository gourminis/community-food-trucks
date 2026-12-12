import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Send, 
  MessageSquare, 
  Users, 
  Radio, 
  Sparkles, 
  Truck as TruckIcon, 
  User as UserIcon, 
  CheckCheck, 
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck, DirectMessage, ConversationType } from '../../types';
import { messagingService } from '../../services/messagingService';

interface FoodTruckChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  truck: Truck;
  initialTab?: ConversationType;
  allTrucks?: Truck[];
}

export function FoodTruckChatModal({ 
  isOpen, 
  onClose, 
  truck, 
  initialTab = 'user_to_truck',
  allTrucks = []
}: FoodTruckChatModalProps) {
  // 1. POSITION NATIVE INITIALIZATION GUARDS:
  // Evaluate logged-in user's role variables cleanly at the absolute top of the source component
  const { currentUser, userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');

  const [activeTab, setActiveTab] = useState<ConversationType>(() => {
    if (currentUserRole === 'foodie' && initialTab === 'truck_to_truck') {
      return 'user_to_truck';
    }
    return initialTab;
  });
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderTruckName, setSenderTruckName] = useState('');
  const [targetTruck, setTargetTruck] = useState<Truck>(truck);
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string>('');
  const [error, setError] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 2. IMPLEMENT AN EXPLICIT SECURITY FILTER GATE:
  // Raw channel options with standardized labels and type tags
  const rawChannelOptions = [
    {
      id: 'user_to_truck' as ConversationType,
      label: 'Contact Owner',
      typeTag: 'user_to_truck',
      icon: MessageSquare,
      description: `Direct chat with ${targetTruck.name} owner`
    },
    {
      id: 'truck_to_truck' as ConversationType,
      label: 'Truck to Truck',
      typeTag: 'Truck to Truck',
      icon: TruckIcon,
      description: 'Vendor-to-Vendor private conversation'
    }
  ];

  // Right before printing onto the UI canvas, pass through strict logical filter check:
  // If the role evaluates explicitly and exactly to 'foodie', strip out and completely delete
  // any channel option objects whose label names or type tags match 'Truck to Truck'
  const channelOptions = React.useMemo(() => {
    return rawChannelOptions.filter((channel) => {
      if (currentUserRole === 'foodie') {
        const labelLower = channel.label.toLowerCase();
        const tagLower = channel.typeTag.toLowerCase();
        if (
          labelLower === 'truck to truck' ||
          labelLower.includes('truck to truck') ||
          tagLower === 'truck to truck' ||
          channel.id === 'truck_to_truck'
        ) {
          return false;
        }
      }
      return true;
    });
  }, [currentUserRole, targetTruck.name]);

  // 3. DEPLOY SECURE CLEAN FALLBACK INTERFACES:
  // Fallback to 'user_to_truck' if a restricted tab was active for a foodie
  useEffect(() => {
    if (currentUserRole === 'foodie' && activeTab === 'truck_to_truck') {
      setActiveTab('user_to_truck');
    }
  }, [currentUserRole, activeTab]);

  // Initialize sender details on open or auth state change
  useEffect(() => {
    if (userProfile?.name) {
      setSenderName(userProfile.name);
    } else if (currentUser?.displayName) {
      setSenderName(currentUser.displayName);
    } else if (currentUser?.email) {
      setSenderName(currentUser.email.split('@')[0]);
    } else {
      const savedName = localStorage.getItem('bellevue_chat_sender_name');
      if (savedName) setSenderName(savedName);
      else setSenderName('Bellevue Foodie');
    }

    if (isTruckOwner || isSuperAdmin) {
      setSenderTruckName('My Food Truck');
    }
  }, [currentUser, userProfile, isTruckOwner, isSuperAdmin]);

  // Sync target truck if prop changes
  useEffect(() => {
    setTargetTruck(truck);
  }, [truck]);

  // Load conversation thread ID and set up real-time listener (strictly read-only on idle)
  useEffect(() => {
    if (!isOpen) return;

    let unsubscribe: (() => void) | undefined;

    try {
      setLoading(true);
      setError('');

      let storedGuestId = localStorage.getItem('bellevue_guest_id');
      if (!storedGuestId) {
        storedGuestId = Math.random().toString(36).substring(2, 9);
        localStorage.setItem('bellevue_guest_id', storedGuestId);
      }
      const currentSenderId = currentUser?.uid || `guest_${storedGuestId}`;

      const targetId = targetTruck.id || targetTruck.ownerId || 'owner';
      const effectiveTab = (currentUserRole === 'foodie' && activeTab === 'truck_to_truck')
        ? 'user_to_truck'
        : activeTab;

      const convId = messagingService.getConversationId(currentSenderId, targetId, effectiveTab);

      setConversationId(convId);

      // Real-time Firestore subscription (Read-Only)
      unsubscribe = messagingService.subscribeToMessages(convId, (fetchedMsgs) => {
        setMessages(fetchedMsgs);
        setLoading(false);
      });
    } catch (err: any) {
      console.error('Failed to initialize real-time chat:', err);
      setError('Could not connect to real-time chat. Please try again.');
      setLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [isOpen, activeTab, targetTruck.id, targetTruck.ownerId, currentUser?.uid, currentUserRole]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !conversationId) return;

    const textToSend = inputText.trim();
    setInputText('');
    setError('');

    if (senderName.trim()) {
      localStorage.setItem('bellevue_chat_sender_name', senderName.trim());
    }

    try {
      const currentSenderId = currentUser?.uid || `guest_${localStorage.getItem('bellevue_guest_id') || 'anon'}`;
      const senderRole = isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie';

      await messagingService.sendMessage({
        conversationId,
        text: textToSend,
        senderId: currentSenderId,
        senderName: senderName.trim() || 'Foodie',
        senderRole,
        senderAvatar: currentUser?.photoURL || targetTruck.logo || '',
        senderTruckId: isTruckOwner ? (truck.id || '') : '',
        senderTruckName: isTruckOwner ? (senderTruckName || truck.name) : '',
        recipientId: targetTruck.ownerId || 'truck_owner',
        recipientName: targetTruck.name,
        truckId: targetTruck.id
      });
    } catch (err: any) {
      console.error('Failed to send message:', err);
      setError('Failed to send message. Please try again.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl h-[90vh] max-h-[680px] flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex flex-col gap-3 relative">
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close chat modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 pr-8">
            {targetTruck.logo && targetTruck.logo.trim() !== '' ? (
              <img 
                src={targetTruck.logo} 
                alt={targetTruck.name} 
                className="w-12 h-12 rounded-xl object-cover border-2 border-emerald-500/30 bg-slate-800"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold text-xl">
                {targetTruck.name.charAt(0)}
              </div>
            )}

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white tracking-tight leading-tight">
                  {targetTruck.name}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2 py-0.5 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Real-Time
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {activeTab === 'user_to_truck' && `Direct chat with ${targetTruck.name} owner`}
                {activeTab === 'truck_to_truck' && currentUserRole !== 'foodie' && `Vendor-to-Vendor private conversation`}
              </p>
            </div>
          </div>

          {/* Mode Tabs (Filtered for Foodie role) */}
          {channelOptions.length > 1 && (
            <div className="flex items-center gap-1.5 bg-slate-800/80 p-1 rounded-xl text-xs font-medium border border-slate-700/60 mt-1">
              {channelOptions.map((channel) => {
                const Icon = channel.icon;
                const isActive = activeTab === channel.id;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() => setActiveTab(channel.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg transition-all ${
                      isActive
                        ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{channel.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sender Info Banner / Name input */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <UserIcon className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-medium text-slate-600">Messaging as:</span>
            <input 
              type="text" 
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Your Name (e.g. Sarah M.)"
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 w-36 sm:w-44"
            />
          </div>

          {activeTab === 'truck_to_truck' && allTrucks.length > 1 && (
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className="font-medium">Target Truck:</span>
              <select
                value={targetTruck.id}
                onChange={(e) => {
                  const found = allTrucks.find(t => t.id === e.target.value);
                  if (found) setTargetTruck(found);
                }}
                className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {allTrucks.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="text-slate-500 text-[11px] hidden sm:block">
            ⚡ Powered by Firestore Real-Time Sync
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-800 px-4 py-2 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Chat Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/50">
          {loading && messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2 py-12">
              <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs font-medium">Connecting to real-time chat channel...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4 py-10 text-slate-500">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-800 mb-1">
                Start a conversation with {targetTruck.name}
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mb-4">
                Ask about schedule updates, dietary questions, menu specials, or catering inquiries.
              </p>
              <div className="flex flex-wrap justify-center gap-2 text-xs">
                <button 
                  onClick={() => setInputText('Hi! Are you open today for lunch in Bellevue?')} 
                  className="bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 px-3 py-1.5 rounded-full transition-colors shadow-sm"
                >
                  "Are you open today?"
                </button>
                <button 
                  onClick={() => setInputText('Hello! I would like to inquire about private catering for an event.')} 
                  className="bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 px-3 py-1.5 rounded-full transition-colors shadow-sm"
                >
                  "Inquiring about catering"
                </button>
                {isTruckOwner && (
                  <button 
                    onClick={() => setInputText('Hey fellow Bellevue operator! Looking forward to connecting.')} 
                    className="bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 px-3 py-1.5 rounded-full transition-colors shadow-sm"
                  >
                    "Vendor connection"
                  </button>
                )}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const currentUserId = currentUser?.uid || `guest_${localStorage.getItem('bellevue_guest_id') || 'anon'}`;
              const isMe = msg.senderId === currentUserId || (senderName && msg.senderName === senderName);

              return (
                <div 
                  key={msg.id} 
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[85%] ${isMe ? 'ml-auto' : 'mr-auto'}`}
                >
                  {/* Sender metadata label */}
                  <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-500 font-medium">
                    <span className="font-semibold text-slate-700">{msg.senderName}</span>
                    {msg.senderRole === 'truck_owner' && (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                        <TruckIcon className="w-2.5 h-2.5" />
                        Owner
                      </span>
                    )}
                    {msg.senderRole === 'super_admin' && (
                      <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-1.5 py-0.2 rounded">
                        Admin
                      </span>
                    )}
                    {msg.senderTruckName && (
                      <span className="text-slate-400">({msg.senderTruckName})</span>
                    )}
                  </div>

                  {/* Message bubble */}
                  <div 
                    className={`rounded-2xl px-4 py-2.5 text-xs shadow-sm whitespace-pre-wrap break-words leading-relaxed ${
                      isMe 
                        ? 'bg-emerald-600 text-white rounded-tr-none' 
                        : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* Timestamp & read mark */}
                  <div className="flex items-center gap-1 mt-0.5 px-1 text-[10px] text-slate-400">
                    <span>
                      {msg.createdAt?.seconds 
                        ? new Date(msg.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Just now'}
                    </span>
                    {isMe && <CheckCheck className="w-3 h-3 text-emerald-500" />}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form Footer */}
        <form onSubmit={handleSend} className="p-3 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2">
          <input 
            type="text" 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Message ${targetTruck.name}...`}
            className="flex-1 bg-slate-100 border border-slate-300 hover:border-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 transition-all focus:outline-none"
          />
          <button 
            type="submit"
            disabled={!inputText.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-md shadow-emerald-600/20 shrink-0"
          >
            <span>Send</span>
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

      </div>
    </div>
  );
}
