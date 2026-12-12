import React, { useState, useRef } from 'react';
import { 
  FileText, 
  UploadCloud, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle, 
  AlertOctagon, 
  Trash2, 
  ExternalLink, 
  ShieldCheck, 
  FileCheck, 
  Flame, 
  FileSpreadsheet, 
  Clock,
  AlertCircle,
  Truck as TruckIcon
} from 'lucide-react';
import { TruckComplianceDocument, ComplianceDocType, Truck, DocumentStatus } from '../../types';
import { computeDocumentStatus } from '../../services/complianceService';

interface TruckDocumentVaultProps {
  trucks: Truck[];
  documents: TruckComplianceDocument[];
  onUploadDocument: (doc: Omit<TruckComplianceDocument, 'id' | 'uploadDate' | 'status' | 'daysUntilExpiration'> & { id?: string }) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  selectedTruckId?: string;
  onSelectTruck?: (truckId: string) => void;
}

interface DocSlotConfig {
  type: ComplianceDocType;
  title: string;
  subtitle: string;
  badgeLabel: string;
  icon: React.ReactNode;
  hint: string;
}

const DOCUMENT_SLOTS: DocSlotConfig[] = [
  {
    type: 'food_permit',
    title: 'King County Public Health Food Permit',
    subtitle: 'Annual Mobile Food Unit Operating Permit',
    badgeLabel: 'Health & Sanitation',
    icon: <FileCheck className="w-5 h-5 text-emerald-600" />,
    hint: 'Must include annual plan review approval stamp & King County permit number.'
  },
  {
    type: 'fire_permit',
    title: 'Bellevue Fire Department MFV Operational Permit',
    subtitle: 'Fire Code Safety & Commercial Hood Certification',
    badgeLabel: 'Fire Marshal (BCC 23.11)',
    icon: <Flame className="w-5 h-5 text-rose-600" />,
    hint: 'Requires annual Bellevue Fire inspection sticker & Class K suppression certificate.'
  },
  {
    type: 'insurance',
    title: 'Commercial General Liability Insurance (COI)',
    subtitle: 'ACORD 25 Form - Min $2,000,000 Aggregate',
    badgeLabel: 'Liability & Indemnity',
    icon: <FileSpreadsheet className="w-5 h-5 text-blue-600" />,
    hint: 'Must name "City of Bellevue" and site hub partners as additional insureds.'
  }
];

export const TruckDocumentVault: React.FC<TruckDocumentVaultProps> = ({
  trucks,
  documents,
  onUploadDocument,
  onDeleteDocument,
  selectedTruckId,
  onSelectTruck
}) => {
  const [activeTruckId, setActiveTruckId] = useState<string>(
    selectedTruckId || (trucks[0]?.id || '')
  );

  // Form states per slot: [type]: { expDate, docNum, file, isDragging, error, isUploading }
  const [formState, setFormState] = useState<Record<string, {
    expirationDate: string;
    documentNumber: string;
    fileName: string;
    fileUrl: string;
    fileSize: string;
    error: string;
    isUploading: boolean;
  }>>({});

  const [dragOverType, setDragOverType] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const currentTruck = trucks.find(t => t.id === activeTruckId) || trucks[0];
  const truckDocs = documents.filter(d => d.truckId === activeTruckId);

  const getDocForType = (type: ComplianceDocType) => {
    return truckDocs.find(d => d.documentType === type);
  };

  const handleTruckChange = (id: string) => {
    setActiveTruckId(id);
    if (onSelectTruck) onSelectTruck(id);
  };

  const handleFileSelect = (type: ComplianceDocType, file: File) => {
    if (!file) return;
    
    // Create object URL for local preview
    const fakeUrl = URL.createObjectURL(file);
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2) + ' MB';

    setFormState(prev => ({
      ...prev,
      [type]: {
        ...(prev[type] || { expirationDate: '', documentNumber: '' }),
        fileName: file.name,
        fileUrl: fakeUrl,
        fileSize: sizeMb,
        error: '',
        isUploading: false
      }
    }));
  };

  const handleSaveSlot = async (type: ComplianceDocType) => {
    const existing = getDocForType(type);
    const current = formState[type];

    const expDate = current?.expirationDate || existing?.expirationDate;
    const docNum = current?.documentNumber || existing?.documentNumber || '';
    const fName = current?.fileName || existing?.fileName;
    const fUrl = current?.fileUrl || existing?.fileUrl || 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&auto=format&fit=crop';
    const fSize = current?.fileSize || existing?.fileSize || '1.2 MB';

    if (!expDate) {
      setFormState(prev => ({
        ...prev,
        [type]: {
          ...(prev[type] || { expirationDate: '', documentNumber: '', fileName: '', fileUrl: '', fileSize: '', isUploading: false }),
          error: 'Expiration Date is mandatory for municipal verification.'
        }
      }));
      return;
    }

    if (!fName && !existing) {
      setFormState(prev => ({
        ...prev,
        [type]: {
          ...(prev[type] || { expirationDate: '', documentNumber: '', fileName: '', fileUrl: '', fileSize: '', isUploading: false }),
          error: 'Please select or drop a PDF / Document file.'
        }
      }));
      return;
    }

    try {
      setFormState(prev => ({
        ...prev,
        [type]: { ...(prev[type] || {} as any), isUploading: true, error: '' }
      }));

      await onUploadDocument({
        id: existing?.id,
        truckId: activeTruckId,
        documentType: type,
        documentNumber: docNum,
        fileName: fName || `${type}_document.pdf`,
        fileUrl: fUrl,
        fileSize: fSize,
        expirationDate: expDate
      });

      // Clear local temporary upload state
      setFormState(prev => {
        const next = { ...prev };
        delete next[type];
        return next;
      });
    } catch (e) {
      setFormState(prev => ({
        ...prev,
        [type]: { ...(prev[type] || {} as any), isUploading: false, error: 'Failed to record document upload.' }
      }));
    }
  };

  // Helper to render computed status badge
  const renderStatusBadge = (status: DocumentStatus, daysRemaining: number) => {
    switch (status) {
      case 'active':
        return (
          <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full text-xs font-black">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>ACTIVE & VALID</span>
            <span className="text-[11px] font-semibold text-emerald-600">({daysRemaining}d left)</span>
          </div>
        );
      case 'expiring_soon':
        return (
          <div className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-900 border border-amber-300 px-3 py-1 rounded-full text-xs font-black animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>EXPIRING SOON</span>
            <span className="text-[11px] font-extrabold text-amber-700">({daysRemaining}d remaining)</span>
          </div>
        );
      case 'expired':
        return (
          <div className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-900 border border-rose-300 px-3 py-1 rounded-full text-xs font-black">
            <AlertOctagon className="w-3.5 h-3.5 text-rose-600" />
            <span>EXPIRED (BOOKINGS BLOCKED)</span>
          </div>
        );
    }
  };

  // Summary counts for current truck
  const all3Types: ComplianceDocType[] = ['food_permit', 'fire_permit', 'insurance'];
  const hasExpired = all3Types.some(t => {
    const d = getDocForType(t);
    return !d || d.status === 'expired';
  });
  const hasExpiringSoon = all3Types.some(t => {
    const d = getDocForType(t);
    return d?.status === 'expiring_soon';
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-black">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Food Truck Document Compliance Vault</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Upload and audit municipal operating credentials. Trucks with expired permits are automatically prevented from spot scheduling.
          </p>
        </div>

        {/* Truck Switcher */}
        <div className="flex items-center gap-2 bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-200">
          <TruckIcon className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="text-xs font-bold text-slate-600 shrink-0">Selected Truck:</span>
          <select
            id="select-vault-truck"
            value={activeTruckId}
            onChange={(e) => handleTruckChange(e.target.value)}
            className="bg-transparent font-extrabold text-xs text-slate-900 focus:outline-none cursor-pointer max-w-[200px] truncate"
          >
            {trucks.map(trk => (
              <option key={trk.id} value={trk.id}>{trk.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Truck Compliance Overview Alert */}
      {hasExpired ? (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-rose-900 text-sm">{currentTruck?.name}: Booking Clearance Revoked</h3>
              <p className="text-xs text-rose-700 mt-0.5 font-medium">
                One or more mandatory operating permits have expired. This unit is temporarily locked from booking new spot reservations until renewed documents are verified.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-rose-600 text-white self-start sm:self-center shrink-0">
            NON-COMPLIANT
          </span>
        </div>
      ) : hasExpiringSoon ? (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-amber-900 text-sm">{currentTruck?.name}: Permits Expiring Within 30 Days</h3>
              <p className="text-xs text-amber-700 mt-0.5 font-medium">
                Please upload renewed certificates before the expiration date to maintain seamless calendar booking continuity.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-amber-500 text-white self-start sm:self-center shrink-0">
            RENEWAL DUE
          </span>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-emerald-900 text-sm">{currentTruck?.name}: Fully Certified & Active</h3>
              <p className="text-xs text-emerald-700 mt-0.5 font-medium">
                All 3 mandatory documents (Food Permit, Fire Permit, Insurance) are verified and in good standing.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl text-xs font-black bg-emerald-600 text-white self-start sm:self-center shrink-0">
            CLEARED FOR BOOKING
          </span>
        </div>
      )}

      {/* 3 DOCUMENT SLOTS */}
      <div className="grid grid-cols-1 gap-6">
        {DOCUMENT_SLOTS.map((slot) => {
          const doc = getDocForType(slot.type);
          const localState = formState[slot.type];
          const hasPendingChanges = !!localState?.fileName || (localState?.expirationDate && localState.expirationDate !== doc?.expirationDate);
          const effectiveExpDate = localState?.expirationDate !== undefined ? localState.expirationDate : (doc?.expirationDate || '');
          const effectiveDocNum = localState?.documentNumber !== undefined ? localState.documentNumber : (doc?.documentNumber || '');
          
          const computed = effectiveExpDate ? computeDocumentStatus(effectiveExpDate) : null;
          const displayStatus = doc ? doc.status : (computed ? computed.status : 'expired');
          const displayDays = doc?.daysUntilExpiration !== undefined ? doc.daysUntilExpiration : (computed?.daysRemaining || 0);

          return (
            <div
              key={slot.type}
              className={`bg-white rounded-3xl p-6 sm:p-7 border transition-all shadow-xs space-y-6 ${
                doc ? (displayStatus === 'expired' ? 'border-rose-200' : 'border-slate-200') : 'border-dashed border-slate-300'
              }`}
            >
              {/* Slot Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                    {slot.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-black text-slate-900 text-base">{slot.title}</h3>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                        {slot.badgeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">{slot.subtitle}</p>
                  </div>
                </div>

                <div className="shrink-0">
                  {doc ? (
                    renderStatusBadge(doc.status, doc.daysUntilExpiration || 0)
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-slate-100 text-slate-500">
                      <Clock className="w-3.5 h-3.5" />
                      NOT UPLOADED YET
                    </span>
                  )}
                </div>
              </div>

              {/* Slot Content Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 6 cols: Drag & Drop Zone */}
                <div className="lg:col-span-6 space-y-3">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverType(slot.type);
                    }}
                    onDragLeave={() => setDragOverType(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverType(null);
                      if (e.dataTransfer.files?.[0]) {
                        handleFileSelect(slot.type, e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => fileInputRefs.current[slot.type]?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-2 ${
                      dragOverType === slot.type
                        ? 'border-emerald-500 bg-emerald-50/50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 bg-slate-50/20'
                    }`}
                  >
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="hidden"
                      ref={(el) => {
                        fileInputRefs.current[slot.type] = el;
                      }}
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleFileSelect(slot.type, e.target.files[0]);
                        }
                      }}
                    />
                    
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <UploadCloud className="w-5 h-5" />
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-slate-800">
                        {localState?.fileName ? (
                          <span className="text-emerald-700">Selected: {localState.fileName}</span>
                        ) : doc ? (
                          <span>Click or Drag to replace current file</span>
                        ) : (
                          <span>Drag and drop PDF / Certificate, or browse</span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 font-medium">Supports PDF, PNG, JPG up to 10MB</p>
                    </div>
                  </div>

                  {/* Active Document Info Card */}
                  {doc && !localState?.fileName && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5 truncate">
                        <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="truncate">
                          <div className="font-extrabold text-slate-900 truncate">{doc.fileName}</div>
                          <div className="text-[10px] text-slate-500 font-medium">
                            Uploaded: {doc.uploadDate.slice(0, 10)} • {doc.fileSize || '1.2 MB'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 hover:text-blue-700 p-1 rounded font-bold inline-flex items-center gap-1 text-[11px]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteDocument(doc.id)}
                          className="text-rose-600 hover:text-rose-700 p-1 rounded font-bold cursor-pointer"
                          title="Delete document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500 font-medium leading-normal">{slot.hint}</p>
                </div>

                {/* Right 6 cols: Metadata Inputs & Prominent Expiration Date */}
                <div className="lg:col-span-6 bg-slate-50/60 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                  {localState?.error && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2 font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{localState.error}</span>
                    </div>
                  )}

                  {/* PROMINENT EXPIRATION DATE PICKER */}
                  <div>
                    <label className="block text-xs font-black text-slate-800 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Expiration Date</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id={`input-exp-date-${slot.type}`}
                      type="date"
                      required
                      value={effectiveExpDate}
                      onChange={(e) => {
                        const newExp = e.target.value;
                        setFormState(prev => ({
                          ...prev,
                          [slot.type]: {
                            ...(prev[slot.type] || { fileName: '', fileUrl: '', fileSize: '', isUploading: false }),
                            documentNumber: effectiveDocNum,
                            expirationDate: newExp,
                            error: ''
                          }
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none shadow-2xs cursor-pointer"
                    />
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">Automatic system status trigger</span>
                      {effectiveExpDate && (
                        <span className={`font-black ${
                          displayStatus === 'expired' ? 'text-rose-600' : (displayStatus === 'expiring_soon' ? 'text-amber-600' : 'text-emerald-600')
                        }`}>
                          {displayStatus.toUpperCase().replace('_', ' ')} ({displayDays} days)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Document / Permit Identification Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Permit / Policy Reference Number
                    </label>
                    <input
                      id={`input-doc-num-${slot.type}`}
                      type="text"
                      placeholder="e.g. KC-MFU-98421 or POL-2026-X"
                      value={effectiveDocNum}
                      onChange={(e) => {
                        const newNum = e.target.value;
                        setFormState(prev => ({
                          ...prev,
                          [slot.type]: {
                            ...(prev[slot.type] || { fileName: '', fileUrl: '', fileSize: '', isUploading: false }),
                            expirationDate: effectiveExpDate,
                            documentNumber: newNum,
                            error: ''
                          }
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  {/* Save / Commit Button */}
                  <div className="pt-2 flex justify-end">
                    <button
                      id={`btn-save-doc-${slot.type}`}
                      type="button"
                      onClick={() => handleSaveSlot(slot.type)}
                      disabled={localState?.isUploading}
                      className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      {localState?.isUploading ? (
                        <span>Saving...</span>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{doc ? 'Update Expiration / Document' : 'Confirm & Save Document'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
