import React, { useState, useEffect, useRef } from 'react';
import { 
  Radio, 
  Send, 
  Search, 
  ShieldCheck, 
  RadioTower, 
  Inbox,
  Store,
  User,
  HelpCircle,
  Sparkles,
  Clock,
  DollarSign,
  Utensils,
  Truck as TruckIcon,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { Truck, Conversation, DirectMessage, CateringRequest, CateringRFPMessage, RFPMessageTopic } from '../../types';
import { messagingService } from '../../services/messagingService';
import { cateringService } from '../../services/cateringService';

export interface OwnerOperationsMessengerProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  className?: string;
}

export function OwnerOperationsMessenger({
  truck,
  className = ''
}: OwnerOperationsMessengerProps) {
  // 1. ALL HOOKS AT ABSOLUTE TOP BEFORE ANY EARLY RETURNS
  const { currentUser, userProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<'broadcast' | 'rfps' | 'vendor_network' | 'customer_crm'>('broadcast');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [cateringRequests, setCateringRequests] = useState<CateringRequest[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);

  // Catering requests message state
  const [activeCateringRequest, setActiveCateringRequest] = useState<CateringRequest | null>(null);
  const [cateringMessages, setCateringMessages] = useState<CateringRFPMessage[]>([]);
  const [selectedCateringTopic, setSelectedCateringTopic] = useState<RFPMessageTopic>('GENERAL');
  const [cateringInput, setCateringInput] = useState('');
  const [isCateringSending, setIsCateringSending] = useState(false);

  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);

  const handleDeleteDirectMessage = async (messageId: string) => {
    try {
      await messagingService.deleteMessage(messageId);
      setMessages(prev => prev.filter(m => m.id !== messageId));
      setDeletingMessageId(null);
    } catch (err) {
      console.error('Error deleting direct message:', err);
    }
  };

  const handleDeleteCateringMessage = async (messageId: string) => {
    try {
      await cateringService.deleteRFPMessage(messageId);
      setCateringMessages(prev => prev.filter(m => m.id !== messageId));
      setDeletingMessageId(null);
    } catch (err) {
      console.error('Error deleting catering message:', err);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    try {
      await messagingService.deleteConversation(conversationId);
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (activeConversation?.id === conversationId) {
        setActiveConversation(null);
      }
      setDeletingConvId(null);
    } catch (err) {
      console.error('Error deleting conversation thread:', err);
    }
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, cateringMessages]);

  // Load catering RFP messages in real time
  useEffect(() => {
    if (!activeCateringRequest?.id) {
      setCateringMessages([]);
      return;
    }

    const unsubscribe = cateringService.subscribeToMessagesForRequest(activeCateringRequest.id, (msgs) => {
      setCateringMessages(msgs);
    });

    return () => unsubscribe();
  }, [activeCateringRequest?.id]);

  // Load vendor operational conversations
  useEffect(() => {
    if (!currentUser?.uid) return;

    const unsubscribe = messagingService.subscribeToConversations(currentUser.uid, (convs: Conversation[]) => {
      setConversations(convs);
      if (convs.length > 0 && !activeConversation) {
        setActiveConversation(convs[0]);
      }
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Load catering RFPs
  useEffect(() => {
    if (!currentUser?.email) return;
    cateringService.getAllRequests()
      .then((reqs: CateringRequest[]) => {
        const filtered = reqs.filter(r => 
          r.clientEmail?.toLowerCase() === currentUser.email?.toLowerCase() &&
          ((r.status as string) === 'PENDING' || (r.status as string) === 'BIDDING_OPEN' || (r.status as string) === 'DISPATCHED' || (r.status as string) === 'open' || (r.status as string) === 'pending')
        );
        setCateringRequests(filtered);
      })
      .catch((err: unknown) => console.error('Error loading RFPs:', err));
  }, [currentUser?.email]);

  // Load messages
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

  // Send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !activeConversation || !currentUser || sending) return;

    setSending(true);
    const textContent = inputText.trim();
    setInputText('');

    try {
      await messagingService.sendMessage({
        conversationId: activeConversation.id,
        senderId: currentUser.uid,
        senderName: truck?.name || currentUser.displayName || userProfile?.email || 'Vendor Operator',
        senderRole: 'truck_owner',
        text: textContent
      });
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSending(false);
    }
  };

  // Send message on active catering RFP from Vendor
  const handleSendCateringMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cateringInput.trim() || !activeCateringRequest || !currentUser || isCateringSending) return;

    setIsCateringSending(true);
    const content = cateringInput.trim();
    setCateringInput('');

    try {
      await cateringService.sendRFPMessage({
        requestId: activeCateringRequest.id,
        senderType: 'VENDOR',
        senderId: currentUser.uid,
        senderDisplayName: truck?.name || currentUser.displayName || userProfile?.name || 'Vendor Owner',
        messageBody: content,
        topicCategory: selectedCateringTopic
      });
    } catch (err) {
      console.error('Error sending catering message:', err);
    } finally {
      setIsCateringSending(false);
    }
  };

  return (
    <div className={`flex flex-col h-[700px] max-h-[85vh] bg-slate-950 text-slate-100 rounded-3xl border border-slate-800/80 shadow-2xl overflow-hidden font-sans ${className}`}>
      {/* FOODIE CHAT HEADER */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/50 to-slate-900 border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 p-0.5 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
              <RadioTower className="w-5 h-5 text-indigo-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-white">Foodie Chat</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Live Channel
              </span>
            </div>
            <p className="text-xs text-slate-400">Direct message conversations, catering request chats, & secure member streams</p>
          </div>
        </div>
      </div>

      {/* MAIN OPERATIONAL WORKSPACE */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT OPERATIONAL NAVIGATION */}
        <div className="w-80 border-r border-slate-800/80 bg-slate-900/60 flex flex-col shrink-0">
          {/* TABS */}
          <div className="p-3 border-b border-slate-800/60 grid grid-cols-2 gap-1 bg-slate-950/40">
            <button
              onClick={() => {
                setActiveTab('broadcast');
                setActiveCateringRequest(null);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'broadcast'
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Direct Messages</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('rfps');
                setActiveConversation(null);
                if (cateringRequests.length > 0 && !activeCateringRequest) {
                  setActiveCateringRequest(cateringRequests[0]);
                }
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'rfps'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Catering Messages</span>
            </button>
          </div>

          {/* SEARCH */}
          <div className="p-3 border-b border-slate-800/60">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search operational streams..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
              />
            </div>
          </div>

          {/* STREAM LIST */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {activeTab === 'rfps' ? (
              cateringRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No inbound RFPs found.</div>
              ) : (
                cateringRequests.map(rfp => {
                  const isSelected = activeCateringRequest?.id === rfp.id;
                  return (
                    <button
                      key={rfp.id}
                      onClick={() => setActiveCateringRequest(rfp)}
                      className={`w-full p-3 rounded-2xl text-left transition-all border block cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'bg-amber-950/60 border-amber-500/30 text-white shadow-md'
                          : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white truncate">{rfp.eventType || 'Event Inquiry'}</span>
                        <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                          ${rfp.budgetAmount || 0}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">Client: {rfp.clientName}</p>
                      <div className="text-[10px] text-slate-500 flex items-center justify-between">
                        <span>📅 {rfp.eventDate || 'TBD'}</span>
                        <span>👥 {rfp.headcount || 0} guests</span>
                      </div>
                    </button>
                  );
                })
              )
            ) : (
              conversations.map(conv => {
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    onClick={() => setActiveConversation(conv)}
                    className={`w-full p-3 rounded-2xl text-left transition-all flex items-start gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-950/60 border border-indigo-500/30 text-white shadow-md'
                        : 'hover:bg-slate-800/40 border border-transparent text-slate-300'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                      <RadioTower className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between mb-0.5">
                        <h4 className="text-xs font-bold truncate text-white">
                          {conv.truckName || conv.recipientName || 'Owner Operational Stream'}
                        </h4>
                        <span className="text-[10px] text-indigo-400 font-bold">Vendor</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {conv.lastMessage || 'Active operational broadcast...'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT STREAM CHAT */}
        <div className="flex-1 flex flex-col bg-slate-950/80">
          {activeTab === 'rfps' ? (
            activeCateringRequest ? (
              <>
                <div className="px-6 py-3.5 border-b border-slate-800/80 bg-slate-900/40 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                      <Inbox className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Catering Question: {activeCateringRequest.eventType || 'Event RFP'}
                      </h3>
                      <p className="text-[10px] text-amber-400 font-medium">Anonymous RFP Clarification Channel</p>
                    </div>
                  </div>
                </div>

                {/* TOPIC SELECTOR FOR VENDOR */}
                <div className="px-6 py-2 bg-slate-950 border-b border-slate-900 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">RFP Topic:</span>
                  {[
                    { value: 'GENERAL', label: 'General', icon: <HelpCircle className="w-3 h-3" /> },
                    { value: 'POWER_HOOKUP', label: 'Power', icon: <Sparkles className="w-3 h-3" /> },
                    { value: 'PARKING_SPACE', label: 'Parking', icon: <TruckIcon className="w-3 h-3" /> },
                    { value: 'DIETARY', label: 'Dietary', icon: <Utensils className="w-3 h-3" /> },
                    { value: 'TIMING', label: 'Timing', icon: <Clock className="w-3 h-3" /> },
                    { value: 'MENU', label: 'Menu', icon: <DollarSign className="w-3 h-3" /> },
                  ].map(topic => (
                    <button
                      key={topic.value}
                      type="button"
                      onClick={() => setSelectedCateringTopic(topic.value as RFPMessageTopic)}
                      className={`flex items-center gap-1 px-3 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        selectedCateringTopic === topic.value
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
                      }`}
                    >
                      {topic.icon}
                      <span>{topic.label}</span>
                    </button>
                  ))}
                </div>

                {/* MESSAGES STREAM */}
                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {cateringMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500 text-xs">
                      <Inbox className="w-8 h-8 text-slate-700 mb-2" />
                      <p className="font-bold">No clarification messages</p>
                      <p className="text-[11px] max-w-xs leading-relaxed mt-1">
                        Use this stream to answer host queries about dietary constraints, parking slots, and timeline requirements.
                      </p>
                    </div>
                  ) : (
                    cateringMessages.map(msg => {
                      const isMe = msg.senderType === 'VENDOR' && msg.senderId === currentUser?.uid;
                      return (
                        <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <span className="text-[10px] font-bold text-slate-400 mb-1 px-1 flex items-center gap-1">
                            {msg.senderType === 'VENDOR' ? (
                              <span className="text-amber-400 flex items-center gap-0.5"><Store className="w-3 h-3" /> {msg.senderDisplayName}</span>
                            ) : (
                              <span className="text-indigo-400 flex items-center gap-0.5"><User className="w-3 h-3" /> {msg.senderDisplayName}</span>
                            )}
                            <span>•</span>
                            <span className="text-[9px] uppercase tracking-wider text-slate-500 bg-slate-900 px-1 py-0.2 rounded font-black">{msg.topicCategory || 'GENERAL'}</span>
                          </span>
                           {deletingMessageId === msg.id ? (
                            <div className="flex items-center gap-1.5 mt-1 bg-red-950/60 border border-red-500/30 p-1.5 rounded-lg text-[10px] animate-fade-in shrink-0 self-end">
                              <span className="text-red-400 font-bold">Delete message?</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteCateringMessage(msg.id)}
                                className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingMessageId(null)}
                                className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-350 font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 group max-w-full">
                              <div
                                className={`max-w-md p-3 rounded-2xl text-xs leading-relaxed ${
                                  isMe
                                    ? 'bg-amber-500/20 border border-amber-500/30 text-amber-100 rounded-br-xs'
                                    : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-xs'
                                }`}
                              >
                                {msg.messageBody}
                              </div>
                              {isMe && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingMessageId(msg.id)}
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-900/60 transition-all cursor-pointer shrink-0 border-none"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* CATERING MESSAGE INPUT */}
                <form onSubmit={handleSendCateringMessage} className="p-4 border-t border-slate-850 bg-slate-900/60 flex items-center gap-2">
                  <input
                    type="text"
                    value={cateringInput}
                    onChange={(e) => setCateringInput(e.target.value)}
                    placeholder="Provide clarification response on selected topic..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500/60"
                  />
                  <button
                    type="submit"
                    disabled={!cateringInput.trim() || isCateringSending}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 border-none animate-in fade-in"
                  >
                    <span>Send Response</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 text-xs">
                Select an active catering request from the left menu to view messages.
              </div>
            )
          ) : activeConversation ? (
            <>
              <div className="px-6 py-3.5 border-b border-slate-800/80 bg-slate-900/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <RadioTower className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {activeConversation.truckName || activeConversation.recipientName || 'Vendor Stream'}
                    </h3>
                    <p className="text-[10px] text-indigo-400 font-medium">Verified Bellevue Food Truck Network Channel</p>
                  </div>
                </div>

                {/* TWO-STEP SECURE THREAD DELETION */}
                <div>
                  {deletingConvId === activeConversation.id ? (
                    <div className="flex items-center gap-2 bg-red-950/60 border border-red-500/30 p-1.5 rounded-xl text-xs animate-in fade-in">
                      <span className="text-red-400 font-bold text-[10px]">Delete Chat?</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteConversation(activeConversation.id)}
                        className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-[9px] font-black rounded-lg transition-colors border-none cursor-pointer"
                      >
                        Yes, Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingConvId(null)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-350 text-[9px] font-black rounded-lg transition-colors border-none cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeletingConvId(activeConversation.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800/40 transition-colors border-none cursor-pointer"
                      title="Delete conversation thread"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* MESSAGES */}
              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {messages.map(msg => {
                  const isMe = msg.senderId === currentUser?.uid;
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <span className="text-[10px] font-bold text-slate-400 mb-1 px-1">
                        {msg.senderName || 'Vendor Operator'}
                      </span>
                       {deletingMessageId === msg.id ? (
                        <div className="flex items-center gap-1.5 mt-1 bg-red-950/60 border border-red-500/30 p-1.5 rounded-lg text-[10px] animate-fade-in shrink-0 self-end">
                          <span className="text-red-400 font-bold">Delete message?</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteDirectMessage(msg.id)}
                            className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMessageId(null)}
                            className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-350 font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 group max-w-full">
                          <div
                            className={`max-w-md p-3 rounded-2xl text-xs leading-relaxed ${
                              isMe
                                ? 'bg-indigo-600 text-white rounded-br-xs'
                                : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-xs'
                            }`}
                          >
                            {msg.text}
                          </div>
                          {isMe && (
                            <button
                              type="button"
                              onClick={() => setDeletingMessageId(msg.id)}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-900/60 transition-all cursor-pointer shrink-0 border-none"
                              title="Delete message"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* INPUT FORM */}
              <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800/80 bg-slate-900/60 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Transmit message to vendor network..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/60"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || sending}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                >
                  <span>Transmit</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 text-xs">
              Select an operational stream from the left menu to view messages.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default OwnerOperationsMessenger;
