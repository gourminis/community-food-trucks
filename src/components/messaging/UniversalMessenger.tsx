import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  collection, 
  doc, 
  query, 
  where, 
  onSnapshot, 
  setDoc, 
  serverTimestamp, 
  getDoc 
} from 'firebase/firestore';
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
  ArrowRight, 
  ShieldCheck, 
  ShieldAlert, 
  Heart, 
  Star, 
  Utensils, 
  FileText, 
  Lock, 
  ChevronLeft, 
  Calendar, 
  DollarSign, 
  ExternalLink,
  UserPlus,
  Inbox,
  Clock,
  MapPin,
  Tag,
  Filter,
  RotateCcw,
  CalendarRange,
  Info,
  Mail,
  Plus
} from 'lucide-react';
import { useAuth, db } from '../../firebase';
import { Truck, Conversation, DirectMessage, ConversationType, FoodieFollowerDetail, CateringRequest, Friendship } from '../../types';
import { followerCrmService } from '../../services/followerCrmService';
import { PrivateChatManager } from '../../services/PrivateChatManager';
import { messagingService } from '../../services/messagingService';
import { cateringService } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { FoodTruckDirectoryDrawer } from './FoodTruckDirectoryDrawer';

// Restricted keywords for hardcoded security interceptor
const RESTRICTED_ADMIN_KEYWORDS = ['owner', 'broadcast', 'truck to truck', 'vendor', 'admin'];
const RESTRICTED_NEW_CHAT_KEYWORDS = ['rfp', 'catering inquiry', 'invoice', 'admin', 'internal group chat', 'broadcast', 'pod'];

export function isRestrictedAdminChannel(item: any): boolean {
  if (!item) return false;
  // Bypassed for verified catering bid or event vault contracts
  if (item?.roomType === 'catering_bid' || item?.type === 'catering_bid' || item?.type === 'catering_rfp') {
    return false;
  }

  const textToCheck = [
    typeof item === 'string' ? item : '',
    item?.id,
    item?.type,
    item?.name,
    item?.title,
    item?.truckName,
    item?.recipientName,
    item?.senderName,
    item?.groupName,
    item?.header
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return RESTRICTED_ADMIN_KEYWORDS.some((keyword) => textToCheck.includes(keyword));
}

export function isRestrictedNewChatOption(item: any): boolean {
  if (!item) return false;
  const textToCheck = [
    typeof item === 'string' ? item : '',
    item?.id,
    item?.type,
    item?.name,
    item?.displayName,
    item?.title,
    item?.eventType,
    item?.truckName,
    item?.recipientName,
    item?.groupName,
    item?.email
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return RESTRICTED_NEW_CHAT_KEYWORDS.some((keyword) => textToCheck.includes(keyword));
}

// Relative timestamp helper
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

// Group title generator by date
function getGroupDateLabel(timestamp: any): string {
  if (!timestamp) return 'Today';
  
  let date: Date;
  if (timestamp.seconds) {
    date = new Date(timestamp.seconds * 1000);
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else if (typeof timestamp === 'number') {
    date = new Date(timestamp);
  } else {
    return 'Today';
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (msgDate.getTime() === today.getTime()) {
    return 'Today';
  } else if (msgDate.getTime() === yesterday.getTime()) {
    return 'Yesterday';
  } else {
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }
}

export interface UniversalMessengerProps {
  truck?: Truck | null;
  allTrucks?: Truck[];
  initialRecipientEmail?: string;
  initialRecipientName?: string;
  initialRecipientId?: string;
  initialRecipientAvatar?: string;
  initialConvId?: string;
  initialTabType?: 'all' | 'trucks' | 'foodies' | 'catering' | 'catering_bids' | 'groups';
  className?: string;
  onNavigateToFollowers?: () => void;
}

export function UniversalMessenger({
  truck,
  allTrucks = [],
  initialRecipientEmail,
  initialRecipientName,
  initialRecipientId,
  initialRecipientAvatar,
  initialConvId,
  initialTabType = 'all',
  className = '',
  onNavigateToFollowers
}: UniversalMessengerProps) {
  // =========================================================================
  // MANDATED TOP INITIALIZATION HOOKS (Framework Rule Adherence)
  // =========================================================================
  const [friendSearchQuery, setFriendSearchQuery] = useState<string>('');
  const [isAddFriendLoading, setIsAddFriendLoading] = useState<boolean>(false);
  const [activeRfpContext, setActiveRfpContext] = useState<Record<string, any> | null>(null);

  // Authenticated Role Identity
  const { currentUser, userProfile, isSuperAdmin, isTruckOwner, role } = useAuth();
  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');
  const isFoodie = currentUserRole === 'foodie';
  const isOwnerPanel = Boolean(truck) || currentUserRole === 'truck_owner' || isTruckOwner;

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [showContractBriefModal, setShowContractBriefModal] = useState(false);

  // Active Tab State (with Catering Bids for foodies)
  const [activeTab, setActiveTab] = useState<'all' | 'trucks' | 'foodies' | 'catering' | 'catering_bids' | 'groups'>(() => {
    if (initialTabType === ('pods' as any)) return 'groups';
    if (isFoodie && (initialTabType === 'all' || initialTabType === 'catering')) return 'trucks';
    return initialTabType;
  });

  // State Management
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string>(() => initialConvId || '');

  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState('');
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);
  const [showMembersDrawer, setShowMembersDrawer] = useState(false);

  // Mobile navigation state
  const [showMobileSidebar, setShowMobileSidebar] = useState(true);

  // Discovery lists for starting new chats
  const [loadedTrucks, setLoadedTrucks] = useState<Truck[]>(() => allTrucks || []);
  const [loadedFollowers, setLoadedFollowers] = useState<FoodieFollowerDetail[]>([]);
  const [loadingFollowers, setLoadingFollowers] = useState(false);
  const [loadedRfps, setLoadedRfps] = useState<CateringRequest[]>([]);
  const [loadingRfps, setLoadingRfps] = useState(false);

  // Catering Bids / Event Vault Date Filter States (Scheduled Event Date)
  const [cateringDateFilter, setCateringDateFilter] = useState<'all' | 'upcoming' | 'historical'>('all');
  const [cateringStartDate, setCateringStartDate] = useState<string>('');
  const [cateringEndDate, setCateringEndDate] = useState<string>('');
  const [showCustomDateRange, setShowCustomDateRange] = useState<boolean>(false);

  // Verified Customer Friend Networks ('friendships' collection)
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [loadingFriendships, setLoadingFriendships] = useState(false);
  const [friendActionSuccess, setFriendActionSuccess] = useState<string>('');
  
  // New Chat Modal & Truck Directory Drawer States
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isTruckDrawerOpen, setIsTruckDrawerOpen] = useState(false);
  const [newChatSearchQuery, setNewChatSearchQuery] = useState('');
  const [newChatTab, setNewChatTab] = useState<'trucks' | 'foodies' | 'groups' | 'catering'>('trucks');
  const [startingChat, setStartingChat] = useState(false);

  // Group Chat Creator States
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedGroupTruckIds, setSelectedGroupTruckIds] = useState<string[]>([]);
  const [selectedGroupFoodieUids, setSelectedGroupFoodieUids] = useState<string[]>([]);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  // Super Admin RFP View Scope Toggle ('mine' by default, or 'all')
  const [adminViewAllRfps, setAdminViewAllRfps] = useState(false);

  // Food Truck Owner Panel RFP filter ('open' by default for active bidding, or 'all')
  const [ownerRfpFilter, setOwnerRfpFilter] = useState<'open' | 'all'>('open');

  // Inspected Thread Member for Condensed Quick-Info Popup
  const [inspectedMember, setInspectedMember] = useState<{
    id: string;
    name: string;
    role: string;
    avatarLetter: string;
    color: string;
    email?: string;
    type?: 'truck' | 'foodie' | 'admin' | 'user';
    cuisine?: string;
    city?: string;
    truckId?: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const autoThreadInitializedRef = useRef<string | null>(null);

  const effectiveTruckId = truck?.id || `truck_${currentUser?.uid || 'default'}`;
  const effectiveTruckName = truck?.name || userProfile?.name || 'Food Truck Owner';
  const currentParticipantId = currentUser?.uid || 'user_anon';

  // =========================================================================
  // HOOKS: Real-Time Subscriptions & Lifecycle
  // =========================================================================

  // Auto-fetch verified food trucks if not provided via props
  useEffect(() => {
    const sanitizeTruckList = (list: Truck[]) =>
      list
        .filter((t) => !/^test\s+truck$/i.test((t.name || '').trim()))
        .map((t) => ({
          ...t,
          cuisine: t.cuisine ? t.cuisine.replace(/\bBBW\b/gi, 'BBQ') : t.cuisine
        }));

    if (allTrucks && allTrucks.length > 0) {
      setLoadedTrucks(sanitizeTruckList(allTrucks));
    } else {
      truckService.getAllTrucks().then(trucks => {
        if (trucks && trucks.length > 0) {
          setLoadedTrucks(sanitizeTruckList(trucks));
        }
      }).catch(err => console.warn('[UniversalMessenger] Error fetching trucks:', err));
    }
  }, [allTrucks]);

  // Role tab synchronization (ensures Foodies can freely view trucks, catering_bids, and all chats)
  useEffect(() => {
    if (isFoodie && activeTab === 'catering') {
      setActiveTab('catering_bids');
    }
  }, [isFoodie, activeTab]);

  // Real-time subscribe to Catering RFPs from Firestore
  useEffect(() => {
    setLoadingRfps(true);
    const unsubscribe = cateringService.subscribeToRequests((requests) => {
      setLoadedRfps(requests);
      setLoadingRfps(false);
    });
    return () => unsubscribe();
  }, []);

  // Auto sweep old test threads and purge legacy broadcast channel
  useEffect(() => {
    PrivateChatManager.deleteThreadsByName('test truck').then(count => {
      if (count > 0) {
        console.log(`[UniversalMessenger] Automatically purged ${count} old 'Test Truck' thread(s) from Firestore.`);
      }
    });
    PrivateChatManager.purgeBroadcastAllOwnersChannel().catch(err => {
      console.warn('[UniversalMessenger] Note on purging broadcast channel:', err);
    });
  }, []);

  // Fetch Foodie Followers for CRM direct message discovery
  useEffect(() => {
    const fetchFollowers = async () => {
      try {
        setLoadingFollowers(true);
        // Both owners and foodies can load the followers network for social discovery
        const followers = await followerCrmService.getFollowersForTruck(effectiveTruckId);
        setLoadedFollowers(followers);
      } catch (err) {
        console.warn('[UniversalMessenger] Could not load followers:', err);
      } finally {
        setLoadingFollowers(false);
      }
    };
    fetchFollowers();
  }, [effectiveTruckId]);

  // Real-Time Subscribe to Verified Customer Friendships ('friendships' collection)
  useEffect(() => {
    if (!currentUser?.uid) return;

    setLoadingFriendships(true);
    const friendshipsRef = collection(db, 'friendships');
    const q = query(friendshipsRef, where('participants', 'array-contains', currentUser.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Friendship[] = snapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data()
        } as Friendship));
        setFriendships(list);
        setLoadingFriendships(false);
      },
      (err) => {
        console.warn('[UniversalMessenger] Error subscribing to friendships:', err);
        setLoadingFriendships(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Real-time subscribe to private active conversations via PrivateChatManager
  // Enhanced to support 'catering_bid' room collection category for Foodies and Owners
  useEffect(() => {
    if (!currentUser?.uid) return;
    let unsubscribe: (() => void) | undefined;

    try {
      setLoadingConvs(true);
      unsubscribe = PrivateChatManager.subscribeToPrivateConversations(
        {
          currentUserUid: currentUser.uid,
          userEmail: currentUser.email || '',
          role: currentUserRole,
          truckId: truck?.id || effectiveTruckId
        },
        (convList) => {
          // Filter out legacy broadcast channels or restricted channels for foodies
          const sanitizedList = convList.filter((c) => {
            if (c.id === 'conv_broadcast_all_owners' || c.type === ('broadcast_all_owners' as any)) return false;
            if (isFoodie && isRestrictedAdminChannel(c)) return false;
            return true;
          });
          setConversations(sanitizedList);
          setLoadingConvs(false);
        },
        (err) => {
          console.warn('[UniversalMessenger] Error subscribing to private conversations:', err);
          setLoadingConvs(false);
        }
      );
    } catch (err) {
      console.warn('[UniversalMessenger] Error initializing PrivateChatManager:', err);
      setLoadingConvs(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [currentUser?.uid, truck?.id, currentUser?.email, currentUserRole, currentParticipantId, isFoodie]);

  // Auto-open incoming navigation parameters
  useEffect(() => {
    const targetEmail = initialRecipientEmail || searchParams.get('recipientEmail') || searchParams.get('email');
    const targetName = initialRecipientName || searchParams.get('recipientName') || searchParams.get('name');
    const targetId = initialRecipientId || searchParams.get('recipientId') || searchParams.get('foodieId') || searchParams.get('userId');
    const targetAvatar = initialRecipientAvatar || searchParams.get('recipientAvatar') || searchParams.get('avatar');
    const targetConvId = initialConvId || searchParams.get('convId') || searchParams.get('conversationId');

    const key = `${targetEmail || ''}_${targetId || ''}_${targetConvId || ''}`;
    if (!key.replace(/_/g, '')) return;
    if (autoThreadInitializedRef.current === key) return;
    autoThreadInitializedRef.current = key;

    if (targetConvId) {
      setSelectedConvId(targetConvId);
      setShowMobileSidebar(false);
      return;
    }

    if (targetEmail || targetId) {
      const initializeDirectThread = async () => {
        try {
          const targetNameResolved = targetName || (targetEmail ? targetEmail.split('@')[0] : 'Bellevue Client');
          const conv = await messagingService.createOrOpenDirectFoodieConversation({
            foodieEmail: targetEmail || '',
            foodieName: targetNameResolved,
            foodieId: targetId || targetEmail || '',
            foodieAvatar: targetAvatar || '',
            truckId: effectiveTruckId,
            truckName: effectiveTruckName,
            ownerId: currentParticipantId,
            ownerName: userProfile?.name || currentUser?.displayName || effectiveTruckName
          });

          setSelectedConvId(conv.id);
          setShowMobileSidebar(false);
          setConversations(prev => {
            const exists = prev.some(c => c.id === conv.id);
            if (exists) return prev.map(c => c.id === conv.id ? { ...c, ...conv } : c);
            return [conv, ...prev];
          });
        } catch (err) {
          console.error('[UniversalMessenger] Failed to auto-open direct thread:', err);
        }
      };

      initializeDirectThread();
    }
  }, [
    initialRecipientEmail, 
    initialRecipientName, 
    initialRecipientId, 
    initialRecipientAvatar, 
    initialConvId, 
    searchParams,
    effectiveTruckId,
    effectiveTruckName,
    currentParticipantId,
    userProfile?.name,
  ]);

  // Real-time subscribe to direct messages of selected conversation via PrivateChatManager
  useEffect(() => {
    if (!selectedConvId || !currentUser?.uid) return;

    let unsubscribe: (() => void) | undefined;

    try {
      setLoadingMsgs(true);
      const selectedConv = conversations.find(c => c.id === selectedConvId);

      unsubscribe = PrivateChatManager.subscribeToPrivateMessages(
        {
          conversationId: selectedConvId,
          currentUserUid: currentUser.uid,
          userEmail: currentUser.email || '',
          role: currentUserRole,
          conversation: selectedConv || null
        },
        (msgList) => {
          setMessages(msgList);
          setLoadingMsgs(false);

          // Mark messages read passively
          if (currentUser?.uid && msgList.length > 0) {
            messagingService.markMessagesAsRead(selectedConvId, currentUser.uid).catch(() => {});
          }
        },
        (err) => {
          console.warn(`[UniversalMessenger] Notice for ${selectedConvId}:`, err);
          setLoadingMsgs(false);
        }
      );
    } catch (err) {
      console.warn(`[UniversalMessenger] Error subscribing to private messages:`, err);
      setLoadingMsgs(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [selectedConvId, currentUser?.uid, currentUserRole, conversations]);

  // Auto scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Dynamic Context Event Banner Resolver: Synchronize activeRfpContext when selected conversation changes
  useEffect(() => {
    const currentConv = conversations.find(c => c.id === selectedConvId);
    if (!currentConv) {
      setActiveRfpContext(null);
      return;
    }

    const rfpId = currentConv.rfpId || currentConv.cateringRequestId;
    const isCateringBidOrRfp = currentConv.roomType === 'catering_bid' || currentConv.type === 'catering_bid' || currentConv.type === 'catering_rfp' || Boolean(rfpId);

    if (isCateringBidOrRfp && rfpId) {
      // 1. Check in loaded RFPs
      const matchingRfp = loadedRfps.find(r => r.id === rfpId);
      if (matchingRfp) {
        setActiveRfpContext({
          rfpId,
          clientAccessToken: matchingRfp.clientAccessToken || (currentConv as any).clientAccessToken || '',
          eventType: matchingRfp.eventType || currentConv.eventTitle || 'Catering Event',
          eventTitle: currentConv.eventTitle || matchingRfp.eventType || 'Catering Event',
          eventLocation: currentConv.eventLocation || matchingRfp.eventLocation || matchingRfp.locationName || 'Bellevue, WA',
          eventDate: currentConv.eventDate || matchingRfp.eventDate || 'Upcoming',
          headcount: currentConv.headcount || matchingRfp.headcount || 0,
          budgetAmount: currentConv.budgetAmount || matchingRfp.budgetAmount || 0,
          bidAmount: currentConv.bidAmount || 0,
          status: currentConv.bidStatus || matchingRfp.status || 'Active Bidding',
          clientName: matchingRfp.clientName || currentConv.recipientName || 'Client',
          clientEmail: matchingRfp.clientEmail || (currentConv as any).recipientEmail || '',
          truckName: currentConv.truckName || 'Food Truck Vendor',
          description: currentConv.eventDescription || matchingRfp.specialRequests || (matchingRfp as any).notes || 'Full catering service proposal & menu consultation.'
        });
      } else {
        // Fallback to conversation document embedded metadata
        setActiveRfpContext({
          rfpId,
          clientAccessToken: (currentConv as any).clientAccessToken || '',
          eventType: currentConv.eventTitle || 'Catering Event',
          eventTitle: currentConv.eventTitle || 'Catering Event',
          eventLocation: currentConv.eventLocation || 'Bellevue, WA',
          eventDate: currentConv.eventDate || 'Upcoming',
          headcount: currentConv.headcount || 0,
          budgetAmount: currentConv.budgetAmount || 0,
          bidAmount: currentConv.bidAmount || 0,
          status: currentConv.bidStatus || 'Active Contract',
          clientName: currentConv.recipientName || 'Client',
          truckName: currentConv.truckName || 'Food Truck Vendor',
          description: currentConv.eventDescription || 'Catering discussion stream.'
        });
      }
    } else {
      setActiveRfpContext(null);
    }
  }, [selectedConvId, conversations, loadedRfps]);

  // =========================================================================
  // ACTIONS: Friendship Request & Social Graph Management
  // =========================================================================

  /**
   * Action click hook named 'sendFriendshipRequest'
   * Writes a secure document entry into 'friendships' collection
   */
  const sendFriendshipRequest = async (targetFoodie: {
    id: string;
    displayName?: string;
    email?: string;
    photoUrl?: string;
  }) => {
    if (!currentUser?.uid || !targetFoodie?.id) return;
    if (targetFoodie.id === currentUser.uid) {
      setError('You cannot add yourself as a friend.');
      return;
    }

    try {
      setIsAddFriendLoading(true);
      setError('');

      const friendshipDocId = `friend_${[currentUser.uid, targetFoodie.id].sort().join('_')}`;
      const friendshipRef = doc(db, 'friendships', friendshipDocId);

      const friendshipData: Partial<Friendship> = {
        id: friendshipDocId,
        participants: [currentUser.uid, targetFoodie.id],
        requesterId: currentUser.uid,
        requesterName: userProfile?.name || currentUser.displayName || currentUser.email?.split('@')[0] || 'Foodie Diner',
        requesterEmail: currentUser.email || '',
        requesterAvatar: currentUser.photoURL || userProfile?.photoURL || '',
        receiverId: targetFoodie.id,
        receiverName: targetFoodie.displayName || targetFoodie.email?.split('@')[0] || 'Foodie Friend',
        receiverEmail: targetFoodie.email || '',
        receiverAvatar: targetFoodie.photoUrl || '',
        status: 'accepted', // Auto-connected verified social link
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(friendshipRef, friendshipData, { merge: true });

      setFriendActionSuccess(`Connected with ${targetFoodie.displayName || targetFoodie.email || 'friend'}!`);
      setTimeout(() => setFriendActionSuccess(''), 4000);
      setFriendSearchQuery('');
    } catch (err: any) {
      console.error('[UniversalMessenger] sendFriendshipRequest failed:', err);
      setError(err?.message || 'Could not send friendship request.');
    } finally {
      setIsAddFriendLoading(false);
    }
  };

  // Convert friendships to distinct friends list
  const verifiedFriends = useMemo(() => {
    if (!currentUser?.uid) return [];
    return friendships.map(f => {
      const isRequester = f.requesterId === currentUser.uid;
      return {
        id: isRequester ? f.receiverId : f.requesterId,
        name: isRequester ? f.receiverName : f.requesterName,
        email: isRequester ? f.receiverEmail : f.requesterEmail,
        avatar: isRequester ? f.receiverAvatar : f.requesterAvatar,
        friendshipId: f.id,
        connectedAt: f.createdAt
      };
    });
  }, [friendships, currentUser?.uid]);

  // Filtered Friends in the Friends Circle Tray
  const filteredFriendsCircle = useMemo(() => {
    if (!friendSearchQuery.trim()) return verifiedFriends;
    const q = friendSearchQuery.toLowerCase();
    return verifiedFriends.filter(
      fr => fr.name.toLowerCase().includes(q) || (fr.email && fr.email.toLowerCase().includes(q))
    );
  }, [verifiedFriends, friendSearchQuery]);

  // Discovery list of foodies who are NOT yet friends
  const discoverableFoodies = useMemo(() => {
    const friendUids = new Set(verifiedFriends.map(f => f.id));
    return loadedFollowers.filter(f => {
      const fUid = f.userId || f.id;
      if (fUid === currentUser?.uid || f.email === currentUser?.email) return false;
      if (friendUids.has(fUid)) return false;
      if (!friendSearchQuery.trim()) return true;
      const q = friendSearchQuery.toLowerCase();
      return (
        (f.displayName && f.displayName.toLowerCase().includes(q)) ||
        (f.email && f.email.toLowerCase().includes(q))
      );
    });
  }, [loadedFollowers, verifiedFriends, currentUser?.uid, currentUser?.email, friendSearchQuery]);

  // =========================================================================
  // ACTIONS: Messaging & Conversation Handling
  // =========================================================================

  // Send Message Handler
  const handleSend = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const textToSend = (customText || inputText).trim();
    if (!textToSend || !selectedConvId || !currentUser?.uid) return;

    setInputText('');
    setError('');

    const senderName = userProfile?.name || currentUser?.displayName || effectiveTruckName;
    const currentConv = conversations.find(c => c.id === selectedConvId);

    try {
      await PrivateChatManager.sendPrivateMessage({
        conversationId: selectedConvId,
        text: textToSend,
        senderId: currentParticipantId,
        senderName,
        senderRole: (currentUserRole === 'super_admin' ? 'super_admin' : isFoodie ? 'foodie' : 'truck_owner') as any,
        senderAvatar: currentUser?.photoURL || truck?.logo || '',
        senderTruckId: truck?.id || '',
        senderTruckName: effectiveTruckName,
        recipientId: currentConv?.recipientId || '',
        recipientName: currentConv?.recipientName || '',
        recipientEmail: (currentConv as any)?.recipientEmail || '',
        truckId: truck?.id || currentConv?.truckId || ''
      });
    } catch (err) {
      console.error('Failed to send message via PrivateChatManager:', err);
      setError('Could not send message. Please verify your connection or channel permission.');
    }
  };

  // Start Foodie DM
  const handleStartFoodieChat = async (targetUser: { id: string; name: string; email?: string; avatar?: string }) => {
    setStartingChat(true);
    setError('');
    try {
      const conv = await messagingService.createOrOpenDirectFoodieConversation({
        foodieEmail: targetUser.email || '',
        foodieName: targetUser.name,
        foodieId: targetUser.id,
        foodieAvatar: targetUser.avatar || '',
        truckId: effectiveTruckId,
        truckName: effectiveTruckName,
        ownerId: currentParticipantId,
        ownerName: userProfile?.name || currentUser?.displayName || effectiveTruckName
      });

      setSelectedConvId(conv.id);
      setActiveTab('foodies');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
      setConversations(prev => {
        const exists = prev.some(c => c.id === conv.id);
        if (exists) return prev;
        return [conv, ...prev];
      });
      setTimeout(() => inputRef.current?.focus(), 250);
    } catch (err) {
      console.error('Failed to open foodie chat:', err);
      setError('Could not initialize direct chat with friend.');
    } finally {
      setStartingChat(false);
    }
  };

  // Foodie user's submitted catering requests
  const userCateringRequests = useMemo(() => {
    const userEmail = (currentUser?.email || userProfile?.email || '').toLowerCase().trim();
    const uid = currentUser?.uid;
    return loadedRfps.filter(r => {
      const emailMatch = Boolean(userEmail && (r.clientEmail || (r as any).email || '').toLowerCase().trim() === userEmail);
      const uidMatch = Boolean(uid && ((r as any).clientUid === uid || r.userId === uid || (r as any).foodieId === uid));
      return emailMatch || uidMatch;
    });
  }, [loadedRfps, currentUser?.email, userProfile?.email, currentUser?.uid]);

  // Scoped RFPs according to role (Owner Panel shows open RFPs by default, Foodie shows own inquiries, Admin has toggle)
  const rfpsToDisplay = useMemo(() => {
    // 1. Food Truck Owner Panel / Vendor mode:
    if (isOwnerPanel) {
      if (ownerRfpFilter === 'open') {
        return loadedRfps.filter(r => {
          const status = String(r.status || 'PENDING').toUpperCase();
          return status !== 'CLOSED' && status !== 'CANCELLED' && status !== 'CANCELLATION_PENDING';
        });
      }
      return loadedRfps;
    }

    // 2. Super Admin view (when not in Owner Panel):
    if (isSuperAdmin && adminViewAllRfps) {
      return loadedRfps;
    }

    // 3. Consumer / Foodie view (only RFPs submitted by current user):
    return userCateringRequests;
  }, [isOwnerPanel, ownerRfpFilter, isSuperAdmin, adminViewAllRfps, loadedRfps, userCateringRequests]);

  // Set of food truck IDs that currently have a conversation
  const existingTruckIdsWithChat = useMemo(() => {
    const set = new Set<string>();
    conversations.forEach(c => {
      if (c.truckId) set.add(c.truckId);
    });
    return set;
  }, [conversations]);

  // Start Truck DM
  const handleStartTruckChat = async (targetTruck: Truck) => {
    setStartingChat(true);
    setError('');
    try {
      if (isFoodie) {
        // Fast path: Check if conversation already exists in loaded state
        const existing = conversations.find(c => 
          c.truckId === targetTruck.id || 
          (c.participants?.includes(targetTruck.id) && c.participants?.includes(currentUser?.uid || ''))
        );
        if (existing) {
          setSelectedConvId(existing.id);
          setActiveTab('trucks');
          setIsNewChatOpen(false);
          setIsTruckDrawerOpen(false);
          setShowMobileSidebar(false);
          setTimeout(() => inputRef.current?.focus(), 250);
          return;
        }

        const conv = await messagingService.createOrOpenDirectFoodieConversation({
          foodieEmail: currentUser?.email || '',
          foodieName: currentUser?.displayName || userProfile?.name || 'Bellevue Foodie',
          foodieId: currentUser?.uid || '',
          foodieAvatar: currentUser?.photoURL || userProfile?.photoURL || '',
          truckId: targetTruck.id,
          truckName: targetTruck.name,
          ownerId: targetTruck.ownerId || targetTruck.id,
          ownerName: targetTruck.name
        });

        setSelectedConvId(conv.id);
        setActiveTab('trucks');
        setIsNewChatOpen(false);
        setIsTruckDrawerOpen(false);
        setShowMobileSidebar(false);
        setConversations(prev => {
          const exists = prev.some(c => c.id === conv.id);
          if (exists) return prev;
          return [conv, ...prev];
        });
        setTimeout(() => inputRef.current?.focus(), 250);
        return;
      }

      if (!targetTruck.ownerId) {
        setError('Selected food truck does not have a registered owner.');
        return;
      }

      const conv = await messagingService.getOrCreateConversation({
        type: 'truck_to_truck',
        senderId: currentParticipantId,
        senderName: effectiveTruckName,
        senderRole: isSuperAdmin ? 'super_admin' : 'truck_owner',
        recipientId: targetTruck.ownerId,
        recipientName: targetTruck.name || 'Food Truck',
        truckId: truck?.id || '',
        truckName: effectiveTruckName,
        recipientTruckId: targetTruck.id
      });

      setSelectedConvId(conv.id);
      setActiveTab('trucks');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
      setConversations(prev => {
        const exists = prev.some(c => c.id === conv.id);
        if (exists) return prev;
        return [conv, ...prev];
      });
    } catch (err) {
      console.error('Failed to start chat with truck:', err);
      setError('Could not initialize chat thread with selected food truck.');
    } finally {
      setStartingChat(false);
    }
  };

  // Create Group Chat
  const handleCreateGroupChat = async () => {
    if (!newGroupName.trim() || (selectedGroupTruckIds.length === 0 && selectedGroupFoodieUids.length === 0) || !currentUser?.uid) return;
    setStartingChat(true);
    setError('');

    const memberTrucks = loadedTrucks
      .filter(t => selectedGroupTruckIds.includes(t.id))
      .map(t => ({ id: t.id, name: t.name, ownerId: t.ownerId }));

    const memberFoodies = loadedFollowers
      .filter(f => selectedGroupFoodieUids.includes(f.userId || f.id))
      .map(f => ({ uid: f.userId || f.id, name: f.displayName || f.email || 'Foodie Diner', email: f.email }));

    try {
      const conv = await PrivateChatManager.createGroupChat({
        groupName: newGroupName.trim(),
        memberTrucks,
        memberFoodies,
        adminUid: currentUser.uid,
        adminName: userProfile?.name || currentUser.displayName || (isFoodie ? 'Foodie Fan' : effectiveTruckName),
        adminTruckId: truck?.id || ''
      });

      setSelectedConvId(conv.id);
      setActiveTab('groups');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
      setNewGroupName('');
      setSelectedGroupTruckIds([]);
      setSelectedGroupFoodieUids([]);
      setConversations(prev => [conv, ...prev]);
    } catch (err) {
      console.error('Failed to create group chat:', err);
      setError('Could not create group chat.');
    } finally {
      setStartingChat(false);
    }
  };

  // Start real Catering RFP Conversation Thread
  const handleStartRfpChat = async (rfp: CateringRequest) => {
    if (startingChat || !rfp.id) return;
    setStartingChat(true);
    try {
      const conv = await PrivateChatManager.createOrOpenCateringRFPConversation({
        cateringRequestId: rfp.id,
        clientName: rfp.clientName || 'Catering Client',
        clientEmail: rfp.clientEmail || '',
        clientUid: rfp.userId || '',
        guestAccessToken: rfp.clientAccessToken || '',
        truckId: truck?.id || effectiveTruckId,
        truckName: effectiveTruckName,
        truckOwnerUid: currentUser?.uid || '',
        eventDate: rfp.eventDate || '',
        eventLocation: rfp.locationName || rfp.eventLocation || 'Bellevue, WA'
      });

      setSelectedConvId(conv.id);
      setActiveTab(isFoodie ? 'catering_bids' : 'catering');
      setIsNewChatOpen(false);
      setShowMobileSidebar(false);
      setConversations(prev => {
        if (!prev.some(c => c.id === conv.id)) {
          return [conv, ...prev];
        }
        return prev;
      });
    } catch (err) {
      console.error('Failed to start RFP chat:', err);
      setError('Could not open thread for this RFP.');
    } finally {
      setStartingChat(false);
    }
  };

  // Single message deletion handler
  const handleDeleteSingleMessage = async (messageId: string) => {
    if (!messageId) return;
    try {
      setError('');
      await PrivateChatManager.deleteMessage(messageId, currentUser?.uid);
      setMessages(prev => prev.filter(m => m.id !== messageId));
      setDeletingMsgId(null);
    } catch (err: any) {
      console.error('Failed to delete message:', err);
      setError(err?.message || 'Could not delete message.');
      setDeletingMsgId(null);
    }
  };

  // Native 2-step deletion handler
  const handleDeleteChat = async (conversationId: string) => {
    if (!conversationId) return;

    try {
      setError('');
      await PrivateChatManager.deleteConversation(conversationId, currentUser?.uid);

      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (selectedConvId === conversationId) {
        setSelectedConvId('');
        setShowMobileSidebar(true);
      }
      setDeletingConvId(null);
    } catch (err: any) {
      console.error('Failed to delete conversation:', err);
      setError(err?.message || 'Failed to delete chat thread.');
      setDeletingConvId(null);
    }
  };

  // =========================================================================
  // DATA FILTERING: Folders, Tabs & Privacy Isolation
  // =========================================================================

  // Helper to extract scheduled event date and upcoming/historical status
  const getCateringEventDate = (conv: Conversation): { dateStr: string; timestamp: number | null; isUpcoming: boolean } => {
    let rawDate = conv.eventDate;

    if (!rawDate && (conv.cateringRequestId || conv.rfpId)) {
      const matchRfp = loadedRfps.find(r => r.id === (conv.cateringRequestId || conv.rfpId));
      if (matchRfp?.eventDate) {
        rawDate = matchRfp.eventDate;
      }
    }

    if (!rawDate) {
      const fallbackMs = conv.lastMessageAt?.seconds
        ? conv.lastMessageAt.seconds * 1000
        : typeof conv.lastMessageAt === 'number'
        ? conv.lastMessageAt
        : conv.createdAt?.seconds
        ? conv.createdAt.seconds * 1000
        : typeof conv.createdAt === 'number'
        ? conv.createdAt
        : 0;

      const fallbackStr = fallbackMs ? new Date(fallbackMs).toLocaleDateString() : 'Date TBD';
      return {
        dateStr: fallbackStr,
        timestamp: fallbackMs || null,
        isUpcoming: true
      };
    }

    let parsedMs: number | null = null;
    const parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) {
      parsedMs = parsed.getTime();
    } else {
      const dateParts = rawDate.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (dateParts) {
        parsedMs = new Date(parseInt(dateParts[1]), parseInt(dateParts[2]) - 1, parseInt(dateParts[3])).getTime();
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayMs = today.getTime();

    const isUpcoming = parsedMs ? parsedMs >= todayMs : true;

    return {
      dateStr: rawDate,
      timestamp: parsedMs,
      isUpcoming
    };
  };

  // Count catering bids by scheduled event date status
  const cateringCounts = useMemo(() => {
    let all = 0;
    let upcoming = 0;
    let historical = 0;

    conversations.forEach(conv => {
      const isCateringBid = conv.roomType === 'catering_bid' || conv.type === 'catering_bid';
      const isCateringRfp = conv.type === 'catering_rfp';
      if (!isCateringBid && !isCateringRfp) return;

      all++;
      const info = getCateringEventDate(conv);
      if (info.isUpcoming) {
        upcoming++;
      } else {
        historical++;
      }
    });

    return { all, upcoming, historical };
  }, [conversations, loadedRfps]);

  const filteredConversations = useMemo(() => {
    return conversations.filter(conv => {
      // 1. Strict Participant Permission Gate
      const canAccess = PrivateChatManager.canAccessConversation(
        conv,
        currentUser?.uid || '',
        currentUser?.email || '',
        currentUserRole,
        truck?.id || effectiveTruckId
      );
      if (!canAccess) return false;

      // 2. Tab Category Filtering
      const isCateringBid = conv.roomType === 'catering_bid' || conv.type === 'catering_bid';
      const isCateringRfp = conv.type === 'catering_rfp';

      if (activeTab === 'catering_bids' || activeTab === 'catering') {
        // Dedicated '📥 Catering Bids / Event Vault' Folder
        if (!isCateringBid && !isCateringRfp) return false;

        const eventInfo = getCateringEventDate(conv);

        // Status Tabs: upcoming vs historical
        if (cateringDateFilter === 'upcoming' && !eventInfo.isUpcoming) return false;
        if (cateringDateFilter === 'historical' && eventInfo.isUpcoming) return false;

        // Custom Date Range filter
        if (cateringStartDate && eventInfo.timestamp) {
          const startMs = new Date(cateringStartDate).getTime();
          if (eventInfo.timestamp < startMs) return false;
        }
        if (cateringEndDate && eventInfo.timestamp) {
          const endDate = new Date(cateringEndDate);
          endDate.setHours(23, 59, 59, 999);
          if (eventInfo.timestamp > endDate.getTime()) return false;
        }
      } else if (activeTab === 'trucks') {
        if (conv.type !== 'truck_to_truck' && !(isFoodie && conv.type === 'user_to_truck')) return false;
      } else if (activeTab === 'foodies') {
        if (conv.type !== 'user_to_truck' && conv.type !== 'foodie_to_foodie') return false;
      } else if (activeTab === 'groups') {
        if (conv.type !== 'multi_truck_group') return false;
      }

      // 3. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTruck = conv.truckName?.toLowerCase().includes(q);
        const matchSender = conv.senderName?.toLowerCase().includes(q);
        const matchRecipient = conv.recipientName?.toLowerCase().includes(q);
        const matchPod = conv.groupName?.toLowerCase().includes(q);
        const matchRfp = conv.cateringRequestId?.toLowerCase().includes(q) || conv.rfpId?.toLowerCase().includes(q);
        const matchEvent = conv.eventTitle?.toLowerCase().includes(q);
        const matchMsg = conv.lastMessage?.toLowerCase().includes(q);
        return matchTruck || matchSender || matchRecipient || matchPod || matchRfp || matchEvent || matchMsg;
      }

      return true;
    });
  }, [conversations, activeTab, searchQuery, cateringDateFilter, cateringStartDate, cateringEndDate, loadedRfps, currentUserRole, currentUser?.uid, currentUser?.email, isFoodie, effectiveTruckId, truck?.id]);

  const selectedConv = conversations.find(c => c.id === selectedConvId);

  // Auto-select the most recent active conversation if none is selected
  useEffect(() => {
    if (loadingConvs) return;
    if (conversations.length === 0) {
      if (selectedConvId) setSelectedConvId('');
      return;
    }
    const exists = conversations.some(c => c.id === selectedConvId);
    if (!selectedConvId || !exists) {
      const candidate = filteredConversations[0] || conversations[0];
      if (candidate) {
        setSelectedConvId(candidate.id);
      }
    }
  }, [conversations, filteredConversations, selectedConvId, loadingConvs]);

  // Helper to extract user participants in each thread
  const getThreadParticipants = (conv?: Conversation | null) => {
    if (!conv) return [];
    const list: {
      id: string;
      name: string;
      role: string;
      avatarLetter: string;
      color: string;
      email?: string;
      type?: 'truck' | 'foodie' | 'admin' | 'user';
      cuisine?: string;
      city?: string;
      truckId?: string;
    }[] = [];

    if (conv.type === 'multi_truck_group' && conv.memberTrucks?.length) {
      const palette = ['bg-indigo-600', 'bg-emerald-600', 'bg-amber-600', 'bg-purple-600', 'bg-rose-600'];
      conv.memberTrucks.forEach((t, i) => {
        const matched = loadedTrucks.find(trk => trk.id === t.id || trk.name.toLowerCase() === t.name.toLowerCase());
        list.push({
          id: t.id || `truck_${i}`,
          name: t.name,
          role: 'Vendor Pod Member',
          avatarLetter: t.name.charAt(0).toUpperCase(),
          color: palette[i % palette.length],
          type: 'truck',
          truckId: t.id,
          cuisine: matched?.cuisine || (matched as any)?.foodCategories?.join(', '),
          city: (matched as any)?.city || (matched as any)?.location
        });
      });
      return list;
    }

    if (conv.truckName) {
      const matched = loadedTrucks.find(trk => trk.id === conv.truckId || trk.name.toLowerCase() === conv.truckName?.toLowerCase());
      list.push({
        id: conv.truckId || 'truck_vendor',
        name: conv.truckName,
        role: 'Food Truck Vendor',
        avatarLetter: conv.truckName.charAt(0).toUpperCase(),
        color: 'bg-emerald-600',
        type: 'truck',
        truckId: conv.truckId,
        cuisine: matched?.cuisine || (matched as any)?.foodCategories?.join(', '),
        city: (matched as any)?.city || (matched as any)?.location
      });
    }

    if (conv.senderName && !list.some(p => p.name === conv.senderName)) {
      const isSenderCurrent = conv.senderId === currentUser?.uid || conv.senderName === currentUser?.displayName;
      const email = isSenderCurrent ? currentUser?.email || undefined : (conv as any).senderEmail;
      list.push({
        id: conv.senderId || 'sender',
        name: conv.senderName,
        role: conv.type === 'user_to_truck' ? 'Foodie Diner' : 'Sender',
        avatarLetter: conv.senderName.charAt(0).toUpperCase(),
        color: 'bg-indigo-600',
        type: 'foodie',
        email
      });
    }

    if (conv.recipientName && !list.some(p => p.name === conv.recipientName)) {
      const isRecipientCurrent = conv.recipientId === currentUser?.uid || conv.recipientName === currentUser?.displayName;
      const email = isRecipientCurrent ? currentUser?.email || undefined : (conv as any).recipientEmail;
      list.push({
        id: conv.recipientId || 'recipient',
        name: conv.recipientName,
        role: conv.type === 'foodie_to_foodie' ? 'Follower Foodie' : 'Recipient',
        avatarLetter: conv.recipientName.charAt(0).toUpperCase(),
        color: 'bg-purple-600',
        type: 'foodie',
        email
      });
    }

    if (list.length === 0) {
      list.push({ id: 'user_1', name: 'Active Participant', role: 'Participant', avatarLetter: 'P', color: 'bg-slate-600', type: 'user' });
    }

    return list;
  };

  // Group messages by date
  const messageGroups = useMemo(() => {
    const groups: { [key: string]: DirectMessage[] } = {};
    messages.forEach(msg => {
      const label = getGroupDateLabel(msg.createdAt);
      if (!groups[label]) groups[label] = [];
      groups[label].push(msg);
    });
    return groups;
  }, [messages]);

  return (
    <div className={`w-full max-w-full min-w-0 bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-2xs overflow-hidden ${className}`}>
      
      {/* Compact Editorial Header Bar */}
      <div className="bg-stone-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-2 bg-amber-400/15 rounded-xl text-amber-400 shrink-0">
            <MessageSquare className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black tracking-tight truncate">Messages &amp; Catering Threads</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-stone-950 shrink-0">
                Live
              </span>
            </div>
            <p className="text-[11px] text-stone-400 font-medium truncate">
              {isFoodie 
                ? 'Chat directly with food truck owners and track catering proposal threads.' 
                : 'Manage customer inquiries, vendor threads, and catering event proposals.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-stone-900 px-2.5 py-1 rounded-lg border border-stone-800 text-[11px] shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-semibold text-stone-300">Private Direct Threads</span>
        </div>
      </div>

      {/* Main Container sized cleanly for single-screen desktop fit */}
      <div className="flex h-[calc(100vh-235px)] min-h-[460px] max-h-[600px] w-full min-w-0 relative overflow-hidden">
        
        {/* ========================================================================= */}
        {/* LEFT SIDEBAR: CONVERSATION TABS & DIRECTORY                                */}
        {/* ========================================================================= */}
        <div className={`w-full md:w-80 bg-slate-50 dark:bg-slate-900/60 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 transition-all duration-200 ${
          showMobileSidebar ? 'flex' : 'hidden md:flex'
        }`}>
          
          {/* Top Search, Directory Drawer & New Chat Action */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <span>Conversations</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsTruckDrawerOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 rounded-lg flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                  title="Browse full food truck directory and start a DM"
                >
                  <TruckIcon className="w-3.5 h-3.5 text-slate-950" />
                  <span>Browse Trucks</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNewChatOpen(true)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  title="New conversation"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Food Truck Dropdown Selector */}
            <div className="relative">
              <select
                value=""
                onChange={(e) => {
                  const target = loadedTrucks.find(t => t.id === e.target.value);
                  if (target) {
                    handleStartTruckChat(target);
                  }
                }}
                className="w-full bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-500/50 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500 transition-all cursor-pointer truncate"
              >
                <option value="">⚡ Direct Message a Food Truck ({loadedTrucks.length} available)...</option>
                {loadedTrucks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} • {t.cuisine || 'Food Truck'} {existingTruckIdsWithChat.has(t.id) ? '✓ (Active)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Role-Adaptive Channel Folder Tabs */}
            <div className={`grid ${isFoodie ? 'grid-cols-4' : 'grid-cols-5'} gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-[10px] font-bold`}>
              {isFoodie ? (
                <>
                  <button
                    onClick={() => setActiveTab('trucks')}
                    className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      activeTab === 'trucks'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Food Trucks"
                  >
                    <TruckIcon className="w-3.5 h-3.5" />
                    <span className="truncate">Trucks</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('catering_bids')}
                    className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer relative ${
                      activeTab === 'catering_bids'
                        ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs font-black'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Catering RFPs & Bids"
                  >
                    <Inbox className="w-3.5 h-3.5 text-amber-500" />
                    <span className="truncate">RFPs {cateringCounts.all > 0 ? `(${cateringCounts.all})` : ''}</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('foodies')}
                    className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      activeTab === 'foodies'
                        ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Friends Circle"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span className="truncate">Friends ({verifiedFriends.length})</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('all')}
                    className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      activeTab === 'all'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="All Chats"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="truncate">All</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setActiveTab('all')}
                    className={`py-1.5 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                      activeTab === 'all'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setActiveTab('trucks')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'trucks'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <TruckIcon className="w-3 h-3" />
                    <span>Trucks</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('foodies')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'foodies'
                        ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <UserIcon className="w-3 h-3" />
                    <span>Foodies</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('catering')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'catering'
                        ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span className="truncate">RFPs {cateringCounts.all > 0 ? `(${cateringCounts.all})` : ''}</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('groups')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'groups'
                        ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    <span>Groups</span>
                  </button>
                </>
              )}
            </div>

            {/* Quick Filter Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search threads, trucks, bids..."
                className="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
              />
            </div>
          </div>

          {/* Special Folder Tray: Catering Bids & Event Date Range Filter */}
          {(activeTab === 'catering_bids' || activeTab === 'catering') && (
            <div className="p-3 border-b border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Scheduled Event Date</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomDateRange(!showCustomDateRange)}
                  className="text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                >
                  <Filter className="w-2.5 h-2.5" />
                  <span>{showCustomDateRange ? 'Hide Range' : 'Custom Range'}</span>
                </button>
              </div>

              {/* Status Segmented Tabs: All, Upcoming, Historical */}
              <div className="grid grid-cols-3 gap-1 bg-amber-100/70 dark:bg-amber-900/40 p-1 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCateringDateFilter('all')}
                  className={`py-1.5 px-2 rounded-lg text-center transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    cateringDateFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 shadow-2xs font-bold'
                      : 'text-amber-800/80 dark:text-amber-400 hover:text-amber-950 dark:hover:text-amber-200'
                  }`}
                >
                  <span>All</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-200/80 dark:bg-amber-800/60 text-amber-900 dark:text-amber-200">
                    {cateringCounts.all}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCateringDateFilter('upcoming')}
                  className={`py-1.5 px-2 rounded-lg text-center transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    cateringDateFilter === 'upcoming'
                      ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-2xs font-bold'
                      : 'text-amber-800/80 dark:text-amber-400 hover:text-amber-950 dark:hover:text-amber-200'
                  }`}
                >
                  <span>Upcoming</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {cateringCounts.upcoming}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCateringDateFilter('historical')}
                  className={`py-1.5 px-2 rounded-lg text-center transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    cateringDateFilter === 'historical'
                      ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 shadow-2xs font-bold'
                      : 'text-amber-800/80 dark:text-amber-400 hover:text-amber-950 dark:hover:text-amber-200'
                  }`}
                >
                  <span>Historical</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {cateringCounts.historical}
                  </span>
                </button>
              </div>

              {/* Custom Date Range Picker (Expandable) */}
              {showCustomDateRange && (
                <div className="bg-white dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800/80 p-2.5 rounded-xl space-y-2 animate-fade-in text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">From Date</label>
                      <input
                        type="date"
                        value={cateringStartDate}
                        onChange={(e) => setCateringStartDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">To Date</label>
                      <input
                        type="date"
                        value={cateringEndDate}
                        onChange={(e) => setCateringEndDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  {(cateringStartDate || cateringEndDate) && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                        Custom range active
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCateringStartDate('');
                          setCateringEndDate('');
                        }}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>Clear Dates</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Special Folder Tray: Friends Circle & Social Discovery */}
          {activeTab === 'foodies' && (
            <div className="p-3 border-b border-purple-100 dark:border-purple-950/60 bg-purple-50/50 dark:bg-purple-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-900 dark:text-purple-300 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-purple-600" />
                  Friends Circle ({verifiedFriends.length})
                </span>
                <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/60 px-2 py-0.5 rounded-full">
                  Verified Social Link
                </span>
              </div>

              {/* Friend Search Input */}
              <div className="relative">
                <Search className="w-3 h-3 text-purple-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={friendSearchQuery}
                  onChange={(e) => setFriendSearchQuery(e.target.value)}
                  placeholder="Search or add foodie friends..."
                  className="w-full bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-400/40"
                />
              </div>

              {friendActionSuccess && (
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/80 px-2 py-1 rounded-lg">
                  ✓ {friendActionSuccess}
                </div>
              )}

              {/* Discoverable Non-Friends Suggestions */}
              {friendSearchQuery && discoverableFoodies.length > 0 && (
                <div className="pt-1 border-t border-purple-200/60 dark:border-purple-800/40 space-y-1">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Community Diners (Click to Add):
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {discoverableFoodies.slice(0, 4).map(f => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between p-1.5 bg-white dark:bg-slate-900 rounded-lg border border-purple-100 dark:border-purple-900 text-xs"
                      >
                        <div className="min-w-0 pr-1">
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate block">
                            {f.displayName || f.email}
                          </span>
                          <span className="text-[10px] text-slate-400 truncate block">{f.email}</span>
                        </div>
                        <button
                          type="button"
                          disabled={isAddFriendLoading}
                          onClick={() => sendFriendshipRequest({
                            id: f.userId || f.id,
                            displayName: f.displayName,
                            email: f.email,
                            photoUrl: f.photoUrl
                          })}
                          className="px-2 py-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-md text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Add Friend</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Conversations Directory List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {loadingConvs ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading secure channels...</div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                {activeTab === 'catering_bids' || activeTab === 'catering' ? (
                  <>
                    <Inbox className="w-8 h-8 text-amber-400 mx-auto" />
                    <p className="font-bold text-slate-700 dark:text-slate-300">No Active RFP Chats</p>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                      Chat threads appear here once initiated. You can start a conversation from any open RFP, or when a client contacts you.
                    </p>
                    <button
                      onClick={() => {
                        setNewChatTab('catering');
                        setIsNewChatOpen(true);
                      }}
                      className="px-3.5 py-1.5 text-[11px] font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-xs cursor-pointer inline-flex items-center gap-1.5 mx-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Browse Open RFPs to Start Chat</span>
                    </button>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                    <p>No active conversations in this category.</p>
                    <button
                      onClick={() => setIsNewChatOpen(true)}
                      className="px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 rounded-lg border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                    >
                      Start New Message
                    </button>
                  </>
                )}
              </div>
            ) : (
              filteredConversations.map(conv => {
                const isSelected = conv.id === selectedConvId;
                const isBid = conv.roomType === 'catering_bid' || conv.type === 'catering_bid';
                const isRfp = conv.type === 'catering_rfp';
                const isPod = conv.type === 'multi_truck_group';

                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setShowMobileSidebar(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setSelectedConvId(conv.id);
                        setShowMobileSidebar(false);
                      }
                    }}
                    className={`w-full p-3 text-left rounded-xl transition-all cursor-pointer border flex items-center justify-between gap-2 ${
                      isSelected
                        ? isBid
                          ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/80 shadow-xs'
                          : 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/80 shadow-xs'
                        : 'bg-white dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/50 border-slate-200/60 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isBid ? (
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                          <Inbox className="w-4 h-4" />
                        </div>
                      ) : isRfp ? (
                        <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      ) : isPod ? (
                        <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold text-xs shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0 uppercase">
                          {(conv.truckName || conv.recipientName || 'C').charAt(0)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {conv.eventTitle || conv.groupName || conv.truckName || conv.recipientName || 'Direct Message'}
                          </h4>
                          {isBid && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              Bid Stream
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {conv.lastMessage || 'No messages yet.'}
                        </p>

                        {/* Scheduled Event Date & Contract Status Badge */}
                        {(isBid || isRfp) && (
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              getCateringEventDate(conv).isUpcoming
                                ? 'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}>
                              <Calendar className="w-2.5 h-2.5" />
                              <span>{getCateringEventDate(conv).dateStr}</span>
                            </span>
                            <span className={`text-[9px] font-bold uppercase tracking-wider ${
                              getCateringEventDate(conv).isUpcoming ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                            }`}>
                              {getCateringEventDate(conv).isUpcoming ? 'Upcoming Event' : 'Historical Contract'}
                            </span>
                          </div>
                        )}

                        {/* Thread Participants Preview */}
                        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                          <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">In Chat:</span>
                          {getThreadParticipants(conv).slice(0, 3).map((p, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80"
                              title={`${p.name} (${p.role})`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${p.color}`}></span>
                              <span className="truncate max-w-[70px]">{p.name}</span>
                            </span>
                          ))}
                          {getThreadParticipants(conv).length > 3 && (
                            <span className="text-[9px] font-bold text-slate-400">
                              +{getThreadParticipants(conv).length - 3}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <span className="text-[10px] text-slate-400">
                        {formatRelativeTime(conv.lastMessageAt || conv.updatedAt)}
                      </span>
                      {deletingConvId === conv.id ? (
                        <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950 p-1 rounded-lg border border-rose-300 dark:border-rose-800" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteChat(conv.id);
                            }}
                            className="px-1.5 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[9px] font-bold cursor-pointer shadow-xs"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingConvId(null);
                            }}
                            className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-[9px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingConvId(conv.id);
                          }}
                          className="text-[10px] text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/60 px-1.5 py-0.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-0.5"
                          title="Delete thread"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT ACTIVE CHAT CANVAS                                                  */}
        {/* ========================================================================= */}
        <div className={`flex-1 flex flex-col bg-white dark:bg-slate-900 transition-all ${
          !showMobileSidebar ? 'flex' : 'hidden md:flex'
        }`}>
          {selectedConv ? (
            isFoodie && isRestrictedAdminChannel(selectedConv) ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-900 text-slate-100 min-h-[400px]">
                <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-red-500">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <h2 className="text-base font-bold text-red-400 mb-2">
                  Access Authorization Failure: Private Administrative Workspace.
                </h2>
                <p className="text-xs text-slate-400 max-w-md leading-relaxed mb-6">
                  Your current foodie user profile does not hold clearance for administrative channels or vendor group workspaces. Access has been halted and text inputs frozen.
                </p>
                <div className="w-full max-w-md p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-500 text-xs pointer-events-none opacity-50">
                  <input
                    disabled
                    type="text"
                    value="Input disabled for restricted channel"
                    className="w-full bg-transparent text-slate-600 outline-none cursor-not-allowed"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Chat Thread Header */}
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
                        <span>{selectedConv.eventTitle || selectedConv.groupName || selectedConv.truckName || selectedConv.recipientName || 'Private Thread'}</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0">
                          {(selectedConv.roomType || selectedConv.type || 'Direct')
                            .replace(/^catering_rfp$/i, 'Catering RFP')
                            .replace(/^catering_bid$/i, 'Catering Quote')
                            .replace(/_/g, ' ')}
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {selectedConv.roomType === 'catering_bid' || selectedConv.type === 'catering_bid'
                          ? `Event Vault RFP Bidding Contract #${selectedConv.rfpId || selectedConv.cateringRequestId || ''}`
                          : selectedConv.type === 'catering_rfp'
                          ? `Catering RFP #${selectedConv.cateringRequestId || ''}`
                          : 'Direct Encrypted Social Stream'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Users in Thread Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setShowMembersDrawer(prev => !prev)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-xs font-bold cursor-pointer shadow-xs"
                      title="View users in this chat thread"
                    >
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Users ({getThreadParticipants(selectedConv).length})</span>
                    </button>

                    {deletingConvId === selectedConv.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/80 p-1.5 rounded-xl border border-rose-200 dark:border-rose-800 animate-fade-in">
                        <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300 px-1">
                          Delete Chat?
                        </span>
                        <button
                          onClick={() => handleDeleteChat(selectedConv.id)}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold cursor-pointer transition-colors shadow-xs"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setDeletingConvId(null)}
                          className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeletingConvId(selectedConv.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
                        title="Delete chat thread"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Thread Members Drawer */}
                {showMembersDrawer && (
                  <div className="bg-indigo-50/70 dark:bg-slate-800/90 border-b border-indigo-200 dark:border-slate-700 p-3.5 animate-fade-in shadow-xs">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Users Active in Thread ({getThreadParticipants(selectedConv).length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowMembersDrawer(false)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {getThreadParticipants(selectedConv).map((member, idx) => (
                        <div
                          key={idx}
                          onClick={() => setInspectedMember(member)}
                          className="group flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-2xs hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer select-none active:scale-[0.98]"
                          title={`Click to view ${member.name}'s info`}
                        >
                          <div className={`w-8 h-8 rounded-xl ${member.color} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs group-hover:scale-105 transition-transform`}>
                            {member.avatarLetter}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {member.name}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {member.role}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Member"></span>
                            <Info className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 transition-colors" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ========================================================================= */}
                {/* DYNAMIC CONTEXT EVENT BANNER (Mandate 4: Compact Contract Inline Review)  */}
                {/* ========================================================================= */}
                {activeRfpContext && (
                  <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-indigo-950 text-white p-3.5 border-b border-amber-600/40 shadow-xs animate-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-amber-500/30 text-amber-200 border border-amber-400/40 flex items-center gap-1">
                          <Tag className="w-3 h-3 text-amber-400" />
                          Catering Request Linked: {activeRfpContext.eventTitle || activeRfpContext.eventType || 'Bellevue Event'}
                        </span>
                        {activeRfpContext.status && (
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                            String(activeRfpContext.status).toUpperCase().includes('AWARD') || String(activeRfpContext.status).toUpperCase().includes('CONFIRM')
                              ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-400/30'
                              : 'bg-indigo-500/30 text-indigo-300 border border-indigo-400/30'
                          }`}>
                            {activeRfpContext.status}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowContractBriefModal(true)}
                        className="text-[11px] font-bold text-amber-200 hover:text-white bg-amber-900/60 hover:bg-amber-800/80 px-2.5 py-1 rounded-lg border border-amber-500/40 transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Review Contract Brief</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-white/5 p-2 rounded-lg border border-white/10">
                        <span className="text-[10px] text-amber-300/80 block font-bold uppercase flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> Location Context
                        </span>
                        <span className="font-bold text-white truncate block">
                          {activeRfpContext.eventLocation || 'Bellevue, WA'}
                        </span>
                      </div>

                      <div className="bg-white/5 p-2 rounded-lg border border-white/10">
                        <span className="text-[10px] text-amber-300/80 block font-bold uppercase flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Event Date & Guests
                        </span>
                        <span className="font-bold text-white truncate block">
                          {activeRfpContext.eventDate || 'TBD'} • {activeRfpContext.headcount || 'N/A'} guests
                        </span>
                      </div>

                      <div className="bg-white/5 p-2 rounded-lg border border-white/10">
                        <span className="text-[10px] text-amber-300/80 block font-bold uppercase flex items-center gap-1">
                          <DollarSign className="w-3 h-3" /> Budget & Proposal
                        </span>
                        <span className="font-bold text-emerald-400 truncate block">
                          {activeRfpContext.bidAmount ? `Bid: $${activeRfpContext.bidAmount}` : `Budget: $${activeRfpContext.budgetAmount || 0}`}
                        </span>
                      </div>

                      <div className="bg-white/5 p-2 rounded-lg border border-white/10">
                        <span className="text-[10px] text-amber-300/80 block font-bold uppercase flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Contract ID
                        </span>
                        <span className="font-mono text-amber-200 truncate block">
                          #{activeRfpContext.rfpId}
                        </span>
                      </div>
                    </div>

                    {activeRfpContext.description && (
                      <p className="text-[11px] text-slate-300 italic mt-2 px-1 line-clamp-1">
                        Note: "{activeRfpContext.description}"
                      </p>
                    )}
                  </div>
                )}

                {/* Message List Stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30 dark:bg-slate-950/20">
                  {loadingMsgs ? (
                    <div className="p-8 text-center text-xs text-slate-400">Loading encrypted messages...</div>
                  ) : Object.keys(messageGroups).length === 0 ? (
                    <div className="p-12 text-center text-xs text-slate-400 space-y-2">
                      <Sparkles className="w-6 h-6 text-emerald-500 mx-auto" />
                      <p className="font-bold text-slate-700 dark:text-slate-300">Conversation Initialized</p>
                      <p>Send a message to start direct communication.</p>
                    </div>
                  ) : (
                    Object.entries(messageGroups).map(([dateLabel, msgs]) => (
                      <div key={dateLabel} className="space-y-3">
                        <div className="flex items-center gap-2 my-2">
                          <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-800">
                            {dateLabel}
                          </span>
                          <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                        </div>

                        {msgs.map(msg => {
                          const isMe = msg.senderId === currentParticipantId || msg.senderId === currentUser?.uid;
                          const isDeleting = deletingMsgId === msg.id;

                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col max-w-[80%] group/msg ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                            >
                              <div className="flex items-center gap-1.5 mb-1 px-1">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                  {isMe ? 'You' : msg.senderName}
                                </span>
                                <span className="text-[9px] text-slate-400">
                                  {formatRelativeTime(msg.createdAt)}
                                </span>
                                <button
                                  onClick={() => setDeletingMsgId(msg.id)}
                                  className="opacity-0 group-hover/msg:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 transition-all cursor-pointer"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>

                              {isDeleting ? (
                                <div className="p-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 text-xs flex items-center gap-2 animate-fade-in">
                                  <span className="text-rose-700 dark:text-rose-300 font-bold text-[11px]">Delete?</span>
                                  <button
                                    onClick={() => handleDeleteSingleMessage(msg.id)}
                                    className="px-2 py-0.5 bg-rose-600 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    onClick={() => setDeletingMsgId(null)}
                                    className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[10px] font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div
                                  className={`p-3 rounded-2xl text-xs leading-relaxed shadow-xs ${
                                    isMe
                                      ? 'bg-emerald-600 text-white rounded-tr-xs'
                                      : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-tl-xs'
                                  }`}
                                >
                                  {msg.text}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Input Bar */}
                <form onSubmit={handleSend} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 rounded-2xl px-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="p-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition-all cursor-pointer shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 border border-emerald-200 dark:border-emerald-800">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Select a Conversation Thread</h3>
              <p className="text-xs text-slate-400 max-w-sm">
                Choose a direct message channel from the left sidebar or start a new direct message thread.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* NEW CHAT ACTION SHEET / MODAL                                              */}
      {/* ========================================================================= */}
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
            <div className={`grid ${isFoodie ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold`}>
              <button
                type="button"
                onClick={() => setNewChatTab('trucks')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  newChatTab === 'trucks' ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs' : 'text-slate-500'
                }`}
              >
                <TruckIcon className="w-3.5 h-3.5" />
                <span>Trucks</span>
              </button>
              <button
                type="button"
                onClick={() => setNewChatTab('foodies')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  newChatTab === 'foodies' ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs' : 'text-slate-500'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Friends & Foodies</span>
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
                  <span>Groups</span>
                </button>
              )}
              {!isFoodie && (
                <button
                  type="button"
                  onClick={() => setNewChatTab('catering')}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                    newChatTab === 'catering' ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Catering Messages</span>
                </button>
              )}
            </div>

            {/* Content Body */}
            {newChatTab === 'groups' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Chat Name
                  </label>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="Enter Group Chat Name (e.g. Bellevue Foodies & Vendors)..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                </div>

                {/* Select Food Trucks */}
                <div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Select Food Trucks:</p>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {loadedTrucks.map(t => {
                      const isSelected = selectedGroupTruckIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSelectedGroupTruckIds(prev =>
                              isSelected ? prev.filter(id => id !== t.id) : [...prev, t.id]
                            );
                          }}
                          className={`w-full p-2 rounded-xl text-left text-xs font-bold border flex items-center justify-between cursor-pointer ${
                            isSelected ? 'bg-indigo-50 dark:bg-indigo-950 border-indigo-400 text-indigo-700 dark:text-indigo-300' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="truncate">🚚 {t.name}</span>
                          {isSelected && <CheckCheck className="w-4 h-4 text-indigo-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Select Foodies */}
                <div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Select Foodie Members:</p>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {loadedFollowers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">No foodie connections loaded yet.</p>
                    ) : (
                      loadedFollowers.map(f => {
                        const fUid = f.userId || f.id;
                        const isSelected = selectedGroupFoodieUids.includes(fUid);
                        return (
                          <button
                            key={fUid}
                            type="button"
                            onClick={() => {
                              setSelectedGroupFoodieUids(prev =>
                                isSelected ? prev.filter(id => id !== fUid) : [...prev, fUid]
                              );
                            }}
                            className={`w-full p-2 rounded-xl text-left text-xs font-bold border flex items-center justify-between cursor-pointer ${
                              isSelected ? 'bg-purple-50 dark:bg-purple-950 border-purple-400 text-purple-700 dark:text-purple-300' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="truncate">😋 {f.displayName || f.email}</span>
                            {isSelected && <CheckCheck className="w-4 h-4 text-purple-600 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCreateGroupChat}
                  disabled={!newGroupName.trim() || (selectedGroupTruckIds.length === 0 && selectedGroupFoodieUids.length === 0) || startingChat}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                >
                  Create Group Chat ({selectedGroupTruckIds.length + selectedGroupFoodieUids.length} members)
                </button>
              </div>
            ) : newChatTab === 'catering' ? (
              <div className="space-y-2">
                {isOwnerPanel ? (
                  <div className="flex items-center justify-between p-2.5 bg-amber-500/10 dark:bg-slate-800/80 border border-amber-500/20 dark:border-slate-700 rounded-xl text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TruckIcon className="w-4 h-4 text-amber-500 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                          Food Truck Vendor RFP Directory
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                          {ownerRfpFilter === 'open' ? 'Showing all open RFPs available for bidding' : 'Showing all RFPs (including past/closed)'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOwnerRfpFilter(prev => prev === 'open' ? 'all' : 'open')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs ${
                        ownerRfpFilter === 'open'
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {ownerRfpFilter === 'open' ? 'Filter: Open RFPs' : 'Show All RFPs'}
                    </button>
                  </div>
                ) : isSuperAdmin ? (
                  <div className="flex items-center justify-between p-2.5 bg-indigo-50/80 dark:bg-slate-800/80 border border-indigo-200 dark:border-slate-700 rounded-xl text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                          Admin RFP View
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                          {adminViewAllRfps ? 'Showing all platform submissions' : 'Showing only my submissions'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdminViewAllRfps(prev => !prev)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-2xs ${
                        adminViewAllRfps
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {adminViewAllRfps ? 'View All (Active)' : 'View All'}
                    </button>
                  </div>
                ) : null}

                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {loadingRfps ? (
                    <div className="p-4 text-center text-xs text-slate-400">Loading catering requests from database...</div>
                  ) : rfpsToDisplay.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 space-y-1">
                      <p className="font-bold text-slate-600 dark:text-slate-300">No catering requests found</p>
                      <p className="text-[11px] text-slate-400">
                        {isOwnerPanel
                          ? (ownerRfpFilter === 'open'
                              ? "No open catering RFPs currently seeking food trucks. Check back shortly or switch filter to 'Show All RFPs'."
                              : "No catering requests found in database.")
                          : isSuperAdmin && !adminViewAllRfps
                          ? "You have not submitted any RFPs under this account. Toggle 'View All' above to view all platform inquiries."
                          : "No active inquiries available."}
                      </p>
                    </div>
                  ) : (
                    rfpsToDisplay.map(rfp => (
                      <div
                        key={rfp.id}
                        className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {rfp.eventType || 'Catering Event'}
                            </span>
                            <span className="text-[10px] font-mono bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 shrink-0">
                              #{rfp.id}
                            </span>
                            {isOwnerPanel && (
                              <span className="text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">
                                {rfp.status || 'Open'}
                              </span>
                            )}
                            {isSuperAdmin && adminViewAllRfps && (
                              <span className="text-[9px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                                {rfp.clientEmail || 'Client'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium truncate">
                            Client: {rfp.clientName} ({rfp.clientEmail}) {rfp.venueCity ? `• ${rfp.venueCity}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                            <span>📅 {rfp.eventDate || 'TBD'}</span>
                            <span>👥 {rfp.headcount || 0} guests</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">💰 ${rfp.budgetAmount || 0}</span>
                            <span className="capitalize bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded font-bold">
                              {rfp.status || 'pending'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={startingChat}
                          onClick={() => handleStartRfpChat(rfp)}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all shrink-0 cursor-pointer shadow-xs"
                        >
                          Start RFP Chat
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Directory Search Filter Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={newChatSearchQuery}
                    onChange={(e) => setNewChatSearchQuery(e.target.value)}
                    placeholder={newChatTab === 'trucks' ? "Filter food trucks by name..." : "Filter friends or foodies..."}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  {newChatSearchQuery && (
                    <button
                      onClick={() => setNewChatSearchQuery('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {newChatTab === 'trucks' ? (
                    (() => {
                      const filtered = loadedTrucks
                        .filter((t) => !isFoodie || !isRestrictedNewChatOption(t))
                        .filter((t) => {
                          if (!newChatSearchQuery.trim()) return true;
                          const q = newChatSearchQuery.toLowerCase();
                          return (
                            t.name.toLowerCase().includes(q) ||
                            (t.cuisine && t.cuisine.toLowerCase().includes(q))
                          );
                        })
                        .slice(0, 8);

                      if (filtered.length === 0) {
                        return (
                          <div className="p-6 text-center text-xs text-slate-400 italic">
                            No food trucks match "{newChatSearchQuery}".
                          </div>
                        );
                      }

                      return filtered.map((t) => (
                        <button
                          key={t.id}
                          disabled={startingChat}
                          onClick={() => handleStartTruckChat(t)}
                          className="w-full p-2.5 text-left rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between cursor-pointer transition-colors"
                        >
                          <div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{t.name}</h4>
                            <p className="text-[10px] text-slate-400">{t.cuisine || 'Bellevue Food Truck'}</p>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                            Chat
                          </span>
                        </button>
                      ));
                    })()
                  ) : (
                    (() => {
                      // Friends first, then loaded foodie followers
                      const candidateFoodies = [
                        ...verifiedFriends.map(v => ({ id: v.id, displayName: v.name, email: v.email, isFriend: true })),
                        ...loadedFollowers.map(f => ({ id: f.userId || f.id, displayName: f.displayName, email: f.email, isFriend: false }))
                      ].filter((f, idx, self) => idx === self.findIndex(t => t.id === f.id));

                      const filtered = candidateFoodies
                        .filter((f) => {
                          if (f.id === currentUser?.uid || f.email === currentUser?.email) return false;
                          return !isFoodie || !isRestrictedNewChatOption(f);
                        })
                        .filter((f) => {
                          if (!newChatSearchQuery.trim()) return true;
                          const q = newChatSearchQuery.toLowerCase();
                          return (
                            (f.displayName && f.displayName.toLowerCase().includes(q)) ||
                            (f.email && f.email.toLowerCase().includes(q))
                          );
                        })
                        .slice(0, 10);

                      if (filtered.length === 0) {
                        return (
                          <div className="p-6 text-center text-xs text-slate-400 italic">
                            No foodie profiles match "{newChatSearchQuery}".
                          </div>
                        );
                      }

                      return filtered.map((f) => (
                        <div
                          key={f.id}
                          className="w-full p-2.5 rounded-xl hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors"
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white">{f.displayName || f.email}</h4>
                              {f.isFriend && (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300">
                                  Friend
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400">{f.email}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            {!f.isFriend && (
                              <button
                                type="button"
                                disabled={isAddFriendLoading}
                                onClick={() => sendFriendshipRequest(f)}
                                className="text-[10px] font-bold text-purple-700 bg-purple-100 dark:bg-purple-900/60 hover:bg-purple-200 px-2 py-1 rounded-md border border-purple-300 dark:border-purple-800 cursor-pointer"
                              >
                                + Friend
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={startingChat}
                              onClick={() => handleStartFoodieChat({ id: f.id, name: f.displayName || f.email || 'Friend', email: f.email })}
                              className="text-[10px] font-bold text-white bg-purple-600 hover:bg-purple-700 px-2.5 py-1 rounded-md cursor-pointer shadow-2xs"
                            >
                              Message
                            </button>
                          </div>
                        </div>
                      ));
                    })()
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONDENSED THREAD USER PROFILE POPUP MODAL                                  */}
      {/* ========================================================================= */}
      {inspectedMember && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setInspectedMember(null)}
        >
          <div 
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xs sm:max-w-sm w-full p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Avatar, Name, and Close Button */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-12 h-12 rounded-2xl ${inspectedMember.color} text-white flex items-center justify-center font-black text-lg shrink-0 shadow-md`}>
                  {inspectedMember.avatarLetter}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {inspectedMember.name}
                  </h4>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                    {inspectedMember.role}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMember(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close profile popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Condensed Profile Details */}
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3 border border-slate-200/70 dark:border-slate-700/60 space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Thread Status</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Active in this chat
                </span>
              </div>

              {inspectedMember.email && (
                <div className="flex items-center justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Mail className="w-3 h-3 text-slate-400" /> Email
                  </span>
                  <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate max-w-[170px]" title={inspectedMember.email}>
                    {inspectedMember.email}
                  </span>
                </div>
              )}

              {inspectedMember.cuisine && (
                <div className="flex items-center justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Utensils className="w-3 h-3 text-amber-500" /> Specialty
                  </span>
                  <span className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 truncate max-w-[170px]">
                    {inspectedMember.cuisine}
                  </span>
                </div>
              )}

              {inspectedMember.city && (
                <div className="flex items-center justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-indigo-500" /> Location
                  </span>
                  <span className="font-semibold text-[11px] text-slate-800 dark:text-slate-200 truncate max-w-[170px]">
                    {inspectedMember.city}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between py-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Account Type</span>
                <span className="font-semibold text-[11px] text-slate-700 dark:text-slate-300 capitalize">
                  {inspectedMember.type === 'truck' ? 'Verified Food Truck Vendor' : inspectedMember.type === 'foodie' ? 'Verified Foodie Community' : 'Platform Member'}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-1">
              {inspectedMember.truckId && (
                <button
                  type="button"
                  onClick={() => {
                    const matched = loadedTrucks.find(t => t.id === inspectedMember.truckId);
                    setInspectedMember(null);
                    if (matched) {
                      handleStartTruckChat(matched);
                    }
                  }}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <TruckIcon className="w-3.5 h-3.5" />
                  <span>Direct Message Truck</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedMember(null)}
                className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  inspectedMember.truckId
                    ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    : 'w-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100'
                }`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Window Contract Brief Popup Modal */}
      {showContractBriefModal && activeRfpContext && (() => {
        const matchingRfp = loadedRfps.find(r => r.id === activeRfpContext.rfpId);
        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200"
            onClick={() => setShowContractBriefModal(false)}
          >
            <div 
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-amber-500/10 text-amber-500 rounded-2xl border border-amber-500/20">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                        {activeRfpContext.eventTitle || activeRfpContext.eventType || 'Catering Contract Brief'}
                      </h3>
                      {activeRfpContext.status && (
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                          String(activeRfpContext.status).toUpperCase().includes('AWARD') || String(activeRfpContext.status).toUpperCase().includes('CONFIRM')
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                        }`}>
                          {activeRfpContext.status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Contract Brief • ID: <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">#{activeRfpContext.rfpId}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContractBriefModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Close popup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Host & Vendor Identity Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                    Event Host / Inquirer
                  </span>
                  <div className="flex items-center gap-2">
                    <UserIcon className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {activeRfpContext.clientName || 'Private Client'}
                    </span>
                  </div>
                  {activeRfpContext.clientEmail && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block truncate">
                      {activeRfpContext.clientEmail}
                    </span>
                  )}
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                    Catering Truck Assigned
                  </span>
                  <div className="flex items-center gap-2">
                    <TruckIcon className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {activeRfpContext.truckName || 'Assigned Food Truck'}
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 block">
                    Direct Live Chat Channel Active
                  </span>
                </div>
              </div>

              {/* Core Event Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-2xl border border-indigo-100 dark:border-indigo-900/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 block mb-1 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Event Date
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {activeRfpContext.eventDate || 'Date TBD'}
                  </span>
                  {matchingRfp?.serviceStartTime && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      {matchingRfp.serviceStartTime} - {matchingRfp.serviceEndTime || 'End'}
                    </span>
                  )}
                </div>

                <div className="p-3 bg-purple-50/60 dark:bg-purple-950/30 rounded-2xl border border-purple-100 dark:border-purple-900/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-500 dark:text-purple-400 block mb-1 flex items-center gap-1">
                    <Users className="w-3 h-3" /> Guest Count
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {activeRfpContext.headcount || matchingRfp?.headcount || 'N/A'} Guests
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Estimated Headcount
                  </span>
                </div>

                <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100 dark:border-emerald-900/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block mb-1 flex items-center gap-1">
                    <DollarSign className="w-3 h-3" /> Target Budget
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 block text-sm">
                    ${activeRfpContext.budgetAmount || matchingRfp?.budgetAmount || 0}
                  </span>
                  {activeRfpContext.bidAmount ? (
                    <span className="text-[10px] text-slate-600 dark:text-slate-300 font-bold block mt-0.5">
                      Bid: ${activeRfpContext.bidAmount}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      Proposal Pending
                    </span>
                  )}
                </div>

                <div className="p-3 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-100 dark:border-amber-900/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Venue Area
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block truncate" title={activeRfpContext.eventLocation || matchingRfp?.eventAddress}>
                    {activeRfpContext.eventLocation || matchingRfp?.eventAddress || 'Bellevue, WA'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5 truncate">
                    {matchingRfp?.venueCity || 'Greater Seattle'}
                  </span>
                </div>
              </div>

              {/* Service & Dietary Details */}
              <div className="space-y-3">
                {matchingRfp?.dietaryPreferences && matchingRfp.dietaryPreferences.length > 0 && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                      Dietary & Allergy Considerations
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {matchingRfp.dietaryPreferences.join(', ')}
                    </p>
                  </div>
                )}

                {activeRfpContext.description && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                      Event Notes & Special Instructions
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {activeRfpContext.description}
                    </p>
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowContractBriefModal(false);
                    const vaultToken = matchingRfp?.clientAccessToken || activeRfpContext.clientAccessToken || activeRfpContext.rfpId;
                    navigate(`/catering/portal/${vaultToken}`);
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Client Event Vault</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowContractBriefModal(false)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Close Brief
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Slide-over Food Truck Directory Drawer */}
      <FoodTruckDirectoryDrawer
        isOpen={isTruckDrawerOpen}
        onClose={() => setIsTruckDrawerOpen(false)}
        trucks={loadedTrucks}
        onSelectTruck={(selectedTruck) => {
          handleStartTruckChat(selectedTruck);
        }}
        activeTruckId={selectedConv?.truckId || null}
        existingTruckIdsWithChat={existingTruckIdsWithChat}
      />
    </div>
  );
}

// Re-export as UniversalLiveMessenger for full backwards compatibility
export const UniversalLiveMessenger = UniversalMessenger;
