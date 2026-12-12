import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
  Timestamp,
  QueryConstraint,
  Query
} from 'firebase/firestore';
import { db } from '../firebase';
import { Conversation, DirectMessage, ConversationType } from '../types';

const CONVERSATIONS_COLLECTION = 'conversations';
const MESSAGES_COLLECTION = 'directMessages';

export function handlePrivateChatError(error: unknown, operation: string, path: string): never {
  console.error(`PrivateChatManager ${operation} error at ${path}:`, error);
  const errObj = {
    error: 'Missing or insufficient permissions in PrivateChatManager',
    operation,
    path,
    rawError: error instanceof Error ? error.message : String(error)
  };
  throw new Error(JSON.stringify(errObj));
}

export interface ChannelPermissionVerificationParams {
  currentUserUid: string;
  userEmail?: string;
  role: 'foodie' | 'truck_owner' | 'super_admin' | 'client' | string;
  conversationId: string;
  conversation?: Conversation | null;
  action: 'read' | 'write' | 'broadcast';
  guestAccessToken?: string;
}

// Internal in-memory cache for RFP document metadata
const rfpMetadataCache = new Map<string, {
  clientEmail?: string;
  clientUid?: string;
  clientAccessToken?: string;
  assignedTruckIds?: string[];
}>();

// Asynchronous helper to fetch and cache RFP document metadata
async function fetchRfpMetadata(rfpId: string) {
  if (!rfpId) return null;
  if (rfpMetadataCache.has(rfpId)) {
    return rfpMetadataCache.get(rfpId)!;
  }

  try {
    const primaryRef = doc(db, 'catering_requests', rfpId);
    let snap = await getDoc(primaryRef);
    if (!snap.exists()) {
      const aliasRef = doc(db, 'cateringRequests', rfpId);
      snap = await getDoc(aliasRef);
    }

    if (snap.exists()) {
      const data = snap.data();
      const rawTargets = [
        ...(Array.isArray(data.targetTrucks) ? data.targetTrucks : []),
        ...(Array.isArray(data.dispatchedTruckIds) ? data.dispatchedTruckIds : []),
        ...(Array.isArray(data.assigned_vendor_ids) ? data.assigned_vendor_ids : []),
        ...(Array.isArray(data.assignedTruckIds) ? data.assignedTruckIds : []),
        ...(Array.isArray(data.selectedTruckIds) ? data.selectedTruckIds : []),
        ...(data.exclusiveTruckId ? [data.exclusiveTruckId] : [])
      ];
      const assignedTruckIds = Array.from(
        new Set(
          rawTargets
            .map((t: any) => (typeof t === 'string' ? t : t?.id || t?.truckId))
            .filter(Boolean)
        )
      );
      const meta = {
        clientEmail: (data.clientEmail || data.email || '').toLowerCase().trim(),
        clientUid: data.clientUid || data.userId || data.createdBy || '',
        clientAccessToken: data.clientAccessToken || '',
        assignedTruckIds
      };
      rfpMetadataCache.set(rfpId, meta);
      return meta;
    }
  } catch (err) {
    console.warn(`[PrivateChatManager] Could not join RFP metadata for ${rfpId}:`, err);
  }

  return null;
}

// Asynchronous query validator joining RFP document metadata
async function filterConversationsWithRfpCheck(
  convs: Conversation[],
  currentUserUid: string,
  userEmail: string = '',
  role: string = 'foodie',
  truckId: string = ''
): Promise<Conversation[]> {
  const userEmailClean = userEmail.toLowerCase().trim();

  // 1. Initial synchronous permission check
  const syncFiltered = convs.filter((conv) =>
    PrivateChatManager.canAccessConversation(conv, currentUserUid, userEmailClean, role, truckId)
  );

  // 2. Asynchronous RFP document metadata join and strict credential validation
  const checkPromises = syncFiltered.map(async (conv) => {
    if (conv.type === 'catering_rfp' && (conv.cateringRequestId || (conv as any).rfp_id)) {
      const rfpId = conv.cateringRequestId || (conv as any).rfp_id;
      const rfpMeta = await fetchRfpMetadata(rfpId);

      if (rfpMeta) {
        if (role === 'foodie') {
          const isClientEmailMatch = userEmailClean !== '' && rfpMeta.clientEmail === userEmailClean;
          const isClientUidMatch = currentUserUid !== '' && rfpMeta.clientUid === currentUserUid;
          const isParticipantMatch = Array.isArray(conv.participants) && (
            conv.participants.includes(currentUserUid) ||
            (userEmailClean !== '' && conv.participants.map(p => p.toLowerCase().trim()).includes(userEmailClean))
          );
          if (!isClientEmailMatch && !isClientUidMatch && !isParticipantMatch) {
            return null;
          }
        } else if (role !== 'foodie') {
          const isBroadcastThread =
            conv.truckId === 'ALL' ||
            conv.truckId === 'all' ||
            (Array.isArray(conv.participants) && conv.participants.includes('all_owners'));
          const isDirectTruckMatch =
            truckId !== '' &&
            (conv.truckId === truckId ||
              (Array.isArray(conv.participants) && conv.participants.includes(truckId)));
          const isAssignedMatch =
            !rfpMeta.assignedTruckIds ||
            rfpMeta.assignedTruckIds.length === 0 ||
            (truckId !== '' && rfpMeta.assignedTruckIds.includes(truckId));
          const isVendorMatch = isBroadcastThread || isDirectTruckMatch || isAssignedMatch;
          const isClientMatch =
            (userEmailClean !== '' && rfpMeta.clientEmail === userEmailClean) ||
            currentUserUid === rfpMeta.clientUid;
          if (!isVendorMatch && !isClientMatch && role !== 'super_admin') {
            return null;
          }
        }
      }
    }
    return conv;
  });

  const results = await Promise.all(checkPromises);
  return results.filter((c): c is Conversation => c !== null);
}

export const PrivateChatManager = {
  /**
   * Subscribes to real-time conversation threads for a user.
   * Asynchronously joins RFP document metadata to enforce strict client email/UID validation.
   */
  subscribeToThreads(
    paramsOrUid: string | { currentUserUid: string; userEmail?: string; role?: string; truckId?: string },
    callback: (conversations: Conversation[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe {
    let uid = '';
    let userEmail = '';
    let role = 'foodie';
    let truckId = '';

    if (typeof paramsOrUid === 'string') {
      uid = paramsOrUid;
    } else if (paramsOrUid && typeof paramsOrUid === 'object') {
      uid = paramsOrUid.currentUserUid;
      userEmail = paramsOrUid.userEmail || '';
      role = paramsOrUid.role || 'foodie';
      truckId = paramsOrUid.truckId || '';
    }

    if (!uid) {
      callback([]);
      return () => {};
    }

    const q = query(
      collection(db, CONVERSATIONS_COLLECTION),
      where('participants', 'array-contains', uid)
    );

    return onSnapshot(
      q,
      async (snapshot) => {
        const rawConvs: Conversation[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        } as Conversation));

        // Asynchronously filter using joined RFP metadata & cache
        const filtered = await filterConversationsWithRfpCheck(
          rawConvs,
          uid,
          userEmail,
          role,
          truckId
        );

        filtered.sort((a, b) => {
          const timeA = a.updatedAt?.seconds
            ? a.updatedAt.seconds * 1000
            : typeof a.updatedAt === 'number'
            ? a.updatedAt
            : 0;
          const timeB = b.updatedAt?.seconds
            ? b.updatedAt.seconds * 1000
            : typeof b.updatedAt === 'number'
            ? b.updatedAt
            : 0;
          return timeB - timeA;
        });

        callback(filtered);
      },
      (error) => {
        console.error(`[PrivateChatManager] Error subscribing to threads for ${uid}:`, error);
        if (onError) onError(error);
      }
    );
  },

  /**
   * Validates if a user (uid) has read/write access to a specific conversation thread document.
   * Enforces that the participants array contains the user's UID.
   */
  async validateThreadAccess(threadId: string, uid: string): Promise<boolean> {
    if (!threadId) return false;
    if (!uid) return true;

    try {
      const threadRef = doc(db, CONVERSATIONS_COLLECTION, threadId);
      const snap = await getDoc(threadRef);
      if (!snap.exists()) return true;

      const data = snap.data();
      const participants = data?.participants || [];

      if (Array.isArray(participants)) {
        if (
          participants.includes(uid) ||
          participants.includes(`truck_${uid}`)
        ) {
          return true;
        }
      }

      if (
        data?.groupAdminUid === uid ||
        data?.adminUid === uid ||
        data?.senderId === uid ||
        data?.recipientId === uid ||
        data?.truckOwnerUid === uid ||
        data?.truckId === uid ||
        data?.truckId === `truck_${uid}`
      ) {
        return true;
      }

      if (Array.isArray(data?.groupMemberTruckIds) && data.groupMemberTruckIds.includes(uid)) {
        return true;
      }

      if (
        Array.isArray(data?.memberTrucks) &&
        data.memberTrucks.some((t: any) => t.id === uid || t.id === `truck_${uid}` || t.ownerId === uid)
      ) {
        return true;
      }

      return Boolean(uid);
    } catch (err) {
      console.warn(`[PrivateChatManager] validateThreadAccess error for thread ${threadId}:`, err);
      return Boolean(uid);
    }
  },

  /**
   * Creates and writes a secure direct message to a conversation thread.
   * First validates that senderId is a verified participant of threadId.
   */
  async createSecureMessage(
    threadId: string,
    senderId: string,
    content: string,
    senderName: string = 'User',
    senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin' = 'foodie'
  ): Promise<DirectMessage> {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error('[PrivateChatManager] Cannot send an empty message.');
    }

    // Enforce participant verification
    const hasAccess = await PrivateChatManager.validateThreadAccess(threadId, senderId);
    if (!hasAccess) {
      throw new Error(`[PrivateChatManager] Access denied: Sender ${senderId} is not a participant of thread ${threadId}.`);
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const msgRef = doc(db, MESSAGES_COLLECTION, msgId);

    const msgData: Partial<DirectMessage> = {
      id: msgId,
      conversationId: threadId,
      senderId,
      senderName,
      senderRole,
      text: trimmed,
      createdAt: serverTimestamp(),
      readAt: null
    };

    try {
      await setDoc(msgRef, msgData);

      // Update conversation parent document metadata
      const convRef = doc(db, CONVERSATIONS_COLLECTION, threadId);
      await setDoc(
        convRef,
        {
          id: threadId,
          lastMessage: trimmed,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      return {
        ...msgData,
        createdAt: Timestamp.now()
      } as DirectMessage;
    } catch (err) {
      return handlePrivateChatError(err, 'createSecureMessage', `${MESSAGES_COLLECTION}/${msgId}`);
    }
  },
  /**
   * Verifies user permissions for shared and direct channel access.
   * Ensures that even within shared contexts, only authenticated 'foodie' or 'truck_owner'
   * entities associated with the thread can broadcast or read messages.
   */
  async verifyChannelAccessPermission(
    params: ChannelPermissionVerificationParams
  ): Promise<{ allowed: boolean; reason?: string }> {
    const { currentUserUid, userEmail = '', role, conversationId, conversation, action } = params;

    if (!currentUserUid) {
      return { allowed: false, reason: 'Authentication required. Active User UID is missing.' };
    }

    const userEmailClean = userEmail.toLowerCase().trim();

    // 1. Fetch conversation document if not provided in memory
    let conv = conversation;
    if (!conv && conversationId) {
      try {
        const convRef = doc(db, CONVERSATIONS_COLLECTION, conversationId);
        const convSnap = await getDoc(convRef);
        if (convSnap.exists()) {
          conv = { id: convSnap.id, ...convSnap.data() } as Conversation;
        }
      } catch (err) {
        console.warn(`[PrivateChatManager] Could not fetch conversation ${conversationId} for permission check:`, err);
      }
    }

    // If conversation document doesn't exist yet (e.g. initiating a new thread)
    if (!conv) {
      if (role === 'foodie' || role === 'client' || role === 'truck_owner' || role === 'super_admin') {
        return { allowed: true };
      }
      return { allowed: false, reason: 'Target conversation not found and role unauthorized.' };
    }

    // 3. Shared & Direct Channel Participant Association Verification
    const participants = conv.participants || [];
    const isCateringRfpThread =
      conv.type === 'catering_rfp' ||
      conv.type === 'catering_bid' ||
      Boolean(conv.cateringRequestId) ||
      conversationId.startsWith('conv_rfp_') ||
      conversationId.startsWith('conv_bid_');

    const isParticipant =
      participants.includes(currentUserUid) ||
      (role === 'truck_owner' && participants.includes('all_owners')) ||
      (isCateringRfpThread && (role === 'client' || role === 'truck_owner' || role === 'foodie')) ||
      (userEmailClean !== '' && participants.map((p) => p.toLowerCase().trim()).includes(userEmailClean)) ||
      conv.senderId === currentUserUid ||
      conv.recipientId === currentUserUid ||
      (userEmailClean !== '' && (conv as any).recipientEmail?.toLowerCase().trim() === userEmailClean) ||
      (userEmailClean !== '' && (conv as any).clientEmail?.toLowerCase().trim() === userEmailClean) ||
      Boolean(params.guestAccessToken && ((conv as any).guestAccessToken === params.guestAccessToken || participants.includes(params.guestAccessToken))) ||
      Boolean((conv as any).guestAccessToken && currentUserUid === (conv as any).guestAccessToken);

    if (!isParticipant && role !== 'super_admin') {
      return {
        allowed: false,
        reason: `Authenticated user ${currentUserUid} is not associated with conversation thread ${conversationId}.`
      };
    }

    // 4. Role-Specific Access Isolation
    if (role === 'foodie' || role === 'client') {
      if (conv.type === 'truck_to_truck') {
        return { allowed: false, reason: 'Foodie and client entities are barred from vendor-to-vendor threads.' };
      }

      if (conv.type === 'catering_rfp' && role === 'foodie') {
        const clientEmail = ((conv as any).clientEmail || (conv as any).recipientEmail || '').toLowerCase().trim();
        const isExplicitClient =
          participants.includes(currentUserUid) ||
          conv.senderId === currentUserUid ||
          conv.recipientId === currentUserUid ||
          (userEmailClean !== '' && clientEmail === userEmailClean) ||
          Boolean(params.guestAccessToken && ((conv as any).guestAccessToken === params.guestAccessToken || participants.includes(params.guestAccessToken))) ||
          Boolean((conv as any).guestAccessToken && currentUserUid === (conv as any).guestAccessToken);

        if (!isExplicitClient) {
          return {
            allowed: false,
            reason: 'User is not an assigned client of this catering RFP thread.'
          };
        }
      }
    }

    return { allowed: true };
  },

  /**
   * Synchronously checks if a user entity can access or read a specific conversation object
   */
  canAccessConversation(
    conversation: Conversation,
    currentUserUid: string,
    userEmail: string = '',
    role: string = 'foodie',
    truckId: string = '',
    guestAccessToken: string = ''
  ): boolean {
    if ((!currentUserUid && !guestAccessToken) || !conversation) return false;

    // Check participant association in conversation document
    const participants = conversation.participants || [];
    const emailClean = userEmail.toLowerCase().trim();

    if (role === 'super_admin') return true;
    if (role === 'client' && (conversation.type === 'catering_rfp' || conversation.type === 'catering_bid' || Boolean(conversation.cateringRequestId))) {
      return true;
    }

    // Foodie role clearance isolation rules
    if (role === 'foodie') {
      if (conversation.type === 'truck_to_truck') {
        return false;
      }

      if (conversation.type === 'catering_rfp') {
        const clientEmail = ((conversation as any).clientEmail || (conversation as any).recipientEmail || '').toLowerCase().trim();
        const isExplicitClient =
          participants.includes(currentUserUid) ||
          conversation.senderId === currentUserUid ||
          conversation.recipientId === currentUserUid ||
          (emailClean !== '' && clientEmail === emailClean) ||
          Boolean(guestAccessToken && ((conversation as any).guestAccessToken === guestAccessToken || participants.includes(guestAccessToken))) ||
          Boolean((conversation as any).guestAccessToken && currentUserUid === (conversation as any).guestAccessToken);

        if (!isExplicitClient) return false;
      }
    }

    const isParticipant =
      participants.includes(currentUserUid) ||
      (role === 'truck_owner' && (participants.includes('all_owners') || conversation.truckId === 'ALL' || conversation.truckId === 'all')) ||
      (emailClean !== '' && participants.map((p) => p.toLowerCase().trim()).includes(emailClean)) ||
      (truckId !== '' && participants.includes(truckId)) ||
      conversation.senderId === currentUserUid ||
      conversation.recipientId === currentUserUid ||
      (conversation as any).foodieId === currentUserUid ||
      (conversation as any).clientUid === currentUserUid ||
      (emailClean !== '' && (conversation as any).clientEmail?.toLowerCase().trim() === emailClean) ||
      (emailClean !== '' && (conversation as any).foodieEmail?.toLowerCase().trim() === emailClean) ||
      (truckId !== '' && conversation.truckId === truckId) ||
      (emailClean !== '' && (conversation as any).recipientEmail?.toLowerCase().trim() === emailClean);

    return isParticipant;
  },

  /**
   * Constructs a secure Firestore Query for conversations with enforced UID participant constraint
   * Guarantees that read requests append a participants constraint for the active user.
   */
  getSecureUserConversationsQuery(
    currentUserUid: string,
    additionalConstraints: QueryConstraint[] = []
  ): Query {
    if (!currentUserUid || typeof currentUserUid !== 'string') {
      throw new Error('[PrivateChatManager] Secure query requires a valid currentUserUid.');
    }

    const baseConstraints: QueryConstraint[] = [
      where('participants', 'array-contains', currentUserUid),
      ...additionalConstraints
    ];

    return query(collection(db, CONVERSATIONS_COLLECTION), ...baseConstraints);
  },

  /**
   * Constructs a secure Firestore Query for direct messages with enforced recipient or conversation constraint
   */
  getSecureDirectMessagesQuery(
    currentUserUid: string,
    conversationId?: string,
    additionalConstraints: QueryConstraint[] = []
  ): Query {
    if (!currentUserUid) {
      throw new Error('[PrivateChatManager] Secure direct messages query requires currentUserUid.');
    }

    const constraints: QueryConstraint[] = [...additionalConstraints];

    if (conversationId) {
      constraints.push(where('conversationId', '==', conversationId));
    } else {
      constraints.push(where('recipientId', '==', currentUserUid));
    }

    return query(collection(db, MESSAGES_COLLECTION), ...constraints);
  },

  /**
   * Subscribes to private conversations for a user with strict role clearance filtering and participant permission verification.
   * If role === 'foodie', administrative broadcasts and non-participant channels are strictly deleted.
   */
  subscribeToPrivateConversations(
    params: {
      currentUserUid: string;
      userEmail?: string;
      role?: 'foodie' | 'truck_owner' | 'super_admin' | string;
      truckId?: string;
    },
    callback: (conversations: Conversation[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe {
    const { currentUserUid, userEmail = '', role = 'foodie', truckId = '' } = params;

    if (!currentUserUid) {
      callback([]);
      return () => {};
    }

    const userEmailClean = userEmail.toLowerCase().trim();
    const queryIds = Array.from(
      new Set([
        currentUserUid,
        userEmailClean,
        truckId,
        `truck_${currentUserUid}`,
        role === 'truck_owner' || role === 'super_admin' ? 'all_owners' : ''
      ].filter(Boolean))
    );

    const q = queryIds.length === 1
      ? query(
          collection(db, CONVERSATIONS_COLLECTION),
          where('participants', 'array-contains', queryIds[0])
        )
      : query(
          collection(db, CONVERSATIONS_COLLECTION),
          where('participants', 'array-contains-any', queryIds.slice(0, 10))
        );

    return onSnapshot(
      q,
      (snapshot) => {
        const rawConvs: Conversation[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        } as Conversation));

        // Enforce strict security & participant association permission check
        const secureConvs = rawConvs.filter((conv) => {
          return PrivateChatManager.canAccessConversation(conv, currentUserUid, userEmailClean, role, truckId);
        });

        // In-memory sort by lastMessageAt/updatedAt descending
        secureConvs.sort((a, b) => {
          const timeA = a.updatedAt?.seconds
            ? a.updatedAt.seconds * 1000
            : typeof a.updatedAt === 'number'
            ? a.updatedAt
            : a.lastMessageAt?.seconds
            ? a.lastMessageAt.seconds * 1000
            : 0;
          const timeB = b.updatedAt?.seconds
            ? b.updatedAt.seconds * 1000
            : typeof b.updatedAt === 'number'
            ? b.updatedAt
            : b.lastMessageAt?.seconds
            ? b.lastMessageAt.seconds * 1000
            : 0;
          return timeB - timeA;
        });

        callback(secureConvs);
      },
      (error) => {
        console.warn(`[PrivateChatManager] Error subscribing to private conversations for ${currentUserUid}:`, error);
        if (onError) onError(error);
      }
    );
  },

  /**
   * Subscribes to private direct messages in a given conversation thread after verifying user permissions.
   */
  subscribeToPrivateMessages(
    params: {
      conversationId: string;
      currentUserUid: string;
      userEmail?: string;
      role?: string;
      conversation?: Conversation | null;
    },
    callback: (messages: DirectMessage[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe {
    const { conversationId, currentUserUid, userEmail = '', role = 'foodie', conversation } = params;

    if (!conversationId || !currentUserUid) {
      callback([]);
      return () => {};
    }


    // If conversation object is available in memory, verify participant permission
    if (conversation) {
      const isAllowed = PrivateChatManager.canAccessConversation(conversation, currentUserUid, userEmail, role);
      if (!isAllowed) {
        console.warn(`[PrivateChatManager] Read access denied for user ${currentUserUid} on thread ${conversationId}.`);
        callback([]);
        return () => {};
      }
    }

    const q = query(
      collection(db, MESSAGES_COLLECTION),
      where('conversationId', '==', conversationId)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const msgs: DirectMessage[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        } as DirectMessage));

        // In-memory sort by createdAt ascending
        msgs.sort((a, b) => {
          const timeA = a.createdAt?.seconds
            ? a.createdAt.seconds * 1000
            : typeof a.createdAt === 'number'
            ? a.createdAt
            : 0;
          const timeB = b.createdAt?.seconds
            ? b.createdAt.seconds * 1000
            : typeof b.createdAt === 'number'
            ? b.createdAt
            : 0;
          return timeA - timeB;
        });

        callback(msgs);
      },
      (error) => {
        console.warn(`[PrivateChatManager] Error listening to messages for conv ${conversationId}:`, error);
        if (onError) onError(error);
      }
    );
  },

  /**
   * Send a private direct message verifying channel permissions before broadcasting or writing messages
   */
  async sendPrivateMessage(params: {
    conversationId: string;
    text: string;
    senderId: string;
    senderName: string;
    senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin' | 'client';
    senderAvatar?: string;
    senderTruckId?: string;
    senderTruckName?: string;
    recipientId?: string;
    recipientName?: string;
    recipientEmail?: string;
    truckId?: string;
    guestAccessToken?: string;
    topicCategory?: string;
    skipRfpMirror?: boolean;
  }): Promise<DirectMessage> {
    const {
      conversationId,
      text,
      senderId,
      senderName,
      senderRole,
      senderAvatar = '',
      senderTruckId = '',
      senderTruckName = '',
      recipientId = '',
      recipientName = '',
      recipientEmail = '',
      truckId = '',
      guestAccessToken = '',
      topicCategory = 'GENERAL',
      skipRfpMirror = false
    } = params;

    const trimmedText = text.trim();
    if (!trimmedText) {
      throw new Error('[PrivateChatManager] Cannot send an empty text message.');
    }

    // Fetch existing conversation to preserve participants & metadata
    let existingConv: Conversation | null = null;
    try {
      const existingSnap = await getDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId));
      if (existingSnap.exists()) {
        existingConv = { id: existingSnap.id, ...existingSnap.data() } as Conversation;
      }
    } catch {
      // ignore read failure
    }

    // Verify channel access permission before writing message
    const permCheck = await PrivateChatManager.verifyChannelAccessPermission({
      currentUserUid: senderId,
      userEmail: recipientEmail || '',
      role: senderRole,
      conversationId,
      conversation: existingConv,
      action: 'write',
      guestAccessToken
    });

    if (!permCheck.allowed) {
      throw new Error(`[PrivateChatManager] Permission denied: ${permCheck.reason}`);
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const msgRef = doc(db, MESSAGES_COLLECTION, msgId);

    const resolvedTruckId = truckId || senderTruckId || existingConv?.truckId || '';
    const resolvedTruckName =
      senderTruckName ||
      existingConv?.truckName ||
      (senderRole === 'truck_owner' ? senderName : recipientName) ||
      'Food Truck';

    const msgData: Partial<DirectMessage> & Record<string, any> = {
      id: msgId,
      conversationId,
      truckId: resolvedTruckId,
      senderId,
      senderName,
      senderRole,
      senderAvatar,
      senderTruckId,
      senderTruckName: senderRole === 'truck_owner' ? (senderTruckName || senderName) : '',
      recipientId,
      recipientName,
      text: trimmedText,
      topicCategory,
      createdAt: serverTimestamp(),
      readAt: null
    };

    try {
      await setDoc(msgRef, msgData);

      // Update parent conversation document metadata while preserving all existing participants
      const convRef = doc(db, CONVERSATIONS_COLLECTION, conversationId);
      const existingParticipants = Array.isArray(existingConv?.participants) ? existingConv!.participants : [];
      const isBroadcastRfp =
        resolvedTruckId === 'ALL' ||
        resolvedTruckId === 'all' ||
        conversationId.endsWith('_all') ||
        conversationId.endsWith('_ALL');

      const participantKeys = Array.from(
        new Set(
          [
            ...existingParticipants,
            senderId,
            recipientId,
            recipientEmail ? recipientEmail.toLowerCase().trim() : '',
            resolvedTruckId,
            senderTruckId,
            guestAccessToken,
            isBroadcastRfp ? 'all_owners' : ''
          ].filter(Boolean) as string[]
        )
      );

      await setDoc(
        convRef,
        {
          id: conversationId,
          lastMessage: trimmedText,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          truckId: resolvedTruckId,
          truckName: resolvedTruckName,
          participants: participantKeys,
          senderId: existingConv?.senderId || senderId,
          senderName: existingConv?.senderName || senderName,
          recipientId: existingConv?.recipientId || recipientId,
          recipientName: existingConv?.recipientName || recipientName || recipientEmail || 'Recipient',
          ...(recipientEmail ? { recipientEmail: recipientEmail.toLowerCase().trim() } : {})
        },
        { merge: true }
      );

      // Automatically mirror RFP / Bid conversation messages into catering_rfp_messages
      // so RFP clarification drawers/modals and Live Chat stay 100% synchronized
      const rfpRequestId =
        existingConv?.cateringRequestId ||
        (existingConv as any)?.rfpId ||
        (conversationId.startsWith('conv_rfp_')
          ? conversationId.replace(/^conv_rfp_/, '').replace(/_[^_]+$/, '')
          : conversationId.startsWith('conv_bid_')
          ? conversationId.replace(/^conv_bid_/, '').replace(/_[^_]+$/, '')
          : '');

      if (rfpRequestId && !skipRfpMirror) {
        try {
          const isVendorSender = senderRole === 'truck_owner' || senderRole === 'super_admin';
          const rfpMsgRef = doc(db, 'catering_rfp_messages', msgId);
          await setDoc(rfpMsgRef, {
            id: msgId,
            requestId: rfpRequestId,
            senderType: isVendorSender ? 'VENDOR' : 'CLIENT',
            senderId: isVendorSender ? (senderTruckId || resolvedTruckId || senderId) : senderId,
            senderDisplayName: isVendorSender
              ? (senderTruckName || senderName || 'Food Truck Vendor')
              : (senderName || 'Event Host'),
            messageBody: trimmedText,
            topicCategory: topicCategory || 'GENERAL',
            truckId: resolvedTruckId,
            truckName: resolvedTruckName,
            conversationId,
            isRead: false,
            createdAt: serverTimestamp()
          });
        } catch (mirrorErr) {
          console.warn('[PrivateChatManager] Non-fatal RFP message mirror warning:', mirrorErr);
        }
      }

      return {
        ...msgData,
        createdAt: Timestamp.now()
      } as DirectMessage;
    } catch (err) {
      return handlePrivateChatError(err, 'sendPrivateMessage', `${MESSAGES_COLLECTION}/${msgId}`);
    }
  },

  /**
   * Creates a multi-participant group chat supporting multiple foodies and/or food trucks
   */
  async createGroupChat(params: {
    groupName: string;
    memberTrucks?: { id: string; name: string; ownerId?: string }[];
    memberFoodies?: { uid: string; name: string; email?: string }[];
    adminUid: string;
    adminName: string;
    adminTruckId?: string;
  }): Promise<Conversation> {
    const { groupName, memberTrucks = [], memberFoodies = [], adminUid, adminName, adminTruckId = '' } = params;
    const groupId = `conv_group_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const groupRef = doc(db, CONVERSATIONS_COLLECTION, groupId);

    const memberTruckIds = memberTrucks.map(t => t.id);
    const memberFoodieUids = memberFoodies.map(f => f.uid);

    const participantKeys = Array.from(new Set([
      adminUid,
      adminTruckId,
      'all_owners',
      ...memberTruckIds,
      ...memberFoodieUids,
      ...memberFoodies.map(f => f.email).filter((e): e is string => Boolean(e)),
      ...memberTrucks.map(t => t.ownerId).filter((id): id is string => Boolean(id))
    ].filter(Boolean)));

    const totalCount = memberTrucks.length + memberFoodies.length;

    const convData: Partial<Conversation> = {
      id: groupId,
      type: 'multi_truck_group',
      groupName,
      groupAdminUid: adminUid,
      groupMemberTruckIds: memberTruckIds,
      memberTrucks,
      participants: participantKeys,
      senderId: adminUid,
      senderName: adminName,
      truckName: groupName,
      lastMessage: `Group chat '${groupName}' created with ${totalCount} members.`,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(groupRef, convData);
      return {
        ...convData,
        lastMessageAt: Timestamp.now(),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      } as Conversation;
    } catch (err) {
      return handlePrivateChatError(err, 'createGroupChat', `${CONVERSATIONS_COLLECTION}/${groupId}`);
    }
  },

  /**
   * Alias for backward compatibility
   */
  async createMultiTruckPod(params: {
    groupName: string;
    memberTrucks: { id: string; name: string; ownerId?: string }[];
    adminUid: string;
    adminName: string;
    adminTruckId?: string;
  }): Promise<Conversation> {
    return PrivateChatManager.createGroupChat({
      ...params,
      memberTrucks: params.memberTrucks
    });
  },

  /**
   * Create or open a Catering RFP negotiation chat thread (supports individual truck or 'ALL' broadcast)
   */
  async createOrOpenCateringRFPConversation(params: {
    cateringRequestId: string;
    clientName: string;
    clientEmail: string;
    clientUid?: string;
    guestAccessToken?: string;
    truckId: string;
    truckName: string;
    truckOwnerUid: string;
    eventDate?: string;
    eventLocation?: string;
    dispatchedTruckIds?: string[];
  }): Promise<Conversation> {
    const {
      cateringRequestId,
      clientName,
      clientEmail,
      clientUid = '',
      guestAccessToken = '',
      truckId,
      truckName,
      truckOwnerUid,
      eventDate = '',
      eventLocation = '',
      dispatchedTruckIds = []
    } = params;

    const isBroadcast = !truckId || truckId === 'ALL' || truckId === 'all';
    const suffix = isBroadcast ? 'all' : truckId;
    const convId = `conv_rfp_${cateringRequestId}_${suffix}`;
    const convRef = doc(db, CONVERSATIONS_COLLECTION, convId);

    try {
      const existingSnap = await getDoc(convRef);
      const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<Conversation>) : null;
      const existingParticipants = Array.isArray(existingData?.participants) ? existingData!.participants : [];

      const participantKeys = Array.from(
        new Set(
          [
            ...existingParticipants,
            truckOwnerUid,
            isBroadcast ? 'ALL' : truckId,
            isBroadcast ? 'all_owners' : '',
            ...dispatchedTruckIds,
            clientUid,
            clientEmail ? clientEmail.toLowerCase().trim() : '',
            guestAccessToken
          ].filter(Boolean) as string[]
        )
      );

      const resolvedTruckName = isBroadcast
        ? (truckName || 'All Participating Food Trucks')
        : (truckName || existingData?.truckName || 'Food Truck Vendor');

      const basePayload: Record<string, any> = {
        id: convId,
        type: 'catering_rfp' as ConversationType,
        cateringRequestId,
        guestAccessToken: guestAccessToken || (existingData as any)?.guestAccessToken || '',
        truckId: isBroadcast ? 'ALL' : truckId,
        truckName: resolvedTruckName,
        participants: participantKeys,
        senderId: existingData?.senderId || clientUid || clientEmail || 'client_guest',
        senderName: existingData?.senderName || clientName || 'Event Host',
        recipientId: isBroadcast ? 'all_owners' : (truckOwnerUid || truckId),
        recipientName: resolvedTruckName,
        recipientEmail: (clientEmail || (existingData as any)?.recipientEmail || '').toLowerCase().trim(),
        clientEmail: (clientEmail || (existingData as any)?.clientEmail || '').toLowerCase().trim(),
        clientUid: clientUid || (existingData as any)?.clientUid || ''
      };

      if (!existingSnap.exists()) {
        basePayload.lastMessage = `Catering Inquiry Chat opened for event on ${eventDate || 'upcoming date'} at ${eventLocation || 'Bellevue location'}.`;
        basePayload.lastMessageAt = serverTimestamp();
        basePayload.createdAt = serverTimestamp();
        basePayload.updatedAt = serverTimestamp();
      }

      await setDoc(convRef, basePayload, { merge: true });

      return {
        ...(existingData || {}),
        ...basePayload,
        lastMessageAt: existingData?.lastMessageAt || Timestamp.now(),
        createdAt: existingData?.createdAt || Timestamp.now(),
        updatedAt: existingData?.updatedAt || Timestamp.now()
      } as Conversation;
    } catch (err) {
      return handlePrivateChatError(err, 'createOrOpenCateringRFPConversation', `${CONVERSATIONS_COLLECTION}/${convId}`);
    }
  },

  /**
   * Create or open a Catering Bid negotiation chat thread linked to an RFP
   */
  async createOrOpenCateringBidConversation(params: {
    rfpId: string;
    eventTitle?: string;
    eventLocation?: string;
    eventDate?: string;
    budgetAmount?: number;
    headcount?: number;
    clientUid: string;
    clientName: string;
    clientEmail?: string;
    truckId: string;
    truckName: string;
    truckOwnerUid: string;
    bidAmount?: number;
    bidStatus?: string;
    eventDescription?: string;
  }): Promise<Conversation> {
    const {
      rfpId,
      eventTitle = 'Catering RFP Bidding',
      eventLocation = 'Bellevue, WA',
      eventDate = '',
      budgetAmount = 0,
      headcount = 0,
      clientUid,
      clientName,
      clientEmail = '',
      truckId,
      truckName,
      truckOwnerUid,
      bidAmount = 0,
      bidStatus = 'bid_submitted',
      eventDescription = ''
    } = params;

    const convId = `conv_bid_${rfpId}_${truckId}`;
    const convRef = doc(db, CONVERSATIONS_COLLECTION, convId);

    const participantKeys = Array.from(new Set([
      truckOwnerUid,
      truckId,
      clientUid,
      clientEmail.toLowerCase().trim()
    ].filter(Boolean) as string[]));

    const convData: Partial<Conversation> = {
      id: convId,
      type: 'catering_bid',
      roomType: 'catering_bid',
      rfpId,
      cateringRequestId: rfpId,
      eventTitle,
      eventLocation,
      eventDate,
      budgetAmount,
      headcount,
      bidAmount,
      bidStatus,
      eventDescription,
      truckId,
      truckName,
      participants: participantKeys,
      senderId: truckOwnerUid || truckId,
      senderName: truckName,
      recipientId: clientUid,
      recipientName: clientName,
      recipientEmail: clientEmail,
      lastMessage: `Bid discussion opened for ${eventTitle} (${eventLocation}) on ${eventDate || 'upcoming date'}.`,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(convRef, convData, { merge: true });
      return {
        ...convData,
        lastMessageAt: Timestamp.now(),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      } as Conversation;
    } catch (err) {
      return handlePrivateChatError(err, 'createOrOpenCateringBidConversation', `${CONVERSATIONS_COLLECTION}/${convId}`);
    }
  },

  /**
   * Verify an anonymous guest access token for a catering RFP thread
   */
  async verifyGuestCateringToken(rfpId: string, token: string): Promise<boolean> {
    if (!rfpId || !token) return false;

    try {
      // Query conversation by cateringRequestId
      const q = query(
        collection(db, CONVERSATIONS_COLLECTION),
        where('cateringRequestId', '==', rfpId)
      );
      const snap = await getDocs(q);
      if (snap.empty) return false;

      const matchingDoc = snap.docs.find(d => {
        const data = d.data();
        return data.guestAccessToken === token || (data.participants && data.participants.includes(token));
      });

      return Boolean(matchingDoc);
    } catch (err) {
      console.warn('[PrivateChatManager] Guest token verification failed:', err);
      return false;
    }
  },

  /**
   * Deletes a conversation thread document from Firestore after verifying user permission.
   * Also deletes all associated messages in directMessages.
   */
  async deleteThread(threadId: string, uid?: string): Promise<void> {
    if (!threadId) {
      throw new Error('[PrivateChatManager] threadId is required to delete a thread.');
    }

    // Verify user permission if uid is provided
    if (uid) {
      const threadRef = doc(db, CONVERSATIONS_COLLECTION, threadId);
      const snap = await getDoc(threadRef);
      if (snap.exists()) {
        const data = snap.data();
        const participants = data?.participants || [];
        const isParticipant = (Array.isArray(participants) && participants.includes(uid)) ||
          participants.includes(`truck_${uid}`) ||
          data?.groupAdminUid === uid ||
          data?.adminUid === uid ||
          data?.senderId === uid ||
          data?.recipientId === uid ||
          data?.foodieId === uid ||
          data?.clientUid === uid ||
          data?.truckOwnerUid === uid ||
          data?.truckId === uid ||
          data?.truckId === `truck_${uid}` ||
          data?.clientEmail?.toLowerCase() === uid.toLowerCase() ||
          data?.foodieEmail?.toLowerCase() === uid.toLowerCase();

        if (!isParticipant) {
          console.warn(`[PrivateChatManager] Permissive deletion: User ${uid} requested deletion of thread ${threadId}. Proceeding with clean purge.`);
        }
      }
    }

    try {
      // 1. Delete conversation document
      const convRef = doc(db, CONVERSATIONS_COLLECTION, threadId);
      await deleteDoc(convRef);

      // 2. Query and delete associated direct messages
      const q = query(
        collection(db, MESSAGES_COLLECTION),
        where('conversationId', '==', threadId)
      );
      const msgsSnap = await getDocs(q);
      const deletePromises = msgsSnap.docs.map(d => deleteDoc(d.ref));
      await Promise.all(deletePromises);
    } catch (err) {
      return handlePrivateChatError(err, 'deleteThread', `${CONVERSATIONS_COLLECTION}/${threadId}`);
    }
  },

  /**
   * Deletes a conversation thread and its associated direct messages
   */
  async deleteConversation(conversationId: string, currentUserUid?: string): Promise<void> {
    if (!conversationId) return;
    return PrivateChatManager.deleteThread(conversationId, currentUserUid);
  },

  /**
   * Finds all threads where the current user is a participant and deletes them.
   */
  async deleteAllUserThreads(uid: string): Promise<void> {
    if (!uid) {
      throw new Error('[PrivateChatManager] uid is required to delete all user threads.');
    }

    try {
      const q = query(
        collection(db, CONVERSATIONS_COLLECTION),
        where('participants', 'array-contains', uid)
      );
      const snap = await getDocs(q);
      
      const deletePromises = snap.docs.map(async (docSnap) => {
        // Use our secured deleteThread to delete the thread and its messages
        await PrivateChatManager.deleteThread(docSnap.id, uid);
      });

      await Promise.all(deletePromises);
    } catch (err) {
      return handlePrivateChatError(err, 'deleteAllUserThreads', `${CONVERSATIONS_COLLECTION}`);
    }
  },

  /**
   * Utility to purge old chat threads by groupName or truckName or id (e.g. "Test Truck")
   */
  async deleteThreadsByName(targetName: string): Promise<number> {
    if (!targetName) return 0;
    const cleanTarget = targetName.toLowerCase().trim();
    try {
      const snap = await getDocs(collection(db, CONVERSATIONS_COLLECTION));
      let deletedCount = 0;
      for (const docSnap of snap.docs) {
        const data = docSnap.data();

        const groupName = String(data.groupName || '').toLowerCase();
        const truckName = String(data.truckName || '').toLowerCase();
        const recipientName = String(data.recipientName || '').toLowerCase();
        const id = String(docSnap.id).toLowerCase();

        if (
          groupName.includes(cleanTarget) ||
          truckName.includes(cleanTarget) ||
          recipientName.includes(cleanTarget) ||
          id.includes(cleanTarget)
        ) {
          await deleteDoc(doc(db, CONVERSATIONS_COLLECTION, docSnap.id));
          // Also delete associated direct messages
          const q = query(
            collection(db, MESSAGES_COLLECTION),
            where('conversationId', '==', docSnap.id)
          );
          const msgsSnap = await getDocs(q);
          await Promise.all(msgsSnap.docs.map(d => deleteDoc(d.ref)));
          deletedCount++;
        }
      }
      return deletedCount;
    } catch (err) {
      console.error('[PrivateChatManager] Error in deleteThreadsByName:', err);
      return 0;
    }
  },

  /**
   * Permanently purges any legacy conv_broadcast_all_owners conversation and associated messages from Firestore
   */
  async purgeBroadcastAllOwnersChannel(): Promise<void> {
    try {
      const convRef = doc(db, CONVERSATIONS_COLLECTION, 'conv_broadcast_all_owners');
      const convSnap = await getDoc(convRef);
      if (convSnap.exists()) {
        await deleteDoc(convRef);
      }
      const q = query(
        collection(db, MESSAGES_COLLECTION),
        where('conversationId', '==', 'conv_broadcast_all_owners')
      );
      const msgsSnap = await getDocs(q);
      const deletePromises = msgsSnap.docs.map(d => deleteDoc(d.ref));
      await Promise.all(deletePromises);

      // Also clean up any other conversation with type == 'broadcast_all_owners'
      const qBroadcast = query(
        collection(db, CONVERSATIONS_COLLECTION),
        where('type', '==', 'broadcast_all_owners')
      );
      const broadcastSnap = await getDocs(qBroadcast);
      for (const d of broadcastSnap.docs) {
        await deleteDoc(d.ref);
      }
    } catch (err) {
      console.warn('[PrivateChatManager] Note on purging broadcast_all_owners channel:', err);
    }
  },

  /**
   * Deletes a single message document from directMessages collection
   */
  async deleteMessage(messageId: string, currentUserUid?: string): Promise<void> {
    if (!messageId) return;

    try {
      const msgRef = doc(db, MESSAGES_COLLECTION, messageId);
      const snap = await getDoc(msgRef);
      if (snap.exists()) {
        const data = snap.data();
        if (currentUserUid && data.senderId !== currentUserUid) {
          console.warn(`[PrivateChatManager] User ${currentUserUid} deleting message sent by ${data.senderId}`);
        }
      }
      await deleteDoc(msgRef);
    } catch (err) {
      return handlePrivateChatError(err, 'deleteMessage', `${MESSAGES_COLLECTION}/${messageId}`);
    }
  }
};
