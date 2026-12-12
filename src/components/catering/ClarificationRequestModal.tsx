import React from 'react';
import { CateringRequest } from '../../types';
import { RFPInquiryMessagingModal } from './RFPInquiryMessagingModal';

export interface ClarificationRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest | null;
  truckId: string;
  truckName: string;
  onOpenProposalBuilder?: (request: CateringRequest) => void;
  onMessageSent?: () => void;
}

/**
 * ClarificationRequestModal
 * Modal for food truck owners to send clarifying questions (power hookups, load-in bay clearance,
 * dietary allergen protocols, service throughput timing, etc.) to the event client.
 */
export const ClarificationRequestModal: React.FC<ClarificationRequestModalProps> = (props) => {
  return <RFPInquiryMessagingModal {...props} />;
};

export default ClarificationRequestModal;
