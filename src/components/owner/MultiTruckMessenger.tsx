import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, 
  Send, 
  Users, 
  Search, 
  X, 
  Check, 
  AlertCircle,
  MessageSquarePlus,
  Loader2
} from 'lucide-react';
import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  query, 
  where, 
  onSnapshot, 
  serverTimestamp, 
  Timestamp,
  updateDoc
} from 'firebase/firestore';
import { db, auth, useAuth } from '../../firebase';

// ==========================================
// STRICT TYPES & INTERFACES
// ==========================================

export interface VendorProfile {
  id: string;
  business_name: string;
  avatar_url?: string;
  is_online?: boolean;
}

export interface GroupChat {
  id: string;
  participants: string[];
  group_name: string;
  last_message_text?: string;
  last_message_timestamp?: any;
  created_by: string;
  createdAt: any;
  updatedAt: any;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  message_text: string;
  timestamp: any;
}

// ==========================================
// COMPONENT IMPLEMENTATION
// ==========================================

export function MultiTruckMessenger() {
  const { currentUser, userProfile } = useAuth();
  const userUid = currentUser?.uid || '';
  
  // Strict Local States
  const [availableVendors, setAvailableVendors] = useState<VendorProfile[]>([]);
  const [selectedVendors, setSelectedVendors] = useState<string[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [groupChats, setGroupChats] = useState<GroupChat[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [groupNameInput, setGroupNameInput] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  
  // Loading & Error States
  const [loadingVendors, setLoadingVendors] = useState(true);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // References to prevent duplicate fetches
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hasFetchedVendorsRef = useRef(false);

  // 1. Fetch available VendorProfiles once (strictly read-only)
  useEffect(() => {
    if (!userUid || hasFetchedVendorsRef.current) return;
    hasFetchedVendorsRef.current = true;

    const fetchVendors = async () => {
      try {
        setLoadingVendors(true);
        const querySnapshot = await getDocs(collection(db, 'trucks'));
        const list: VendorProfile[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (docSnap.id !== userUid && data.ownerId !== userUid) {
            list.push({
              id: data.ownerId || docSnap.id,
              business_name: data.name || 'Unnamed Food Truck',
              avatar_url: data.logo || '',
              is_online: true
            });
          }
        });
        setAvailableVendors(list);
      } catch (err) {
        console.warn('[MultiTruckMessenger] Could not fetch trucks list:', err);
      } finally {
        setLoadingVendors(false);
      }
    };

    fetchVendors();
  }, [userUid]);

  // 2. Real-Time subscription to group conversations containing current user
  useEffect(() => {
    if (!userUid) {
      setLoadingChats(false);
      return;
    }

    setLoadingChats(true);
    const chatsQuery = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', userUid)
    );

    const unsubscribe = onSnapshot(chatsQuery, (snapshot) => {
      const chats: GroupChat[] = snapshot.docs
        .map(docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            participants: data.participants || [],
            group_name: data.truckName || data.recipientName || 'Group Chat',
            last_message_text: data.lastMessage || '',
            last_message_timestamp: data.lastMessageAt,
            created_by: data.senderId || '',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt
          } as GroupChat;
        })
        .filter(chat => chat.participants.length > 2 || chat.id.startsWith('conv_group_') || chat.id.includes('group'));

      // Sort in memory by updatedAt descending
      chats.sort((a, b) => {
        const timeA = a.updatedAt?.seconds ? a.updatedAt.seconds * 1000 : (typeof a.updatedAt === 'number' ? a.updatedAt : 0);
        const timeB = b.updatedAt?.seconds ? b.updatedAt.seconds * 1000 : (typeof b.updatedAt === 'number' ? b.updatedAt : 0);
        return timeB - timeA;
      });

      setGroupChats(chats);
      setLoadingChats(false);
    }, (err) => {
      console.warn('[MultiTruckMessenger] Conversations listener notice:', err);
      setLoadingChats(false);
    });

    return () => unsubscribe();
  }, [userUid]);

  // 3. Real-Time message subscription for the active chat thread
  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    const messagesQuery = query(
      collection(db, 'directMessages'),
      where('conversationId', '==', activeChatId)
    );

    const unsubscribe = onSnapshot(messagesQuery, (snapshot) => {
      const list: ChatMessage[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        let ts = data.createdAt;
        if (!ts && snapshot.metadata.hasPendingWrites) {
          ts = Timestamp.now();
        }
        return {
          id: docSnap.id,
          sender_id: data.senderId || '',
          sender_name: data.senderName || 'Anonymous Vendor',
          message_text: data.text || '',
          timestamp: ts
        } as ChatMessage;
      });

      // Sort in memory by timestamp ascending
      list.sort((a, b) => {
        const timeA = a.timestamp?.seconds ? a.timestamp.seconds * 1000 : (typeof a.timestamp === 'number' ? a.timestamp : 0);
        const timeB = b.timestamp?.seconds ? b.timestamp.seconds * 1000 : (typeof b.timestamp === 'number' ? b.timestamp : 0);
        return timeA - timeB;
      });

      setMessages(list);
      setLoadingMessages(false);
    }, (err) => {
      console.warn(`[MultiTruckMessenger] Messages listener notice for ${activeChatId}:`, err);
      setLoadingMessages(false);
    });

    return () => unsubscribe();
  }, [activeChatId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Multi-select actions
  const toggleVendorSelection = (vendorId: string) => {
    if (selectedVendors.includes(vendorId)) {
      setSelectedVendors(prev => prev.filter(id => id !== vendorId));
    } else {
      setSelectedVendors(prev => [...prev, vendorId]);
    }
  };

  const removeVendorChip = (vendorId: string) => {
    setSelectedVendors(prev => prev.filter(id => id !== vendorId));
  };

  // Explicit user action: Launch group chat on button click
  const handleLaunchChat = async () => {
    if (selectedVendors.length === 0 || !userUid) {
      setErrorMessage('Please select at least one vendor to message.');
      return;
    }

    setIsCreatingGroup(true);
    setErrorMessage('');

    try {
      const combinedParticipants = [userUid, ...selectedVendors];
      const sortedParticipants = [...combinedParticipants].sort();

      const selectedTruckNames = availableVendors
        .filter(v => selectedVendors.includes(v.id))
        .map(v => v.business_name);
      const defaultGroupName = selectedTruckNames.join(', ');
      const finalGroupName = groupNameInput.trim() || defaultGroupName || 'Group Chat';

      // Check existing in-memory groupChats to avoid duplicate documents
      const existingGroup = groupChats.find(g => {
        const sortedG = [...g.participants].sort();
        return JSON.stringify(sortedG) === JSON.stringify(sortedParticipants);
      });

      if (existingGroup) {
        setActiveChatId(existingGroup.id);
        setSelectedVendors([]);
        setGroupNameInput('');
        setSearchQuery('');
        setIsDropdownOpen(false);
      } else {
        const newChatId = `conv_group_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        
        const participantNamesMap: Record<string, string> = {
          [userUid]: userProfile?.name || currentUser?.displayName || 'Vendor Operator'
        };
        availableVendors.forEach(v => {
          if (selectedVendors.includes(v.id)) {
            participantNamesMap[v.id] = v.business_name;
          }
        });

        const newChatData = {
          id: newChatId,
          type: 'truck_to_truck',
          truckId: '',
          truckName: finalGroupName.slice(0, 100),
          participants: sortedParticipants,
          participantNames: participantNamesMap,
          senderId: userUid,
          senderName: (userProfile?.name || currentUser?.displayName || 'Vendor Operator').slice(0, 100),
          senderRole: 'truck_owner',
          recipientId: 'group_chat',
          recipientName: finalGroupName.slice(0, 100),
          lastMessage: 'Conversation started',
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };

        await setDoc(doc(db, 'conversations', newChatId), newChatData);
        setActiveChatId(newChatId);
        setSelectedVendors([]);
        setGroupNameInput('');
        setSearchQuery('');
        setIsDropdownOpen(false);
      }
    } catch (err: any) {
      console.error('[MultiTruckMessenger] Create group error:', err);
      setErrorMessage('Could not create group chat. Please check network connection.');
    } finally {
      setIsCreatingGroup(false);
    }
  };

  // Explicit user action: Send message on form submit
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !activeChatId || !userUid) return;

    setSendingMessage(true);
    setErrorMessage('');
    const textToSend = messageInput.trim();
    setMessageInput('');

    try {
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const msgRef = doc(db, 'directMessages', msgId);
      
      const senderName = userProfile?.name || currentUser?.displayName || 'Vendor Operator';

      // 1. Create message document in directMessages
      await setDoc(msgRef, {
        id: msgId,
        conversationId: activeChatId,
        senderId: userUid,
        senderName: senderName.slice(0, 100),
        senderRole: 'truck_owner',
        text: textToSend.slice(0, 3000),
        createdAt: serverTimestamp()
      });

      // 2. Update parent conversation metadata in 'conversations'
      const parentRef = doc(db, 'conversations', activeChatId);
      await updateDoc(parentRef, {
        lastMessage: textToSend.slice(0, 3000),
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (err: any) {
      console.error('[MultiTruckMessenger] Send message error:', err);
      setErrorMessage('Failed to send message. Please try again.');
    } finally {
      setSendingMessage(false);
    }
  };

  // Filter available list based on typed queries
  const filteredVendorsList = availableVendors.filter(v => {
    if (!searchQuery.trim()) return true;
    return v.business_name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const activeChat = groupChats.find(c => c.id === activeChatId);

  return (
    <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col md:flex-row h-[700px] shadow-2xl">
      
      {/* LEFT SPLIT-PANE: Channels and Discovery Lookups */}
      <div className="w-full md:w-[35%] border-r border-slate-800 bg-slate-950 flex flex-col h-full shrink-0">
        
        {/* Interactive Search Header */}
        <div className="p-4 border-b border-slate-800 space-y-3 bg-slate-900/60">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-400 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-500" />
              <span>Multi-Truck Groups</span>
            </h3>
            <span className="text-[10px] font-semibold bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-pulse" />
              Broadcaster
            </span>
          </div>

          {/* Group Initialization Card */}
          <div className="space-y-3 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 relative">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Message Multiple Vendors
            </label>
            
            {/* Search Input Filter for Dropdown */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input 
                type="text"
                value={searchQuery}
                onFocus={() => setIsDropdownOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsDropdownOpen(true);
                }}
                placeholder="Find trucks by name..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-all"
              />
            </div>

            {/* Selector Combobox Portal */}
            {isDropdownOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setIsDropdownOpen(false)} />
                <div className="absolute top-full left-0 right-0 mt-1.5 bg-slate-950 border border-slate-800 rounded-xl shadow-2xl z-30 max-h-48 overflow-y-auto divide-y divide-slate-900 animate-in fade-in slide-in-from-top-1 duration-100">
                  {loadingVendors ? (
                    <div className="p-3 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                      Loading operators...
                    </div>
                  ) : filteredVendorsList.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-500">
                      No matching vendors found
                    </div>
                  ) : (
                    filteredVendorsList.map(vendor => {
                      const isSelected = selectedVendors.includes(vendor.id);
                      return (
                        <button
                          key={vendor.id}
                          type="button"
                          onClick={() => toggleVendorSelection(vendor.id)}
                          className="w-full px-3 py-2 text-left hover:bg-indigo-950/20 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-200 truncate">{vendor.business_name}</p>
                            <p className="text-[10px] text-slate-500 truncate">ID: {vendor.id.slice(0, 8)}</p>
                          </div>
                          <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected 
                              ? 'bg-indigo-600 border-indigo-500 text-white' 
                              : 'border-slate-800 bg-slate-950'
                          }`}>
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3px]" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* Removable Badges Chips */}
            {selectedVendors.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {availableVendors
                  .filter(v => selectedVendors.includes(v.id))
                  .map(v => (
                    <span 
                      key={v.id} 
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-lg"
                    >
                      <span>{v.business_name}</span>
                      <button 
                        onClick={() => removeVendorChip(v.id)}
                        className="text-indigo-400 hover:text-indigo-200 transition-colors p-0.5 rounded-sm hover:bg-indigo-500/20"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            {/* Custom Group Name Text Input */}
            {selectedVendors.length > 0 && (
              <div className="space-y-1">
                <input 
                  type="text"
                  value={groupNameInput}
                  onChange={(e) => setGroupNameInput(e.target.value)}
                  placeholder="Optional: Assign custom group name..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-all"
                />
              </div>
            )}

            {/* Launch Chat Button */}
            {selectedVendors.length > 0 && (
              <button
                type="button"
                disabled={isCreatingGroup}
                onClick={handleLaunchChat}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/10 disabled:opacity-50 transition-all"
              >
                {isCreatingGroup ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Initializing thread...
                  </>
                ) : (
                  <>
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Launch Group Chat ({selectedVendors.length})
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Existing Thread Channels List */}
        <div className="flex-1 overflow-y-auto space-y-1.5 p-4 bg-slate-950/80">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-1 pb-1">
            Active Rooms ({groupChats.length})
          </p>
          
          {loadingChats ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              <span>Loading chat history...</span>
            </div>
          ) : groupChats.length === 0 ? (
            <div className="py-12 text-center px-4">
              <MessageSquare className="w-8 h-8 text-slate-800 mx-auto mb-2 stroke-1" />
              <p className="text-xs font-semibold text-slate-400">No active groups yet</p>
              <p className="text-[10px] text-slate-500 mt-1">Select multiple trucks above to initialize a group room.</p>
            </div>
          ) : (
            groupChats.map(chat => {
              const isSelected = chat.id === activeChatId;
              return (
                <button
                  key={chat.id}
                  onClick={() => setActiveChatId(chat.id)}
                  className={`w-full p-3 text-left rounded-xl transition-all border flex items-center gap-3 relative overflow-hidden group ${
                    isSelected 
                      ? 'bg-indigo-950/30 border-indigo-500/40 shadow-inner shadow-indigo-500/5' 
                      : 'bg-slate-900/40 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  {/* Indigo highlight beam */}
                  {isSelected && (
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500 rounded-r" />
                  )}
                  
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-bold text-sm border transition-colors ${
                    isSelected 
                      ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300' 
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}>
                    <Users className="w-4 h-4" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className={`text-xs font-bold truncate transition-colors ${
                        isSelected ? 'text-indigo-200' : 'text-slate-200 group-hover:text-indigo-400'
                      }`}>
                        {chat.group_name}
                      </h4>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
                      {chat.last_message_text || 'No messages in group yet.'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT SPLIT-PANE: Message Stream */}
      <div className="flex-1 bg-slate-900 flex flex-col h-full overflow-hidden">
        
        {/* Error Notification Banner */}
        {errorMessage && (
          <div className="bg-rose-500/10 border-b border-rose-500/20 p-3 flex items-start gap-2 text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-bold">Action Notice</p>
              <p className="text-[10px] opacity-90">{errorMessage}</p>
            </div>
            <button 
              onClick={() => setErrorMessage('')} 
              className="text-rose-400 hover:text-rose-200 transition-colors p-0.5 rounded"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {activeChatId && activeChat ? (
          <>
            {/* Active Chat Header */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0 shadow-lg">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-indigo-300 flex items-center gap-1.5 truncate">
                  <Users className="w-4 h-4 text-indigo-500" />
                  <span>{activeChat.group_name}</span>
                </h3>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                  Private operators channel • {activeChat.participants.length} Active Participants
                </p>
              </div>
            </div>

            {/* Active Message stream scrolling frame */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-900/50">
              {loadingMessages ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 flex-col gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                  <span>Subscribing to stream...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4 text-slate-500 space-y-2">
                  <MessageSquare className="w-8 h-8 text-slate-800 stroke-1" />
                  <p className="text-xs font-semibold text-slate-400">Welcome to the Multi-Truck Room!</p>
                  <p className="text-[10px] text-slate-500 max-w-xs leading-relaxed">
                    All connected operators in this group can view and send messages in real-time.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender_id === userUid;

                  return (
                    <div 
                      key={msg.id} 
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[85%] ${isMe ? 'ml-auto' : 'mr-auto'}`}
                    >
                      {/* Name Header */}
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                        <span>{msg.sender_name}</span>
                        {isMe && (
                          <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[8px] font-bold px-1 py-0.2 rounded-sm uppercase">
                            You
                          </span>
                        )}
                      </div>

                      {/* Msg Bubble */}
                      <div 
                        className={`rounded-2xl px-4 py-2.5 text-xs shadow-md whitespace-pre-wrap break-words leading-relaxed ${
                          isMe 
                            ? 'bg-indigo-600 text-slate-100 rounded-tr-none' 
                            : 'bg-slate-950 text-slate-200 border border-slate-800 rounded-tl-none'
                        }`}
                      >
                        {msg.message_text}
                      </div>

                      {/* Timestamp Footer */}
                      <div className="mt-1 px-1 text-[9px] text-slate-500 font-medium">
                        <span>
                          {msg.timestamp?.seconds 
                            ? new Date(msg.timestamp.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : 'Just now'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Footer Form */}
            <form 
              onSubmit={handleSendMessage} 
              className="p-3 sm:p-4 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
            >
              <input 
                type="text" 
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Type a group broadcast message..." 
                disabled={sendingMessage}
                className="flex-1 bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 rounded-xl px-4 py-2 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 transition-all"
              />
              <button 
                type="submit" 
                disabled={!messageInput.trim() || sendingMessage}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 text-white rounded-xl px-3.5 py-2 hover:shadow-lg hover:shadow-indigo-500/10 transition-all shrink-0 flex items-center justify-center focus:outline-none"
              >
                {sendingMessage ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-slate-900/20">
            <Users className="w-12 h-12 text-slate-800 mb-3 stroke-1" />
            <h3 className="text-sm font-bold text-slate-300">No active group chat selected</h3>
            <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
              Select an active room from the sidebar, or search and select multiple food truck operators to initialize a new group broadcast channel.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
