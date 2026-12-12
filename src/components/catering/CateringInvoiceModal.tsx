import React, { useRef, useState, useEffect } from 'react';
import { CateringInvoice, InvoiceCustomizerConfig } from '../../types';
import { 
  FileText, 
  Printer, 
  X, 
  CheckCircle, 
  Building2, 
  Calendar, 
  Clock,
  Mail, 
  Phone, 
  MapPin, 
  ShieldCheck, 
  CreditCard,
  Palette,
  Download,
  Edit3,
  Save,
  RotateCcw,
  Sparkles,
  RefreshCw,
  QrCode,
  ExternalLink,
  Share2,
  Copy,
  Check,
  AlertTriangle,
  Send,
  Lock,
  Unlock,
  Truck
} from 'lucide-react';
import { RunOfShowModal } from './RunOfShowModal';
import { cateringService } from '../../services/cateringService';
import { pdfInvoiceGenerator } from '../../services/pdfInvoiceGenerator';
import { taxService, parseEventAddress } from '../../services/taxService';
import { getTruckLogoImage } from '../../utils/defaultImages';
import { platformSettingsService, DEFAULT_CORPORATE_IDENTITY } from '../../services/platformSettingsService';
import { TenantCorporateIdentity } from '../../types';
import { ControlledAddressField } from '../common/ControlledAddressField';
import { InvoiceVisualCustomizerModal } from './InvoiceVisualCustomizerModal';
import { verifyAddressTaxUnified, applyTaxResultToFinancials } from '../../services/unifiedTaxLookupMiddleware';
import { truckService } from '../../services/truckService';

export interface CateringInvoiceModalProps {
  invoice: CateringInvoice | null;
  isOpen?: boolean;
  onClose: () => void;
  allowCustomize?: boolean;
  canEdit?: boolean;
  viewerRole?: 'CLIENT' | 'OWNER' | 'ADMIN';
  isQuote?: boolean;
  autoFocusPayment?: boolean;
  onInvoiceUpdated?: (invoice: CateringInvoice) => void;
}

export const CateringInvoiceModal: React.FC<CateringInvoiceModalProps> = ({
  invoice,
  isOpen = true,
  onClose,
  allowCustomize = true,
  canEdit,
  viewerRole = 'CLIENT',
  isQuote,
  autoFocusPayment = false,
  onInvoiceUpdated
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  const paymentSectionRef = useRef<HTMLDivElement>(null);
  const [customConfig, setCustomConfig] = useState<InvoiceCustomizerConfig | null>(null);
  const [truckLogoUrl, setTruckLogoUrl] = useState<string | null>(null);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<CateringInvoice | null>(invoice);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [isAutoCalculatingTax, setIsAutoCalculatingTax] = useState(false);
  const [taxErrorMessage, setTaxErrorMessage] = useState<string | null>(null);
  const [corporateIdentity, setCorporateIdentity] = useState<TenantCorporateIdentity>(DEFAULT_CORPORATE_IDENTITY);
  const [copiedSquareLink, setCopiedSquareLink] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isTransferringSquare, setIsTransferringSquare] = useState(false);
  const [isReconcilingSquare, setIsReconcilingSquare] = useState(false);
  const [isRunOfShowOpen, setIsRunOfShowOpen] = useState(false);
  const [showLockWarningModal, setShowLockWarningModal] = useState(false);
  const [linkedBid, setLinkedBid] = useState<any | null>(null);
  const [linkedQuote, setLinkedQuote] = useState<any | null>(null);
  const [newUpgradeName, setNewUpgradeName] = useState('');
  const [newUpgradeRate, setNewUpgradeRate] = useState('');
  const [newUpgradeMode, setNewUpgradeMode] = useState<'PER_GUEST' | 'FLAT'>('PER_GUEST');
  const [isEditingDepositConfig, setIsEditingDepositConfig] = useState(false);
  const [customDepositInput, setCustomDepositInput] = useState<string>('');
  const [isEditingDepositTerms, setIsEditingDepositTerms] = useState(false);
  const [draftDepositTerms, setDraftDepositTerms] = useState<string>('');
  const [isSavingDepositSettings, setIsSavingDepositSettings] = useState(false);
  const [depositAlertBanner, setDepositAlertBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isProcessingClientPayment, setIsProcessingClientPayment] = useState(false);

  useEffect(() => {
    if (isOpen && autoFocusPayment && paymentSectionRef.current) {
      const timer = setTimeout(() => {
        paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, autoFocusPayment, activeInvoice?.id]);

  const resolveSquareCheckoutUrl = (
    inv: CateringInvoice | null,
    paymentType?: 'deposit' | 'full'
  ): string => {
    if (!inv) return '';
    const squareSync = inv.erpSync?.square;
    const extSqId = String(
      squareSync?.externalInvoiceId ||
        (inv as any).externalInvoiceId ||
        (inv as any).squareInvoiceId ||
        ''
    ).trim();
    const rawPayUrl = String(
      inv.externalPaymentUrl ||
        inv.squarePaymentUrl ||
        squareSync?.paymentUrl ||
        ''
    ).trim();
    const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
    const fallbackInvoiceKey = extSqId || inv.id || inv.invoiceNumber || '';
    const normalizedPathOrUrl = extSqId.startsWith('inv_')
      ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
      : simMatch && simMatch[1]
      ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
      : rawPayUrl ||
        (fallbackInvoiceKey
          ? `/api/square/pay-invoice/${encodeURIComponent(fallbackInvoiceKey)}`
          : '');
    const baseUrl =
      normalizedPathOrUrl.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${normalizedPathOrUrl}`
        : normalizedPathOrUrl;
    if (paymentType && baseUrl.includes('/api/square/pay-invoice/')) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}paymentType=${paymentType}`;
    }
    return baseUrl;
  };

  const handleClientDirectPayment = (paymentType: 'deposit' | 'full' = 'full') => {
    if (!activeInvoice || isProcessingClientPayment) return;
    setIsProcessingClientPayment(true);
    setDepositAlertBanner(null);
    try {
      const checkoutUrl = resolveSquareCheckoutUrl(activeInvoice, paymentType);
      if (!checkoutUrl) {
        setDepositAlertBanner({
          type: 'error',
          message: 'Square invoice payment link is not available yet.',
        });
        setIsProcessingClientPayment(false);
        return;
      }
      window.location.assign(checkoutUrl);
    } catch (err: any) {
      console.error('Client Square redirect error:', err);
      setDepositAlertBanner({
        type: 'error',
        message: err?.message || 'Unable to open Square invoice checkout. Please try again.',
      });
      setIsProcessingClientPayment(false);
    }
  };

  const DEFAULT_STANDARD_DEPOSIT_TERMS =
    'A non-refundable reservation deposit (or 100% upfront payment if selected) is required upon booking acceptance to lock in your event date, truck staging, and culinary prep schedule. Remaining balance is due prior to load-in on the scheduled event date. Cancellations within 72 hours of the event forfeit the reservation deposit. Final guaranteed headcount must be confirmed at least 5 business days prior to service.';

  const computeDepositBreakdown = (
    totalAmt: number,
    inv?: CateringInvoice | null,
    cfg?: InvoiceCustomizerConfig | null
  ) => {
    const cleanTotal = Math.max(0, Number((totalAmt || 0).toFixed(2)));
    const is100 = Boolean(
      inv?.collect100PercentUpfront ||
      inv?.depositPercentage === 100 ||
      (inv?.collect100PercentUpfront === undefined &&
        inv?.depositPercentage === undefined &&
        !inv?.isCustomDepositAmount &&
        (cfg?.paymentTerms?.collect100PercentUpfront || cfg?.paymentTerms?.depositPercentage === 100))
    );
    if (is100) {
      return {
        depositDueAmount: cleanTotal,
        balanceDueAmount: 0,
        depositPercentage: 100,
        collect100PercentUpfront: true,
      };
    }
    if (inv?.isCustomDepositAmount && inv.depositDueAmount !== undefined) {
      const clampedDep = Number(Math.min(cleanTotal, Math.max(0, Number(inv.depositDueAmount))).toFixed(2));
      const bal = Number(Math.max(0, cleanTotal - clampedDep).toFixed(2));
      const pct = cleanTotal > 0 ? Number(((clampedDep / cleanTotal) * 100).toFixed(1)) : 0;
      return {
        depositDueAmount: clampedDep,
        balanceDueAmount: bal,
        depositPercentage: pct,
        collect100PercentUpfront: false,
      };
    }
    const pct = Number(inv?.depositPercentage ?? cfg?.paymentTerms?.depositPercentage ?? 25);
    const dep = Number(((cleanTotal * pct) / 100).toFixed(2));
    const bal = Number(Math.max(0, cleanTotal - dep).toFixed(2));
    return {
      depositDueAmount: dep,
      balanceDueAmount: bal,
      depositPercentage: pct,
      collect100PercentUpfront: pct === 100,
    };
  };

  useEffect(() => {
    setActiveInvoice(invoice);
    if (invoice) {
      setCustomDepositInput(String(Number(invoice.depositDueAmount || 0).toFixed(2)));
    }
  }, [invoice]);

  // Load linked bid or manual quote so owner can toggle or add Optional Upgrades and re-sync to Square
  useEffect(() => {
    if (!isOpen || !invoice) return;
    let isMounted = true;
    async function loadLinkedProposal() {
      try {
        if (invoice?.requestId) {
          const [req, bids] = await Promise.all([
            cateringService.getRequestById(invoice.requestId),
            cateringService.getBidsForRequest(invoice.requestId),
          ]);
          const matchedBid =
            bids.find(b => b.id === invoice.bidId) ||
            bids.find(b => b.id === req?.awardedBidId) ||
            bids.find(b => b.truckId === invoice.truckId) ||
            bids[0] ||
            null;
          if (isMounted && matchedBid) {
            setLinkedBid(matchedBid);
            if (req) {
              const reconciled = cateringService.reconcileInvoiceWithBidFinancials(invoice, req, matchedBid);
              setActiveInvoice(prev => {
                if (!prev) return reconciled;
                if ((prev.lineItems?.length || 0) !== reconciled.lineItems.length || Math.abs((prev.subtotalAmount || 0) - reconciled.subtotalAmount) > 0.01) {
                  return reconciled;
                }
                return prev;
              });
            }
          }
        } else if ((invoice as any)?.manualQuoteId || invoice?.bidId) {
          const targetQId = (invoice as any)?.manualQuoteId || invoice?.bidId;
          if (invoice?.truckId && targetQId) {
            const quotes = await cateringService.getManualQuotesForTruck(invoice.truckId);
            const matchedQ = quotes.find((q: any) => q.id === targetQId) || null;
            if (isMounted && matchedQ) {
              setLinkedQuote(matchedQ);
            }
          }
        }
      } catch (e) {
        console.warn('Could not load linked bid/quote for invoice:', e);
      }
    }
    loadLinkedProposal();
    return () => {
      isMounted = false;
    };
  }, [isOpen, invoice?.id, invoice?.requestId, invoice?.bidId]);

  // Auto-verify/refresh tax rate when modal opens with an event address
  useEffect(() => {
    if (!isOpen || !activeInvoice?.eventAddress) return;
    // If not manually locked by user, verify/refresh destination tax against live WA DOR API
    if (activeInvoice.taxRateManualOverride === undefined) {
      const addr = activeInvoice.eventAddress;
      verifyAddressTaxUnified({
        address: addr,
        subtotalAmount: activeInvoice.subtotalAmount
      }).then(res => {
        if (res && res.verified && res.ratePct > 0) {
          const depositPct = activeInvoice.collect100PercentUpfront
            ? 100
            : (activeInvoice.depositPercentage ?? customConfig?.paymentTerms?.depositPercentage ?? 25);
          const financials = applyTaxResultToFinancials(activeInvoice.subtotalAmount, 0, res.ratePct, depositPct);
          setActiveInvoice(prev => {
            if (!prev) return null;
            if (prev.taxRatePct === res.ratePct && prev.taxJurisdictionCode === res.locationCode) {
              return prev;
            }
            const breakdown = computeDepositBreakdown(financials.totalAmount, prev, customConfig);
            return {
              ...prev,
              taxRatePct: res.ratePct,
              taxAmount: financials.taxAmount,
              totalAmount: financials.totalAmount,
              depositDueAmount: breakdown.depositDueAmount,
              balanceDueAmount: breakdown.balanceDueAmount,
              taxJurisdictionName: res.jurisdictionName,
              taxJurisdictionCode: res.locationCode,
              stateTaxRatePct: res.stateRatePct,
              localTaxRatePct: res.localRatePct
            };
          });
        }
      }).catch(err => console.warn("Auto-verify modal tax error:", err));
    }
  }, [isOpen, activeInvoice?.eventAddress, activeInvoice?.taxRateManualOverride]);


  useEffect(() => {
    async function fetchIdentity() {
      try {
        const identityData = await platformSettingsService.getCorporateIdentity();
        setCorporateIdentity(identityData);
      } catch (permissionError) {
        console.warn("Firestore access restricted by rules. Applying sandbox fallback profiles.");
        setCorporateIdentity({
          legalEntityName: "Bellevue Food Truck Catering",
          brandDisplayName: "Bellevue Food Truck Catering",
          email: "support@example.com",
          phone: "(425) 555-0199",
          streetAddress: "123 Main St",
          city: "Bellevue",
          state: "WA",
          zipCode: "98004",
          tagline: "Official B2B Catering Services Agreement & Tax Invoice"
        });
      }
    }
    fetchIdentity();
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function loadBrandingAndLogo() {
      const truckId = invoice?.truckId || activeInvoice?.truckId;
      if (!truckId) return;
      try {
        const cfg = await cateringService.getInvoiceTemplateConfig(truckId);
        if (isMounted) {
          setCustomConfig(cfg);
          const resolvedDefaultTerms =
            invoice?.depositTermsAndConditions ||
            cfg?.paymentTerms?.depositTermsAndConditions ||
            invoice?.paymentTermsNotes ||
            cfg?.paymentTerms?.cancellationPolicy ||
            DEFAULT_STANDARD_DEPOSIT_TERMS;
          setDraftDepositTerms(resolvedDefaultTerms);

          setActiveInvoice(prev => {
            if (!prev) return prev;
            const hasExplicitTerms = Boolean(prev.depositTermsAndConditions);
            const hasExplicitDepositSetup =
              prev.collect100PercentUpfront !== undefined ||
              prev.isCustomDepositAmount ||
              prev.depositPercentage !== undefined;
            let nextInv = {
              ...prev,
              depositTermsAndConditions: hasExplicitTerms ? prev.depositTermsAndConditions : resolvedDefaultTerms,
            };
            if (!hasExplicitDepositSetup && cfg?.paymentTerms) {
              const isTruck100 = Boolean(
                cfg.paymentTerms.collect100PercentUpfront || cfg.paymentTerms.depositPercentage === 100
              );
              const truckPct = isTruck100 ? 100 : (cfg.paymentTerms.depositPercentage || 25);
              const total = Number(prev.totalAmount || 0);
              if (total > 0) {
                const depAmt = isTruck100 ? total : Number(((total * truckPct) / 100).toFixed(2));
                const balAmt = Number(Math.max(0, total - depAmt).toFixed(2));
                nextInv = {
                  ...nextInv,
                  collect100PercentUpfront: isTruck100,
                  depositPercentage: truckPct,
                  depositDueAmount: depAmt,
                  balanceDueAmount: balAmt,
                };
                setCustomDepositInput(depAmt.toFixed(2));
              }
            }
            return nextInv;
          });
        }

        if (cfg?.branding?.logoUrl) {
          if (isMounted) setTruckLogoUrl(cfg.branding.logoUrl);
        } else {
          // Fall back to truck profile logo with storage cache-busting
          const truckData = await truckService.getTruckById(truckId);
          const fallbackLogo = truckData ? getTruckLogoImage(truckData) : '';
          if (fallbackLogo && isMounted) {
            setTruckLogoUrl(fallbackLogo);
          }
        }
      } catch (err) {
        console.warn('Could not load invoice branding or truck logo:', err);
      }
    }
    loadBrandingAndLogo();
    return () => { isMounted = false; };
  }, [invoice?.truckId, activeInvoice?.truckId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (activeInvoice && !(activeInvoice as any)._isUnsavedDraft) {
          onInvoiceUpdated?.(activeInvoice);
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, activeInvoice, onInvoiceUpdated]);

  // When opening an invoice that was sent to Square and is not yet paid in full, auto-check status with Square
  useEffect(() => {
    if (
      isOpen &&
      activeInvoice &&
      (activeInvoice.isSentToSquare || activeInvoice.erpSync?.square?.externalInvoiceId) &&
      activeInvoice.status !== 'PAID_IN_FULL' &&
      activeInvoice.status !== 'paid'
    ) {
      cateringService.reconcileInvoiceWithSquare(
        activeInvoice,
        (activeInvoice as any).ownerId || undefined
      ).then(({ invoice: updated }) => {
        if (updated && (updated.status !== activeInvoice.status || updated.amountPaid !== activeInvoice.amountPaid)) {
          setActiveInvoice(updated);
          onInvoiceUpdated?.(updated);
        }
      }).catch(() => {});
    }
  }, [isOpen, activeInvoice?.id, activeInvoice?.status]);

  const isSentSquare = Boolean(
    activeInvoice?.isSentToSquare ||
    activeInvoice?.erpSync?.square?.externalInvoiceId ||
    (activeInvoice as any)?.squareInvoiceId ||
    (activeInvoice as any)?.externalInvoiceId ||
    (activeInvoice?.externalPaymentUrl && (activeInvoice.status === 'PENDING_PAYMENT' || activeInvoice.status === 'PAID_IN_FULL' || activeInvoice.status === 'DEPOSIT_PAID'))
  );

  const isPaidInFull = Boolean(
    activeInvoice &&
    (activeInvoice.status === 'paid' ||
      activeInvoice.status === 'PAID_IN_FULL' ||
      activeInvoice.paymentStatus === 'paid_in_full' ||
      activeInvoice.erpSync?.square?.paymentStatus === 'PAID' ||
      activeInvoice.erpSync?.square?.paymentStatus === 'paid_in_full')
  );

  const isDepositPaid = Boolean(
    activeInvoice &&
    (activeInvoice.status === 'DEPOSIT_PAID' ||
      (activeInvoice.status as any) === 'deposit_paid' ||
      activeInvoice.paymentStatus === 'deposit_paid' ||
      activeInvoice.erpSync?.square?.paymentStatus === 'PARTIALLY_PAID' ||
      activeInvoice.erpSync?.square?.paymentStatus === 'deposit_paid' ||
      Boolean(activeInvoice.depositPaidAt))
  );

  const isAnySquarePaid = isPaidInFull || isDepositPaid;

  const resolvedAmountPaid =
    activeInvoice?.amountPaid !== undefined && Number(activeInvoice.amountPaid) > 0
      ? Number(activeInvoice.amountPaid)
      : isPaidInFull
      ? Number(activeInvoice?.totalAmount || 0)
      : isDepositPaid
      ? Number(
          activeInvoice?.depositDueAmount ||
            Math.max(0, Number(activeInvoice?.totalAmount || 0) - Number(activeInvoice?.balanceDueAmount || 0))
        )
      : 0;

  const rawPaidDate =
    activeInvoice?.paidInFullAt ||
    activeInvoice?.paidAt ||
    activeInvoice?.depositPaidAt ||
    activeInvoice?.erpSync?.square?.paidInFullAt ||
    activeInvoice?.erpSync?.square?.paidAt ||
    activeInvoice?.erpSync?.square?.depositPaidAt ||
    (activeInvoice?.erpSync?.square as any)?.lastWebhookAt ||
    activeInvoice?.erpSync?.square?.reconciledAt ||
    activeInvoice?.updatedAt;

  const formattedPaidDate = rawPaidDate
    ? new Date(rawPaidDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const rawDepositPaidDate =
    activeInvoice?.depositPaidAt ||
    activeInvoice?.paidAt ||
    activeInvoice?.paidInFullAt ||
    activeInvoice?.erpSync?.square?.depositPaidAt ||
    activeInvoice?.erpSync?.square?.paidAt ||
    (activeInvoice?.erpSync?.square as any)?.lastWebhookAt ||
    activeInvoice?.erpSync?.square?.reconciledAt ||
    activeInvoice?.updatedAt;

  const formattedDepositPaidDate = rawDepositPaidDate
    ? new Date(rawDepositPaidDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : formattedPaidDate;

  const isQuoteMode = isSentSquare
    ? false
    : typeof isQuote === 'boolean'
    ? isQuote
    : (
        (activeInvoice?.status as any) === 'QUOTE' || 
        activeInvoice?.status === 'draft' || 
        activeInvoice?.invoiceNumber?.startsWith('QUOTE') || 
        activeInvoice?.invoiceNumber?.startsWith('EST') || 
        activeInvoice?.invoiceNumber?.startsWith('QT-') || 
        activeInvoice?.id?.startsWith('quote-')
      );

  const isOwner = viewerRole === 'OWNER' || viewerRole === 'ADMIN' || Boolean(canEdit);
  const canCustomize = allowCustomize && isOwner;

  const displayLogoUrl = customConfig?.branding?.logoUrl || activeInvoice?.brandingConfigSnapshot?.branding?.logoUrl || truckLogoUrl || '';
  const showLogo = customConfig?.branding?.showLogo !== false && !!displayLogoUrl;
  const logoPosition = customConfig?.branding?.logoPosition || 'LEFT';
  const logoShape = customConfig?.branding?.logoShape || 'square';
  const logoHeight = customConfig?.branding?.logoHeight || 56;

  const handlePrint = () => {
    if (!activeInvoice) return;
    try {
      const baseConfig = customConfig || cateringService.getDefaultInvoiceConfig(activeInvoice.truckId);
      const configToUse: InvoiceCustomizerConfig = {
        ...baseConfig,
        branding: {
          ...baseConfig.branding,
          logoUrl: baseConfig.branding.logoUrl || displayLogoUrl
        }
      };
      pdfInvoiceGenerator.printDocument(activeInvoice, configToUse, printRef.current);
    } catch {
      window.print();
    }
  };

  const handleSaveEditedInvoice = async () => {
    if (!activeInvoice) return;
    try {
      const updated = await cateringService.updateInvoiceDetails(activeInvoice);
      setActiveInvoice(updated);
      onInvoiceUpdated?.(updated);
      setSaveStatus('Invoice saved!');
      setTimeout(() => setSaveStatus(null), 2500);
      setIsEditingDetails(false);
    } catch (err) {
      console.error('Failed to save invoice updates:', err);
      setSaveStatus('Error saving updated invoice details.');
      setTimeout(() => setSaveStatus(null), 2500);
    }
  };

  const handleTransferToSquare = async () => {
    if (!activeInvoice) return;
    setIsTransferringSquare(true);
    setSaveStatus('Connecting to Square API & committing invoice to database...');
    try {
      // Save any pending inline edits to customer details before transferring to Square
      const savedBeforeTransfer = await cateringService.updateInvoiceDetails(activeInvoice);
      const { invoice: updated, syncResult } = await cateringService.transferInvoiceToSquare(
        savedBeforeTransfer,
        (savedBeforeTransfer as any).ownerId || undefined,
        { forceResync: true }
      );
      delete (updated as any)._isUnsavedDraft;
      setActiveInvoice(updated);
      onInvoiceUpdated?.(updated);
      setSaveStatus(
        `✓ Committed to Square (${syncResult.squareInvoiceId}) & saved to database for ${updated.clientName}! Payment link active.`
      );
      setTimeout(() => setSaveStatus(null), 6000);
    } catch (err: any) {
      console.error('Failed to transfer invoice to Square:', err);
      setSaveStatus(`Error transferring to Square: ${err.message || 'Check Square connection'}`);
      setTimeout(() => setSaveStatus(null), 4000);
    } finally {
      setIsTransferringSquare(false);
    }
  };

  const handleReconcileSquarePayment = async () => {
    if (!activeInvoice) return;
    setIsReconcilingSquare(true);
    try {
      const { invoice: updated } = await cateringService.reconcileInvoiceWithSquare(
        activeInvoice,
        (activeInvoice as any).ownerId || undefined
      );
      setActiveInvoice(updated);
      onInvoiceUpdated?.(updated);
      const isPaid = updated.status === 'PAID_IN_FULL' || updated.status === 'DEPOSIT_PAID';
      const statusLabel = updated.status === 'PAID_IN_FULL' ? 'Paid in Full' : updated.status === 'DEPOSIT_PAID' ? 'Deposit Paid' : 'Pending Payment';
      setSaveStatus(
        isPaid
          ? `Square Payment Confirmed! Invoice marked as ${statusLabel}.`
          : `Square Status Re-Synced: ${statusLabel} ($${(updated.balanceDueAmount || 0).toFixed(2)} due)`
      );
      setTimeout(() => setSaveStatus(null), 5000);
    } catch (err: any) {
      console.error('Failed to reconcile Square payment:', err);
      setSaveStatus(`Error checking Square status: ${err.message || 'Check connection'}`);
      setTimeout(() => setSaveStatus(null), 4000);
    } finally {
      setIsReconcilingSquare(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeInvoice) return;
    setIsDownloadingPdf(true);
    try {
      let invoiceToDownload = activeInvoice;
      if (isOwner || (activeInvoice as any)._isUnsavedDraft) {
        invoiceToDownload = await cateringService.updateInvoiceDetails(activeInvoice);
        setActiveInvoice(invoiceToDownload);
        onInvoiceUpdated?.(invoiceToDownload);
      }
      const baseConfig = customConfig || cateringService.getDefaultInvoiceConfig(invoiceToDownload.truckId);
      const configToUse: InvoiceCustomizerConfig = {
        ...baseConfig,
        branding: {
          ...baseConfig.branding,
          logoUrl: baseConfig.branding.logoUrl || displayLogoUrl
        }
      };
      await pdfInvoiceGenerator.downloadPDF(invoiceToDownload, configToUse, printRef.current);
      setSaveStatus('Invoice saved & high-resolution PDF downloaded!');
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      console.error('Error during invoice PDF download:', err);
      setSaveStatus('Error generating PDF download.');
      setTimeout(() => setSaveStatus(null), 3000);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleAddressChange = async (addressInput: string | { formatted_address: string; street: string; city: string; state: string; zip: string; lat: number; lng: number }) => {
    if (!activeInvoice) return;
    
    const newAddress = typeof addressInput === 'string' ? addressInput : addressInput.formatted_address;
    const inputPayload = typeof addressInput === 'object' ? addressInput : undefined;

    const updatedDraft = { ...activeInvoice, eventAddress: newAddress };
    setActiveInvoice(updatedDraft);

    if (newAddress.trim().length >= 3) {
      try {
        setIsAutoCalculatingTax(true);
        const subtotal = updatedDraft.subtotalAmount;
        const depositPct = customConfig?.paymentTerms?.depositPercentage || 25;

        const resolution = await verifyAddressTaxUnified({
          address: newAddress,
          street: inputPayload?.street,
          city: inputPayload?.city,
          state: inputPayload?.state,
          zip: inputPayload?.zip,
          lat: inputPayload?.lat,
          lng: inputPayload?.lng,
          subtotalAmount: subtotal,
        });

        if (resolution.verified) {
          setTaxErrorMessage(null);
          const taxRatePct = resolution.ratePct;
          const taxRateManualOverride = undefined;
          const financials = applyTaxResultToFinancials(subtotal, 0, taxRatePct, depositPct);

          setActiveInvoice({
            ...updatedDraft,
            eventAddress: newAddress,
            taxRatePct,
            taxRateManualOverride: undefined,
            taxAmount: financials.taxAmount,
            totalAmount: financials.totalAmount,
            depositDueAmount: financials.depositDueAmount,
            balanceDueAmount: financials.balanceDueAmount,
            taxJurisdictionName: resolution.jurisdictionName,
            taxJurisdictionCode: resolution.locationCode,
            stateTaxRatePct: resolution.stateRatePct,
            localTaxRatePct: resolution.localRatePct,
          });
        } else {
          setTaxErrorMessage(resolution.error || 'Cannot Auto Lookup Tax Rate: Address could not be verified in state tax system.');
          const taxRatePct = activeInvoice.taxRateManualOverride ?? 0;
          const financials = applyTaxResultToFinancials(subtotal, 0, taxRatePct, depositPct);

          setActiveInvoice({
            ...updatedDraft,
            eventAddress: newAddress,
            taxRatePct,
            taxAmount: financials.taxAmount,
            totalAmount: financials.totalAmount,
            depositDueAmount: financials.depositDueAmount,
            balanceDueAmount: financials.balanceDueAmount,
            taxJurisdictionName: activeInvoice.taxRateManualOverride !== undefined ? (activeInvoice.taxJurisdictionName || 'Manual Override Jurisdiction') : 'Unverified Tax Jurisdiction',
            taxJurisdictionCode: activeInvoice.taxRateManualOverride !== undefined ? (activeInvoice.taxJurisdictionCode || '') : '',
            stateTaxRatePct: activeInvoice.taxRateManualOverride !== undefined ? (activeInvoice.stateTaxRatePct || 0) : 0,
            localTaxRatePct: activeInvoice.taxRateManualOverride !== undefined ? (activeInvoice.localTaxRatePct || 0) : 0,
          });
        }
      } catch (err) {
        console.warn('Auto tax resolution error:', err);
        setTaxErrorMessage('Cannot Auto Lookup Tax Rate: Network error connecting to Washington Department of Revenue GIS.');
      } finally {
        setIsAutoCalculatingTax(false);
      }
    }
  };

  const handleUpdateLiveTaxRate = async () => {
    if (!activeInvoice) return;
    try {
      setIsAutoCalculatingTax(true);
      const subtotal = activeInvoice.subtotalAmount;
      const depositPct = customConfig?.paymentTerms?.depositPercentage || 25;

      const liveRes = await verifyAddressTaxUnified({
        address: activeInvoice.eventAddress || '',
        subtotalAmount: subtotal,
      });

      if (liveRes && liveRes.verified) {
        setTaxErrorMessage(null);
        const taxRatePct = liveRes.ratePct;
        const financials = applyTaxResultToFinancials(subtotal, 0, taxRatePct, depositPct);

        setActiveInvoice({
          ...activeInvoice,
          taxRatePct,
          taxRateManualOverride: undefined,
          taxAmount: financials.taxAmount,
          totalAmount: financials.totalAmount,
          depositDueAmount: financials.depositDueAmount,
          balanceDueAmount: financials.balanceDueAmount,
          taxJurisdictionName: liveRes.jurisdictionName,
          taxJurisdictionCode: liveRes.locationCode,
          stateTaxRatePct: liveRes.stateRatePct,
          localTaxRatePct: liveRes.localRatePct,
        });
      } else {
        setTaxErrorMessage(liveRes?.error || 'Cannot Auto Lookup Tax Rate: Address could not be verified in state tax system.');
      }
    } catch (err) {
      console.warn('Live tax update error:', err);
      setTaxErrorMessage('Cannot Auto Lookup Tax Rate: Network error connecting to Washington Department of Revenue GIS.');
    } finally {
      setIsAutoCalculatingTax(false);
    }
  };

  const handleTaxRateChange = (newTaxRate: number) => {
    if (!activeInvoice) return;
    const subtotal = activeInvoice.subtotalAmount;
    const taxAmount = Number(((subtotal * newTaxRate) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const breakdown = computeDepositBreakdown(totalAmount, activeInvoice, customConfig);

    setActiveInvoice({
      ...activeInvoice,
      taxRatePct: newTaxRate,
      taxRateManualOverride: newTaxRate,
      taxAmount,
      totalAmount,
      depositDueAmount: breakdown.depositDueAmount,
      balanceDueAmount: breakdown.balanceDueAmount
    });
    setCustomDepositInput(breakdown.depositDueAmount.toFixed(2));
  };

  const handleTaxCodeChange = (newCode: string) => {
    if (!activeInvoice) return;
    const cleanCode = newCode.trim();
    setActiveInvoice({
      ...activeInvoice,
      taxJurisdictionCode: cleanCode,
      taxJurisdictionName: cleanCode ? `WA DOR Jurisdiction (#${cleanCode})` : activeInvoice.taxJurisdictionName,
    });
  };

  const recalculateInvoiceTotalsFromLineItems = (nextLineItems: any[], currentInv: CateringInvoice): CateringInvoice => {
    const subtotalAmount = Number(
      nextLineItems
        .reduce((acc, li) => {
          const qty = Math.max(1, Number(li.quantity) || 1);
          const unit = Number(li.unitPrice) || 0;
          const total = li.totalPrice !== undefined ? Number(li.totalPrice) : Number((qty * unit).toFixed(2));
          return acc + total;
        }, 0)
        .toFixed(2)
    );
    const taxRate = Number(currentInv.taxRatePct ?? 10.3);
    const taxAmount = Number(((subtotalAmount * taxRate) / 100).toFixed(2));
    const totalAmount = Number((subtotalAmount + taxAmount).toFixed(2));
    const breakdown = computeDepositBreakdown(totalAmount, currentInv, customConfig);
    setCustomDepositInput(breakdown.depositDueAmount.toFixed(2));

    return {
      ...currentInv,
      lineItems: nextLineItems,
      subtotalAmount,
      taxAmount,
      totalAmount,
      depositDueAmount: breakdown.depositDueAmount,
      balanceDueAmount: breakdown.balanceDueAmount,
    };
  };

  const handleToggle100PercentUpfront = async (enable100Upfront: boolean) => {
    if (!activeInvoice) return;
    const total = Number(activeInvoice.totalAmount || 0);
    const fallbackPct =
      customConfig?.paymentTerms?.depositPercentage && customConfig.paymentTerms.depositPercentage < 100
        ? customConfig.paymentTerms.depositPercentage
        : 25;
    const nextPct = enable100Upfront ? 100 : fallbackPct;
    const nextDepositDue = enable100Upfront ? Number(total.toFixed(2)) : Number(((total * nextPct) / 100).toFixed(2));
    const nextBalanceDue = Number(Math.max(0, total - nextDepositDue).toFixed(2));

    const updatedDraft: CateringInvoice = {
      ...activeInvoice,
      collect100PercentUpfront: enable100Upfront,
      depositPercentage: nextPct,
      isCustomDepositAmount: false,
      depositDueAmount: nextDepositDue,
      balanceDueAmount: nextBalanceDue,
    };
    setActiveInvoice(updatedDraft);
    setCustomDepositInput(nextDepositDue.toFixed(2));

    try {
      setIsSavingDepositSettings(true);
      const saved = await cateringService.updateInvoiceDetails(updatedDraft);
      setActiveInvoice(saved);
      onInvoiceUpdated?.(saved);
      setDepositAlertBanner({
        type: 'success',
        message: enable100Upfront
          ? `100% Upfront Payment enabled ($${nextDepositDue.toFixed(2)} due upon acceptance, $0.00 remaining balance).`
          : `Standard ${nextPct}% deposit restored ($${nextDepositDue.toFixed(2)} deposit due, $${nextBalanceDue.toFixed(2)} balance).`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4000);
    } catch (err: any) {
      console.error('Failed to update 100% upfront deposit setting:', err);
      setDepositAlertBanner({
        type: 'error',
        message: `Error saving deposit update: ${err?.message || 'Unable to save to database.'}`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } finally {
      setIsSavingDepositSettings(false);
    }
  };

  const handleApplyDepositPercentage = async (pct: number) => {
    if (!activeInvoice) return;
    const clampedPct = Math.min(100, Math.max(0, Number(pct) || 0));
    const total = Number(activeInvoice.totalAmount || 0);
    const is100 = clampedPct === 100;
    const nextDepositDue = is100 ? Number(total.toFixed(2)) : Number(((total * clampedPct) / 100).toFixed(2));
    const nextBalanceDue = Number(Math.max(0, total - nextDepositDue).toFixed(2));

    const updatedDraft: CateringInvoice = {
      ...activeInvoice,
      collect100PercentUpfront: is100,
      depositPercentage: clampedPct,
      isCustomDepositAmount: false,
      depositDueAmount: nextDepositDue,
      balanceDueAmount: nextBalanceDue,
    };
    setActiveInvoice(updatedDraft);
    setCustomDepositInput(nextDepositDue.toFixed(2));

    try {
      setIsSavingDepositSettings(true);
      const saved = await cateringService.updateInvoiceDetails(updatedDraft);
      setActiveInvoice(saved);
      onInvoiceUpdated?.(saved);
      setDepositAlertBanner({
        type: 'success',
        message: `Deposit updated to ${clampedPct}% ($${nextDepositDue.toFixed(2)} required deposit).`,
      });
      setTimeout(() => setDepositAlertBanner(null), 3500);
    } catch (err: any) {
      console.error('Failed to save deposit percentage:', err);
      setDepositAlertBanner({
        type: 'error',
        message: `Error updating deposit percentage: ${err?.message || 'Database write failed.'}`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } finally {
      setIsSavingDepositSettings(false);
    }
  };

  const handleCustomDepositDollarChange = (rawVal: string) => {
    setCustomDepositInput(rawVal);
    if (!activeInvoice) return;
    const parsed = parseFloat(rawVal);
    if (isNaN(parsed)) return;
    const total = Number(activeInvoice.totalAmount || 0);
    const clampedDep = Number(Math.min(total, Math.max(0, parsed)).toFixed(2));
    const nextBalance = Number(Math.max(0, total - clampedDep).toFixed(2));
    const is100 = total > 0 && Math.abs(clampedDep - total) < 0.01;
    const pct = total > 0 ? Number(((clampedDep / total) * 100).toFixed(1)) : 0;

    setActiveInvoice({
      ...activeInvoice,
      depositDueAmount: clampedDep,
      balanceDueAmount: nextBalance,
      collect100PercentUpfront: is100,
      depositPercentage: is100 ? 100 : pct,
      isCustomDepositAmount: !is100,
    });
  };

  const handleSaveCustomDepositAmount = async () => {
    if (!activeInvoice) return;
    try {
      setIsSavingDepositSettings(true);
      const saved = await cateringService.updateInvoiceDetails(activeInvoice);
      setActiveInvoice(saved);
      onInvoiceUpdated?.(saved);
      setCustomDepositInput(Number(saved.depositDueAmount || 0).toFixed(2));
      setDepositAlertBanner({
        type: 'success',
        message: `Custom deposit amount ($${Number(saved.depositDueAmount || 0).toFixed(2)}) saved to invoice.`,
      });
      setTimeout(() => setDepositAlertBanner(null), 3500);
    } catch (err: any) {
      console.error('Failed to save custom deposit amount:', err);
      setDepositAlertBanner({
        type: 'error',
        message: `Failed to save custom deposit amount: ${err?.message || 'Database error.'}`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } finally {
      setIsSavingDepositSettings(false);
    }
  };

  const handleSaveDepositTermsForInvoiceOnly = async () => {
    if (!activeInvoice) return;
    const trimmedTerms = draftDepositTerms.trim() || DEFAULT_STANDARD_DEPOSIT_TERMS;
    try {
      setIsSavingDepositSettings(true);
      const updatedInv: CateringInvoice = {
        ...activeInvoice,
        depositTermsAndConditions: trimmedTerms,
        paymentTermsNotes: trimmedTerms,
      };
      const saved = await cateringService.updateInvoiceDetails(updatedInv);
      setActiveInvoice(saved);
      onInvoiceUpdated?.(saved);
      setIsEditingDepositTerms(false);
      setDepositAlertBanner({
        type: 'success',
        message: 'Deposit terms & conditions updated for this invoice.',
      });
      setTimeout(() => setDepositAlertBanner(null), 3500);
    } catch (err: any) {
      console.error('Error saving invoice deposit terms:', err);
      setDepositAlertBanner({
        type: 'error',
        message: `Failed to save deposit terms: ${err?.message || 'Database error.'}`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } finally {
      setIsSavingDepositSettings(false);
    }
  };

  const handleSaveTruckDefaultDepositAndTerms = async () => {
    if (!activeInvoice) return;
    const trimmedTerms = draftDepositTerms.trim() || DEFAULT_STANDARD_DEPOSIT_TERMS;
    const is100 = Boolean(
      activeInvoice.collect100PercentUpfront ||
      activeInvoice.depositPercentage === 100 ||
      (activeInvoice.totalAmount > 0 && Math.abs((activeInvoice.depositDueAmount || 0) - activeInvoice.totalAmount) < 0.01)
    );
    const effectivePct = is100
      ? 100
      : Number(
          activeInvoice.depositPercentage ??
          (activeInvoice.totalAmount > 0
            ? Number((((activeInvoice.depositDueAmount || 0) / activeInvoice.totalAmount) * 100).toFixed(0))
            : customConfig?.paymentTerms?.depositPercentage ?? 25)
        );

    try {
      setIsSavingDepositSettings(true);
      const baseCfg = customConfig || cateringService.getDefaultInvoiceConfig(activeInvoice.truckId);
      const nextCfg: InvoiceCustomizerConfig = {
        ...baseCfg,
        truckId: activeInvoice.truckId,
        paymentTerms: {
          ...baseCfg.paymentTerms,
          depositPercentage: effectivePct,
          collect100PercentUpfront: is100,
          depositTermsAndConditions: trimmedTerms,
          cancellationPolicy: trimmedTerms,
        },
        updatedAt: new Date().toISOString(),
      };
      const savedCfg = await cateringService.saveInvoiceTemplateConfig(nextCfg);
      setCustomConfig(savedCfg);

      const updatedInv: CateringInvoice = {
        ...activeInvoice,
        depositTermsAndConditions: trimmedTerms,
        paymentTermsNotes: trimmedTerms,
        brandingConfigSnapshot: savedCfg,
      };
      const savedInv = await cateringService.updateInvoiceDetails(updatedInv);
      setActiveInvoice(savedInv);
      onInvoiceUpdated?.(savedInv);
      setIsEditingDepositTerms(false);
      setDepositAlertBanner({
        type: 'success',
        message: `Saved default deposit terms & settings (${is100 ? '100% Upfront' : `${effectivePct}% Deposit`}) for ${activeInvoice.truckName}!`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } catch (err: any) {
      console.error('Error saving truck default deposit terms:', err);
      setDepositAlertBanner({
        type: 'error',
        message: `Failed to save default truck terms: ${err?.message || 'Permission or network error.'}`,
      });
      setTimeout(() => setDepositAlertBanner(null), 4500);
    } finally {
      setIsSavingDepositSettings(false);
    }
  };

  const handleToggleOptionalUpgradeInInvoice = async (addon: any, idx: number) => {
    if (!activeInvoice) return;
    const addonKey = String(addon.id || addon.name || `addon-${idx}`);
    const headcount = Math.max(1, Number(activeInvoice.headcount) || 50);
    const calcType = String(addon.calculation_type || addon.unit || addon.unitLabel || '').toLowerCase();
    const isPerGuest =
      calcType === 'per_guest' ||
      calcType.includes('person') ||
      calcType.includes('guest') ||
      calcType.includes('head') ||
      (!calcType.includes('flat') && !calcType.includes('event') && !calcType.includes('fixed'));
    const unitRate = Number(addon.pricePerUnit ?? addon.unit_price ?? addon.price ?? addon.rate ?? addon.amount ?? 0) || 0;
    const qty = isPerGuest ? headcount : 1;
    const totalPrice = Number((unitRate * qty).toFixed(2));
    const rateLabel = isPerGuest ? `+$${unitRate.toFixed(2)}/guest` : `+$${unitRate.toFixed(2)} flat fee`;
    const upgradeDescription = `Selected Upgrade: ${addon.name} (${rateLabel})`;

    const currentItems = Array.isArray(activeInvoice.lineItems) ? [...activeInvoice.lineItems] : [];
    const existingIdx = currentItems.findIndex(
      (li: any) =>
        li.addonId === addonKey ||
        String(li.description || '').toLowerCase().includes(`selected upgrade: ${String(addon.name || '').toLowerCase()}`) ||
        String(li.description || '').toLowerCase() === String(addon.name || '').toLowerCase()
    );

    let nextItems: any[];
    const currentSelectedIds = new Set<string>(
      Array.isArray(linkedBid?.selectedAddOnIds)
        ? linkedBid.selectedAddOnIds
        : Array.isArray(linkedQuote?.selectedAddOnIds)
        ? linkedQuote.selectedAddOnIds
        : []
    );

    if (existingIdx >= 0) {
      nextItems = currentItems.filter((_, i) => i !== existingIdx);
      currentSelectedIds.delete(addonKey);
      if (addon.name) currentSelectedIds.delete(addon.name);
    } else {
      nextItems = [
        ...currentItems,
        {
          title: upgradeDescription,
          description: isPerGuest
            ? `${addon.description ? `${addon.description} • ` : ''}${rateLabel} × ${headcount} guests`
            : addon.description || `Optional Flat-Fee Upgrade (${rateLabel})`,
          price: isPerGuest ? unitRate : Number((unitRate / Math.max(1, headcount)).toFixed(2)),
          category: 'upgrade' as const,
          quantity: qty,
          unitPrice: unitRate,
          totalPrice,
          unitLabel: rateLabel,
          isUpgrade: true,
          addonId: addonKey,
        },
      ];
      currentSelectedIds.add(addonKey);
    }

    const updatedInv = recalculateInvoiceTotalsFromLineItems(nextItems, activeInvoice);
    setActiveInvoice(updatedInv);

    if (linkedBid?.id && isOwner) {
      const nextIds = Array.from(currentSelectedIds);
      setLinkedBid({ ...linkedBid, selectedAddOnIds: nextIds, totalBidAmount: updatedInv.subtotalAmount });
      try {
        await cateringService.updateBidClientSelections(
          linkedBid.id,
          {
            selectedAddOnIds: nextIds,
            totalBidAmount: updatedInv.subtotalAmount,
            perPersonRate: Number((updatedInv.subtotalAmount / headcount).toFixed(2)),
          },
          { allowOwnerOverride: true }
        );
      } catch (e) {
        console.warn('Could not sync toggled upgrade to linked bid:', e);
      }
    }
  };

  const handleAddCustomUpgradeLineItem = () => {
    if (!activeInvoice || !newUpgradeName.trim()) return;
    const rate = parseFloat(newUpgradeRate);
    if (isNaN(rate) || rate <= 0) return;
    const headcount = Math.max(1, Number(activeInvoice.headcount) || 50);
    const isPerGuest = newUpgradeMode === 'PER_GUEST';
    const qty = isPerGuest ? headcount : 1;
    const totalPrice = Number((rate * qty).toFixed(2));
    const rateLabel = isPerGuest ? `+$${rate.toFixed(2)}/guest` : `+$${rate.toFixed(2)} flat fee`;
    const itemTitle = `Selected Upgrade: ${newUpgradeName.trim()} (${rateLabel})`;
    const newItem = {
      title: itemTitle,
      description: isPerGuest ? `${rateLabel} × ${headcount} guests` : `Optional Flat-Fee Upgrade (${rateLabel})`,
      price: isPerGuest ? rate : Number((rate / Math.max(1, headcount)).toFixed(2)),
      category: 'upgrade' as const,
      quantity: qty,
      unitPrice: rate,
      totalPrice,
      unitLabel: rateLabel,
      isUpgrade: true,
    };
    const nextItems = [...(activeInvoice.lineItems || []), newItem];
    const updatedInv = recalculateInvoiceTotalsFromLineItems(nextItems, activeInvoice);
    setActiveInvoice(updatedInv);
    setNewUpgradeName('');
    setNewUpgradeRate('');
  };

  const handleRemoveInvoiceLineItem = (index: number) => {
    if (!activeInvoice) return;
    const nextItems = (activeInvoice.lineItems || []).filter((_, idx) => idx !== index);
    if (nextItems.length === 0) return;
    setActiveInvoice(recalculateInvoiceTotalsFromLineItems(nextItems, activeInvoice));
  };

  if (!isOpen || !activeInvoice) return null;

  const primaryColor = customConfig?.theme.primaryColor || '#0F172A';
  const accentColor = customConfig?.theme.accentColor || '#F59E0B';
  const fontFamily = customConfig?.theme.fontFamily === 'serif' ? 'Georgia, serif' : customConfig?.theme.fontFamily === 'mono' ? 'monospace' : 'inherit';

  const handleSafeClose = () => {
    if (activeInvoice && !(activeInvoice as any)._isUnsavedDraft) {
      onInvoiceUpdated?.(activeInvoice);
    }
    onClose();
  };

  return (
    <>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
        onClick={handleSafeClose}
      >
        <div 
          className="relative w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-y-auto my-auto border border-neutral-200"
          onClick={e => e.stopPropagation()}
        >
          <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-neutral-900 text-white border-b border-neutral-800 shadow-md print:hidden">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg ${isQuoteMode ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base sm:text-lg leading-tight">
                  {isQuoteMode ? 'Catering Quote & Price Summary' : 'Official Catering Invoice'}
                </h3>
                <p className="text-xs text-neutral-400">
                  {isQuoteMode ? 'Quote Reference #' : 'Invoice Reference #'}{activeInvoice.invoiceNumber}
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-2">
              {canCustomize && (
                <>
                  <button
                    onClick={handleSaveEditedInvoice}
                    className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl transition-all border cursor-pointer ${
                      (activeInvoice as any)._isUnsavedDraft
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-xs'
                        : 'text-emerald-300 bg-neutral-800 hover:bg-neutral-700 border-neutral-700'
                    }`}
                    title="Save this invoice record to your catering ledger"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{(activeInvoice as any)._isUnsavedDraft ? 'Save Invoice' : 'Save'}</span>
                  </button>

                  <button
                    onClick={() => {
                      if (!isEditingDetails && activeInvoice.isSentToSquare) {
                        setShowLockWarningModal(true);
                      }
                      setIsEditingDetails(!isEditingDetails);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-all border cursor-pointer ${
                      isEditingDetails 
                        ? 'bg-amber-400 text-neutral-950 border-amber-300 shadow-xs' 
                        : 'text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border-neutral-700'
                    }`}
                    title={activeInvoice.isSentToSquare ? 'Edit event logistics, parking, and instructions (pricing locked)' : 'Edit invoice details and items'}
                  >
                    {activeInvoice.isSentToSquare ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Edit3 className="w-3.5 h-3.5" />}
                    <span>{isEditingDetails ? 'Close Editor' : activeInvoice.isSentToSquare ? 'Edit Event Notes' : 'Edit Details'}</span>
                  </button>

                  <button
                    onClick={() => setIsRunOfShowOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-xl transition-all cursor-pointer"
                    title="View and print Run of Show document for truck drivers and event host (no pricing)"
                  >
                    <Truck className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Run of Show</span>
                  </button>

                  <button
                    onClick={() => setIsCustomizerOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-xl transition-all cursor-pointer"
                    title="Configure truck logo, color accents, and invoice template layout"
                  >
                    <Palette className="w-4 h-4" />
                    <span className="hidden sm:inline">Branding</span>
                  </button>
                </>
              )}

              {isOwner && (
                <button
                  onClick={handleTransferToSquare}
                  disabled={isTransferringSquare}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 rounded-xl transition-all shadow-sm cursor-pointer"
                  title="Generate and send this invoice directly to Square Invoices with a client payment link"
                >
                  {isTransferringSquare ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending to Square...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {activeInvoice.erpSync?.square?.externalInvoiceId
                          ? 'Re-Sync Square Invoice'
                          : 'Send to Square Invoice'}
                      </span>
                    </>
                  )}
                </button>
              )}

              {!isOwner && !isQuoteMode && (
                isAnySquarePaid ? (
                  <button
                    type="button"
                    onClick={() => handleClientDirectPayment('full')}
                    disabled={isProcessingClientPayment}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-xl transition-all shadow-md active:scale-95 cursor-pointer border-none"
                    title="View your Square payment receipt"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>{isProcessingClientPayment ? 'Opening Square...' : 'View Payment Receipt in Square'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleClientDirectPayment('full')}
                    disabled={isProcessingClientPayment}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-xl transition-all shadow-md active:scale-95 cursor-pointer border-none"
                    title="Open Square Invoice checkout screen to pay this invoice"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{isProcessingClientPayment ? 'Opening Square...' : 'Pay Invoice Now'}</span>
                  </button>
                )
              )}

              <button
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-75 rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer"
                title="Download pixel-perfect high-resolution PDF"
              >
                {isDownloadingPdf ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Generating PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </>
                )}
              </button>

              <button
                onClick={handlePrint}
                className="flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-neutral-900 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-sm active:scale-95"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden sm:inline">Print</span>
              </button>

              <button
                onClick={handleSafeClose}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-neutral-200 bg-neutral-800 hover:bg-red-600 hover:text-white border border-neutral-700 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
                title="Close invoice window (Esc)"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
          </div>

          {saveStatus && (
            <div className={`text-xs font-bold px-6 py-2 border-b flex items-center justify-between ${
                saveStatus.includes('Error') ? 'bg-rose-900 text-rose-100 border-rose-700' : 'bg-emerald-900 text-emerald-100 border-emerald-700'
            }`}>
              <span>{saveStatus}</span>
              <button onClick={() => setSaveStatus(null)}><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {isEditingDetails && (
            <div className="bg-slate-900 text-slate-100 p-6 border-b border-slate-800 space-y-4 print:hidden animate-in slide-in-from-top duration-200">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-400" />
                  <h4 className="font-bold text-sm text-white">Food Truck Owner Invoice Override Controls</h4>
                </div>
                <span className="text-xs text-slate-400">Updates render live to PDF & Print outputs</span>
              </div>

              {activeInvoice.isSentToSquare && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-3 text-amber-300 text-xs">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-amber-200 block font-bold">Square Synced — Financial Pricing & Line Items Locked</strong>
                    <span>To ensure 100% agreement with Square Invoices, all monetary amounts, items, and tax rates are locked. You may update operational logistics, parking, service windows, and contact notes below.</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-slate-400 font-bold mb-1 flex items-center justify-between">
                    <span>Invoice Ref Number</span>
                    {activeInvoice.isSentToSquare && <Lock className="w-3 h-3 text-amber-400" />}
                  </label>
                  <input
                    type="text"
                    disabled={activeInvoice.isSentToSquare}
                    value={activeInvoice.invoiceNumber}
                    onChange={e => setActiveInvoice({ ...activeInvoice, invoiceNumber: e.target.value })}
                    className={`w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono focus:border-amber-400 focus:outline-none ${activeInvoice.isSentToSquare ? 'opacity-60 cursor-not-allowed' : ''}`}
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Client Contact Name</label>
                  <input
                    type="text"
                    value={activeInvoice.clientName || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, clientName: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Client Email</label>
                  <input
                    type="email"
                    value={activeInvoice.clientEmail || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, clientEmail: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Client Phone Number</label>
                  <input
                    type="tel"
                    value={activeInvoice.clientPhone || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, clientPhone: e.target.value })}
                    placeholder="e.g. (206) 444-1234"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-slate-400 font-bold mb-1">Company / Event Name (Sent to Square Customer & Invoice)</label>
                  <input
                    type="text"
                    value={(activeInvoice as any).companyName || (activeInvoice as any).eventName || ''}
                    onChange={e =>
                      setActiveInvoice({
                        ...activeInvoice,
                        ...({ companyName: e.target.value, eventName: e.target.value } as any),
                      })
                    }
                    placeholder="e.g. Acme Corporation — Summer Luncheon"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3 bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-amber-300 font-bold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-400" />
                      <span>Event Service Address (Auto-Updates Sales Tax Rate)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {isAutoCalculatingTax && (
                        <span className="flex items-center gap-1 text-[11px] text-amber-400 font-medium">
                          <RefreshCw className="w-3 h-3 animate-spin" /> Calculating WA DOR tax...
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        Jurisdiction: <strong className="text-white">{activeInvoice.taxJurisdictionName || 'WA State Jurisdiction'}</strong> ({activeInvoice.taxRatePct}%)
                      </span>
                    </div>
                  </div>

                  <ControlledAddressField
                    value={activeInvoice.eventAddress}
                    onChange={payload => handleAddressChange(payload)}
                    placeholder="Search address (e.g. 21009 59th Pl S, Kent)..."
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Scheduled Event Date</label>
                  <input
                    type="date"
                    value={activeInvoice.eventDate || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, eventDate: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Scheduled Event Time / Window</label>
                  <input
                    type="text"
                    value={activeInvoice.eventTime || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, eventTime: e.target.value })}
                    placeholder="e.g. 11:30 AM - 2:00 PM (10:30 AM Load-in)"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Guaranteed Headcount</label>
                  <input
                    type="number"
                    min="1"
                    value={activeInvoice.headcount || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, headcount: parseInt(e.target.value) || 0 })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Deposit Due Date</label>
                  <input
                    type="date"
                    value={activeInvoice.depositDueDate || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, depositDueDate: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Balance Due Date</label>
                  <input
                    type="date"
                    value={activeInvoice.balanceDueDate || ''}
                    onChange={e => setActiveInvoice({ ...activeInvoice, balanceDueDate: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-300 font-bold text-xs flex items-center gap-1.5">
                      <span>Destination Sales Tax (%) & WA DOR Loc Code</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleUpdateLiveTaxRate}
                      disabled={isAutoCalculatingTax}
                      className="text-[11px] bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30 px-2 py-0.5 rounded border border-emerald-500/30 font-medium flex items-center gap-1 transition cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isAutoCalculatingTax ? 'animate-spin' : ''}`} />
                      Update Live Tax Rate
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">Sales Tax Rate (%)</div>
                      <input
                        type="number"
                        step="0.05"
                        value={activeInvoice.taxRatePct}
                        onChange={e => handleTaxRateChange(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">WA DOR Loc Code (e.g. 1700)</div>
                      <input
                        type="text"
                        placeholder="e.g. 1700"
                        value={activeInvoice.taxJurisdictionCode || ''}
                        onChange={e => handleTaxCodeChange(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Active: {activeInvoice.taxJurisdictionName || 'Washington State Jurisdiction'}</span>
                    {activeInvoice.taxRateManualOverride !== undefined && (
                      <span className="text-amber-400 font-medium">Manual Override Active</span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Invoice Status</label>
                  <select
                    value={activeInvoice.status}
                    onChange={e => setActiveInvoice({ ...activeInvoice, status: e.target.value as any })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white capitalize focus:border-amber-400 focus:outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="paid">Paid</option>
                    <option value="ISSUED">Issued</option>
                    <option value="PENDING_PAYMENT">Pending Payment</option>
                    <option value="DEPOSIT_PAID">Deposit Paid</option>
                    <option value="PAID_IN_FULL">Paid in Full</option>
                    <option value="VOID">Void</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Custom Payment Terms & Invoice Notes</label>
                <textarea
                  rows={2}
                  value={activeInvoice.paymentTermsNotes || ''}
                  onChange={e => setActiveInvoice({ ...activeInvoice, paymentTermsNotes: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white text-xs focus:border-amber-400 focus:outline-none"
                  placeholder="Enter custom deposit policies, catering notes, or payment instructions..."
                />
              </div>

              {/* Run of Show Driver & Host Logistics Fields */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                  <Truck className="w-4 h-4 text-amber-400" />
                  <span>Driver Dispatch & Host Run of Show Details</span>
                  <span className="text-[10px] text-slate-400 font-normal">(Shared with food truck drivers & on-site staff)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-400 font-bold mb-1">Load-in / Arrival Time</label>
                    <input
                      type="text"
                      value={activeInvoice.loadInTime || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, loadInTime: e.target.value })}
                      placeholder="e.g. 10:30 AM (1 Hr Prior)"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold mb-1">Food Service Start Time</label>
                    <input
                      type="text"
                      value={activeInvoice.foodServiceStartTime || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, foodServiceStartTime: e.target.value })}
                      placeholder="e.g. 11:30 AM"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold mb-1">Food Service End Time</label>
                    <input
                      type="text"
                      value={activeInvoice.foodServiceEndTime || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, foodServiceEndTime: e.target.value })}
                      placeholder="e.g. 1:30 PM"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-slate-400 font-bold mb-1">Parking & Truck Clearance Instructions</label>
                    <input
                      type="text"
                      value={activeInvoice.parkingInfo || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, parkingInfo: e.target.value })}
                      placeholder="e.g. North courtyard loading dock, 14ft clearance, 50A hookup"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold mb-1">On-Site Host Contact Name</label>
                    <input
                      type="text"
                      value={activeInvoice.eventContactName || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, eventContactName: e.target.value })}
                      placeholder="e.g. Sarah Jenkins (Coordinator)"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-bold mb-1">On-Site Host Contact Phone</label>
                    <input
                      type="tel"
                      value={activeInvoice.eventContactPhone || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, eventContactPhone: e.target.value })}
                      placeholder="e.g. (206) 555-0199"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-slate-400 font-bold mb-1">Special Instructions & Dietary Notes</label>
                    <textarea
                      rows={2}
                      value={activeInvoice.specialNotes || ''}
                      onChange={e => setActiveInvoice({ ...activeInvoice, specialNotes: e.target.value })}
                      placeholder="e.g. 5 Gluten-free boxes required, gate code #4412 for departure"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white text-xs focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Upgrades & Invoice Line Items Manager (Synced with Square on Re-Sync) */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Optional Event Upgrades & Line Items (Sent to Square on Sync / Re-Sync)</span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Subtotal: <strong className="text-white">${(activeInvoice.subtotalAmount || 0).toFixed(2)}</strong> • Total w/ Tax: <strong className="text-emerald-400">${(activeInvoice.totalAmount || 0).toFixed(2)}</strong>
                  </span>
                </div>

                {/* Proposal Optional Upgrades Checkboxes (if linked bid or quote has optionalAddOns) */}
                {(() => {
                  const rawAddOns: any[] =
                    (Array.isArray(linkedBid?.optionalAddOns) && linkedBid.optionalAddOns.length > 0
                      ? linkedBid.optionalAddOns
                      : Array.isArray(linkedQuote?.optionalAddOns) && linkedQuote.optionalAddOns.length > 0
                      ? linkedQuote.optionalAddOns
                      : []);
                  const upsellAddOns = rawAddOns.filter(
                    a => a.inclusionMode !== 'INCLUDED' && !a.isDefaultIncluded
                  );
                  if (upsellAddOns.length === 0) return null;
                  return (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-300 block">
                        Toggle Proposal Optional Upgrades:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {upsellAddOns.map((addon, idx) => {
                          const addonKey = String(addon.id || addon.name || `addon-${idx}`);
                          const isIncludedNow = (activeInvoice.lineItems || []).some(
                            (li: any) =>
                              li.addonId === addonKey ||
                              String(li.description || '').toLowerCase().includes(`selected upgrade: ${String(addon.name || '').toLowerCase()}`) ||
                              String(li.description || '').toLowerCase() === String(addon.name || '').toLowerCase()
                          );
                          const unitRate = Number(addon.pricePerUnit ?? addon.unit_price ?? addon.price ?? addon.rate ?? 0) || 0;
                          const calcType = String(addon.calculation_type || addon.unit || addon.unitLabel || '').toLowerCase();
                          const isPerGuest =
                            calcType === 'per_guest' ||
                            calcType.includes('person') ||
                            calcType.includes('guest') ||
                            (!calcType.includes('flat') && !calcType.includes('event') && !calcType.includes('fixed'));
                          return (
                            <label
                              key={addonKey}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                                isIncludedNow
                                  ? 'bg-amber-500/20 border-amber-400 text-white'
                                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={isIncludedNow}
                                  onChange={() => handleToggleOptionalUpgradeInInvoice(addon, idx)}
                                  className="rounded border-slate-600 text-amber-500 focus:ring-amber-400"
                                />
                                <span className="font-semibold">{addon.name}</span>
                              </div>
                              <span className="font-mono text-[11px] text-amber-300">
                                {isPerGuest ? `+$${unitRate.toFixed(2)}/guest` : `+$${unitRate.toFixed(2)} flat`}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Current Invoice Line Items List */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-300 block">
                    Active Invoice Line Items ({(activeInvoice.lineItems || []).length}):
                  </span>
                  <div className="divide-y divide-slate-700/80 bg-slate-800/90 border border-slate-700 rounded-xl overflow-hidden">
                    {(activeInvoice.lineItems || []).map((li, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-white block truncate">{li.description}</span>
                          <span className="text-[11px] text-slate-400 font-mono">
                            Qty {li.quantity || 1} × ${Number(li.unitPrice || 0).toFixed(2)} = ${Number(li.totalPrice ?? ((Number(li.quantity) || 1) * Number(li.unitPrice || 0))).toFixed(2)}
                          </span>
                        </div>
                        {(activeInvoice.lineItems || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveInvoiceLineItem(idx)}
                            className="px-2 py-1 text-[10px] font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-md cursor-pointer shrink-0"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Add Optional Upgrade / Line Item Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-slate-800/60 p-3 rounded-xl border border-slate-700 text-xs">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] text-slate-400 font-bold mb-1">Add Optional Upgrade / Item Name</label>
                    <input
                      type="text"
                      value={newUpgradeName}
                      onChange={e => setNewUpgradeName(e.target.value)}
                      placeholder="e.g. Artisanal Agua Fresca Bar, Extra Service Hour"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] text-slate-400 font-bold mb-1">Rate ($)</label>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      value={newUpgradeRate}
                      onChange={e => setNewUpgradeRate(e.target.value)}
                      placeholder="e.g. 4.50"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] text-slate-400 font-bold mb-1">Pricing Mode</label>
                    <select
                      value={newUpgradeMode}
                      onChange={e => setNewUpgradeMode(e.target.value as 'PER_GUEST' | 'FLAT')}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white focus:border-amber-400 focus:outline-none"
                    >
                      <option value="PER_GUEST">Per Guest (×{activeInvoice.headcount || 1})</option>
                      <option value="FLAT">Flat Fee (×1)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddCustomUpgradeLineItem}
                      disabled={!newUpgradeName.trim() || !newUpgradeRate}
                      className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      + Add Item
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  onClick={() => setActiveInvoice(invoice)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Original
                </button>
                <button
                  onClick={handleSaveEditedInvoice}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" /> Save Changes & Update Invoice
                </button>
              </div>
            </div>
          )}

          <div 
            ref={printRef} 
            className="p-8 sm:p-12 bg-white text-neutral-900 print:p-0"
            style={{ fontFamily }}
            id="printable-invoice-canvas"
          >
            <div className="h-2 w-full rounded-t -mt-8 -mx-8 sm:-mt-12 sm:-mx-12 mb-6" style={{ backgroundColor: accentColor }} />

            {/* Top Full-Width Logo Banner if configured */}
            {showLogo && logoPosition === 'BANNER' && (
              <div className="mb-6 pb-4 border-b border-neutral-200 text-center">
                <img
                  src={displayLogoUrl}
                  alt={`${activeInvoice.truckName} Banner`}
                  style={{ maxHeight: `${logoHeight}px` }}
                  className="mx-auto object-contain"
                />
              </div>
            )}

            <div className={`flex flex-col sm:flex-row justify-between items-start gap-6 pb-8 border-b border-neutral-200 ${
              logoPosition === 'CENTER' ? 'items-center text-center sm:text-left' : ''
            }`}>
              <div>
                {/* Left or Header Logo */}
                {showLogo && (logoPosition === 'LEFT' || logoPosition === 'CENTER') && (
                  <div className={`mb-3 ${logoPosition === 'CENTER' ? 'flex justify-center sm:justify-start' : ''}`}>
                    <img
                      src={displayLogoUrl}
                      alt={`${activeInvoice.truckName} Logo`}
                      style={{ maxHeight: `${logoHeight}px` }}
                      className={`object-contain ${
                        logoShape === 'circle'
                          ? 'rounded-full border border-neutral-200 shadow-2xs'
                          : logoShape === 'badge'
                          ? 'p-1.5 bg-neutral-50 rounded-xl border border-neutral-200 shadow-2xs'
                          : 'rounded-lg'
                      }`}
                    />
                  </div>
                )}

                <div className="flex items-center gap-2.5 mb-2">
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    <CheckCircle className="w-3.5 h-3.5" /> {isQuoteMode ? 'Quote Verified' : 'Booked & Verified'}
                  </span>
                </div>
                <h1 className="text-3xl font-black tracking-tight" style={{ color: primaryColor }}>
                  {activeInvoice.truckName}
                </h1>
                {customConfig?.branding.tagline ? (
                  <p className="text-xs text-neutral-500 font-semibold mt-1">
                    {customConfig.branding.tagline}
                  </p>
                ) : (
                  <p className="text-sm text-neutral-500 mt-1">
                    {isQuoteMode ? 'Official Catering Proposal & Price Estimate' : 'Official Mobile Catering Agreement & Tax Invoice'}
                  </p>
                )}
              </div>

              <div className="sm:text-right bg-neutral-50 p-4 rounded-xl border border-neutral-200/80 min-w-[220px]">
                {/* Right Logo if configured */}
                {showLogo && logoPosition === 'RIGHT' && (
                  <div className="mb-3 flex justify-end">
                    <img
                      src={displayLogoUrl}
                      alt={`${activeInvoice.truckName} Logo`}
                      style={{ maxHeight: `${logoHeight}px` }}
                      className={`object-contain ${
                        logoShape === 'circle'
                          ? 'rounded-full border border-neutral-200 shadow-2xs'
                          : logoShape === 'badge'
                          ? 'p-1.5 bg-white rounded-xl border border-neutral-200 shadow-2xs'
                          : 'rounded-lg'
                      }`}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 mb-2">
                  {(activeInvoice.isSentToSquare || activeInvoice.erpSync?.square?.externalInvoiceId || activeInvoice.status === 'PENDING_PAYMENT') ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
                        <CreditCard className="w-3 h-3 text-indigo-600" />
                        Sent To Square
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider border shadow-2xs ${
                        activeInvoice.status === 'paid' || activeInvoice.status === 'PAID_IN_FULL'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : activeInvoice.status === 'DEPOSIT_PAID'
                          ? 'bg-teal-100 text-teal-800 border-teal-300'
                          : activeInvoice.status === 'VOID'
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}>
                        {activeInvoice.status === 'paid' || activeInvoice.status === 'PAID_IN_FULL' ? (
                          <>
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            Paid in Full
                          </>
                        ) : activeInvoice.status === 'DEPOSIT_PAID' ? (
                          <>
                            <CheckCircle className="w-3 h-3 text-teal-600" />
                            Deposit Paid
                          </>
                        ) : activeInvoice.status === 'VOID' ? (
                          'VOID'
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-600" />
                            Pending Payment
                          </>
                        )}
                      </span>
                    </>
                  ) : (
                    <span className={`px-2 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider border ${
                      isQuoteMode
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : activeInvoice.status === 'paid' || activeInvoice.status === 'PAID_IN_FULL'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : activeInvoice.status === 'sent'
                        ? 'bg-blue-100 text-blue-800 border-blue-300'
                        : 'bg-purple-100 text-purple-900 border-purple-300'
                    }`}>
                      {isQuoteMode ? 'QUOTE / ESTIMATE' : activeInvoice.status.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="text-xs uppercase font-bold text-neutral-400">
                  {isQuoteMode ? 'Quote Number' : 'Invoice Number'}
                </div>
                <div className="text-xl font-mono font-bold text-neutral-900">{activeInvoice.invoiceNumber}</div>
                
                <div className="text-xs uppercase font-bold text-neutral-400 mt-2">
                  {isQuoteMode ? 'Quote Date' : 'Issue Date'}
                </div>
                <div className="text-sm font-medium text-neutral-700">
                  {new Date(activeInvoice.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
                {isAnySquarePaid && (
                  <div className="mt-3 pt-2.5 border-t border-emerald-200 bg-emerald-50/90 -mx-2 px-2.5 py-2 rounded-lg text-left sm:text-right">
                    <div className="text-[10px] uppercase font-black tracking-wider text-emerald-700 flex items-center sm:justify-end gap-1">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      <span>Payment Recorded</span>
                    </div>
                    <div className="text-sm font-black font-mono text-emerald-900 mt-0.5">
                      Amount Paid: ${resolvedAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700">
                      Date Paid: {formattedPaidDate}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 py-8 border-b border-neutral-200 text-sm">
              <div>
                <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-3 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> Bill To / Client
                </h4>
                <p className="font-bold text-neutral-900 text-base">{activeInvoice.clientName}</p>
                <div className="mt-2 space-y-1 text-neutral-600">
                  <p className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-neutral-400 shrink-0" />
                    <span>{activeInvoice.clientEmail}</span>
                  </p>
                  {activeInvoice.clientPhone && (
                    <p className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-neutral-400 shrink-0" />
                      <span>{activeInvoice.clientPhone}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-3 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Event Execution Details
                </h4>
                <div className="space-y-2 text-neutral-700">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="font-medium">{activeInvoice.eventAddress}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs bg-neutral-100 p-2.5 rounded-lg">
                    <span className="text-neutral-500">Scheduled Service Date:</span>
                    <span className="font-bold text-neutral-900">{activeInvoice.eventDate}</span>
                  </div>
                  {activeInvoice.eventTime && (
                    <div className="flex items-center justify-between text-xs bg-neutral-100 p-2.5 rounded-lg">
                      <span className="text-neutral-500 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-neutral-400" /> Service Window:
                      </span>
                      <span className="font-bold text-neutral-900">{activeInvoice.eventTime}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs bg-neutral-100 p-2.5 rounded-lg">
                    <span className="text-neutral-500">Guaranteed Headcount:</span>
                    <span className="font-bold text-neutral-900">{activeInvoice.headcount} Guests</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="py-8 border-b border-neutral-200">
              <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-4">
                Catering Package & Included Line Items
              </h4>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 text-xs font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50">
                      <th className="py-3 px-4 rounded-l-lg">Item Description</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-center">Qty (Guests)</th>
                      <th className="py-3 px-4 text-right">Unit Rate</th>
                      <th className="py-3 px-4 text-right rounded-r-lg">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-sm">
                    {activeInvoice.lineItems.map((item, idx) => {
                      const isFlatOrSingle = item.category === 'service' || item.unitLabel === 'flat fee' || item.quantity === 1;
                      const resolvedQty = item.quantity !== undefined ? item.quantity : (isFlatOrSingle ? 1 : (activeInvoice.headcount || 0));
                      const resolvedUnitPrice = Number(item.unitPrice !== undefined ? item.unitPrice : item.price || 0);
                      const resolvedLineSubtotal = item.totalPrice !== undefined
                        ? Number(item.totalPrice)
                        : resolvedUnitPrice * resolvedQty;
                      const isUpgradeRow = Boolean(item.isUpgrade) || item.category === 'upgrade' || item.title.toLowerCase().includes('upgrade') || item.title.toLowerCase().includes('add-on');

                      return (
                        <tr key={idx} className={`hover:bg-neutral-50/50 ${isUpgradeRow ? 'bg-amber-50/30' : ''}`}>
                          <td className="py-3.5 px-4 font-medium text-neutral-900">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{item.title}</span>
                              {isUpgradeRow && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                  +{resolvedUnitPrice >= 0 ? `$${resolvedUnitPrice.toFixed(2)}` : `-$${Math.abs(resolvedUnitPrice).toFixed(2)}`} {item.unitLabel || (resolvedQty === 1 ? 'flat' : '/ guest')}
                                </span>
                              )}
                            </div>
                            {item.description && (
                              <div className="text-xs text-neutral-500 font-normal mt-0.5">{item.description}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`text-xs capitalize px-2 py-0.5 rounded border ${
                              isUpgradeRow
                                ? 'bg-amber-100/80 text-amber-900 border-amber-200 font-semibold'
                                : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                            }`}>
                              {item.category || 'entree'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center text-neutral-600 tabular-nums">
                            {resolvedQty} {resolvedQty === 1 && isFlatOrSingle ? '(Flat)' : ''}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-neutral-600 tabular-nums">
                            {isUpgradeRow && resolvedUnitPrice > 0 ? '+' : ''}${resolvedUnitPrice.toFixed(2)}
                            <span className="block text-[10px] text-neutral-400 font-sans">
                              {item.unitLabel || (isFlatOrSingle ? 'flat fee' : 'per guest')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold text-neutral-900 tabular-nums">
                            {isUpgradeRow && resolvedLineSubtotal > 0 ? '+' : ''}${resolvedLineSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {isOwner && taxErrorMessage && (
                <div className="mt-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-900 print:hidden">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-amber-900 leading-snug">
                        {taxErrorMessage}
                      </p>
                      <p className="text-[11px] text-amber-800/80 mt-0.5">
                        Please check the event street address or enter the tax rate manually.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 bg-white/80 px-3 py-1.5 rounded-lg border border-amber-300 shadow-2xs">
                    <label className="text-xs font-bold text-neutral-800">Manual Tax (%):</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="25"
                      value={activeInvoice.taxRatePct}
                      onChange={e => handleTaxRateChange(parseFloat(e.target.value) || 0)}
                      className="w-20 bg-white border border-neutral-300 rounded px-2 py-1 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-col sm:flex-row justify-end items-end">
                <div className="w-full sm:w-80 space-y-2 text-sm bg-neutral-50 p-5 rounded-xl border border-neutral-200">
                  <div className="flex justify-between text-neutral-600">
                    <span>Food & Beverage Subtotal:</span>
                    <span className="font-mono font-medium">${(activeInvoice.subtotalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600 text-xs">
                    <div>
                      <span>Sales Tax ({activeInvoice.taxRatePct}%):</span>
                      <div className="text-[10px] text-neutral-400 font-medium">
                        {activeInvoice.taxJurisdictionName || 'WA State Jurisdiction'} {activeInvoice.taxJurisdictionCode ? `(#${activeInvoice.taxJurisdictionCode})` : ''}
                      </div>
                    </div>
                    <span className="font-mono font-medium">${Number(activeInvoice.taxAmount || 0).toFixed(2)}</span>
                  </div>
                  <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-neutral-950 text-base">
                    <span>Total Event Contract:</span>
                    <span className="font-mono text-amber-600 font-black">${(activeInvoice.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                  </div>
                  {isAnySquarePaid && (
                    <div className="border-t border-emerald-200 pt-2.5 mt-2 space-y-1.5 bg-emerald-50/80 -mx-2 px-2.5 py-2 rounded-lg">
                      <div className="flex justify-between items-center text-emerald-800 font-bold text-xs">
                        <span className="flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Amount Paid:</span>
                        </span>
                        <span className="font-mono font-black text-emerald-700">
                          ${resolvedAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-emerald-700 text-xs font-semibold">
                        <span>Date Paid:</span>
                        <span>{formattedPaidDate}</span>
                      </div>
                      <div className="flex justify-between items-center text-neutral-900 font-bold text-xs pt-1 border-t border-emerald-200/70">
                        <span>Remaining Balance:</span>
                        <span className="font-mono">
                          ${(isPaidInFull ? 0 : Number(activeInvoice.balanceDueAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="py-8 border-b border-neutral-200 space-y-5">
              {(() => {
                const totalContract = Number(activeInvoice.totalAmount || 0);
                const currentDep = Number(activeInvoice.depositDueAmount || 0);
                const is100Upfront = Boolean(
                  activeInvoice.collect100PercentUpfront ||
                  activeInvoice.depositPercentage === 100 ||
                  (totalContract > 0 && Math.abs(currentDep - totalContract) < 0.01)
                );
                const effectivePct = is100Upfront
                  ? 100
                  : Number(
                      activeInvoice.depositPercentage ??
                      (totalContract > 0
                        ? Number(((currentDep / totalContract) * 100).toFixed(1))
                        : customConfig?.paymentTerms?.depositPercentage ?? 25)
                    );
                const resolvedDepositTerms =
                  activeInvoice.depositTermsAndConditions ||
                  customConfig?.paymentTerms?.depositTermsAndConditions ||
                  activeInvoice.paymentTermsNotes ||
                  customConfig?.paymentTerms?.cancellationPolicy ||
                  DEFAULT_STANDARD_DEPOSIT_TERMS;

                return (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-500 flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            {isQuoteMode
                              ? 'Estimated Reservation Deposit & Payment Breakdown'
                              : 'Required Deposit & Payment Schedule'}
                          </span>
                        </h4>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide border ${
                            is100Upfront
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : activeInvoice.isCustomDepositAmount
                              ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {is100Upfront
                            ? '100% Upfront Payment'
                            : activeInvoice.isCustomDepositAmount
                            ? `Custom Deposit ($${currentDep.toLocaleString(undefined, { minimumFractionDigits: 2 })} • ${effectivePct}%)`
                            : `${effectivePct}% Deposit Required`}
                        </span>
                        {(isDepositPaid || isPaidInFull) && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-md text-[11px] font-black uppercase tracking-widest bg-emerald-600 text-white border-2 border-emerald-700 shadow-xs">
                            <CheckCircle className="w-3.5 h-3.5 text-white" />
                            <span>PAID • {formattedDepositPaidDate}</span>
                          </span>
                        )}
                      </div>

                      {isOwner && (
                        <div
                          className="flex flex-wrap items-center gap-2 print:hidden"
                          data-pdf-ignore="true"
                        >
                          {/* 100% Upfront Toggle Switch */}
                          <button
                            type="button"
                            disabled={isSavingDepositSettings}
                            onClick={() => handleToggle100PercentUpfront(!is100Upfront)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                              is100Upfront
                                ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                                : 'bg-white text-neutral-700 border-neutral-300 hover:border-amber-400 hover:bg-amber-50/50'
                            }`}
                            title="Toggle between collecting 100% of total contract upfront vs. partial reservation deposit"
                          >
                            <span
                              className={`w-7 h-4 flex items-center rounded-full p-0.5 transition-colors ${
                                is100Upfront ? 'bg-emerald-900/50 justify-end' : 'bg-neutral-300 justify-start'
                              }`}
                            >
                              <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                            </span>
                            <span>Collect 100% Upfront</span>
                          </button>

                          {/* Modify Deposit Amount Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setCustomDepositInput(currentDep.toFixed(2));
                              setIsEditingDepositConfig(prev => !prev);
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                              isEditingDepositConfig
                                ? 'bg-amber-400 text-neutral-950 border-amber-300'
                                : 'bg-neutral-900 text-amber-300 border-neutral-800 hover:bg-neutral-800'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEditingDepositConfig ? 'Done Modifying Deposit' : 'Modify Deposit Amount'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* UI Feedback Alert Banner for Deposit & Terms Updates */}
                    {depositAlertBanner && (
                      <div
                        data-pdf-ignore="true"
                        className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 print:hidden ${
                          depositAlertBanner.type === 'error'
                            ? 'bg-rose-50 text-rose-900 border-rose-300'
                            : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {depositAlertBanner.type === 'error' ? (
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          ) : (
                            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          <span>{depositAlertBanner.message}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDepositAlertBanner(null)}
                          className="text-neutral-500 hover:text-neutral-800 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Owner Deposit Amount & Percentage Modifier Drawer */}
                    {isOwner && isEditingDepositConfig && (
                      <div
                        data-pdf-ignore="true"
                        className="p-4 bg-slate-900 text-slate-100 rounded-xl border border-slate-700 space-y-3.5 print:hidden shadow-md"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-amber-400" />
                            <span className="text-xs font-bold text-white">
                              Customize Required Deposit Amount or Collect 100% Upfront
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono">
                            Total Contract: <strong className="text-amber-300">${totalContract.toFixed(2)}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                          {/* Quick Preset Buttons */}
                          <div className="md:col-span-5 space-y-1">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Quick Deposit Presets
                            </label>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[25, 50, 75, 100].map(pct => {
                                const isActivePct = !activeInvoice.isCustomDepositAmount && Math.round(effectivePct) === pct;
                                return (
                                  <button
                                    key={pct}
                                    type="button"
                                    disabled={isSavingDepositSettings}
                                    onClick={() => handleApplyDepositPercentage(pct)}
                                    className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                      isActivePct
                                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                                        : 'bg-slate-800 text-slate-200 border-slate-700 hover:border-amber-400/60'
                                    }`}
                                  >
                                    {pct === 100 ? '100% Full' : `${pct}%`}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Custom Dollar Deposit Input */}
                          <div className="md:col-span-4 space-y-1">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Custom Deposit Amount ($)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <div className="relative flex-1">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-amber-400">
                                  $
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={totalContract}
                                  value={customDepositInput}
                                  onChange={e => handleCustomDepositDollarChange(e.target.value)}
                                  className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-6 pr-2.5 py-1.5 text-xs font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                                  placeholder="0.00"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={isSavingDepositSettings}
                                onClick={handleSaveCustomDepositAmount}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
                              >
                                Apply $
                              </button>
                            </div>
                          </div>

                          {/* Save as Truck Default Deposit Button */}
                          <div className="md:col-span-3">
                            <button
                              type="button"
                              disabled={isSavingDepositSettings}
                              onClick={handleSaveTruckDefaultDepositAndTerms}
                              className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                              title={`Save ${is100Upfront ? '100% Upfront' : `${effectivePct}% Deposit`} as default for ${activeInvoice.truckName}`}
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>Save Truck Default</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Deposit & Remaining Balance Breakdown Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div
                        className={`p-4 rounded-xl border transition-colors relative ${
                          isDepositPaid || isPaidInFull
                            ? 'bg-emerald-50/80 border-emerald-400'
                            : is100Upfront
                            ? 'bg-emerald-50/70 border-emerald-300'
                            : 'bg-amber-50/60 border-amber-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                          <span
                            className={`text-xs font-bold uppercase ${
                              isDepositPaid || isPaidInFull || is100Upfront ? 'text-emerald-900' : 'text-amber-900'
                            }`}
                          >
                            {is100Upfront
                              ? '100% Full Upfront Payment (Required)'
                              : isQuoteMode
                              ? `Deposit to Reserve (${effectivePct}% Estimated)`
                              : `Deposit to Reserve (${activeInvoice.isCustomDepositAmount ? 'Custom' : `${effectivePct}%`} Required)`}
                          </span>
                          {isDepositPaid || isPaidInFull ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-600 text-white text-xs font-black uppercase tracking-wider rounded border border-emerald-700 shadow-2xs">
                              <CheckCircle className="w-3 h-3" />
                              <span>PAID ({formattedDepositPaidDate})</span>
                            </span>
                          ) : (
                            <span
                              className={`px-2 py-0.5 text-xs font-bold rounded ${
                                is100Upfront
                                  ? 'bg-emerald-200 text-emerald-950'
                                  : 'bg-amber-200 text-amber-900'
                              }`}
                            >
                              Due: {isQuoteMode ? 'Upon Booking Acceptance' : (activeInvoice.depositDueDate || 'Upon Acceptance')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <div
                            className={`text-2xl font-black font-mono ${
                              isDepositPaid || isPaidInFull || is100Upfront ? 'text-emerald-950' : 'text-amber-950'
                            }`}
                          >
                            ${currentDep.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          {isOwner && !isEditingDepositConfig && (
                            <button
                              type="button"
                              data-pdf-ignore="true"
                              onClick={() => {
                                setCustomDepositInput(currentDep.toFixed(2));
                                setIsEditingDepositConfig(true);
                              }}
                              className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline print:hidden cursor-pointer"
                            >
                              Edit Amount
                            </button>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-1 ${
                            is100Upfront ? 'text-emerald-800/90' : 'text-amber-800/80'
                          }`}
                        >
                          {is100Upfront
                            ? '100% upfront payment locks in your event date, truck staging, and full catering contract.'
                            : isQuoteMode
                            ? 'Reserves truck calendar staging for your date once you confirm this proposal.'
                            : 'Guarantees truck reservation on calendar for your requested date and time.'}
                        </p>
                      </div>

                      <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-xl">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-neutral-600 uppercase">Remaining Balance</span>
                          <span className="px-2 py-0.5 bg-neutral-200 text-neutral-700 text-xs font-medium rounded">
                            {is100Upfront
                              ? 'Paid in Full Upfront'
                              : `Due: ${activeInvoice.balanceDueDate || 'Event Date'}`}
                          </span>
                        </div>
                        <div className="text-2xl font-black text-neutral-800 font-mono">
                          ${(activeInvoice.balanceDueAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <p className="text-xs text-neutral-500 mt-1">
                          {is100Upfront
                            ? 'No remaining balance due on event day once 100% upfront payment is completed.'
                            : 'Final balance due prior to load-in at event location.'}
                        </p>
                      </div>
                    </div>

                    {/* Standard Deposit Terms & Conditions Area (Saves Default per Truck & Editable) */}
                    <div className="p-4 bg-neutral-50/90 border border-neutral-200/90 rounded-xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-800">
                            Standard Deposit Terms & Conditions
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-200/80 text-neutral-700">
                            {activeInvoice.truckName}
                          </span>
                        </div>

                        {isOwner && (
                          <div
                            className="flex items-center gap-2 print:hidden"
                            data-pdf-ignore="true"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!isEditingDepositTerms) {
                                  setDraftDepositTerms(resolvedDepositTerms);
                                }
                                setIsEditingDepositTerms(prev => !prev);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 transition-colors cursor-pointer shadow-2xs"
                            >
                              <Edit3 className="w-3 h-3 text-amber-600" />
                              <span>{isEditingDepositTerms ? 'Close Terms Editor' : 'Edit Deposit Terms'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {isOwner && isEditingDepositTerms ? (
                        <div
                          data-pdf-ignore="true"
                          className="space-y-3 pt-1 print:hidden"
                        >
                          <textarea
                            rows={3}
                            value={draftDepositTerms}
                            onChange={e => setDraftDepositTerms(e.target.value)}
                            placeholder="Enter standard deposit terms, cancellation timeframe, and upfront payment conditions for this truck..."
                            className="w-full p-3 bg-white border border-neutral-300 rounded-xl text-xs text-neutral-900 leading-relaxed focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={isSavingDepositSettings}
                              onClick={() => {
                                const truckDefault =
                                  customConfig?.paymentTerms?.depositTermsAndConditions ||
                                  DEFAULT_STANDARD_DEPOSIT_TERMS;
                                setDraftDepositTerms(truckDefault);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-neutral-200/70 hover:bg-neutral-200 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset to Default</span>
                            </button>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isSavingDepositSettings}
                                onClick={handleSaveDepositTermsForInvoiceOnly}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-neutral-800 hover:bg-neutral-700 text-white transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 text-amber-400" />
                                <span>Apply to This Invoice Only</span>
                              </button>

                              <button
                                type="button"
                                disabled={isSavingDepositSettings}
                                onClick={handleSaveTruckDefaultDepositAndTerms}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition-colors cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Save as Default for {activeInvoice.truckName}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
                          {resolvedDepositTerms}
                        </p>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* SQUARE CLIENT PAYMENT LINK & SCANNABLE QR CODE */}
            <div ref={paymentSectionRef}>
              {(() => {
                const squareSync = activeInvoice.erpSync?.square;
                const extSqId = String(
                  squareSync?.externalInvoiceId ||
                  (activeInvoice as any).externalInvoiceId ||
                  (activeInvoice as any).squareInvoiceId ||
                  ''
                ).trim();
                const rawPayUrl = String(
                  activeInvoice.externalPaymentUrl ||
                  activeInvoice.squarePaymentUrl ||
                  squareSync?.paymentUrl ||
                  ''
                ).trim();
                const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
                const fallbackInvoiceKey = extSqId || activeInvoice.id || activeInvoice.invoiceNumber || '';
                const normalizedPathOrUrl = extSqId.startsWith('inv_')
                  ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
                  : simMatch && simMatch[1]
                  ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
                  : rawPayUrl || (fallbackInvoiceKey ? `/api/square/pay-invoice/${encodeURIComponent(fallbackInvoiceKey)}` : '');
                const squarePayUrl = normalizedPathOrUrl.startsWith('/') && typeof window !== 'undefined'
                  ? `${window.location.origin}${normalizedPathOrUrl}`
                  : normalizedPathOrUrl;
                const hasSquareInvoice = Boolean(
                  extSqId ||
                  activeInvoice.isSentToSquare ||
                  squareSync?.status === 'synced' ||
                  (!isQuoteMode && viewerRole === 'CLIENT' && squarePayUrl) ||
                  (squarePayUrl && (activeInvoice.status === 'ISSUED' || activeInvoice.status === 'PENDING_PAYMENT' || activeInvoice.status === 'PAID_IN_FULL' || activeInvoice.status === 'DEPOSIT_PAID'))
                );
                const isPaidInFull =
                  activeInvoice.status === 'paid' ||
                  activeInvoice.status === 'PAID_IN_FULL' ||
                  squareSync?.paymentStatus === 'PAID';
                const isDepositPaid =
                  activeInvoice.status === 'DEPOSIT_PAID' ||
                  squareSync?.paymentStatus === 'PARTIALLY_PAID';
                const effectivePayAmount =
                  activeInvoice.balanceDueAmount !== undefined && activeInvoice.balanceDueAmount > 0
                    ? activeInvoice.balanceDueAmount
                    : activeInvoice.totalAmount || 0;
                const effectiveDepositAmount =
                  activeInvoice.depositDueAmount !== undefined && activeInvoice.depositDueAmount > 0
                    ? activeInvoice.depositDueAmount
                    : Number(((activeInvoice.totalAmount || 0) * 0.5).toFixed(2));

                if (hasSquareInvoice && squarePayUrl) {
                  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(squarePayUrl)}`;
                  return (
                    <div className={`my-6 p-5 bg-gradient-to-br from-emerald-50 via-teal-50/50 to-emerald-100/30 border-2 ${autoFocusPayment ? 'border-emerald-500 ring-4 ring-emerald-500/20' : 'border-emerald-200'} rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6`}>
                      <div className="space-y-2.5 text-center sm:text-left flex-1">
                        <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-xs">
                            <CreditCard className="w-3.5 h-3.5" /> Official Invoice Payment
                          </div>
                          {(extSqId || squareSync?.externalInvoiceId) && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white text-indigo-900 border border-indigo-200 shadow-2xs">
                              Square ID: {extSqId || squareSync?.externalInvoiceId}
                            </span>
                          )}
                          {isPaidInFull ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-xs">
                              <CheckCircle className="w-3.5 h-3.5" /> Paid in Full
                            </span>
                          ) : isDepositPaid ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-teal-600 text-white shadow-xs">
                              <CheckCircle className="w-3.5 h-3.5" /> Deposit Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
                              <Clock className="w-3.5 h-3.5" /> Ready for Payment
                            </span>
                          )}
                        </div>
                        <h4 className="text-lg font-black text-slate-900">
                          {isPaidInFull
                            ? 'Invoice Paid in Full — Thank You!'
                            : isDepositPaid
                            ? 'Reservation Deposit Paid — Thank You!'
                            : 'Pay Your Catering Invoice Securely'}
                        </h4>
                        <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                          {isPaidInFull || isDepositPaid
                            ? `Amount Paid: $${resolvedAmountPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} • Date Paid: ${formattedPaidDate}. Your payment has been recorded and verified for this event.`
                            : 'Pay your deposit or full invoice balance below, scan the QR code with your phone, or open the Square Checkout page.'}
                        </p>

                        <div className="pt-2 flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                          {!isPaidInFull && (
                            <>
                              {!isDepositPaid &&
                                effectiveDepositAmount > 0 &&
                                effectiveDepositAmount < (activeInvoice.totalAmount || 0) && (
                                  <button
                                    type="button"
                                    onClick={() => handleClientDirectPayment('deposit')}
                                    disabled={isProcessingClientPayment}
                                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-1.5 cursor-pointer border-none"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" />
                                    <span>
                                      {isProcessingClientPayment
                                        ? 'Processing...'
                                        : `Pay Deposit Now ($${effectiveDepositAmount.toFixed(2)})`}
                                    </span>
                                  </button>
                                )}

                              <button
                                type="button"
                                onClick={() => handleClientDirectPayment('full')}
                                disabled={isProcessingClientPayment}
                                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-1.5 cursor-pointer border-none"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>
                                  {isProcessingClientPayment
                                    ? 'Processing...'
                                    : `Pay ${isDepositPaid ? 'Remaining Balance' : 'Invoice Now'} ($${effectivePayAmount.toFixed(2)})`}
                                </span>
                              </button>
                            </>
                          )}

                          <a
                            href={squarePayUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-1.5"
                          >
                            <span>
                              {isPaidInFull || isDepositPaid
                                ? 'View Payment Receipt in Square'
                                : `Open Square Checkout ($${effectivePayAmount.toFixed(2)})`}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>

                          {isOwner && (
                            <>
                              <button
                                type="button"
                                onClick={handleReconcileSquarePayment}
                                disabled={isReconcilingSquare || isTransferringSquare}
                                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                title="Query Square live API to check if payment was completed"
                              >
                                {isReconcilingSquare ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle className="w-3.5 h-3.5" />
                                )}
                                <span>Check Payment Status</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleTransferToSquare}
                                disabled={isTransferringSquare || isReconcilingSquare}
                                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                title="Re-push latest invoice details to Square"
                              >
                                {isTransferringSquare ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>Re-Sync Invoice</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(squarePayUrl);
                              setCopiedSquareLink(true);
                              setTimeout(() => setCopiedSquareLink(false), 2000);
                            }}
                            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-emerald-300 text-emerald-900 font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedSquareLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                            <span>{copiedSquareLink ? 'Copied Square Link!' : 'Copy Payment Link'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsRunOfShowOpen(true)}
                            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                            title="Generate Run of Show brief for driver and host (no pricing)"
                          >
                            <Truck className="w-3.5 h-3.5 text-amber-400" />
                            <span>Run of Show</span>
                          </button>
                        </div>
                      </div>

                      {/* QR Code Container */}
                      <div className="bg-white p-3 rounded-2xl border border-emerald-200/80 shadow-md text-center shrink-0">
                        <img 
                          src={qrImageUrl} 
                          alt="Square Client Payment QR Code" 
                          className="w-32 h-32 rounded-lg mx-auto"
                        />
                        <div className="text-[10px] font-mono font-bold text-slate-500 mt-1.5 flex items-center justify-center gap-1">
                          <QrCode className="w-3 h-3 text-emerald-600" /> Scan with Camera
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="my-6 p-5 bg-gradient-to-br from-amber-50/80 via-slate-50 to-indigo-50/40 border border-amber-200/90 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
                    <div className="space-y-1.5 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-2xs">
                        <FileText className="w-3.5 h-3.5" /> {isQuoteMode ? 'Quote / Proposal Estimate' : 'Invoice Ready for Square'}
                      </div>
                      <h4 className="text-base font-black text-slate-900">
                        {isQuoteMode
                          ? 'Formal Catering Proposal & Price Estimate'
                          : 'Square Invoice & Payment Link Not Yet Generated'}
                      </h4>
                      <p className="text-xs text-slate-600 max-w-lg leading-relaxed">
                        {isOwner
                          ? 'No Square invoice or payment link has been created yet. Click "Send to Square Invoice" when you are ready to generate an official Square invoice, payment link, and scannable QR code for this client.'
                          : 'This document is a formal catering summary. Your food truck vendor will generate and send the official Square payment link once ready for deposit processing.'}
                      </p>
                    </div>
                    <div className="flex flex-col items-center sm:items-end gap-2.5 shrink-0">
                      <div className="text-center sm:text-right bg-white p-3 rounded-xl border border-amber-200/80 shadow-2xs min-w-[180px]">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          {isQuoteMode ? 'Estimated Total' : 'Invoice Total'}
                        </span>
                        <span className="text-xl font-black text-amber-600 font-mono tabular-nums">
                          ${(activeInvoice.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">Includes {activeInvoice.taxRatePct}% Sales Tax</span>
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={handleTransferToSquare}
                          disabled={isTransferringSquare}
                          className="w-full sm:w-auto px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isTransferringSquare ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Generating Square Invoice...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>Send to Square Invoice</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="pt-6 text-xs text-neutral-500 space-y-2">
              <div className="flex items-center gap-1.5 text-neutral-700 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Standard Terms & Conditions:</span>
              </div>
              <p className="leading-relaxed whitespace-pre-line">
                {activeInvoice.depositTermsAndConditions ||
                  customConfig?.paymentTerms?.depositTermsAndConditions ||
                  activeInvoice.paymentTermsNotes ||
                  corporateIdentity.invoiceTermsNotes ||
                  DEFAULT_STANDARD_DEPOSIT_TERMS}
              </p>
              <div className="pt-4 flex flex-col sm:flex-row justify-between items-center text-neutral-400 text-[11px] border-t border-neutral-100">
                <span>{activeInvoice.truckName} • Licensed & Permitted Mobile Food Vendor</span>
                <span>Generated electronically</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isCustomizerOpen && activeInvoice && (
        <InvoiceVisualCustomizerModal
          isOpen={isCustomizerOpen}
          onClose={() => setIsCustomizerOpen(false)}
          truckId={activeInvoice.truckId}
          truckName={activeInvoice.truckName}
          sampleInvoice={activeInvoice}
          onSaved={(newCfg) => {
            setCustomConfig(newCfg);
            if (newCfg?.branding?.logoUrl) {
              setTruckLogoUrl(newCfg.branding.logoUrl);
            }
            if (newCfg?.paymentTerms) {
              const nextTerms =
                newCfg.paymentTerms.depositTermsAndConditions ||
                newCfg.paymentTerms.cancellationPolicy ||
                DEFAULT_STANDARD_DEPOSIT_TERMS;
              setDraftDepositTerms(nextTerms);
              const is100 = Boolean(
                newCfg.paymentTerms.collect100PercentUpfront || newCfg.paymentTerms.depositPercentage === 100
              );
              const pct = is100 ? 100 : (newCfg.paymentTerms.depositPercentage || 25);
              const total = Number(activeInvoice.totalAmount || 0);
              const dep = is100 ? total : Number(((total * pct) / 100).toFixed(2));
              const bal = Number(Math.max(0, total - dep).toFixed(2));
              setActiveInvoice(prev =>
                prev
                  ? {
                      ...prev,
                      collect100PercentUpfront: is100,
                      depositPercentage: pct,
                      isCustomDepositAmount: false,
                      depositDueAmount: dep,
                      balanceDueAmount: bal,
                      depositTermsAndConditions: nextTerms,
                      paymentTermsNotes: nextTerms,
                    }
                  : prev
              );
              setCustomDepositInput(dep.toFixed(2));
            }
          }}
        />
      )}

      {/* Driver & Host Run of Show Operational Modal */}
      {isRunOfShowOpen && activeInvoice && (
        <RunOfShowModal
          isOpen={isRunOfShowOpen}
          onClose={() => setIsRunOfShowOpen(false)}
          invoice={activeInvoice}
        />
      )}

      {/* Square Lock Warning Confirmation Modal */}
      {showLockWarningModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 text-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-amber-400">
              <div className="p-2.5 rounded-xl bg-amber-500/20">
                <Lock className="w-5 h-5" />
              </div>
              <h4 className="font-black text-base text-white">Square Invoice Parity Notice</h4>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              This invoice has already been transmitted to Square. To guarantee 100% agreement between this portal and Square Invoices, <strong>pricing and line items are locked</strong>.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              You may freely update <strong>event logistics, load-in timing, parking instructions, day-of phone numbers, and host instructions</strong>.
            </p>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowLockWarningModal(false)}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                I Understand, Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
