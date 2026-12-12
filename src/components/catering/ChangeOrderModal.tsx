import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  X, 
  Plus, 
  Trash2, 
  AlertCircle, 
  CheckCircle2, 
  DollarSign, 
  HelpCircle, 
  Clock, 
  ShieldCheck, 
  Send,
  XCircle,
  Check
} from 'lucide-react';
import { 
  CateringChangeOrder, 
  ChangeOrderReasonCode, 
  LineItemDelta, 
  CateringBid, 
  CateringRequest 
} from '../../types';
import { cateringService } from '../../services/cateringService';

interface ChangeOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'CREATE' | 'REVIEW';
  viewerRole?: 'VENDOR' | 'CLIENT';
  bid: CateringBid;
  request: CateringRequest;
  existingChangeOrder?: CateringChangeOrder | null;
  clientEmail?: string;
  onSuccess?: () => void;
}

const REASON_OPTIONS: { code: ChangeOrderReasonCode; label: string; description: string }[] = [
  { code: 'HEADCOUNT_ADJUSTMENT', label: 'Headcount Adjustment', description: 'Client increased or decreased total guest count' },
  { code: 'LOGISTICS_GENERATOR_FEE', label: 'Logistics / Generator Fee', description: 'Shore power unavailable, requiring high-output mobile generator' },
  { code: 'MENU_UPGRADE_ADDON', label: 'Menu Upgrade / Add-On', description: 'Additional beverage courses, appetizers, or dessert stations' },
  { code: 'DIETARY_SUBSTITUTION', label: 'Specialty Dietary Accommodations', description: 'Custom vegan/kosher/allergy-safe ingredients' },
  { code: 'EXTENDED_SERVICE_HOURS', label: 'Extended Service Hours', description: 'Overtime window requested by event organizer' },
  { code: 'VENUE_SURCHARGE', label: 'Venue Surcharge / Difficult Access', description: 'Tight courtyard navigation or special parking permits' },
  { code: 'OTHER', label: 'Other Contract Modification', description: 'Mutual agreement adjustments' }
];

export const ChangeOrderModal: React.FC<ChangeOrderModalProps> = ({
  isOpen,
  onClose,
  mode = 'CREATE',
  viewerRole = 'VENDOR',
  bid,
  request,
  existingChangeOrder: initialExistingChangeOrder,
  clientEmail,
  onSuccess
}) => {
  const effectiveMode = viewerRole === 'CLIENT' ? 'REVIEW' : mode;
  const [activeChangeOrder, setActiveChangeOrder] = useState<CateringChangeOrder | null>(initialExistingChangeOrder || null);
  const [allChangeOrders, setAllChangeOrders] = useState<CateringChangeOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Vendor Form State
  const [reasonCode, setReasonCode] = useState<ChangeOrderReasonCode>('HEADCOUNT_ADJUSTMENT');
  const [explanationNotes, setExplanationNotes] = useState('');
  const [lineItemDeltas, setLineItemDeltas] = useState<LineItemDelta[]>([
    {
      action: 'ADD',
      title: 'Additional Entree & Beverage Packages',
      category: 'entree',
      unitPriceDelta: Number(bid.perPersonRate) || 22,
      quantity: 10,
      totalDelta: (Number(bid.perPersonRate) || 22) * 10,
      reason: 'Additional 10 guests requested by client'
    }
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const fetchOrders = async () => {
      setLoadingOrders(true);
      try {
        const orders = await cateringService.getChangeOrdersForBid(bid.id);
        setAllChangeOrders(orders);
        if (!initialExistingChangeOrder && orders.length > 0) {
          const pending = orders.find(o => o.status === 'PENDING_CLIENT_APPROVAL');
          setActiveChangeOrder(pending || orders[0]);
        }
      } catch (e) {
        console.error('Failed to load change orders', e);
      } finally {
        setLoadingOrders(false);
      }
    };
    fetchOrders();
  }, [isOpen, bid.id, initialExistingChangeOrder]);

  const existingChangeOrder = activeChangeOrder || initialExistingChangeOrder;

  if (!isOpen) return null;

  // Calculate total delta from line items
  const calculatedDelta = lineItemDeltas.reduce((sum, item) => sum + (Number(item.totalDelta) || 0), 0);
  const originalTotal = Number(bid.totalBidAmount) || 0;
  const revisedTotal = originalTotal + calculatedDelta;

  const handleAddLineItemDelta = () => {
    setLineItemDeltas([
      ...lineItemDeltas,
      {
        action: 'ADD',
        title: 'New Service Line',
        category: 'service',
        unitPriceDelta: 50,
        quantity: 1,
        totalDelta: 50,
        reason: 'Service amendment'
      }
    ]);
  };

  const handleRemoveLineItemDelta = (index: number) => {
    setLineItemDeltas(lineItemDeltas.filter((_, i) => i !== index));
  };

  const handleUpdateDelta = (index: number, field: keyof LineItemDelta, val: any) => {
    const updated = [...lineItemDeltas];
    const item = { ...updated[index], [field]: val };
    
    if (field === 'unitPriceDelta' || field === 'quantity') {
      const unit = field === 'unitPriceDelta' ? Number(val) : item.unitPriceDelta;
      const qty = field === 'quantity' ? Number(val) : item.quantity;
      item.totalDelta = Number((unit * qty).toFixed(2));
    }

    updated[index] = item;
    setLineItemDeltas(updated);
  };

  const handleSubmitChangeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!explanationNotes.trim()) return;

    setIsSubmitting(true);
    try {
      await cateringService.submitChangeOrder({
        bidId: bid.id,
        requestId: request.id,
        truckId: bid.truckId,
        truckName: bid.truckName,
        originalContractTotal: originalTotal,
        deltaAmount: calculatedDelta,
        lineItemDeltas,
        reasonCode,
        explanationNotes: explanationNotes.trim(),
      });

      setActionSuccessMsg('Change order submitted successfully for client review!');
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1500);
    } catch (err) {
      console.error('Failed to submit change order:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewAction = async (newStatus: 'CLIENT_APPROVED' | 'CLIENT_REJECTED') => {
    if (!existingChangeOrder) return;
    setIsSubmitting(true);
    try {
      await cateringService.reviewChangeOrder(
        existingChangeOrder.id,
        newStatus,
        clientEmail || request.clientEmail || 'client-verified',
        reviewNotes
      );

      setActionSuccessMsg(
        newStatus === 'CLIENT_APPROVED'
          ? 'Change order APPROVED! Contract invoice updated with revised amounts.'
          : 'Change order rejected.'
      );

      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1500);
    } catch (err) {
      console.error('Failed to review change order:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="bg-neutral-900 text-white p-6 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-400/20 text-amber-400 rounded-2xl border border-amber-400/30">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950 font-black">
                  {effectiveMode === 'CREATE' ? 'Formal Contract Amendment' : 'Client Change Order Review'}
                </span>
                <span className="text-xs text-neutral-400">RFP #{request.id.slice(-6)}</span>
              </div>
              <h2 className="text-lg font-black text-white mt-0.5">
                {effectiveMode === 'CREATE' ? 'Submit Contract Change Order' : `Change Order ${existingChangeOrder?.changeOrderNumber || '#1'}`}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-white rounded-full hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Message Banner */}
        {actionSuccessMsg && (
          <div className="bg-emerald-500 text-white px-6 py-3 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{actionSuccessMsg}</span>
          </div>
        )}

        {/* Body Content (Scrollable) */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* Contract Overview Box */}
          <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-200/80 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-3xs font-extrabold uppercase tracking-wider text-neutral-400">Original Contract</p>
              <p className="text-sm font-black text-neutral-900 mt-0.5">${originalTotal.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-3xs font-extrabold uppercase tracking-wider text-neutral-400">Delta Adjustment</p>
              <p className={`text-sm font-black mt-0.5 ${calculatedDelta >= 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {calculatedDelta >= 0 ? `+$${calculatedDelta.toLocaleString()}` : `-$${Math.abs(calculatedDelta).toLocaleString()}`}
              </p>
            </div>
            <div>
              <p className="text-3xs font-extrabold uppercase tracking-wider text-neutral-400">Revised Contract Total</p>
              <p className="text-sm font-black text-indigo-700 mt-0.5">${revisedTotal.toLocaleString()}</p>
            </div>
          </div>

          {/* Mode CREATE: Form for Vendor */}
          {effectiveMode === 'CREATE' ? (
            <form onSubmit={handleSubmitChangeOrder} className="space-y-5">
              {/* Reason Selector */}
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wider text-neutral-600 mb-1">
                  Reason for Contract Adjustment *
                </label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value as ChangeOrderReasonCode)}
                  className="w-full text-xs p-3 bg-neutral-50 border border-neutral-200 rounded-xl font-bold focus:bg-white focus:ring-2 focus:ring-amber-400 outline-hidden"
                >
                  {REASON_OPTIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label} — {r.description}
                    </option>
                  ))}
                </select>
              </div>

              {/* Justification Notes */}
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wider text-neutral-600 mb-1">
                  Detailed Explanation & Justification *
                </label>
                <textarea
                  rows={3}
                  required
                  value={explanationNotes}
                  onChange={(e) => setExplanationNotes(e.target.value)}
                  placeholder="Explain why this change is necessary (e.g., Client requested expanding guest list from 100 to 120, adding extra sides and beverages)..."
                  className="w-full text-xs p-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-400 outline-hidden resize-none"
                />
              </div>

              {/* Line Item Adjustments */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                      Line Item Deltas (+ / - Cost Breakdown)
                    </h4>
                    <p className="text-2xs text-neutral-500">Itemize additions or deductions for transparent client auditing.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLineItemDelta}
                    className="inline-flex items-center gap-1 px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-2xs font-bold transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item Delta</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {lineItemDeltas.map((item, idx) => (
                    <div key={idx} className="p-3 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={item.action}
                          onChange={(e) => handleUpdateDelta(idx, 'action', e.target.value)}
                          className={`p-1.5 rounded-lg text-2xs font-bold uppercase ${
                            item.action === 'ADD' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          <option value="ADD">+ ADD</option>
                          <option value="REMOVE">- REMOVE</option>
                          <option value="MODIFY">MODIFY</option>
                        </select>

                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => handleUpdateDelta(idx, 'title', e.target.value)}
                          placeholder="Adjustment title"
                          className="flex-1 p-1.5 bg-white border border-neutral-300 rounded-lg text-xs font-bold"
                        />

                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-2xs text-neutral-400">Qty:</span>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => handleUpdateDelta(idx, 'quantity', Number(e.target.value))}
                            className="w-14 p-1.5 bg-white border border-neutral-300 rounded-lg text-xs font-bold text-center"
                          />
                        </div>

                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-2xs text-neutral-400">Rate:</span>
                          <input
                            type="number"
                            step="0.5"
                            value={item.unitPriceDelta}
                            onChange={(e) => handleUpdateDelta(idx, 'unitPriceDelta', Number(e.target.value))}
                            className="w-18 p-1.5 bg-white border border-neutral-300 rounded-lg text-xs font-bold"
                          />
                        </div>

                        <span className="text-xs font-black text-neutral-900 w-16 text-right">
                          ${item.totalDelta.toLocaleString()}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveLineItemDelta(idx)}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={item.reason || ''}
                        onChange={(e) => handleUpdateDelta(idx, 'reason', e.target.value)}
                        placeholder="Itemized reason note (e.g. 10x extra guests at contracted $22 per head)..."
                        className="w-full p-1.5 bg-white border border-neutral-200 rounded-lg text-2xs text-neutral-600"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Notice */}
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-2xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Client Approval Guard:</strong> Submitting this change order will notify the event host. Contract values and official invoices will NOT change until the host formally approves this amendment.
                </span>
              </div>

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-neutral-500 hover:text-neutral-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !explanationNotes.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-black shadow-md transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Submitting Change Order...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit for Client Approval</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Mode REVIEW: Client Approval Interface */
            existingChangeOrder && (
              <div className="space-y-5">
                <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-200/80 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-2xs font-extrabold uppercase tracking-wider text-amber-800 px-2 py-0.5 bg-amber-100 rounded-md">
                        {existingChangeOrder.reasonCode.replace(/_/g, ' ')}
                      </span>
                      <h4 className="text-sm font-bold text-neutral-900 mt-1.5">Vendor Explanation</h4>
                    </div>
                    <span className="text-2xs text-neutral-500">
                      Submitted {new Date(existingChangeOrder.vendorSubmittedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-700 leading-relaxed italic bg-white p-3 rounded-xl border border-amber-200/50">
                    "{existingChangeOrder.explanationNotes}"
                  </p>
                </div>

                {/* Line Item Adjustments List */}
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                    Proposed Cost Adjustments
                  </h4>
                  {existingChangeOrder.lineItemDeltas.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs">
                      <div>
                        <span className="font-bold text-neutral-900">{item.title}</span>
                        {item.reason && <p className="text-2xs text-neutral-500">{item.reason}</p>}
                      </div>
                      <div className="text-right">
                        <span className="font-black text-amber-600">
                          {item.action === 'ADD' ? '+' : '-'}${item.totalDelta.toLocaleString()}
                        </span>
                        <span className="text-3xs text-neutral-400 block">{item.quantity}x @ ${item.unitPriceDelta}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Status Indicator if already processed */}
                {existingChangeOrder.status !== 'PENDING_CLIENT_APPROVAL' ? (
                  <div className={`p-4 rounded-2xl border text-center font-bold text-xs ${
                    existingChangeOrder.status === 'CLIENT_APPROVED' 
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}>
                    This change order has already been {existingChangeOrder.status === 'CLIENT_APPROVED' ? 'APPROVED' : 'REJECTED'}.
                  </div>
                ) : (
                  /* Client Review Feedback Box & Actions */
                  <div className="space-y-4 pt-2 border-t border-neutral-100">
                    <div>
                      <label className="block text-2xs font-extrabold uppercase tracking-wider text-neutral-600 mb-1">
                        Optional Feedback / Acceptance Notes
                      </label>
                      <input
                        type="text"
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="e.g. Approved. We look forward to the expanded beverage options."
                        className="w-full text-xs p-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-400 outline-hidden"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => handleReviewAction('CLIENT_REJECTED')}
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject Change Order</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReviewAction('CLIENT_APPROVED')}
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 py-3 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-xl text-xs font-black shadow-md transition-colors disabled:opacity-50"
                      >
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>Approve & Update Contract</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
