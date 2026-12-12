import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, 
  Utensils, 
  Users, 
  Send, 
  Search, 
  Plus, 
  Sparkles, 
  Truck as TruckIcon, 
  FileText, 
  X, 
  ShieldCheck 
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck, Conversation, DirectMessage, CateringRequest } from '../../types';
import { messagingService } from '../../services/messagingService';
import { cateringService } from '../../services/cateringService';

export interface FoodHubConciergeMessengerProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  className?: string;
}

export function FoodHubConciergeMessenger({
  truck,
  allTrucks = [],
  className = ''
}: FoodHubConciergeMessengerProps) {
  // 1. POSITION ALL HOOKS AT ABSOLUTE TOP OF COMPONENT BEFORE ANY EARLY RETURNS
  const { currentUser, userProfile } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'dms' | 'catering' | 'groups'>('dms');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [cateringRequests, setCateringRequests] = useState<CateringRequest[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [newChatSearchQuery, setNewChatSearchQuery] = useState('');
  const [loadedTrucks, setLoadedTrucks] = useState<Truck[]>(allTrucks);
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load user's conversations
  useEffect(() => {
    if (!currentUser?.uid) return;

    const unsubscribe = messagingService.subscribeToConversations(currentUser.uid, (convs: Conversation[]) => {
      // Security filter: strictly strip any vendor/admin/broadcast channels
      const consumerConvs = convs.filter((c: Conversation) => {
        const type = (c.type || '').toLowerCase();
        const title = (c.truckName || c.recipientName || '').toLowerCase();
        return !type.includes('broadcast') && 
               !type.includes('vendor') && 
               !title.includes('broadcast') && 
               !title.includes('owner network');
      });

      setConversations(consumerConvs);

      if (consumerConvs.length > 0 && !activeConversation) {
        setActiveConversation(consumerConvs[0]);
      }
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Load catering requests created by this foodie
  useEffect(() => {
    if (!currentUser?.email && !currentUser?.uid) return;

    cateringService.getAllRequests()
      .then((reqs: CateringRequest[]) => {
        const myRequests = reqs.filter(r => 
          r.clientEmail?.toLowerCase() === currentUser?.email?.toLowerCase() ||
          r.userId === currentUser?.uid
        );
        setCateringRequests(myRequests);
      })
      .catch((err: unknown) => console.error('Error loading foodie catering requests:', err));
  }, [currentUser?.email, currentUser?.uid]);

  // Load messages for selected conversation passively (Messenger Leak Prevention)
  useEffect(() => {
    if (!activeConversation?.id) {
      setMessages([]);
      return;
    }

    const unsubscribe = messagingService.subscribeToMessages(activeConversation.id, (msgs: DirectMessage[]) => {
      setMessages(msgs);
    });

    return () => unsubscribe();
  }, [activeConversation?.id]);

  // Sync trucks list
  useEffect(() => {
    if (allTrucks && allTrucks.length > 0) {
      setLoadedTrucks(allTrucks);
    }
  }, [allTrucks]);

  // Send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !activeConversation || !currentUser || sending) return;

    setSending(true);
    const content = inputText.trim();
    setInputText('');

    try {
      await messagingService.sendMessage({
        conversationId: activeConversation.id,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || userProfile?.email || 'Foodie',
        senderRole: 'foodie',
        text: content
      });
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSending(false);
    }
  };

  // Start direct chat with a truck
  const handleStartTruckChat = async (targetTruck: Truck) => {
    if (!currentUser) return;
    try {
      const conv = await messagingService.getOrCreateConversation({
        type: 'user_to_truck',
        senderId: currentUser.uid,
        senderName: currentUser.displayName || userProfile?.email || 'Foodie',
        senderRole: 'foodie',
        recipientId: targetTruck.id,
        recipientName: targetTruck.name,
        truckId: targetTruck.id,
        truckName: targetTruck.name
      });
      setActiveConversation(conv);
      setIsNewChatOpen(false);
    } catch (err) {
      console.error('Error starting truck chat:', err);
    }
  };

  // Filter conversations for left sidebar based on search and active tab
  const filteredConversations = conversations.filter((c: Conversation) => {
    const title = (c.truckName || c.recipientName || '').toLowerCase();
    const query = searchQuery.toLowerCase();
    if (query && !title.includes(query)) return false;

    if (activeTab === 'dms') {
      return c.type === 'user_to_truck' || c.type === 'foodie_to_foodie';
    } else if (activeTab === 'groups') {
      return c.type === 'multi_truck_group';
    }
    return true;
  });

  return (
    <div className={`flex flex-col h-[700px] max-h-[85vh] bg-slate-950 text-slate-100 rounded-3xl border border-slate-800/80 shadow-2xl overflow-hidden font-sans ${className}`}>
      {/* ========================================================================= */}
      {/* FOODIE CONCIERGE HEADER                                                   */}
      {/* ========================================================================= */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950/40 to-slate-900 border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 p-0.5 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
              <Utensils className="w-5 h-5 text-emerald-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-white">Food Hub Concierge</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Direct Foodie Hub
              </span>
            </div>
            <p className="text-xs text-slate-400">Connect with Bellevue food truck owners, track catering requests, & chat with foodies</p>
          </div>
        </div>

        <button
          onClick={() => setIsNewChatOpen(true)}
          className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>New Message</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* MAIN CONTENT AREA: SIDEBAR + CHAT STREAM                                 */}
      {/* ========================================================================= */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR */}
        <div className="w-80 border-r border-slate-800/80 bg-slate-900/60 flex flex-col shrink-0">
          {/* CATEGORY TABS */}
          <div className="p-3 border-b border-slate-800/60 grid grid-cols-3 gap-1 bg-slate-950/40">
            <button
              onClick={() => setActiveTab('dms')}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'dms'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Truck DMs</span>
            </button>

            <button
              onClick={() => setActiveTab('catering')}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'catering'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Catering</span>
            </button>

            <button
              onClick={() => setActiveTab('groups')}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'groups'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Groups</span>
            </button>
          </div>

          {/* SEARCH BAR */}
          <div className="p-3 border-b border-slate-800/60">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* CONVERSATION LIST */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {activeTab === 'catering' ? (
              cateringRequests.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <FileText className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-400 font-medium">No catering requests yet.</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Submit a catering inquiry on any truck's page to request event menus & quotes.
                  </p>
                </div>
              ) : (
                cateringRequests.map(req => (
                  <div
                    key={req.id}
                    className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-all space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white truncate">{req.eventType || 'Catering Event'}</span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 capitalize">
                        {req.status || 'pending'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between">
                      <span>📅 {req.eventDate || 'TBD'}</span>
                      <span className="font-bold text-emerald-400">${req.budgetAmount || 0}</span>
                    </div>
                  </div>
                ))
              )
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400 font-medium">No messages found.</p>
                <button
                  onClick={() => setIsNewChatOpen(true)}
                  className="text-xs text-emerald-400 hover:underline font-bold"
                >
                  Start a new conversation
                </button>
              </div>
            ) : (
              filteredConversations.map(conv => {
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    onClick={() => setActiveConversation(conv)}
                    className={`w-full p-3 rounded-2xl text-left transition-all flex items-start gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/30 text-white shadow-md'
                        : 'hover:bg-slate-800/40 border border-transparent text-slate-300'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                      {conv.type === 'multi_truck_group' ? (
                        <Users className="w-4 h-4 text-purple-400" />
                      ) : (
                        <TruckIcon className="w-4 h-4 text-emerald-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between mb-0.5">
                        <h4 className="text-xs font-bold truncate text-white">
                          {conv.truckName || conv.recipientName || 'Bellevue Food Truck'}
                        </h4>
                        <span className="text-[10px] text-slate-500">Live</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {conv.lastMessage || 'Click to open live chat...'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT CHAT STREAM */}
        <div className="flex-1 flex flex-col bg-slate-950/80">
          {activeConversation ? (
            <>
              {/* CHAT HEADER */}
              <div className="px-6 py-3.5 border-b border-slate-800/80 bg-slate-900/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <TruckIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>{activeConversation.truckName || activeConversation.recipientName || 'Direct Chat'}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    </h3>
                    <p className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      Active Bellevue Food Truck Representative
                    </p>
                  </div>
                </div>
              </div>

              {/* MESSAGES LIST */}
              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <Utensils className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                      Say hi to <span className="text-white font-bold">{activeConversation.truckName || 'the food truck'}</span>! Ask about daily specials, catering options, or menu recommendations.
                    </p>
                  </div>
                ) : (
                  messages.map(msg => {
                    const isMe = msg.senderId === currentUser?.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[10px] font-bold text-slate-400">
                            {msg.senderName || (isMe ? 'You' : 'Vendor')}
                          </span>
                        </div>
                        <div
                          className={`max-w-md p-3 rounded-2xl text-xs leading-relaxed shadow-md ${
                            isMe
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-xs'
                              : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-xs'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* INPUT COMPOSER */}
              <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800/80 bg-slate-900/60 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`Type a message to ${activeConversation.truckName || 'truck'}...`}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || sending}
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-lg shadow-emerald-500/20"
                >
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
                <MessageSquare className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">Select a Conversation</h3>
                <p className="text-xs text-slate-400 max-w-sm">
                  Choose a food truck from your active chats on the left or click "New Message" to browse Bellevue food trucks.
                </p>
              </div>
              <button
                onClick={() => setIsNewChatOpen(true)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Browse Food Trucks
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* NEW CHAT MODAL                                                            */}
      {/* ========================================================================= */}
      {isNewChatOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <TruckIcon className="w-4 h-4 text-emerald-400" />
                <span>Start Direct Message with Food Truck</span>
              </h3>
              <button
                onClick={() => setIsNewChatOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={newChatSearchQuery}
                onChange={(e) => setNewChatSearchQuery(e.target.value)}
                placeholder="Search food trucks..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {loadedTrucks
                .filter(t => t.name.toLowerCase().includes(newChatSearchQuery.toLowerCase()))
                .slice(0, 8)
                .map(t => (
                  <button
                    key={t.id}
                    onClick={() => handleStartTruckChat(t)}
                    className="w-full p-3 text-left rounded-xl bg-slate-950/60 hover:bg-emerald-950/40 border border-slate-800/80 hover:border-emerald-500/40 flex items-center justify-between cursor-pointer transition-all"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white">{t.name}</h4>
                      <p className="text-[10px] text-slate-400">{t.cuisine || 'Bellevue Food Truck'}</p>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                      Chat
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FoodHubConciergeMessenger;
