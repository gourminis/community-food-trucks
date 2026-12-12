import React, { useState, useEffect, useRef } from 'react';
import { 
  CateringRFPMessage, 
  RFPMessageTopic, 
  RFPMessageSenderType,
  CateringRequest 
} from '../../types';
import { cateringService } from '../../services/cateringService';
import { 
  MessageSquare, 
  Send, 
  X, 
  ShieldCheck, 
  Zap, 
  Truck, 
  HelpCircle, 
  Utensils, 
  DollarSign,
  Clock,
  User,
  Store
} from 'lucide-react';

interface CateringRFPMessagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  requestId: string;
  requestTitle?: string;
  senderType: RFPMessageSenderType;
  senderId: string;
  senderDisplayName: string;
}

const TOPIC_OPTIONS: { value: RFPMessageTopic; label: string; icon: React.ReactNode }[] = [
  { value: 'GENERAL', label: 'General Clarification', icon: <HelpCircle className="w-3.5 h-3.5" /> },
  { value: 'POWER_HOOKUP', label: 'Power & Generator Setup', icon: <Zap className="w-3.5 h-3.5" /> },
  { value: 'PARKING_SPACE', label: 'Load-In & Parking Bay', icon: <Truck className="w-3.5 h-3.5" /> },
  { value: 'DIETARY', label: 'Dietary & Allergies', icon: <Utensils className="w-3.5 h-3.5" /> },
  { value: 'TIMING', label: 'Timeline & Service Hours', icon: <Clock className="w-3.5 h-3.5" /> },
  { value: 'MENU', label: 'Menu Customization', icon: <DollarSign className="w-3.5 h-3.5" /> },
];

export const CateringRFPMessagingDrawer: React.FC<CateringRFPMessagingDrawerProps> = ({
  isOpen,
  onClose,
  requestId,
  requestTitle,
  senderType,
  senderId,
  senderDisplayName,
}) => {
  const [messages, setMessages] = useState<CateringRFPMessage[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<RFPMessageTopic>('GENERAL');
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !requestId) return;

    // Subscribe to messages in real-time
    const unsubscribe = cateringService.subscribeToMessagesForRequest(requestId, (msgs) => {
      setMessages(msgs);
    });

    return () => {
      unsubscribe();
    };
  }, [isOpen, requestId]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageBody.trim() || isSending) return;

    setIsSending(true);
    try {
      await cateringService.sendRFPMessage({
        requestId,
        senderType,
        senderId,
        senderDisplayName,
        messageBody: messageBody.trim(),
        topicCategory: selectedTopic,
      });
      setMessageBody('');
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-sm flex justify-end">
      <div 
        className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col border-l border-neutral-200 animate-in slide-in-from-right duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between border-b border-neutral-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-snug">RFP Anonymous Clarification Channel</h3>
              <p className="text-xs text-neutral-400">
                {requestTitle || `Event Inquiry #${requestId.slice(-6)}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security & Privacy Banner */}
        <div className="bg-amber-50 border-b border-amber-200/80 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Anonymous Proxy Active:</strong> Direct phone/emails are concealed until a bid is awarded. Ask technical and dietary questions freely.
          </span>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-neutral-50/50">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-400 space-y-2">
              <MessageSquare className="w-10 h-10 stroke-1 text-neutral-300" />
              <p className="text-sm font-medium text-neutral-600">No clarification questions yet</p>
              <p className="text-xs max-w-xs text-neutral-400">
                Food trucks and hosts can exchange questions regarding power hookups, loading docks, and dietary restrictions here.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderType === senderType && msg.senderId === senderId;
              const topicMeta = TOPIC_OPTIONS.find(t => t.value === msg.topicCategory);

              return (
                <div 
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1 text-xs text-neutral-400">
                    {msg.senderType === 'VENDOR' ? (
                      <span className="flex items-center gap-1 text-amber-700 font-semibold">
                        <Store className="w-3 h-3" /> {msg.senderDisplayName}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-blue-700 font-semibold">
                        <User className="w-3 h-3" /> {msg.senderDisplayName}
                      </span>
                    )}
                    <span>•</span>
                    <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>

                  <div 
                    className={`max-w-[85%] rounded-2xl p-3.5 text-sm shadow-sm ${
                      isMine 
                        ? 'bg-neutral-900 text-white rounded-br-xs' 
                        : 'bg-white text-neutral-800 border border-neutral-200/80 rounded-bl-xs'
                    }`}
                  >
                    {topicMeta && (
                      <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider mb-2 ${
                        isMine ? 'bg-neutral-800 text-amber-300' : 'bg-neutral-100 text-neutral-600'
                      }`}>
                        {topicMeta.icon}
                        <span>{topicMeta.label}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.messageBody}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input Form */}
        <div className="p-4 bg-white border-t border-neutral-200 space-y-3">
          {/* Topic Selector */}
          <div>
            <label className="block text-[11px] font-bold text-neutral-500 uppercase tracking-wider mb-1.5">
              Select Question Category:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TOPIC_OPTIONS.map(topic => (
                <button
                  key={topic.value}
                  type="button"
                  onClick={() => setSelectedTopic(topic.value)}
                  className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
                    selectedTopic === topic.value
                      ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300 shadow-xs'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 border border-transparent'
                  }`}
                >
                  {topic.icon}
                  <span>{topic.label}</span>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSendMessage} className="flex gap-2 items-end">
            <textarea
              rows={2}
              value={messageBody}
              onChange={e => setMessageBody(e.target.value)}
              placeholder="Type your question or clarification..."
              className="flex-1 resize-none rounded-xl border border-neutral-300 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
            />
            <button
              type="submit"
              disabled={!messageBody.trim() || isSending}
              className="p-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm active:scale-95 shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
