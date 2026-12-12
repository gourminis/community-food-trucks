import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  MessageSquare, 
  Send, 
  Radio, 
  Truck as TruckIcon, 
  User as UserIcon, 
  Users, 
  Sparkles, 
  CheckCheck, 
  Search, 
  Trash2, 
  MessageSquarePlus, 
  X,
  ShieldCheck,
  ShieldAlert,
  FileText,
  Lock,
  ChevronLeft,
  Plus
} from 'lucide-react';
import { useAuth, db } from '../../firebase';
import { useTrucks } from '../../hooks/useFirestore';
import { Truck, Conversation, DirectMessage, ConversationType, FoodieFollowerDetail } from '../../types';
import { PrivateChatManager } from '../../services/PrivateChatManager';
import { followerCrmService } from '../../services/followerCrmService';

// Relative time formatting utility
function formatRelativeTime(timestamp: any): string {
  if (!timestamp) return 'Just now';
  
  let date: Date;
  if (timestamp.seconds) {
    date = new Date(timestamp.seconds * 1000);
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else if (typeof timestamp === 'number') {
    date = new Date(timestamp);
  } else {
    return 'Just now';
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 10) return 'Just now';
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export interface MessengerInterfaceProps {
  initialTruckId?: string;
  initialRecipientEmail?: string;
  initialRecipientName?: string;
  initialConvId?: string;
  initialTab?: 'trucks' | 'foodies' | 'catering' | 'groups';
  className?: string;
}

export function MessengerInterface({
  initialTruckId,
  initialRecipientEmail,
  initialRecipientName,
  initialConvId,
  initialTab = 'trucks',
  className = ''
}: MessengerInterfaceProps) {
  // 1. Authenticated User & Role Context
  const { currentUser, userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');
  const isFoodie = currentUserRole === 'foodie';

  const { data: trucks = [] } = useTrucks();
  const [searchParams] = useSearchParams();

  // 2. Tabbed Navigation State
  const [activeTab, setActiveTab] = useState<'trucks' | 'foodies' | 'catering' | 'groups'>(initialTab);

  // 3. Conversation & Message State
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string>(initialConvId || '');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [error, setError] = useState('');
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const handleDeleteConversation = async (e: React.MouseEvent, conversationId: string) => {
    e.stopPropagation();
    if (!currentUser?.uid) return;
    try {
      await PrivateChatManager.deleteThread(conversationId, currentUser.uid);
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (selectedConvId === conversationId) {
        setSelectedConvId('');
      }
      setDeletingConvId(null);
    } catch (err: any) {
      console.error('[MessengerInterface] Failed to delete conversation:', err);
      setError(err instanceof Error ? err.message : 'Permission denied or failed to delete thread.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!currentUser?.uid) return;
    try {
      await PrivateChatManager.deleteMessage(messageId, currentUser.uid);
      setMessages(prev => prev.filter(m => m.id !== messageId));
      setDeletingMessageId(null);
    } catch (err) {
      console.error('[MessengerInterface] Failed to delete message:', err);
      setError('Failed to delete the selected message.');
    }
  };

  // Mobile layout responsiveness
  const [showMobileSidebar, setShowMobileSidebar] = useState(true);

  // 4. New Chat Modal State
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [newChatTab, setNewChatTab] = useState<'trucks' | 'foodies' | 'groups'>('trucks');
  const [newChatSearch, setNewChatSearch] = useState('');
  const [followers, setFollowers] = useState<FoodieFollowerDetail[]>([]);
  const [newPodName, setNewPodName] = useState('');
  const [selectedPodTruckIds, setSelectedPodTruckIds] = useState<string[]>([]);
  const [startingChat, setStartingChat] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load followers for owner accounts
  useEffect(() => {
    if (isFoodie || !currentUser?.uid) return;
    followerCrmService.getFollowersForTruck(`truck_${currentUser.uid}`)
      .then(setFollowers)
      .catch(() => {});
  }, [currentUser?.uid, isFoodie]);

  // Anti-Tamper Security Guard Auto-Reset Effect
  const selectedConvForGuard = conversations.find((c) => c.id === selectedConvId);
  useEffect(() => {
    if (isFoodie && selectedConvForGuard) {
      const isUnauthorized =
        selectedConvForGuard.type === 'truck_to_truck' ||
        selectedConvForGuard.type === 'multi_truck_group';

      if (isUnauthorized) {
        const timer = setTimeout(() => {
          setSelectedConvId('');
          setActiveTab('trucks');
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [isFoodie, selectedConvForGuard]);

  // 5. Integrate PrivateChatManager: Real-time Message Thread Fetching Logic
  useEffect(() => {
    if (!currentUser?.uid) {
      setConversations([]);
      setLoadingConvs(false);
      return;
    }

    setLoadingConvs(true);
    setError('');

    // Call PrivateChatManager.subscribeToThreads with strict UID participant query
    const unsubscribe = PrivateChatManager.subscribeToThreads(
      currentUser.uid,
      (fetchedConvs) => {
        // Dynamic Role-Based Channel Access Filter
        const authorizedThreads = fetchedConvs.filter((conv) => {
          return PrivateChatManager.canAccessConversation(
            conv,
            currentUser.uid,
            currentUser.email || '',
            currentUserRole
          );
        });

        setConversations(authorizedThreads);
        setLoadingConvs(false);

        // Auto select thread if none selected or initial parameters passed
        if (!selectedConvId && authorizedThreads.length > 0) {
          setSelectedConvId(authorizedThreads[0].id);
        }
      },
      (err) => {
        console.error('[MessengerInterface] Error subscribing to threads:', err);
        setError('Could not subscribe to private threads.');
        setLoadingConvs(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser?.uid, currentUser?.email, currentUserRole]);

  // 6. Handle Initial Navigation Parameters
  useEffect(() => {
    if (initialTruckId && trucks.length > 0 && currentUser?.uid) {
      const targetTruck = trucks.find(t => t.id === initialTruckId);
      if (targetTruck) {
        handleStartTruckChat(targetTruck);
      }
    }
  }, [initialTruckId, trucks.length, currentUser?.uid]);

  // 7. Subscribe to Direct Messages in Selected Thread via PrivateChatManager
  useEffect(() => {
    if (!selectedConvId || !currentUser?.uid) {
      setMessages([]);
      return;
    }

    setLoadingMsgs(true);
    const activeConv = conversations.find(c => c.id === selectedConvId);

    const unsubscribe = PrivateChatManager.subscribeToPrivateMessages(
      {
        conversationId: selectedConvId,
        currentUserUid: currentUser.uid,
        userEmail: currentUser.email || '',
        role: currentUserRole,
        conversation: activeConv
      },
      (msgList) => {
        setMessages(msgList);
        setLoadingMsgs(false);
      },
      (err) => {
        console.error(`[MessengerInterface] Error fetching messages for ${selectedConvId}:`, err);
        setError('Failed to load thread message history.');
        setLoadingMsgs(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [selectedConvId, currentUser?.uid, currentUserRole, conversations]);

  // Scroll stream to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // 8. Send Direct Message via PrivateChatManager
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const textToSend = inputText.trim();
    if (!textToSend || !selectedConvId || !currentUser?.uid || sendingMsg) return;

    setInputText('');
    setSendingMsg(true);
    setError('');

    try {
      const activeConv = conversations.find(c => c.id === selectedConvId);

      await PrivateChatManager.sendPrivateMessage({
        conversationId: selectedConvId,
        text: textToSend,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || userProfile?.name || (isFoodie ? 'Bellevue Foodie' : 'Food Truck Owner'),
        senderRole: (currentUserRole as any) || 'foodie',
        senderAvatar: currentUser.photoURL || userProfile?.photoURL || '',
        recipientId: activeConv?.recipientId || activeConv?.senderId || '',
        recipientName: activeConv?.recipientName || activeConv?.senderName || 'Recipient',
        recipientEmail: (activeConv as any)?.recipientEmail || '',
        truckId: activeConv?.truckId || ''
      });
    } catch (err: any) {
      console.error('[MessengerInterface] Failed to send message:', err);
      setError(err?.message || 'Could not send message. Channel access denied or network issue.');
    } finally {
      setSendingMsg(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  // 9. Start Chat Handlers
  const handleStartTruckChat = async (targetTruck: Truck) => {
    if (!currentUser?.uid) return;
    setStartingChat(true);
    setError('');

    try {
      const convId = `conv_${[currentUser.uid, targetTruck.id].sort().join('_')}`;
      await PrivateChatManager.sendPrivateMessage({
        conversationId: convId,
        text: isFoodie 
          ? `Hi ${targetTruck.name}! Excited to check out your menu today.`
          : `Hello ${targetTruck.name}, reaching out regarding vendor collaboration.`,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || userProfile?.name || 'Bellevue User',
        senderRole: (currentUserRole as any) || 'foodie',
        senderAvatar: currentUser.photoURL || userProfile?.photoURL || '',
        recipientId: targetTruck.ownerId || targetTruck.id,
        recipientName: targetTruck.name,
        truckId: targetTruck.id,
        senderTruckName: targetTruck.name
      });

      setSelectedConvId(convId);
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
    } catch (err) {
      console.error('Error starting truck chat:', err);
      setError('Could not open direct chat with selected food truck.');
    } finally {
      setStartingChat(false);
    }
  };

  const handleStartFoodieChat = async (foodie: FoodieFollowerDetail) => {
    if (!currentUser?.uid) return;
    setStartingChat(true);
    setError('');

    try {
      const convId = `conv_${[currentUser.uid, foodie.userId || foodie.email].sort().join('_')}`;
      await PrivateChatManager.sendPrivateMessage({
        conversationId: convId,
        text: `Hi ${foodie.displayName}! Thanks for following our food truck on Bellevue Food Trucks.`,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || userProfile?.name || 'Food Truck Owner',
        senderRole: 'truck_owner',
        recipientId: foodie.userId || foodie.email,
        recipientName: foodie.displayName,
        recipientEmail: foodie.email
      });

      setSelectedConvId(convId);
      setActiveTab('foodies');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
    } catch (err) {
      console.error('Error starting foodie chat:', err);
      setError('Could not open direct chat with follower.');
    } finally {
      setStartingChat(false);
    }
  };

  const handleCreateGroupPod = async () => {
    if (!newPodName.trim() || selectedPodTruckIds.length === 0 || !currentUser?.uid) return;
    setStartingChat(true);
    setError('');

    const memberTrucks = trucks
      .filter(t => selectedPodTruckIds.includes(t.id))
      .map(t => ({ id: t.id, name: t.name, ownerId: t.ownerId }));

    try {
      const conv = await PrivateChatManager.createMultiTruckPod({
        groupName: newPodName.trim(),
        memberTrucks,
        adminUid: currentUser.uid,
        adminName: userProfile?.name || currentUser.displayName || 'Vendor Operator'
      });

      setSelectedConvId(conv.id);
      setActiveTab('groups');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
      setNewPodName('');
      setSelectedPodTruckIds([]);
    } catch (err) {
      console.error('Failed to create pod:', err);
      setError('Could not create multi-truck pod group.');
    } finally {
      setStartingChat(false);
    }
  };

  // 10. Filter Conversations for Active Navigation Tab
  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      // Security Check via PrivateChatManager
      const canAccess = PrivateChatManager.canAccessConversation(
        c,
        currentUser?.uid || '',
        currentUser?.email || '',
        currentUserRole
      );
      if (!canAccess) return false;

      // Tab Filtering Logic
      if (activeTab === 'trucks' && c.type !== 'truck_to_truck' && !(isFoodie && c.type === 'user_to_truck')) return false;
      if (activeTab === 'foodies' && c.type !== 'user_to_truck' && c.type !== 'foodie_to_foodie') return false;
      if (activeTab === 'catering' && c.type !== 'catering_rfp') return false;
      if (activeTab === 'groups' && c.type !== 'multi_truck_group') return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTruck = c.truckName?.toLowerCase().includes(q);
        const matchSender = c.senderName?.toLowerCase().includes(q);
        const matchRecipient = c.recipientName?.toLowerCase().includes(q);
        const matchPod = c.groupName?.toLowerCase().includes(q);
        const matchRfp = c.cateringRequestId?.toLowerCase().includes(q);
        const matchLast = c.lastMessage?.toLowerCase().includes(q);
        return matchTruck || matchSender || matchRecipient || matchPod || matchRfp || matchLast;
      }

      return true;
    });
  }, [conversations, activeTab, searchQuery, currentUserRole, currentUser?.uid, currentUser?.email, isFoodie]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId);

  return (
    <div className={`bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col ${className}`}>
      
      {/* Universal Header Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="p-2.5 bg-white/20 backdrop-blur-md rounded-2xl text-white shrink-0">
            <MessageSquare className="w-5 h-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black tracking-tight">Live Messenger Interface</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-400 text-slate-950 shadow-xs">
                PrivateChatManager Enforced
              </span>
            </div>
            <p className="text-xs text-emerald-100 font-medium mt-0.5">
              Direct participant-verified communication streams for Foodies, Food Trucks, Catering RFPs, and Vendor Pods.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm px-3.5 py-2 rounded-2xl border border-white/20 text-xs">
          <ShieldCheck className="w-4 h-4 text-emerald-300" />
          <span className="font-bold text-white">Encrypted UID Filter Active</span>
        </div>
      </div>

      {/* Main Canvas Workspace */}
      <div className="flex h-[620px] relative overflow-hidden">
        
        {/* ========================================================================= */}
        {/* LEFT SIDEBAR: TABBED NAVIGATION & DIRECTORY                                */}
        {/* ========================================================================= */}
        <div className={`w-full md:w-80 bg-slate-50 dark:bg-slate-900/60 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 ${
          showMobileSidebar ? 'flex' : 'hidden md:flex'
        }`}>
          
          {/* Search & Action Bar */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Direct Channels
              </h3>
              <button
                onClick={() => setIsNewChatOpen(true)}
                className="px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New DM</span>
              </button>
            </div>

            {/* TABBED NAVIGATION BAR: Role-Segregated Streams */}
            <div className={`grid ${isFoodie ? 'grid-cols-2' : 'grid-cols-4'} gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[10px] font-bold`}>
              {isFoodie ? (
                <>
                  <button
                    onClick={() => setActiveTab('trucks')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'trucks'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <TruckIcon className="w-3 h-3" />
                    <span>Truck Desk Support</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('foodies')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'foodies'
                        ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <UserIcon className="w-3 h-3" />
                    <span>Friends Circle</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setActiveTab('foodies')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'foodies'
                        ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <UserIcon className="w-3 h-3" />
                    <span>Foodie & RFP Inquiries</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('trucks')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'trucks'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <TruckIcon className="w-3 h-3" />
                    <span>Vendor Network</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('groups')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'groups'
                        ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    <span>Truck Groups</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('catering')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'catering'
                        ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>Catering RFPs</span>
                  </button>
                </>
              )}
            </div>

            {/* Filter Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search active channel threads..."
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
              />
            </div>
          </div>

          {/* Conversation Thread List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {loadingConvs ? (
              <div className="p-8 text-center text-xs text-slate-400 animate-pulse">
                Fetching authorized threads via PrivateChatManager...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 my-2">
                <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="font-bold text-slate-700 dark:text-slate-300">No Channels in {activeTab.toUpperCase()}</p>
                <p className="text-[11px] text-slate-400">Click below to start a new direct chat thread.</p>
                <button
                  onClick={() => setIsNewChatOpen(true)}
                  className="px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 rounded-lg border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                >
                  Start New Chat
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.id === selectedConvId;
                const isRfp = conv.type === 'catering_rfp';
                const isGroup = conv.type === 'multi_truck_group';

                return (
                  <button
                    key={conv.id}
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setShowMobileSidebar(false);
                    }}
                    className={`w-full p-3 text-left rounded-xl transition-all cursor-pointer border flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 shadow-xs'
                        : 'bg-white dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/50 border-slate-200/60 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {isGroup ? (
                        <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                      ) : isRfp ? (
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0 uppercase">
                          {(conv.groupName || conv.truckName || conv.recipientName || 'C').charAt(0)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {conv.groupName || conv.truckName || conv.recipientName || 'Private Thread'}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {conv.lastMessage || 'No messages yet.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end shrink-0 gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <span className="text-[10px] text-slate-400">
                        {formatRelativeTime(conv.lastMessageAt || conv.updatedAt)}
                      </span>
                      {deletingConvId === conv.id ? (
                        <div className="flex items-center gap-1 bg-red-950/80 border border-red-500/30 p-1 rounded-lg text-[9px] animate-fade-in">
                          <span className="text-red-400 font-bold px-0.5">Delete?</span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteConversation(e, conv.id)}
                            className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingConvId(null);
                            }}
                            className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-350 font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingConvId(conv.id);
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border-none"
                          title="Delete thread"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT ACTIVE MESSENGER THREAD CANVAS                                      */}
        {/* ========================================================================= */}
        <div className={`flex-1 flex flex-col bg-white dark:bg-slate-900 transition-all ${
          !showMobileSidebar ? 'flex' : 'hidden md:flex'
        }`}>
          {selectedConv ? (
            isFoodie && (
              selectedConv.type === 'truck_to_truck' ||
              selectedConv.type === 'multi_truck_group'
            ) ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-red-50/80 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl m-6 space-y-3">
                <ShieldAlert className="w-12 h-12 text-red-600 dark:text-red-400 animate-pulse" />
                <h3 className="text-sm font-black text-red-900 dark:text-red-200 uppercase tracking-wider">
                  SECURITY WARNING: Unauthorized Channel Access Blocked
                </h3>
                <p className="text-xs text-red-700 dark:text-red-300 max-w-md">
                  Consumer accounts are strictly prohibited from accessing vendor-only communication channels or owner group associations. Resetting workspace to allowed channel view...
                </p>
              </div>
            ) : (
              <>
                {/* Header */}
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    onClick={() => setShowMobileSidebar(true)}
                    className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate flex items-center gap-2">
                      <span>{selectedConv.groupName || selectedConv.truckName || selectedConv.recipientName || 'Direct Thread'}</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        {selectedConv.type}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-500" /> Authorized UID Participant Stream
                    </p>
                  </div>
                </div>

                <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  PrivateChatManager Active
                </span>
              </div>

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/30 dark:bg-slate-950/20">
                {loadingMsgs ? (
                  <div className="p-8 text-center text-xs text-slate-400 animate-pulse">Decrypting thread messages...</div>
                ) : messages.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-400 space-y-2">
                    <Sparkles className="w-6 h-6 text-emerald-500 mx-auto" />
                    <p className="font-bold text-slate-700 dark:text-slate-300">Thread Initialized</p>
                    <p>Send a message below to start private direct communication.</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.senderId === currentUser?.uid;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[80%] ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {isMe ? 'You' : msg.senderName}
                          </span>
                          <span className="text-[9px] text-slate-400">
                            {formatRelativeTime(msg.createdAt)}
                          </span>
                        </div>

                        {deletingMessageId === msg.id ? (
                          <div className="flex items-center gap-1.5 mt-1 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/30 p-2 rounded-xl text-[10px] animate-fade-in">
                            <span className="text-red-600 dark:text-red-400 font-bold">Delete message?</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg.id)}
                              className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingMessageId(null)}
                              className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-350 font-black rounded text-[9px] cursor-pointer transition-colors border-none"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 group max-w-full">
                            <div
                              className={`p-3.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                                isMe
                                  ? 'bg-emerald-600 text-white rounded-tr-xs'
                                  : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-tl-xs'
                              }`}
                            >
                              {msg.text}
                            </div>
                            {isMe && (
                              <button
                                type="button"
                                onClick={() => setDeletingMessageId(msg.id)}
                                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-xl text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shrink-0 border-none"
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

              {/* Error Notice */}
              {error && (
                <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-bold border-t border-rose-200 dark:border-rose-800">
                  {error}
                </div>
              )}

              {/* Input Box */}
              <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 rounded-2xl px-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || sendingMsg}
                  className="p-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition-all cursor-pointer shadow-xs"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 border border-emerald-200 dark:border-emerald-800">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Select a Channel Thread</h3>
              <p className="text-xs text-slate-400 max-w-sm">
                Choose a conversation thread from the tabbed directory on the left or start a new direct message.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* New Chat Modal */}
      {isNewChatOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-emerald-600" />
                <span>Start Direct Message</span>
              </h3>
              <button
                onClick={() => setIsNewChatOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sub Tabs */}
            <div className={`grid ${isFoodie ? 'grid-cols-2' : 'grid-cols-3'} gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold`}>
              <button
                onClick={() => setNewChatTab('trucks')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  newChatTab === 'trucks' ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs' : 'text-slate-500'
                }`}
              >
                <TruckIcon className="w-3.5 h-3.5" />
                <span>Trucks</span>
              </button>
              <button
                onClick={() => setNewChatTab('foodies')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  newChatTab === 'foodies' ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs' : 'text-slate-500'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Foodies</span>
              </button>
              {!isFoodie && (
                <button
                  type="button"
                  onClick={() => setNewChatTab('groups')}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                    newChatTab === 'groups' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Group Chat</span>
                </button>
              )}
            </div>

            {/* Content Body */}
            {newChatTab === 'groups' ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={newPodName}
                  onChange={(e) => setNewPodName(e.target.value)}
                  placeholder="Group Chat Name (e.g. Bellevue Foodies & Vendors)..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                />
                <p className="text-[11px] font-bold text-slate-500">Select Group Members (Food Trucks & Foodies):</p>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                  {trucks.map(t => {
                    const isSelected = selectedPodTruckIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedPodTruckIds(prev => prev.filter(id => id !== t.id));
                          } else {
                            setSelectedPodTruckIds(prev => [...prev, t.id]);
                          }
                        }}
                        className={`w-full p-2 rounded-xl text-left text-xs font-bold border flex items-center justify-between cursor-pointer ${
                          isSelected ? 'bg-indigo-50 dark:bg-indigo-950 border-indigo-400 text-indigo-700 dark:text-indigo-300' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span>🚚 {t.name}</span>
                        {isSelected && <CheckCheck className="w-4 h-4 text-indigo-600" />}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={handleCreateGroupPod}
                  disabled={!newPodName.trim() || selectedPodTruckIds.length === 0 || startingChat}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Create Group Chat
                </button>
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {newChatTab === 'trucks' ? (
                  trucks.slice(0, 8).map(t => (
                    <button
                      key={t.id}
                      disabled={startingChat}
                      onClick={() => handleStartTruckChat(t)}
                      className="w-full p-2.5 text-left rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">{t.name}</h4>
                        <p className="text-[10px] text-slate-400">{t.cuisine || 'Bellevue Food Truck'}</p>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                        Chat
                      </span>
                    </button>
                  ))
                ) : (
                  followers
                    .filter(f => (f.userId || f.id) !== currentUser?.uid && f.email !== currentUser?.email)
                    .slice(0, 8)
                    .map(f => (
                      <button
                        key={f.id}
                        disabled={startingChat}
                        onClick={() => handleStartFoodieChat(f)}
                        className="w-full p-2.5 text-left rounded-xl hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">{f.displayName || f.email}</h4>
                          <p className="text-[10px] text-slate-400">{f.email}</p>
                        </div>
                        <span className="text-[10px] font-bold text-purple-600 bg-purple-50 dark:bg-purple-950 px-2 py-0.5 rounded-md border border-purple-200 dark:border-purple-800">
                          Message
                        </span>
                      </button>
                    ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
