import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Check,
  FileText,
  Truck as TruckIcon,
  HelpCircle,
  DollarSign,
  Zap,
  Info,
  Send,
  Search,
  Copy,
  Layers,
  Calendar,
  Edit3,
  User,
  Phone,
  Building2
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { userService } from '../../services/userService';
import { truckService } from '../../services/truckService';
import { cateringService } from '../../services/cateringService';
import { locationService } from '../../services/locationService';
import { CateringInvoiceModal } from '../catering/CateringInvoiceModal';
import { Truck, OwnerSquareConfig, OwnerSquareLocation, CateringInvoice, Location } from '../../types';

interface OwnerSquareIntegrationTabProps {
  ownerId?: string;
}

interface DiagnosticResult {
  success: boolean;
  message: string;
  isLive: boolean;
  locationId?: string;
  locationName?: string;
  environment?: string;
}

export const OwnerSquareIntegrationTab: React.FC<OwnerSquareIntegrationTabProps> = ({ ownerId }) => {
  const { currentUser } = useAuth();
  const effectiveOwnerId = ownerId || currentUser?.uid || '';

  // Data states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [ownerTrucks, setOwnerTrucks] = useState<Truck[]>([]);
  const [locations, setLocations] = useState<OwnerSquareLocation[]>([]);

  // Form states
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [nickname, setNickname] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [webhookKeyInput, setWebhookKeyInput] = useState('');
  const [showWebhookKey, setShowWebhookKey] = useState(false);
  const [autoSyncInvoices, setAutoSyncInvoices] = useState(true);
  const [isConfigured, setIsConfigured] = useState(false);
  const [maskedToken, setMaskedToken] = useState('');

  // Invoices Connect & Transfer states
  const [invoices, setInvoices] = useState<CateringInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'synced' | 'unsynced'>('all');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [transferringIds, setTransferringIds] = useState<Record<string, boolean>>({});
  const [reconcilingIds, setReconcilingIds] = useState<Record<string, boolean>>({});
  const [bulkTransferring, setBulkTransferring] = useState(false);
  const [activeModalInvoice, setActiveModalInvoice] = useState<CateringInvoice | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create & Transfer Invoice Modal
  const [showCreateInvoiceModal, setShowCreateInvoiceModal] = useState(false);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [newInvClientName, setNewInvClientName] = useState('');
  const [newInvCompanyName, setNewInvCompanyName] = useState('');
  const [newInvClientEmail, setNewInvClientEmail] = useState('');
  const [newInvClientPhone, setNewInvClientPhone] = useState('');
  const [newInvEventAddress, setNewInvEventAddress] = useState('');
  const [newInvEventName, setNewInvEventName] = useState('');
  const [newInvEventDate, setNewInvEventDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );
  const [newInvHeadcount, setNewInvHeadcount] = useState('75');
  const [newInvSubtotal, setNewInvSubtotal] = useState('1500');
  const [newInvTruckId, setNewInvTruckId] = useState('');
  const [newInvPushImmediately, setNewInvPushImmediately] = useState(true);

  // Edit Customer Info Modal
  const [editingCustomerInvoice, setEditingCustomerInvoice] = useState<CateringInvoice | null>(null);
  const [editCustName, setEditCustName] = useState('');
  const [editCustCompany, setEditCustCompany] = useState('');
  const [editCustEmail, setEditCustEmail] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustAddress, setEditCustAddress] = useState('');
  const [savingCustomerInfo, setSavingCustomerInfo] = useState(false);

  // Add Location & Push Platform Locations Modal
  const [showAddLocationModal, setShowAddLocationModal] = useState(false);
  const [newLocId, setNewLocId] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [newLocIsDefault, setNewLocIsDefault] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);

  const [platformLocations, setPlatformLocations] = useState<Location[]>([]);
  const [showPushLocationsModal, setShowPushLocationsModal] = useState(false);
  const [selectedPlatformLocIds, setSelectedPlatformLocIds] = useState<string[]>([]);
  const [pushingLocations, setPushingLocations] = useState(false);
  const [pushingSingleLocId, setPushingSingleLocId] = useState<string | null>(null);

  // Status & Feedback
  const [testResult, setTestResult] = useState<DiagnosticResult | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Simulation State
  const [simulating, setSimulating] = useState(false);
  const [simInvoice, setSimInvoice] = useState<any | null>(null);
  const [simPaymentStatus, setSimPaymentStatus] = useState<'unpaid' | 'paid'>('unpaid');

  useEffect(() => {
    if (effectiveOwnerId) {
      loadOwnerData();
    }
  }, [effectiveOwnerId]);

  const loadInvoicesList = async (trucksList?: Truck[]) => {
    try {
      setLoadingInvoices(true);
      const tList = trucksList || ownerTrucks;
      const truckIds = tList.map(t => String(t.id));
      const allInvs = await cateringService.getAllInvoices(truckIds.length > 0 ? truckIds : undefined);
      setInvoices(allInvs);
    } catch (err) {
      console.warn('Error loading catering invoices for Square tab:', err);
    } finally {
      setLoadingInvoices(false);
    }
  };

  const loadOwnerData = async () => {
    try {
      setLoading(true);
      setFeedback(null);

      // 1. Fetch trucks owned by this user
      const trucks = await truckService.getTrucksByOwner(effectiveOwnerId);
      setOwnerTrucks(trucks);
      if (trucks.length > 0 && !newInvTruckId) {
        setNewInvTruckId(String(trucks[0].id));
      }

      // 2. Fetch Owner profile to inspect saved squareConfig
      const userProfile = await userService.getUserProfile(effectiveOwnerId);
      const savedConfig = userProfile?.squareConfig;

      // 3. Query the server endpoint for this owner's square configuration & locations
      let apiConfig: any = null;
      let apiLocations: OwnerSquareLocation[] = [];

      try {
        const res = await fetch(`/api/owner/${effectiveOwnerId}/square/config`, {
          headers: { 'x-user-role': 'truck_owner' },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            apiConfig = data.config;
            apiLocations = data.locations || [];
          }
        }
      } catch (e) {
        console.warn('Could not query /api/owner/:ownerId/square/config directly, using profile config:', e);
      }

      // Merge saved Firestore config with API response without letting unconfigured server state overwrite saved Firestore settings
      const savedToken = (savedConfig as any)?.accessToken || '';
      const activeConfig: Partial<OwnerSquareConfig> & { accessToken?: string } = {
        ...(savedConfig || {}),
        ...(apiConfig?.isConfigured ? apiConfig : {}),
        environment: (apiConfig?.isConfigured ? apiConfig.environment : savedConfig?.environment) || apiConfig?.environment || 'sandbox',
        nickname: savedConfig?.nickname || apiConfig?.nickname || '',
        locationId: (apiConfig?.isConfigured ? apiConfig.locationId : savedConfig?.locationId) || apiConfig?.locationId || '',
        webhookSignatureKey: savedConfig?.webhookSignatureKey || apiConfig?.webhookSignatureKey || '',
        autoSyncInvoices: typeof savedConfig?.autoSyncInvoices === 'boolean' ? savedConfig.autoSyncInvoices : (apiConfig?.autoSyncInvoices ?? true),
        isConfigured: Boolean(apiConfig?.isConfigured || savedToken),
        maskedToken: apiConfig?.maskedToken || savedConfig?.maskedToken || '',
        ...(savedToken ? { accessToken: savedToken } : {}),
      };

      // Sync saved Firestore metadata (including savedToken if present) to server memory if server was restarted
      if (savedConfig && !apiConfig?.isConfigured) {
        try {
          const syncRes = await fetch(`/api/owner/${effectiveOwnerId}/square/config`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-user-role': 'truck_owner',
            },
            body: JSON.stringify({
              ...(savedToken ? { accessToken: savedToken } : {}),
              environment: activeConfig.environment,
              nickname: activeConfig.nickname,
              locationId: activeConfig.locationId,
              webhookSignatureKey: activeConfig.webhookSignatureKey,
              autoSyncInvoices: activeConfig.autoSyncInvoices,
            }),
          });
          if (syncRes.ok) {
            const syncData = await syncRes.json().catch(() => ({}));
            if (syncData?.config?.isConfigured) {
              activeConfig.isConfigured = true;
            }
          }
        } catch (syncErr) {
          console.warn('Non-fatal server config sync warning:', syncErr);
        }
      }

      if (activeConfig.environment) {
        setEnvironment(activeConfig.environment);
      }
      if (activeConfig.nickname) {
        setNickname(activeConfig.nickname);
      }
      if (activeConfig.locationId) {
        setSelectedLocationId(activeConfig.locationId);
      }
      if (activeConfig.webhookSignatureKey) {
        setWebhookKeyInput(activeConfig.webhookSignatureKey);
      }
      if (typeof activeConfig.autoSyncInvoices === 'boolean') {
        setAutoSyncInvoices(activeConfig.autoSyncInvoices);
      }
      setIsConfigured(Boolean(activeConfig.isConfigured));
      if (activeConfig.maskedToken) {
        setMaskedToken(activeConfig.maskedToken);
      }
      if (!activeConfig.isConfigured && savedConfig?.maskedToken) {
        setFeedback({
          type: 'error',
          message: `Your Square Location (${activeConfig.locationId || 'Sandbox'}) is loaded, but your Access Token (${savedConfig.maskedToken}) needs to be re-saved once below to lock it into persistent cloud storage so live Square links are generated.`,
        });
      }

      // Populate locations
      if (savedConfig?.locations && savedConfig.locations.length > 0 && !apiConfig?.isConfigured) {
        setLocations(savedConfig.locations);
        if (!activeConfig.locationId) {
          setSelectedLocationId(savedConfig.locations[0].id);
        }
      } else if (apiLocations.length > 0) {
        setLocations(apiLocations);
        if (!activeConfig.locationId && apiLocations[0]) {
          setSelectedLocationId(apiLocations[0].id);
        }
      } else {
        const fallbackLocs: OwnerSquareLocation[] = [
          {
            id: 'LOC_DEFAULT_' + effectiveOwnerId.substring(0, 6).toUpperCase(),
            name: 'Primary Truck Base Location',
            address: 'Downtown Food Truck Zone, Seattle WA',
            isDefault: true,
            status: 'active'
          }
        ];
        setLocations(fallbackLocs);
        setSelectedLocationId(fallbackLocs[0].id);
      }

      // 4. Load catering invoices and platform locations so owner can connect & transfer them to Square
      await loadInvoicesList(trucks);
      try {
        const allPlatLocs = await locationService.getAllLocations({ includeClosed: false, includeArchived: false });
        setPlatformLocations(allPlatLocs);
      } catch (locErr) {
        console.warn('Could not load platform locations for Square push:', locErr);
      }
    } catch (err: any) {
      console.error('Failed to load owner Square data:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to load Square configuration. Please refresh the page.'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveOwnerId) return;

    try {
      setSaving(true);
      setFeedback(null);

      const hasNewToken = Boolean(tokenInput && tokenInput.trim());
      const tokenToSave = hasNewToken ? tokenInput.trim() : undefined;

      const payload: any = {
        environment,
        nickname: nickname.trim(),
        locationId: selectedLocationId,
        webhookSignatureKey: webhookKeyInput.trim(),
        autoSyncInvoices,
      };

      if (tokenToSave) {
        payload.accessToken = tokenToSave;
      }

      // 1. Post to backend server endpoint for this specific owner
      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Server rejected Square configuration update');
      }

      const discoveredLocations: OwnerSquareLocation[] =
        data.locations && data.locations.length > 0 ? data.locations : locations;
      const resolvedLocationId = data.config?.locationId || selectedLocationId;
      const resolvedEnv = data.config?.environment || environment;

      setLocations(discoveredLocations);
      if (resolvedLocationId) {
        setSelectedLocationId(resolvedLocationId);
      }
      if (resolvedEnv) {
        setEnvironment(resolvedEnv);
      }

      // 2. Persist in Firestore user profile for multi-device synchronization and server restart recovery
      const squareConfigUpdate: Partial<OwnerSquareConfig> & { accessToken?: string } = {
        ...(tokenToSave ? { accessToken: tokenToSave } : {}),
        environment: resolvedEnv,
        nickname: nickname.trim(),
        locationId: resolvedLocationId,
        webhookSignatureKey: webhookKeyInput.trim(),
        autoSyncInvoices,
        isConfigured: Boolean(data.config?.isConfigured || hasNewToken),
        maskedToken: data.config?.maskedToken || maskedToken,
        connectedAt: new Date().toISOString(),
        locations: discoveredLocations,
      };

      await userService.updateSquareConfig(effectiveOwnerId, squareConfigUpdate);

      setIsConfigured(Boolean(squareConfigUpdate.isConfigured));
      if (data.config?.maskedToken) {
        setMaskedToken(data.config.maskedToken);
      }
      setTokenInput('');

      setFeedback({
        type: 'success',
        message: hasNewToken
          ? `Square API connected! Active Location: ${resolvedLocationId} (${resolvedEnv.toUpperCase()}).`
          : 'Your Square API credentials and payment settings have been saved successfully!',
      });
    } catch (err: any) {
      console.error('Failed to save Square configuration:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Error saving Square configuration. Please verify credentials.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!effectiveOwnerId) return;
    try {
      setTesting(true);
      setTestResult(null);

      // If user typed a token into the input field without clicking Save first, include it in the test-connection call
      const payload: any = {
        environment,
        locationId: selectedLocationId,
      };
      if (tokenInput && tokenInput.trim()) {
        payload.accessToken = tokenInput.trim();
      }

      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/test-connection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.locations && Array.isArray(data.locations) && data.locations.length > 0) {
        setLocations(data.locations);
      }
      if (data.locationId) {
        setSelectedLocationId(data.locationId);
      }
      if (data.environment) {
        setEnvironment(data.environment);
      }
      if (data.isLive) {
        setIsConfigured(true);
      }

      setTestResult({
        success: Boolean(data.success),
        message: data.message || (data.success ? 'Square Connection Verified' : 'Connection failed'),
        isLive: Boolean(data.isLive),
        locationId: data.locationId || selectedLocationId,
        locationName: data.locationName,
        environment: data.environment || environment,
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Network error while attempting to connect to Square.',
        isLive: false,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleTransferSingleInvoice = async (invoice: CateringInvoice) => {
    const invKey = invoice.id || invoice.invoiceNumber;
    try {
      setTransferringIds(prev => ({ ...prev, [invKey]: true }));
      setFeedback(null);

      const matchedTruck = ownerTrucks.find(t => String(t.id) === String(invoice.truckId));
      const targetLocationId =
        (invoice as any).squareLocationId ||
        matchedTruck?.squareLocationId ||
        selectedLocationId;

      const { invoice: updatedInvoice, syncResult } = await cateringService.transferInvoiceToSquare(
        invoice,
        effectiveOwnerId,
        { forceResync: true, locationId: targetLocationId }
      );

      setInvoices(prev =>
        prev.map(item =>
          (item.id || item.invoiceNumber) === invKey ? updatedInvoice : item
        )
      );

      if (activeModalInvoice && (activeModalInvoice.id || activeModalInvoice.invoiceNumber) === invKey) {
        setActiveModalInvoice(updatedInvoice);
      }

      setFeedback({
        type: 'success',
        message: `Invoice ${updatedInvoice.invoiceNumber} transferred to Square (${syncResult.squareInvoiceId}) for customer "${updatedInvoice.clientName}" (${updatedInvoice.clientEmail})!`,
      });
    } catch (err: any) {
      console.error('Failed to transfer invoice to Square:', err);
      setFeedback({
        type: 'error',
        message: err.message || `Failed to transfer invoice ${invoice.invoiceNumber} to Square.`,
      });
    } finally {
      setTransferringIds(prev => ({ ...prev, [invKey]: false }));
    }
  };

  const handleBulkTransferInvoices = async () => {
    if (selectedInvoiceIds.length === 0) return;
    try {
      setBulkTransferring(true);
      setFeedback(null);

      let successCount = 0;
      let failCount = 0;

      for (const invId of selectedInvoiceIds) {
        const target = invoices.find(i => (i.id || i.invoiceNumber) === invId);
        if (!target) continue;
        try {
          setTransferringIds(prev => ({ ...prev, [invId]: true }));
          const matchedTruck = ownerTrucks.find(t => String(t.id) === String(target.truckId));
          const targetLocationId =
            (target as any).squareLocationId ||
            matchedTruck?.squareLocationId ||
            selectedLocationId;

          const { invoice: updated } = await cateringService.transferInvoiceToSquare(
            target,
            effectiveOwnerId,
            { forceResync: true, locationId: targetLocationId }
          );
          setInvoices(prev =>
            prev.map(item => ((item.id || item.invoiceNumber) === invId ? updated : item))
          );
          successCount++;
        } catch (e) {
          console.error(`Bulk transfer error for ${invId}:`, e);
          failCount++;
        } finally {
          setTransferringIds(prev => ({ ...prev, [invId]: false }));
        }
      }

      setSelectedInvoiceIds([]);
      setFeedback({
        type: failCount === 0 ? 'success' : 'error',
        message:
          failCount === 0
            ? `Successfully transferred ${successCount} invoice(s) to Square!`
            : `Transferred ${successCount} invoice(s) to Square; ${failCount} failed.`,
      });
    } finally {
      setBulkTransferring(false);
    }
  };

  const handleReconcileInvoice = async (invoice: CateringInvoice) => {
    const invKey = invoice.id || invoice.invoiceNumber;
    try {
      setReconcilingIds(prev => ({ ...prev, [invKey]: true }));
      setFeedback(null);

      const { invoice: updated, reconciliation } = await cateringService.reconcileInvoiceWithSquare(
        invoice,
        effectiveOwnerId
      );

      setInvoices(prev =>
        prev.map(item => ((item.id || item.invoiceNumber) === invKey ? updated : item))
      );

      setFeedback({
        type: 'success',
        message: `Invoice ${updated.invoiceNumber} reconciled with Square — Square Status: ${reconciliation.squareStatus}, Internal Status: ${updated.status}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to reconcile invoice status with Square.',
      });
    } finally {
      setReconcilingIds(prev => ({ ...prev, [invKey]: false }));
    }
  };

  const handleCreateAndTransferInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvClientName.trim() || !newInvEventName.trim()) return;

    try {
      setCreatingInvoice(true);
      setFeedback(null);

      const selectedTruck = ownerTrucks.find(t => String(t.id) === String(newInvTruckId)) || ownerTrucks[0];
      const subtotal = Math.max(1, Number(newInvSubtotal) || 1000);
      const headcount = Math.max(1, Number(newInvHeadcount) || 50);

      const created = await cateringService.createCustomInvoice({
        truckId: selectedTruck ? String(selectedTruck.id) : '1',
        truckName: selectedTruck?.name || nickname || 'Gourmini\'s Food Truck',
        clientName: newInvClientName.trim(),
        companyName: newInvCompanyName.trim() || undefined,
        clientEmail: newInvClientEmail.trim() || 'billing@clientcompany.com',
        clientPhone: newInvClientPhone.trim() || '',
        eventAddress: newInvEventAddress.trim() || undefined,
        eventName: newInvEventName.trim(),
        eventDate: newInvEventDate,
        headcount,
        subtotalAmount: subtotal,
      });

      let finalInvoice = created;
      if (newInvPushImmediately) {
        const targetLocationId = selectedTruck?.squareLocationId || selectedLocationId;
        const { invoice: syncedInv } = await cateringService.transferInvoiceToSquare(
          created,
          effectiveOwnerId,
          { forceResync: true, locationId: targetLocationId }
        );
        finalInvoice = syncedInv;
      }

      setInvoices(prev => [finalInvoice, ...prev]);
      setShowCreateInvoiceModal(false);
      setNewInvClientName('');
      setNewInvCompanyName('');
      setNewInvClientEmail('');
      setNewInvClientPhone('');
      setNewInvEventAddress('');
      setNewInvEventName('');

      setFeedback({
        type: 'success',
        message: newInvPushImmediately
          ? `Created invoice ${finalInvoice.invoiceNumber} for "${finalInvoice.clientName}" and transferred it to Square (${finalInvoice.erpSync?.square?.externalInvoiceId})!`
          : `Created catering invoice ${finalInvoice.invoiceNumber}. You can transfer it to Square anytime below.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to create and transfer catering invoice.',
      });
    } finally {
      setCreatingInvoice(false);
    }
  };

  const openEditCustomerModal = (inv: CateringInvoice) => {
    setEditingCustomerInvoice(inv);
    setEditCustName(inv.clientName || '');
    setEditCustCompany((inv as any).companyName || '');
    setEditCustEmail(inv.clientEmail || '');
    setEditCustPhone(inv.clientPhone || '');
    setEditCustAddress(inv.eventAddress || '');
  };

  const handleSaveCustomerInfo = async (pushToSquareAfterSave: boolean) => {
    if (!editingCustomerInvoice || !editCustName.trim()) return;
    const invKey = editingCustomerInvoice.id || editingCustomerInvoice.invoiceNumber;

    try {
      setSavingCustomerInfo(true);
      setFeedback(null);

      const updatedFields: Partial<CateringInvoice> & Record<string, any> = {
        clientName: editCustName.trim(),
        companyName: editCustCompany.trim(),
        clientEmail: editCustEmail.trim(),
        clientPhone: editCustPhone.trim(),
        eventAddress: editCustAddress.trim(),
      };

      let updatedInvoice: CateringInvoice = {
        ...editingCustomerInvoice,
        ...updatedFields,
      };

      updatedInvoice = await cateringService.updateInvoiceDetails(updatedInvoice);

      if (pushToSquareAfterSave) {
        const matchedTruck = ownerTrucks.find(t => String(t.id) === String(updatedInvoice.truckId));
        const targetLocationId =
          (updatedInvoice as any).squareLocationId ||
          matchedTruck?.squareLocationId ||
          selectedLocationId;

        const { invoice: syncedInv, syncResult } = await cateringService.transferInvoiceToSquare(
          updatedInvoice,
          effectiveOwnerId,
          { forceResync: true, locationId: targetLocationId }
        );
        updatedInvoice = syncedInv;

        setFeedback({
          type: 'success',
          message: `Updated customer "${updatedInvoice.clientName}" (${updatedInvoice.clientEmail}) and synced to Square Invoice ${syncResult.squareInvoiceId}!`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Saved customer details for "${updatedInvoice.clientName}" on invoice ${updatedInvoice.invoiceNumber}.`,
        });
      }

      setInvoices(prev =>
        prev.map(item => ((item.id || item.invoiceNumber) === invKey ? updatedInvoice : item))
      );
      if (activeModalInvoice && (activeModalInvoice.id || activeModalInvoice.invoiceNumber) === invKey) {
        setActiveModalInvoice(updatedInvoice);
      }
      setEditingCustomerInvoice(null);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to update customer details.',
      });
    } finally {
      setSavingCustomerInfo(false);
    }
  };

  const handleCopyPaymentUrl = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim() || !effectiveOwnerId) return;

    try {
      setSavingLocation(true);
      const fallbackId =
        newLocId.trim().toUpperCase().replace(/\s+/g, '_') ||
        `LOC_SQ_${newLocName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 18)}`;

      const locPayload = {
        id: fallbackId,
        name: newLocName.trim(),
        address: newLocAddress.trim() || 'Seattle Regional Food Truck Pod',
        isDefault: newLocIsDefault,
        pushToSquare: true,
      };

      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/locations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify(locPayload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add location');
      }

      const createdLocId = data.squareLocationId || data.location?.id || locPayload.id;
      const updatedLocations: OwnerSquareLocation[] = data.locations || [
        ...locations,
        { ...locPayload, id: createdLocId, status: 'active' },
      ];
      setLocations(updatedLocations);
      if (newLocIsDefault || !selectedLocationId) {
        setSelectedLocationId(createdLocId);
      }

      // Also persist to Firestore profile
      await userService.updateSquareConfig(effectiveOwnerId, {
        locations: updatedLocations,
        locationId: newLocIsDefault ? createdLocId : selectedLocationId,
      });

      setShowAddLocationModal(false);
      setNewLocId('');
      setNewLocName('');
      setNewLocAddress('');
      setNewLocIsDefault(false);

      setFeedback({
        type: 'success',
        message: data.message || `Square operating location "${locPayload.name}" sent to Square (${createdLocId}).`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to save and send location to Square',
      });
    } finally {
      setSavingLocation(false);
    }
  };

  const handlePushSingleLocationToSquare = async (loc: {
    id?: string;
    name: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
  }) => {
    if (!effectiveOwnerId) return;
    const key = loc.id || loc.name;
    try {
      setPushingSingleLocId(key);
      setFeedback(null);

      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/locations/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify({ location: loc }),
      });

      const data = await res.json();
      if (!res.ok || (!data.success && (!data.results || data.results.length === 0))) {
        throw new Error(data.errors?.[0]?.error || data.error || 'Failed to send location to Square');
      }

      if (Array.isArray(data.locations) && data.locations.length > 0) {
        setLocations(data.locations);
        await userService.updateSquareConfig(effectiveOwnerId, {
          locations: data.locations,
          locationId: selectedLocationId || data.locations[0]?.id,
        });
      }

      const pushedItem = data.results?.[0];
      setFeedback({
        type: 'success',
        message: pushedItem?.message || data.message || `Location "${loc.name}" sent to Square!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || `Failed to send location "${loc.name}" to Square.`,
      });
    } finally {
      setPushingSingleLocId(null);
    }
  };

  const handleBulkPushPlatformLocations = async () => {
    if (selectedPlatformLocIds.length === 0 || !effectiveOwnerId) return;
    try {
      setPushingLocations(true);
      setFeedback(null);

      const selectedItems = platformLocations
        .filter(pl => selectedPlatformLocIds.includes(pl.id))
        .map(pl => ({
          id: pl.id,
          name: pl.name,
          address: pl.address || '',
          city: (pl as any).city || '',
          state: (pl as any).state || 'WA',
          zip: (pl as any).zip || '',
          description: (pl as any).description || `Food Truck Hub — ${pl.name}`,
        }));

      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/locations/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify({ locations: selectedItems }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to push locations to Square');
      }

      if (Array.isArray(data.locations) && data.locations.length > 0) {
        setLocations(data.locations);
        await userService.updateSquareConfig(effectiveOwnerId, {
          locations: data.locations,
          locationId: selectedLocationId || data.locations[0]?.id,
        });
      }

      setSelectedPlatformLocIds([]);
      setShowPushLocationsModal(false);
      setFeedback({
        type: data.failedCount > 0 ? 'error' : 'success',
        message: data.message || `Sent ${data.pushedCount || selectedItems.length} location(s) to Square!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to push selected locations to Square.',
      });
    } finally {
      setPushingLocations(false);
    }
  };

  const handleDeleteLocation = async (locId: string) => {
    if (!effectiveOwnerId) return;
    if (locations.length <= 1) {
      setFeedback({
        type: 'error',
        message: 'You must keep at least one operating location for your food truck invoices.',
      });
      return;
    }

    try {
      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/locations/${locId}`, {
        method: 'DELETE',
        headers: { 'x-user-role': 'truck_owner' },
      });
      const data = await res.json();
      if (data.success && data.locations) {
        setLocations(data.locations);
        if (selectedLocationId === locId) {
          setSelectedLocationId(data.locations[0]?.id || '');
        }
        await userService.updateSquareConfig(effectiveOwnerId, {
          locations: data.locations,
          locationId: data.locations[0]?.id || '',
        });
      }
    } catch (err) {
      console.error('Error deleting location:', err);
    }
  };

  const handleAssignTruckLocation = async (truckId: string, locationId: string, locationName: string) => {
    try {
      await truckService.updateTruck(truckId, {
        squareLocationId: locationId,
        squareLocationName: locationName,
      });

      setOwnerTrucks(prev =>
        prev.map(t => (t.id === truckId ? { ...t, squareLocationId: locationId, squareLocationName: locationName } : t))
      );

      setFeedback({
        type: 'success',
        message: `Truck updated to bill through Square location: ${locationName}`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: 'Failed to bind Square location to truck.',
      });
    }
  };

  const handleRunSimulation = async () => {
    if (!effectiveOwnerId) return;
    try {
      setSimulating(true);
      setSimInvoice(null);
      setSimPaymentStatus('unpaid');

      // Use the first selected invoice or the most recent real catering invoice if available
      const sourceInvoice =
        invoices.find(i => selectedInvoiceIds.includes(i.id || i.invoiceNumber)) ||
        invoices[0];

      const invNum = sourceInvoice?.invoiceNumber || `INV-OWNER-${Date.now().toString().slice(-4)}`;
      const simInvoicePayload = sourceInvoice
        ? {
            ...sourceInvoice,
            ownerId: effectiveOwnerId,
            squareLocationId: selectedLocationId,
          }
        : {
            id: invNum,
            invoiceNumber: invNum,
            clientName: nickname || currentUser?.displayName || 'Gourmini\'s Catering Client',
            companyName: nickname || 'Catering Event Client',
            clientEmail: currentUser?.email || 'catering-client@example.com',
            eventName: 'Private Catering Service & Food Truck Booking',
            eventDate: new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0],
            subtotalAmount: 1200.0,
            taxAmount: 0,
            totalAmount: 1200.0,
            depositAmount: 450.0,
            depositDueAmount: 450.0,
            depositDueDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
            balanceDue: 750.0,
            balanceDueAmount: 750.0,
            balanceDueDate: new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0],
            dueDate: new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0],
            lineItems: [
              { description: 'Gourmet Food Truck Catering Package (60 Guests)', unitPrice: 1050.0, total: 1050.0, amount: 1050.0, quantity: 1 },
              { description: 'Eco-Friendly Dinnerware & Compostable Service', unitPrice: 150.0, total: 150.0, amount: 150.0, quantity: 1 }
            ],
            ownerId: effectiveOwnerId,
            squareLocationId: selectedLocationId,
          };

      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/push-invoice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify({ invoice: simInvoicePayload, autoPublish: true }),
      });

      const data = await res.json();
      if (!res.ok || data.status === 'FAILED') {
        throw new Error(data.errorMessage || data.error || 'Failed to generate test invoice');
      }

      setSimInvoice({
        ...simInvoicePayload,
        ...data,
        squareInvoiceId: data.externalInvoiceId || data.squareInvoiceId,
        paymentUrl: data.paymentUrl || data.publicPaymentUrl,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to simulate test invoice',
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleSimulatePayment = async () => {
    if (!simInvoice || !effectiveOwnerId) return;
    try {
      setSimulating(true);
      const res = await fetch(`/api/owner/${effectiveOwnerId}/square/simulate-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'truck_owner',
        },
        body: JSON.stringify({
          invoiceId: simInvoice.id || simInvoice.invoiceNumber,
          paymentType: 'deposit',
        }),
      });
      const data = await res.json();
      if (data.success || data.status) {
        setSimPaymentStatus('paid');
        setFeedback({
          type: 'success',
          message: 'Client card payment simulated! Square webhook acknowledged and deposit balance updated.',
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: 'Failed to simulate payment callback.',
      });
    } finally {
      setSimulating(false);
    }
  };

  const filteredInvoices = invoices.filter(inv => {
    const isSynced =
      String(inv.erpSync?.square?.status || '').toLowerCase() === 'synced' ||
      Boolean(inv.erpSync?.square?.externalInvoiceId);
    if (invoiceFilter === 'synced' && !isSynced) return false;
    if (invoiceFilter === 'unsynced' && isSynced) return false;

    if (invoiceSearch.trim()) {
      const q = invoiceSearch.toLowerCase();
      const evtText = ((inv as any).eventName || inv.eventAddress || '').toLowerCase();
      return (
        (inv.invoiceNumber || '').toLowerCase().includes(q) ||
        (inv.clientName || '').toLowerCase().includes(q) ||
        evtText.includes(q) ||
        (inv.truckName || '').toLowerCase().includes(q) ||
        (inv.erpSync?.square?.externalInvoiceId || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const syncedInvoicesCount = invoices.filter(
    i =>
      String(i.erpSync?.square?.status || '').toLowerCase() === 'synced' ||
      Boolean(i.erpSync?.square?.externalInvoiceId)
  ).length;

  const unsyncedInvoicesCount = invoices.length - syncedInvoicesCount;

  const toggleSelectInvoice = (invKey: string) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(invKey) ? prev.filter(id => id !== invKey) : [...prev, invKey]
    );
  };

  const toggleSelectAllFiltered = () => {
    const allKeys = filteredInvoices.map(i => i.id || i.invoiceNumber);
    if (selectedInvoiceIds.length === allKeys.length && allKeys.length > 0) {
      setSelectedInvoiceIds([]);
    } else {
      setSelectedInvoiceIds(allKeys);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-slate-200">
        <RefreshCw className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
        <p className="text-sm font-medium text-slate-600">Loading your Square account & catering invoices...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 shadow-2xs">
              <CreditCard className="h-6 w-6 text-indigo-600" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900">Square API & Invoicing</h2>
                {isConfigured ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Account Linked ({environment.toUpperCase()})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                    Sandbox Active (Ready to Configure)
                  </span>
                )}
                <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 text-slate-600">
                  Owner ID: {effectiveOwnerId.substring(0, 8)}...
                </span>
              </div>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                Connect your Square account, auto-discover your Square merchant locations, and transfer catering invoices directly to Square for online deposit & balance collection.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 shadow-2xs"
            >
              {testing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5 text-amber-500" />}
              Test & Sync Square Locations
            </button>
            <a
              href="https://developer.squareup.com/apps"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors shadow-2xs"
            >
              Square Developer Console
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Diagnostic Alert Box */}
        {testResult && (
          <div
            className={`mt-4 p-4 rounded-xl border flex items-start gap-3 ${
              testResult.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1">
              <div className="font-semibold">{testResult.message}</div>
              <div className="text-slate-600">
                Mode: <strong className="font-medium">{testResult.isLive ? `Live Square API (${(testResult.environment || environment).toUpperCase()})` : 'Simulated Sandbox Environment'}</strong> |
                Active Location ID: <span className="font-mono">{testResult.locationId || selectedLocationId}</span>
                {testResult.locationName ? ` (${testResult.locationName})` : ''}
              </div>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 p-4 rounded-xl border flex items-start justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-start gap-3">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <p className="text-xs font-medium">{feedback.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* CATERING INVOICES — CONNECT & TRANSFER TO SQUARE                      */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                Catering Invoices — Connect & Transfer to Square
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {syncedInvoicesCount} / {invoices.length} Synced
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Select any catering invoice below to transfer it to Square (creates Square Customer, Order, and Invoice with online payment link), or bulk-transfer multiple invoices at once.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedInvoiceIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkTransferInvoices}
                disabled={bulkTransferring}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs disabled:opacity-50"
              >
                {bulkTransferring ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Transfer Selected to Square ({selectedInvoiceIds.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCreateInvoiceModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create & Transfer Invoice
            </button>

            <button
              type="button"
              onClick={() => loadInvoicesList()}
              disabled={loadingInvoices}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              title="Refresh Invoices"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingInvoices ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Tabs & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 w-fit">
            <button
              type="button"
              onClick={() => setInvoiceFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                invoiceFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Invoices ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setInvoiceFilter('unsynced')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                invoiceFilter === 'unsynced'
                  ? 'bg-white text-amber-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ready to Transfer ({unsyncedInvoicesCount})
            </button>
            <button
              type="button"
              onClick={() => setInvoiceFilter('synced')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                invoiceFilter === 'synced'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Connected to Square ({syncedInvoicesCount})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={invoiceSearch}
              onChange={e => setInvoiceSearch(e.target.value)}
              placeholder="Search invoice #, client, event..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Invoices Table */}
        {filteredInvoices.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No matching catering invoices found</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Create a new catering invoice or accept a catering bid to transfer it directly to Square.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateInvoiceModal(true)}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Catering Invoice
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3 w-8">
                    <input
                      type="checkbox"
                      checked={
                        filteredInvoices.length > 0 &&
                        selectedInvoiceIds.length === filteredInvoices.length
                      }
                      onChange={toggleSelectAllFiltered}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </th>
                  <th className="py-3 px-3">Invoice / Event</th>
                  <th className="py-3 px-3">Client</th>
                  <th className="py-3 px-3">Total / Deposit</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Square Connection</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredInvoices.map(inv => {
                  const invKey = inv.id || inv.invoiceNumber;
                  const sqSync = inv.erpSync?.square;
                  const extSqId = String(sqSync?.externalInvoiceId || (inv as any).externalInvoiceId || '').trim();
                  const isSynced =
                    String(sqSync?.status || '').toLowerCase() === 'synced' ||
                    Boolean(extSqId);
                  const rawPayUrl = String(inv.externalPaymentUrl || sqSync?.paymentUrl || '').trim();
                  const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
                  const payUrl = extSqId.startsWith('inv_')
                    ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
                    : simMatch && simMatch[1]
                    ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
                    : rawPayUrl;
                  const isTransferring = Boolean(transferringIds[invKey]);
                  const isReconciling = Boolean(reconcilingIds[invKey]);
                  const depositAmt = inv.depositDueAmount ?? (inv as any).depositAmount ?? 0;
                  const eventDisplay = (inv as any).eventName || inv.eventAddress || 'Catering Event';

                  return (
                    <tr key={invKey} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 align-top">
                        <input
                          type="checkbox"
                          checked={selectedInvoiceIds.includes(invKey)}
                          onChange={() => toggleSelectInvoice(invKey)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 mt-1"
                        />
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</div>
                        <div className="font-medium text-slate-700 mt-0.5">{eventDisplay}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Calendar className="h-3 w-3" />
                          {inv.eventDate} • {inv.truckName}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <User className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{inv.clientName || 'Valued Client'}</span>
                        </div>
                        {(inv as any).companyName && (inv as any).companyName !== inv.clientName && (
                          <div className="text-[11px] font-medium text-indigo-700 flex items-center gap-1 mt-0.5">
                            <Building2 className="h-2.5 w-2.5 shrink-0" />
                            <span>{(inv as any).companyName}</span>
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 mt-0.5">{inv.clientEmail}</div>
                        {inv.clientPhone && (
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="h-2.5 w-2.5 text-slate-400 shrink-0" />
                            <span>{inv.clientPhone}</span>
                          </div>
                        )}
                        {inv.eventAddress && (
                          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 max-w-[200px] truncate" title={inv.eventAddress}>
                            <MapPin className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{inv.eventAddress}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditCustomerModal(inv)}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          <Edit3 className="h-2.5 w-2.5" />
                          Edit Customer Info
                        </button>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-bold text-slate-900">
                          ${Number(inv.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-medium">
                          Deposit: ${Number(depositAmt).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            inv.status === 'PAID_IN_FULL' || inv.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : inv.status === 'DEPOSIT_PAID'
                              ? 'bg-blue-100 text-blue-800'
                              : String(inv.status) === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top">
                        {isSynced ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Connected to Square
                            </span>
                            <div className="font-mono text-[10px] text-slate-500">
                              ID: {sqSync?.externalInvoiceId}
                            </div>
                            {payUrl && (
                              <div className="flex items-center gap-2 pt-0.5">
                                <a
                                  href={payUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 underline"
                                >
                                  Pay Link <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleCopyPaymentUrl(payUrl, invKey)}
                                  className="text-[10px] text-slate-500 hover:text-slate-800 inline-flex items-center gap-0.5"
                                  title="Copy Square Checkout Link"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  {copiedId === invKey ? 'Copied!' : 'Copy'}
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
                            Not Transferred Yet
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleTransferSingleInvoice(inv)}
                            disabled={isTransferring}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-2xs disabled:opacity-50 ${
                              isSynced
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            {isTransferring ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            {isSynced ? 'Re-Sync' : 'Transfer to Square'}
                          </button>

                          {isSynced && (
                            <button
                              type="button"
                              onClick={() => handleReconcileInvoice(inv)}
                              disabled={isReconciling}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors disabled:opacity-50"
                              title="Reconcile payment status from Square"
                            >
                              <RefreshCw className={`h-3 w-3 ${isReconciling ? 'animate-spin' : ''}`} />
                              Reconcile
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setActiveModalInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-colors"
                          >
                            <Eye className="h-3 w-3" />
                            Open
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Grid: Credentials Form & Locations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Settings Form (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSaveConfig} className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                Square Merchant Credentials
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Configure your personal Square access token and processing environment. When you save a valid token, your Square Locations are discovered automatically.
              </p>
            </div>

            {/* Environment Toggle */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Target Environment
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setEnvironment('sandbox')}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
                    environment === 'sandbox'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${environment === 'sandbox' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Zap className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Sandbox (Staging & Testing)</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Test catering bids & deposits safely with test cards.</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setEnvironment('production')}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
                    environment === 'production'
                      ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-600/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${environment === 'production' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <DollarSign className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Production (Live Payments)</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Process real customer transactions into your bank account.</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Business / Nickname */}
            <div>
              <label htmlFor="merchant-nickname" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Merchant Nickname / Business Name
              </label>
              <input
                id="merchant-nickname"
                type="text"
                value={nickname}
                onChange={e => setNickname(e.target.value)}
                placeholder="e.g., Gourminis Pacific Northwest Catering LLC"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              />
            </div>

            {/* Access Token */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="square-token" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Square Personal Access Token
                </label>
                {maskedToken && !tokenInput && (
                  <span className="text-xs font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                    Active: {maskedToken}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="square-token"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  placeholder={maskedToken ? 'Enter new token to replace existing...' : environment === 'sandbox' ? 'EAAAE... or sandbox-sq0atp-...' : 'EAAAE... or sq0atp-...'}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                Find your token in your <a href="https://developer.squareup.com/apps" target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">Square Developer Dashboard</a> under Credentials.
              </p>
            </div>

            {/* Default Location Dropdown */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="square-location" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Primary Square Location
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testing}
                    className="text-xs text-emerald-600 hover:text-emerald-800 font-semibold flex items-center gap-1"
                  >
                    <RefreshCw className={`h-3 w-3 ${testing ? 'animate-spin' : ''}`} /> Sync from Square
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddLocationModal(true)}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Location
                  </button>
                </div>
              </div>
              <select
                id="square-location"
                value={selectedLocationId}
                onChange={e => setSelectedLocationId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.id}) - {loc.address || 'Standard Hub'}
                  </option>
                ))}
              </select>
            </div>

            {/* Webhook Key (Optional) */}
            <div>
              <label htmlFor="square-webhook" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Webhook Signature Key <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  id="square-webhook"
                  type={showWebhookKey ? 'text' : 'password'}
                  value={webhookKeyInput}
                  onChange={e => setWebhookKeyInput(e.target.value)}
                  placeholder="e.g. sig_sec_xxxxxxxxxxxx"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowWebhookKey(!showWebhookKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showWebhookKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Used to verify instant payment notifications from Square when clients pay deposits online.
              </p>
            </div>

            {/* Automation Toggle */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-800">Automatic Invoicing on Catering Quote Acceptance</div>
                <div className="text-[11px] text-slate-500">Automatically publish a Square invoice when an organizer accepts your bid.</div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncInvoices}
                  onChange={e => setAutoSyncInvoices(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm"
              >
                {saving ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Connecting & Saving Square Settings...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    Save & Connect Square Integration
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Trucks Square Location Binding Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <TruckIcon className="h-5 w-5 text-indigo-600" />
                  Your Registered Food Trucks ({ownerTrucks.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Route incoming catering transactions to specific Square locations per food truck.
                </p>
              </div>
            </div>

            {ownerTrucks.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl">
                <TruckIcon className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-600">No trucks found for your account yet.</p>
                <p className="text-xs text-slate-400 mt-1">Add your food truck profile under the "My Food Trucks" tab first.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {ownerTrucks.map(truck => (
                  <div key={truck.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                        {truck.logo && truck.logo.trim() !== '' ? (
                          <img src={truck.logo} alt={truck.name} className="w-8 h-8 rounded object-cover" />
                        ) : (
                          <TruckIcon className="h-5 w-5 text-indigo-600" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">{truck.name}</div>
                        <div className="text-xs text-slate-500">{truck.cuisine || 'Catering Truck'}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 hidden sm:inline">Square Location:</span>
                      <select
                        value={truck.squareLocationId || selectedLocationId}
                        onChange={e => {
                          const chosenLoc = locations.find(l => l.id === e.target.value);
                          handleAssignTruckLocation(truck.id, e.target.value, chosenLoc?.name || e.target.value);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {locations.map(loc => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name} ({loc.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar: Location Directory & Test Simulation (1 col) */}
        <div className="space-y-6">
          {/* Operating Locations Directory */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-indigo-600" />
                  Square Locations ({locations.length})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Send & sync operating locations to Square</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPushLocationsModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                  title="Send Platform Food Truck Locations to Square"
                >
                  <Send className="h-3 w-3" />
                  Send Locations
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddLocationModal(true)}
                  className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 border border-slate-200 transition-colors"
                  title="Create & Send New Square Location"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {locations.map(loc => (
                <div
                  key={loc.id}
                  onClick={() => setSelectedLocationId(loc.id)}
                  className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                    loc.id === selectedLocationId
                      ? 'border-indigo-300 bg-indigo-50/50'
                      : 'border-slate-100 hover:border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      {loc.name}
                      {loc.id === selectedLocationId && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 mt-0.5">{loc.id}</div>
                    {loc.address && <div className="text-[11px] text-slate-600 mt-1">{loc.address}</div>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={ev => {
                        ev.stopPropagation();
                        handlePushSingleLocationToSquare(loc);
                      }}
                      disabled={pushingSingleLocId === (loc.id || loc.name)}
                      className="p-1 text-indigo-600 hover:bg-indigo-50 rounded transition-colors disabled:opacity-50"
                      title="Send / Sync this Location to Square (/v2/locations)"
                    >
                      {pushingSingleLocId === (loc.id || loc.name) ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {locations.length > 1 && (
                      <button
                        type="button"
                        onClick={ev => {
                          ev.stopPropagation();
                          handleDeleteLocation(loc.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete Location"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Test Invoice & Payment Simulation Console */}
          <div className="bg-slate-900 text-white rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Live Invoice Simulator</h4>
                <p className="text-[11px] text-slate-400">Test the customer checkout experience</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Verify how your catering quotes translate into real Square invoices, public payment links, and card callbacks.
            </p>

            {!simInvoice ? (
              <button
                type="button"
                onClick={handleRunSimulation}
                disabled={simulating}
                className="w-full py-2.5 px-3 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors flex items-center justify-center gap-2 shadow-2xs"
              >
                {simulating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                Generate Test Catering Invoice ($450 Deposit)
              </button>
            ) : (
              <div className="space-y-3 bg-slate-800/80 rounded-lg p-3.5 border border-slate-700 text-xs">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                  <span className="text-slate-400">Invoice Number:</span>
                  <span className="font-mono font-bold text-indigo-300">{simInvoice.invoiceNumber}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Square Invoice ID:</span>
                  <span className="font-mono text-[11px] text-slate-200">{simInvoice.squareInvoiceId}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Deposit Due:</span>
                  <span className="font-bold text-emerald-400">$450.00</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Square Status:</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    simPaymentStatus === 'paid' ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-500/40' : 'bg-amber-900/60 text-amber-300 border border-amber-500/40'
                  }`}>
                    {simPaymentStatus === 'paid' ? 'PAID & RECONCILED' : 'UNPAID (PENDING PAYMENT)'}
                  </span>
                </div>

                {simInvoice.paymentUrl && (
                  <div className="pt-2 border-t border-slate-700">
                    <a
                      href={simInvoice.paymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5 underline break-all text-[11px]"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      Open Public Square Checkout Link
                    </a>
                  </div>
                )}

                {simPaymentStatus === 'unpaid' ? (
                  <button
                    type="button"
                    onClick={handleSimulatePayment}
                    disabled={simulating}
                    className="w-full mt-2 py-2 px-3 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center justify-center gap-2"
                  >
                    {simulating ? <RefreshCw className="h-3 w-3 animate-spin" /> : <CreditCard className="h-3 w-3" />}
                    Simulate Client Card Payment ($450)
                  </button>
                ) : (
                  <div className="pt-1 text-center text-emerald-400 font-semibold flex items-center justify-center gap-1">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Transaction Processed Successfully
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSimInvoice(null)}
                  className="w-full text-center text-slate-400 hover:text-white text-[11px] pt-1"
                >
                  Reset Simulator
                </button>
              </div>
            )}
          </div>

          {/* Developer Guide Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="h-4 w-4 text-indigo-600" />
              How to Connect & Transfer Invoices
            </h4>
            <ol className="text-xs text-slate-600 space-y-2 list-decimal list-inside leading-relaxed">
              <li>Paste your <strong className="text-slate-800">Square Personal Access Token</strong> above and click <strong className="text-slate-800">Save & Connect</strong>.</li>
              <li>Your live Square locations are automatically discovered and bound to your account.</li>
              <li>In the <strong className="text-slate-800">Catering Invoices</strong> table above, click <strong className="text-slate-800">Transfer to Square</strong> on any invoice (or select multiple for bulk transfer).</li>
              <li>Share the generated <strong className="text-slate-800">Square Pay Link</strong> or open the full Invoice Modal for QR codes and PDF printouts.</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Create & Transfer Catering Invoice Modal */}
      {showCreateInvoiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Layers className="h-5 w-5 text-indigo-600" />
                Create Catering Invoice & Connect to Square
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateInvoiceModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAndTransferInvoice} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Client Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newInvClientName}
                    onChange={e => setNewInvClientName(e.target.value)}
                    placeholder="e.g. Sarah Jenkins"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Company / Organization
                  </label>
                  <input
                    type="text"
                    value={newInvCompanyName}
                    onChange={e => setNewInvCompanyName(e.target.value)}
                    placeholder="e.g. Microsoft Campus Events"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Client Billing Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newInvClientEmail}
                    onChange={e => setNewInvClientEmail(e.target.value)}
                    placeholder="e.g. events@microsoft.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Event Address / Location
                  </label>
                  <input
                    type="text"
                    value={newInvEventAddress}
                    onChange={e => setNewInvEventAddress(e.target.value)}
                    placeholder="e.g. 1 Microsoft Way, Redmond, WA 98052"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Event Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newInvEventName}
                    onChange={e => setNewInvEventName(e.target.value)}
                    placeholder="e.g. Summer Engineering Luncheon"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Event Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newInvEventDate}
                    onChange={e => setNewInvEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Subtotal ($) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={newInvSubtotal}
                    onChange={e => setNewInvSubtotal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Guest Count
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newInvHeadcount}
                    onChange={e => setNewInvHeadcount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Client Phone
                  </label>
                  <input
                    type="text"
                    value={newInvClientPhone}
                    onChange={e => setNewInvClientPhone(e.target.value)}
                    placeholder="(206) 555-0199"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {ownerTrucks.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Assign Food Truck
                  </label>
                  <select
                    value={newInvTruckId}
                    onChange={e => setNewInvTruckId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    {ownerTrucks.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.squareLocationName || selectedLocationId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <input
                  id="push-immediately"
                  type="checkbox"
                  checked={newInvPushImmediately}
                  onChange={e => setNewInvPushImmediately(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="push-immediately" className="text-xs text-slate-700 font-semibold">
                  Immediately transfer this invoice to Square and generate checkout link
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateInvoiceModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingInvoice}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  {creatingInvoice ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      {newInvPushImmediately ? 'Create & Transfer to Square' : 'Create Invoice'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Location Modal */}
      {showAddLocationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-indigo-600" />
                Create & Send Location to Square
              </h3>
              <button
                type="button"
                onClick={() => setShowAddLocationModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateLocation} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Location Display Name *
                </label>
                <input
                  type="text"
                  value={newLocName}
                  onChange={e => setNewLocName(e.target.value)}
                  placeholder="e.g. Redmond Town Center Food Court"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Physical Address or Zone *
                </label>
                <input
                  type="text"
                  value={newLocAddress}
                  onChange={e => setNewLocAddress(e.target.value)}
                  placeholder="e.g. 7525 166th Ave NE, Redmond, WA 98052"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Custom Code / Identifier <span className="font-normal text-slate-400">(Optional — Square generates ID on live push)</span>
                </label>
                <input
                  type="text"
                  value={newLocId}
                  onChange={e => setNewLocId(e.target.value)}
                  placeholder="e.g. LOC_REDMOND_TOWN_CENTER"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="loc-default"
                  type="checkbox"
                  checked={newLocIsDefault}
                  onChange={e => setNewLocIsDefault(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="loc-default" className="text-xs text-slate-700 font-medium">
                  Set as my primary Square billing location
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddLocationModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLocation}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  {savingLocation ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Sending to Square...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Create & Send to Square
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Platform Locations to Square Modal */}
      {showPushLocationsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-indigo-600" />
                  Send Platform Food Truck Locations to Square
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Push your food truck pods and operating hubs to Square's Locations API (<span className="font-mono">POST /v2/locations</span>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPushLocationsModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-between text-xs bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    platformLocations.length > 0 &&
                    selectedPlatformLocIds.length === platformLocations.length
                  }
                  onChange={() => {
                    if (selectedPlatformLocIds.length === platformLocations.length) {
                      setSelectedPlatformLocIds([]);
                    } else {
                      setSelectedPlatformLocIds(platformLocations.map(p => p.id));
                    }
                  }}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Select All Platform Locations ({platformLocations.length})
              </label>
              <span className="text-slate-500">
                {selectedPlatformLocIds.length} selected
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {platformLocations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No platform locations found. Use "+ Add Location" to create and send a custom location to Square.
                </div>
              ) : (
                platformLocations.map(pl => {
                  const alreadyInSquare = locations.some(
                    l => l.id === pl.id || l.name.toLowerCase() === pl.name.toLowerCase()
                  );
                  const isPushingThis = pushingSingleLocId === pl.id;

                  return (
                    <div
                      key={pl.id}
                      className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-xs"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={selectedPlatformLocIds.includes(pl.id)}
                          onChange={() => {
                            setSelectedPlatformLocIds(prev =>
                              prev.includes(pl.id)
                                ? prev.filter(id => id !== pl.id)
                                : [...prev, pl.id]
                            );
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 mt-0.5"
                        />
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-2">
                            {pl.name}
                            {alreadyInSquare && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                In Square List
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 mt-0.5">{pl.address}</div>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          handlePushSingleLocationToSquare({
                            id: pl.id,
                            name: pl.name,
                            address: pl.address,
                            city: (pl as any).city,
                            state: (pl as any).state || 'WA',
                            zip: (pl as any).zip,
                          })
                        }
                        disabled={isPushingThis}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors disabled:opacity-50 shrink-0"
                      >
                        {isPushingThis ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        {alreadyInSquare ? 'Update on Square' : 'Send to Square'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPushLocationsModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleBulkPushPlatformLocations}
                disabled={pushingLocations || selectedPlatformLocIds.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
              >
                {pushingLocations ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Sending {selectedPlatformLocIds.length} Location(s)...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Send Selected to Square ({selectedPlatformLocIds.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Info & Sync to Square Modal */}
      {editingCustomerInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <User className="h-5 w-5 text-indigo-600" />
                  Edit Customer Details — {editingCustomerInvoice.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update the customer's name, company, email, phone, and address, then re-sync to update their Square Customer & Invoice record.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCustomerInvoice(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Customer Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustName}
                    onChange={e => setEditCustName(e.target.value)}
                    placeholder="e.g. Jordan Taylor"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Company / Organization
                  </label>
                  <input
                    type="text"
                    value={editCustCompany}
                    onChange={e => setEditCustCompany(e.target.value)}
                    placeholder="e.g. Cascadia Events Group"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Customer Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={editCustEmail}
                    onChange={e => setEditCustEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Customer Phone
                  </label>
                  <input
                    type="text"
                    value={editCustPhone}
                    onChange={e => setEditCustPhone(e.target.value)}
                    placeholder="(206) 890-1234"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Event / Billing Address
                </label>
                <input
                  type="text"
                  value={editCustAddress}
                  onChange={e => setEditCustAddress(e.target.value)}
                  placeholder="400 Broad St, Seattle, WA 98109"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCustomerInvoice(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCustomerInfo || !editCustName.trim()}
                  onClick={() => handleSaveCustomerInfo(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                >
                  Save Only
                </button>
                <button
                  type="button"
                  disabled={savingCustomerInfo || !editCustName.trim()}
                  onClick={() => handleSaveCustomerInfo(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  {savingCustomerInfo ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Syncing Customer to Square...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Save & Transfer Customer to Square
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Catering Invoice Modal for Viewing / Editing / Transferring Individual Invoice */}
      {activeModalInvoice && (
        <CateringInvoiceModal
          invoice={activeModalInvoice}
          onClose={() => setActiveModalInvoice(null)}
          canEdit={true}
          onInvoiceUpdated={updated => {
            setActiveModalInvoice(updated);
            setInvoices(prev =>
              prev.map(item =>
                (item.id || item.invoiceNumber) === (updated.id || updated.invoiceNumber)
                  ? updated
                  : item
              )
            );
          }}
        />
      )}
    </div>
  );
};

