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
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { Conversation, DirectMessage, ConversationType } from '../types';
import { notificationService } from './notificationService';

const CONVERSATIONS_COLLECTION = 'conversations';
const MESSAGES_COLLECTION = 'directMessages';

export function handleFirestoreError(error: unknown, operation: string, path: string): never {
  console.error(`Firestore ${operation} error at ${path}:`, error);
  const errObj = {
    error: 'Missing or insufficient permissions',
    operation,
    path,
    rawError: error instanceof Error ? error.message : String(error)
  };
  throw new Error(JSON.stringify(errObj));
}

// In-memory set of message IDs marked as read to prevent redundant write cycles
const markedReadMsgIds = new Set<string>();

export const messagingService = {
  /**
   * Helper to derive a deterministic conversation ID for direct chats
   */
  getConversationId(participantA: string, participantB: string, type: ConversationType = 'user_to_truck'): string {
    const cleanA = (participantA || 'a').toLowerCase().trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
    const cleanB = (participantB || 'b').toLowerCase().trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
    const sorted = [cleanA, cleanB].sort();
    return `conv_${type}_${sorted[0]}_${sorted[1]}`;
  },

  /**
   * Helper to derive deterministic conversation ID between a specific foodie and food truck
   */
  getDirectFoodieConversationId(foodieIdentifier: string, truckIdOrOwnerId: string): string {
    const cleanFoodie = (foodieIdentifier || 'foodie').toLowerCase().trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
    const cleanTruck = (truckIdOrOwnerId || 'truck').toLowerCase().trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
    const sorted = [cleanFoodie, cleanTruck].sort();
    return `conv_user_to_truck_${sorted[0]}_${sorted[1]}`;
  },

  /**
   * Get existing conversation or return a memory representation without creating unnecessary idle writes
   */
  async getOrCreateConversation(params: {
    type: ConversationType;
    senderId: string;
    senderName: string;
    senderRole: string;
    recipientId?: string;
    recipientName?: string;
    truckId?: string;
    truckName?: string;
    recipientTruckId?: string;
  }): Promise<Conversation> {
    const {
      type,
      senderId,
      senderName,
      senderRole,
      recipientId = 'truck_owner',
      recipientName = 'Truck Owner',
      truckId,
      truckName,
      recipientTruckId
    } = params;

    const convId = this.getConversationId(senderId, truckId || recipientId, type);

    const convRef = doc(db, CONVERSATIONS_COLLECTION, convId);

    try {
      const snap = await getDoc(convRef);
      if (snap.exists()) {
        const data = snap.data();
        return {
          id: snap.id,
          ...data
        } as Conversation;
      }

      const participants = Array.from(new Set([senderId, recipientId, truckId].filter(Boolean) as string[]));

      // Return in-memory conversation object without triggering automated Firestore writes
      return {
        id: convId,
        type,
        truckId: truckId || '',
        truckName: truckName || 'Food Truck',
        participants,
        participantNames: {
          [senderId]: senderName,
          [recipientId]: recipientName,
          ...(truckId ? { [truckId]: truckName || 'Truck' } : {})
        },
        senderId,
        senderName,
        senderRole,
        recipientId,
        recipientName,
        recipientTruckId: recipientTruckId || '',
        lastMessage: 'Conversation started',
        lastMessageAt: Timestamp.now(),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      } as Conversation;
    } catch (err) {
      return handleFirestoreError(err, 'getOrCreateConversation', `${CONVERSATIONS_COLLECTION}/${convId}`);
    }
  },

  /**
   * Create or open a real-time direct conversation with a Foodie Follower
   * Ensures document exists in Firestore and participants array contains all target keys
   */
  async createOrOpenDirectFoodieConversation(params: {
    foodieEmail?: string;
    foodieName?: string;
    foodieId?: string;
    foodieAvatar?: string;
    foodieNotes?: string;
    foodieTier?: string;
    favoriteDish?: string;
    truckId: string;
    truckName: string;
    ownerId: string;
    ownerName: string;
  }): Promise<Conversation> {
    const {
      foodieEmail = '',
      foodieName = 'Foodie Follower',
      foodieId = '',
      foodieAvatar = '',
      foodieNotes = '',
      foodieTier = 'loyal_follower',
      favoriteDish = '',
      truckId,
      truckName,
      ownerId,
      ownerName
    } = params;

    const targetIdentifier = (foodieEmail || foodieId || 'foodie').toLowerCase().trim();
    const convId = this.getDirectFoodieConversationId(targetIdentifier, truckId || ownerId);
    const convRef = doc(db, CONVERSATIONS_COLLECTION, convId);

    const targetParticipants = Array.from(new Set([
      ownerId,
      truckId,
      foodieId,
      foodieEmail?.toLowerCase().trim()
    ].filter(Boolean) as string[]));

    try {
      const snap = await getDoc(convRef);
      if (snap.exists()) {
        const existingData = snap.data();
        const mergedParticipants = Array.from(new Set([...(existingData.participants || []), ...targetParticipants]));
        
        await setDoc(convRef, {
          participants: mergedParticipants,
          recipientName: foodieName || existingData.recipientName || 'Foodie Follower',
          recipientEmail: foodieEmail || existingData.recipientEmail || '',
          recipientAvatar: foodieAvatar || existingData.recipientAvatar || '',
          truckName: truckName || existingData.truckName || 'Food Truck',
          updatedAt: serverTimestamp()
        }, { merge: true });

        return {
          id: snap.id,
          ...existingData,
          participants: mergedParticipants,
          recipientName: foodieName || existingData.recipientName || 'Foodie Follower',
          recipientEmail: foodieEmail || existingData.recipientEmail || '',
          recipientAvatar: foodieAvatar || existingData.recipientAvatar || '',
          truckName: truckName || existingData.truckName || 'Food Truck'
        } as unknown as Conversation;
      }

      // Create pristine conversation doc in Firestore
      const newConvData = {
        id: convId,
        type: 'user_to_truck' as ConversationType,
        truckId: truckId || '',
        truckName: truckName || 'Food Truck',
        participants: targetParticipants,
        participantNames: {
          [ownerId]: ownerName,
          ...(truckId ? { [truckId]: truckName } : {}),
          [targetIdentifier]: foodieName
        },
        senderId: ownerId,
        senderName: ownerName,
        senderRole: 'truck_owner',
        recipientId: foodieId || foodieEmail,
        recipientName: foodieName,
        recipientEmail: foodieEmail || '',
        recipientAvatar: foodieAvatar || '',
        recipientTier: foodieTier,
        recipientFavoriteDish: favoriteDish,
        recipientNotes: foodieNotes,
        recipientTruckId: '',
        lastMessage: 'Direct live chat thread opened with foodie follower.',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(convRef, newConvData);

      return {
        ...newConvData,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        lastMessageAt: Timestamp.now()
      } as Conversation;
    } catch (err) {
      return handleFirestoreError(err, 'createOrOpenDirectFoodieConversation', `${CONVERSATIONS_COLLECTION}/${convId}`);
    }
  },

  /**
   * Real-time listener for direct messages in a given conversation ID (Read-only, no index failure)
   */
  subscribeToMessages(
    conversationId: string,
    callback: (messages: DirectMessage[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe {
    const q = query(
      collection(db, MESSAGES_COLLECTION),
      where('conversationId', '==', conversationId)
    );

    return onSnapshot(q, (snapshot) => {
      const msgs: DirectMessage[] = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as DirectMessage));

      // Sort in memory to avoid composite index requirements
      msgs.sort((a, b) => {
        const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (typeof a.createdAt === 'number' ? a.createdAt : 0);
        const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (typeof b.createdAt === 'number' ? b.createdAt : 0);
        return timeA - timeB;
      });

      callback(msgs);
    }, (error) => {
      console.warn(`[messagingService] Notice for conversation ${conversationId}:`, error);
      if (onError) onError(error);
    });
  },

  /**
   * Real-time listener for user's/owner's active conversations (Read-only, in-memory sorted)
   * Supports single string ID or array of IDs (e.g. [ownerUid, truckId, ownerEmail, 'all_owners'])
   */
  subscribeToConversations(participantIdOrIds: string | string[], callback: (conversations: Conversation[]) => void): Unsubscribe {
    const rawIds = Array.isArray(participantIdOrIds) ? participantIdOrIds : [participantIdOrIds];
    const ids = rawIds.map(s => s?.trim()).filter((s): s is string => Boolean(s));

    if (ids.length === 0) {
      callback([]);
      return () => {};
    }

    const q = ids.length === 1
      ? query(
          collection(db, CONVERSATIONS_COLLECTION),
          where('participants', 'array-contains', ids[0])
        )
      : query(
          collection(db, CONVERSATIONS_COLLECTION),
          where('participants', 'array-contains-any', ids.slice(0, 10))
        );

    return onSnapshot(q, (snapshot) => {
      const convs: Conversation[] = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Conversation));

      // Sort in memory descending by updatedAt/lastMessageAt
      convs.sort((a, b) => {
        const timeA = a.updatedAt?.seconds ? a.updatedAt.seconds * 1000 : (typeof a.updatedAt === 'number' ? a.updatedAt : (a.lastMessageAt?.seconds ? a.lastMessageAt.seconds * 1000 : 0));
        const timeB = b.updatedAt?.seconds ? b.updatedAt.seconds * 1000 : (typeof b.updatedAt === 'number' ? b.updatedAt : (b.lastMessageAt?.seconds ? b.lastMessageAt.seconds * 1000 : 0));
        return timeB - timeA;
      });

      callback(convs);
    }, (error) => {
      console.warn(`[messagingService] Notice for participants [${ids.join(', ')}]:`, error);
    });
  },

  /**
   * Send a direct message (User -> Truck Owner, Owner -> Owner, or Owner -> All Owners)
   */
  async sendMessage(params: {
    conversationId: string;
    text: string;
    senderId: string;
    senderName: string;
    senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin';
    senderAvatar?: string;
    senderTruckId?: string;
    senderTruckName?: string;
    recipientId?: string;
    recipientName?: string;
    recipientEmail?: string;
    truckId?: string;
    isBroadcast?: boolean;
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
      isBroadcast = false
    } = params;

    const trimmedText = text.trim();
    if (!trimmedText) {
      throw new Error('Message text cannot be empty.');
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const msgRef = doc(db, MESSAGES_COLLECTION, msgId);

    const msgData: Partial<DirectMessage> = {
      id: msgId,
      conversationId,
      truckId: truckId || senderTruckId || '',
      senderId,
      senderName,
      senderRole,
      senderAvatar,
      senderTruckId,
      senderTruckName,
      recipientId,
      recipientName,
      text: trimmedText,
      isBroadcast,
      createdAt: serverTimestamp(),
      readAt: null
    };

    try {
      // 1. Write the direct message
      await setDoc(msgRef, msgData);

      // 2. Update/upsert conversation metadata in 'conversations'
      const convRef = doc(db, CONVERSATIONS_COLLECTION, conversationId);
      const participantKeys = Array.from(new Set([
        senderId,
        recipientId,
        recipientEmail,
        truckId,
        senderTruckId,
        isBroadcast ? 'all_owners' : null
      ].filter(Boolean) as string[]));

      await setDoc(convRef, {
        id: conversationId,
        lastMessage: trimmedText,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        truckId: truckId || senderTruckId || '',
        truckName: senderTruckName || recipientName || 'Food Truck',
        participants: participantKeys,
        senderId,
        senderName,
        recipientId,
        recipientName: recipientName || recipientEmail || 'Recipient',
        ...(recipientEmail ? { recipientEmail } : {})
      }, { merge: true });

      // 3. Dispatch chat notification to top nav bar NotificationBell window
      const notifTargetRole = senderRole === 'truck_owner' ? 'client' : 'owner';
      const notifTargetId = recipientId || recipientEmail || truckId || 'all';
      const targetLink = senderRole === 'truck_owner' ? '/dashboard/foodie?tab=messages' : '/portal?tab=messenger';

      notificationService.createNotification({
        recipientId: notifTargetId,
        recipientRole: notifTargetRole,
        type: 'chat_message',
        title: `💬 Chat from ${senderName}`,
        message: trimmedText.length > 80 ? `${trimmedText.substring(0, 80)}...` : trimmedText,
        requestId: conversationId,
        linkUrl: targetLink
      }).catch((err) => {
        console.warn('[messagingService] Could not create chat notification:', err);
      });

      return {
        ...msgData,
        createdAt: Timestamp.now()
      } as DirectMessage;
    } catch (err) {
      return handleFirestoreError(err, 'sendMessage', `${MESSAGES_COLLECTION}/${msgId}`);
    }
  },

  /**
   * Mark unread received messages inside a conversation thread as read with strict deduplication
   */
  async markMessagesAsRead(conversationId: string, userId: string): Promise<void> {
    if (!conversationId || !userId) return;
    try {
      const q = query(
        collection(db, MESSAGES_COLLECTION),
        where('conversationId', '==', conversationId),
        where('readAt', '==', null)
      );
      const snapshot = await getDocs(q);
      const unreadDocs = snapshot.docs.filter(docSnap => {
        const data = docSnap.data();
        return data.senderId !== userId && !markedReadMsgIds.has(docSnap.id);
      });

      if (unreadDocs.length === 0) return;

      // Mark locally first to prevent concurrent writes
      unreadDocs.forEach(d => markedReadMsgIds.add(d.id));

      const batchPromises = unreadDocs.map(docSnap => 
        updateDoc(docSnap.ref, { readAt: serverTimestamp() }).catch(err => {
          console.warn(`Could not update readAt for ${docSnap.id}:`, err);
        })
      );
      await Promise.all(batchPromises);
    } catch (err) {
      console.error('Error marking messages as read:', err);
    }
  },

  /**
   * Delete a conversation document and its associated messages
   */
  async deleteConversation(conversationId: string): Promise<void> {
    const convRef = doc(db, CONVERSATIONS_COLLECTION, conversationId);
    try {
      // 1. Delete the conversation document
      await deleteDoc(convRef);

      // 2. Query and delete associated messages in the thread
      const messagesQuery = query(
        collection(db, MESSAGES_COLLECTION),
        where('conversationId', '==', conversationId)
      );
      const messagesSnap = await getDocs(messagesQuery);
      
      const deletePromises = messagesSnap.docs.map((docSnap) => 
        deleteDoc(doc(db, MESSAGES_COLLECTION, docSnap.id)).catch((err) => {
          console.warn(`Could not delete message ${docSnap.id}:`, err);
        })
      );
      await Promise.all(deletePromises);
    } catch (err) {
      return handleFirestoreError(err, 'deleteConversation', `${CONVERSATIONS_COLLECTION}/${conversationId}`);
    }
  },

  /**
   * Delete a single message document
   */
  async deleteMessage(messageId: string): Promise<void> {
    const msgRef = doc(db, MESSAGES_COLLECTION, messageId);
    try {
      await deleteDoc(msgRef);
    } catch (err) {
      return handleFirestoreError(err, 'deleteMessage' as any, `${MESSAGES_COLLECTION}/${messageId}`);
    }
  }
};
