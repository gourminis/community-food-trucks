import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, ShieldCheck, X, FileText, CheckCircle, Sparkles } from 'lucide-react';
import { PrivateChatManager } from '../../services/PrivateChatManager';
import { DirectMessage, Conversation } from '../../types';

export interface GuestCateringChatModalProps {
  cateringRequestId: string;
  guestAccessToken: string;
  clientName: string;
  clientEmail: string;
  truckName: string;
  eventDate?: string;
  eventLocation?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function GuestCateringChatModal({
  cateringRequestId,
  guestAccessToken,
  clientName,
  clientEmail,
  truckName,
  eventDate,
  eventLocation,
  isOpen,
  onClose
}: GuestCateringChatModalProps) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const convId = `conv_rfp_${cateringRequestId}_guest`;

  useEffect(() => {
    if (!isOpen || !cateringRequestId || !guestAccessToken) return;

    let unsubscribe: (() => void) | undefined;

    const initializeGuestChat = async () => {
      try {
        setLoading(true);
        // Verify guest token
        const isValid = await PrivateChatManager.verifyGuestCateringToken(cateringRequestId, guestAccessToken);
        
        // Listen to messages for the catering RFP conversation
        unsubscribe = PrivateChatManager.subscribeToPrivateMessages(
          {
            conversationId: convId,
            currentUserUid: guestAccessToken,
            userEmail: clientEmail,
            role: 'guest_catering_client'
          },
          (msgList) => {
            setMessages(msgList);
            setLoading(false);
          },
          (err) => {
            console.warn('[GuestCateringChatModal] Notice listening to guest chat:', err);
            setLoading(false);
          }
        );
      } catch (err) {
        console.error('Failed to verify or connect guest chat:', err);
        setError('Token verification failed or conversation expired.');
        setLoading(false);
      }
    };

    initializeGuestChat();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [isOpen, cateringRequestId, guestAccessToken, clientEmail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const textToSend = inputText.trim();
    if (!textToSend) return;

    setInputText('');
    setError('');

    try {
      await PrivateChatManager.sendPrivateMessage({
        conversationId: convId,
        text: textToSend,
        senderId: guestAccessToken,
        senderName: clientName || 'Guest Catering Client',
        senderRole: 'foodie' as any,
        recipientName: truckName,
        recipientEmail: clientEmail,
        truckId: ''
      });
    } catch (err) {
      console.error('Failed to send guest message:', err);
      setError('Could not send message. Please refresh or verify token.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col h-[580px]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-white/20 backdrop-blur-md rounded-xl shrink-0">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">Catering Inquiry Direct Chat</h3>
              <p className="text-[11px] text-emerald-100 truncate">
                RFP #{cateringRequestId} • {truckName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold bg-white/10 px-2 py-0.5 rounded-full border border-white/20">
              <ShieldCheck className="w-3 h-3 text-emerald-300" />
              Token Authenticated
            </span>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/30">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Verifying secure token and opening thread...</div>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-2">
              <Sparkles className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="font-bold text-slate-700 dark:text-slate-300">Guest Catering Channel Connected</p>
              <p>Type below to send a direct note regarding your event inquiry on {eventDate || 'upcoming date'}.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === guestAccessToken;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[80%] ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                >
                  <span className="text-[10px] font-bold text-slate-400 mb-1">
                    {isMe ? 'You (Guest Client)' : msg.senderName}
                  </span>
                  <div
                    className={`p-3 rounded-2xl text-xs leading-relaxed shadow-xs ${
                      isMe
                        ? 'bg-emerald-600 text-white rounded-tr-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-tl-xs'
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

        {/* Message Input */}
        <form onSubmit={handleSend} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Write a note to the food truck owner..."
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
      </div>
    </div>
  );
}
