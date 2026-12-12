import React, { useState } from 'react';
import { 
  MessageSquare, 
  X, 
  Send, 
  Zap, 
  Truck, 
  Utensils, 
  Clock, 
  HelpCircle, 
  DollarSign, 
  CheckCircle2, 
  AlertCircle 
} from 'lucide-react';
import { CateringRequest, RFPMessageTopic } from '../../types';
import { cateringService } from '../../services/cateringService';

interface AutoRFPInquiryPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest;
  truckId: string;
  truckName: string;
  onMessageSent?: () => void;
  onOpenFullChat?: () => void;
}

const QUICK_PROMPTS = [
  {
    topic: 'POWER_HOOKUP' as RFPMessageTopic,
    label: 'Shore Power Confirmation',
    icon: <Zap className="w-3.5 h-3.5" />,
    text: 'Hi there! We are excited to prepare a proposal. Could you confirm if 50A or 30A shore power will be available on-site at the load-in bay, or if we should include our onboard whisper-quiet generator?'
  },
  {
    topic: 'PARKING_SPACE' as RFPMessageTopic,
    label: 'Load-In & Bay Dimensions',
    icon: <Truck className="w-3.5 h-3.5" />,
    text: 'Hello! What are the dimensions and clearance of the parking/setup spot for the event? Our mobile kitchen is approximately 26ft in length.'
  },
  {
    topic: 'DIETARY' as RFPMessageTopic,
    label: 'Dietary & Allergen Accommodations',
    icon: <Utensils className="w-3.5 h-3.5" />,
    text: 'Hi! We noticed you noted specific dietary preferences. We offer dedicated gluten-free and vegan preparation protocols — are there any severe anaphylactic allergies we should factor into our menu design?'
  },
  {
    topic: 'TIMING' as RFPMessageTopic,
    label: 'Serving Window & Throughput',
    icon: <Clock className="w-3.5 h-3.5" />,
    text: 'Hello! Will all guests be arriving simultaneously for lunch, or will service be staggered over the scheduled hours? We can tailor our expediting stations accordingly.'
  }
];

export const AutoRFPInquiryPromptModal: React.FC<AutoRFPInquiryPromptModalProps> = ({
  isOpen,
  onClose,
  request,
  truckId,
  truckName,
  onMessageSent,
  onOpenFullChat
}) => {
  const [selectedTopic, setSelectedTopic] = useState<RFPMessageTopic>('POWER_HOOKUP');
  const [messageBody, setMessageBody] = useState<string>(QUICK_PROMPTS[0].text);
  const [isSending, setIsSending] = useState(false);
  const [successSent, setSuccessSent] = useState(false);

  if (!isOpen) return null;

  const handleSelectQuickPrompt = (prompt: typeof QUICK_PROMPTS[0]) => {
    setSelectedTopic(prompt.topic);
    setMessageBody(prompt.text);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageBody.trim()) return;

    setIsSending(true);
    try {
      await cateringService.sendRFPMessage({
        requestId: request.id,
        senderType: 'VENDOR',
        senderId: truckId,
        senderDisplayName: `${truckName} (Chef & Events)`,
        messageBody: messageBody.trim(),
        topicCategory: selectedTopic,
      });

      setSuccessSent(true);
      setTimeout(() => {
        onMessageSent?.();
        onClose();
      }, 1200);
    } catch (err) {
      console.error('Failed to send auto inquiry message:', err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-neutral-900 to-neutral-800 text-white p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-700/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-400/20 text-amber-400 rounded-2xl border border-amber-400/30">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xs font-extrabold tracking-wider uppercase px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  New Inquiry Prompt
                </span>
                <span className="text-xs text-neutral-400">Opportunity Boost</span>
              </div>
              <h2 className="text-lg font-black tracking-tight text-white mt-0.5">
                Send a Quick Clarification Question
              </h2>
            </div>
          </div>

          <p className="text-xs text-neutral-300 mt-3 leading-relaxed">
            Food trucks that initiate a clarifying inquiry within 30 minutes of receiving an RFP are <strong className="text-amber-300 font-bold">3.4x more likely</strong> to win the final event contract.
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          
          {/* Opportunity Brief */}
          <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/80 flex items-center justify-between text-xs">
            <div>
              <p className="font-bold text-neutral-900">{request.eventType}</p>
              <p className="text-neutral-500 text-2xs mt-0.5">{request.eventAddress} • {request.headcount} Guests</p>
            </div>
            <div className="text-right">
              <span className="px-2.5 py-1 bg-amber-100 text-amber-800 font-bold text-2xs rounded-lg">
                Budget: ${request.budgetAmount}{request.budgetType === 'PER_PERSON' ? '/person' : ' total'}
              </span>
            </div>
          </div>

          {/* Quick-Pick Questions */}
          <div>
            <label className="block text-2xs font-extrabold uppercase tracking-wider text-neutral-500 mb-2">
              1-Click Topic Presets
            </label>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_PROMPTS.map((p) => {
                const isSelected = selectedTopic === p.topic && messageBody === p.text;
                return (
                  <button
                    key={p.topic}
                    type="button"
                    onClick={() => handleSelectQuickPrompt(p)}
                    className={`p-2.5 rounded-xl text-left text-xs font-semibold flex items-center gap-2 border transition-all ${
                      isSelected 
                        ? 'bg-amber-50 border-amber-400 text-neutral-900 shadow-xs' 
                        : 'bg-white border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50'
                    }`}
                  >
                    <span className={isSelected ? 'text-amber-600' : 'text-neutral-400'}>
                      {p.icon}
                    </span>
                    <span className="truncate text-2xs">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Area */}
          <form onSubmit={handleSendMessage} className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-2xs font-extrabold uppercase tracking-wider text-neutral-500">
                  Message to Event Host
                </label>
                <span className="text-2xs text-neutral-400">Sent via Anonymous Proxy</span>
              </div>
              <textarea
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Ask the organizer any questions about service hours, power, load-in, or menu customization..."
                className="w-full text-xs p-3.5 bg-white border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-hidden resize-none"
              />
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-neutral-500 hover:text-neutral-800 transition-colors"
              >
                Review Full Details First
              </button>

              <button
                type="submit"
                disabled={isSending || !messageBody.trim() || successSent}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-black shadow-md transition-colors disabled:opacity-50"
              >
                {successSent ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Message Sent!</span>
                  </>
                ) : isSending ? (
                  <span>Sending Message...</span>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send & Open Details</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
