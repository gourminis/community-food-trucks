import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from '../firebase';
import { Conversation, DirectMessage } from '../types';
import { PrivateChatManager } from '../services/PrivateChatManager';
import { isQuotaError, isQuotaExhausted, markQuotaExhausted } from '../services/quotaFallbackService';

interface MessengerContextType {
  conversations: Conversation[];
  loadingConvs: boolean;
  unreadCount: number;
  deleteThread: (threadId: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  sendMessage: (params: {
    conversationId: string;
    text: string;
    senderName: string;
    senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin';
    senderAvatar?: string;
    senderTruckId?: string;
    senderTruckName?: string;
    recipientId?: string;
    recipientName?: string;
    recipientEmail?: string;
    truckId?: string;
  }) => Promise<DirectMessage>;
  refreshConversations: () => void;
}

const MessengerContext = createContext<MessengerContextType | undefined>(undefined);

export const MessengerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConvs, setLoadingConvs] = useState<boolean>(true);

  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');

  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) {
      setConversations([]);
      setLoadingConvs(false);
      return;
    }

    setLoadingConvs(true);

    // Enforce participant UID filter across both Owner Panel and Foodie Profile
    const unsubscribe = PrivateChatManager.subscribeToPrivateConversations(
      {
        currentUserUid: currentUser.uid,
        userEmail: currentUser.email || userProfile?.email || '',
        role: currentUserRole
      },
      (updatedConvs) => {
        setConversations(updatedConvs);
        setLoadingConvs(false);
      },
      (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('[MessengerContext] Error listening to synchronized thread updates:', err);
        }
        setLoadingConvs(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid, currentUser?.email, userProfile?.email, currentUserRole]);

  // Compute total unread conversations/messages
  const unreadCount = conversations.reduce((acc, conv) => {
    const isUnread = conv.unreadCount && conv.unreadCount > 0;
    return isUnread ? acc + (conv.unreadCount || 1) : acc;
  }, 0);

  const deleteThread = async (threadId: string) => {
    if (!currentUser?.uid || !threadId) return;
    await PrivateChatManager.deleteThread(threadId, currentUser.uid);
    setConversations((prev) => prev.filter((c) => c.id !== threadId));
  };

  const deleteMessage = async (messageId: string) => {
    if (!currentUser?.uid || !messageId) return;
    await PrivateChatManager.deleteMessage(messageId, currentUser.uid);
  };

  const sendMessage = async (params: {
    conversationId: string;
    text: string;
    senderName: string;
    senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin';
    senderAvatar?: string;
    senderTruckId?: string;
    senderTruckName?: string;
    recipientId?: string;
    recipientName?: string;
    recipientEmail?: string;
    truckId?: string;
  }) => {
    if (!currentUser?.uid) {
      throw new Error('Authentication required to send messages.');
    }

    return await PrivateChatManager.sendPrivateMessage({
      ...params,
      senderId: currentUser.uid
    });
  };

  const refreshConversations = () => {
    // Triggers local state refresh if needed
  };

  return (
    <MessengerContext.Provider
      value={{
        conversations,
        loadingConvs,
        unreadCount,
        deleteThread,
        deleteMessage,
        sendMessage,
        refreshConversations
      }}
    >
      {children}
    </MessengerContext.Provider>
  );
};

export const useMessenger = () => {
  const context = useContext(MessengerContext);
  if (!context) {
    // Fallback if rendered outside MessengerProvider
    return {
      conversations: [],
      loadingConvs: false,
      unreadCount: 0,
      deleteThread: async () => {},
      deleteMessage: async () => {},
      sendMessage: async () => {
        throw new Error('MessengerContext not mounted.');
      },
      refreshConversations: () => {}
    };
  }
  return context;
};
