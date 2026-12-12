import React, { useState, useEffect } from 'react';
import { 
  X, Save, MapPin, Zap, CheckSquare, Clock, Phone, User, 
  Upload, Sparkles, Image as ImageIcon, RefreshCw, AlertTriangle, 
  CheckCircle2, DollarSign, FileText, Users, ShieldAlert, Archive, 
  Trash2, Compass, Layers, ExternalLink
} from 'lucide-react';
import { Location, UserProfile, LocationStatus } from '../../../types';
import { locationService } from '../../../services/locationService';
import { userService } from '../../../services/userService';
import { ref as fbRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, storage } from '../../../firebase';
import { ShiftBuilder } from '../ShiftBuilder';

interface LocationEditModalProps {
  location: Location | null;
  allUsers: UserProfile[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onOpenDeleteModal: (loc: Location) => void;
}

export function LocationEditModal({
  location,
  allUsers,
  onClose,
  onSuccess,
  onOpenDeleteModal
}: LocationEditModalProps) {
  const isNew = !location || !location.id || location.id === 'temp_new_hub';

  // Form State
  const [formData, setFormData] = useState<Partial<Location>>({
    name: '',
    address: '',
    city: 'Bellevue',
    zone: 'Downtown Bellevue',
    latitude: 47.6101,
    longitude: -122.2015,
    maxTruckCapacity: 4,
    status: 'active',
    operatingHours: '11:00 AM - 3:00 PM',
    contactName: '',
    contactPhone: '',
    parkingInstructions: '',
    complianceNotes: 'Standard health permit and fire clearance required.',
    has50AmpPower: true,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    banner_url: ''
  });

  const [activeTab, setActiveTab] = useState<'general' | 'amenities' | 'parking' | 'fees' | 'managers' | 'compliance' | 'danger'>('general');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cover image upload / unsplash state
  const [imageUploadProgress, setImageUploadProgress] = useState<string>('');
  const [isUnsplashOpen, setIsUnsplashOpen] = useState(false);
  const [unsplashPhotos, setUnsplashPhotos] = useState<any[]>([]);
  const [isGalleryLoading, setIsGalleryLoading] = useState(false);

  // Assigned managers for this location
  const [assignedManagerIds, setAssignedManagerIds] = useState<string[]>([]);

  useEffect(() => {
    if (location && location.id && location.id !== 'temp_new_hub') {
      setFormData({
        ...location,
        has50AmpPower: location.has50AmpPower ?? location.amenities?.has50AmpPower ?? false,
        has30AmpPower: location.has30AmpPower ?? location.amenities?.has30AmpPower ?? false,
        hasPublicRestroom: location.hasPublicRestroom ?? location.amenities?.hasPublicRestroom ?? false,
        hasPrivateRestroom: location.hasPrivateRestroom ?? location.amenities?.hasPrivateRestroom ?? false,
      });

      // Find managers assigned to this location
      const assigned = allUsers
        .filter(u => (u.assignedLocations || []).includes(location.id))
        .map(u => u.uid);
      setAssignedManagerIds(assigned);
    }
  }, [location, allUsers]);

  // Handle Form Change
  const handleChange = (field: keyof Location, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Toggle assigned manager
  const handleToggleManager = (managerUid: string) => {
    setAssignedManagerIds(prev => 
      prev.includes(managerUid) 
        ? prev.filter(uid => uid !== managerUid) 
        : [...prev, managerUid]
    );
  };

  // Image upload with WebP compression
  const processAndUploadCover = async (fileOrUrl: File | string, targetLocationId: string) => {
    setImageUploadProgress('Preparing upload...');
    try {
      let blob: Blob;
      if (typeof fileOrUrl === 'string') {
        setImageUploadProgress('Fetching Unsplash image...');
        const res = await fetch(fileOrUrl, { referrerPolicy: 'no-referrer' });
        blob = await res.blob();
      } else {
        blob = fileOrUrl;
      }

      setImageUploadProgress('Compressing image client-side to WebP...');
      const downloadUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          if (width > 1200) {
            height = Math.round((1200 * height) / width);
            width = 1200;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context failure'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(async (webpBlob) => {
            if (!webpBlob) {
              reject(new Error('WebP export failed'));
              return;
            }
            try {
              setImageUploadProgress('Uploading to Firebase Storage...');
              const uploadPath = `locations/${targetLocationId}/cover_optimized.webp`;
              const storageRef = fbRef(storage, uploadPath);
              await uploadBytes(storageRef, webpBlob, { contentType: 'image/webp' });
              const url = await getDownloadURL(storageRef);
              resolve(url);
            } catch (err) {
              reject(err);
            }
          }, 'image/webp', 0.82);
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        if (blob instanceof File || blob instanceof Blob) {
          img.src = URL.createObjectURL(blob);
        } else {
          img.src = fileOrUrl as string;
        }
      });

      // Update form data state
      setFormData(prev => ({ ...prev, banner_url: downloadUrl }));

      // If existing location, update Firestore doc directly
      if (targetLocationId && targetLocationId !== 'temp_new_hub') {
        const docRef = doc(db, 'locations', targetLocationId);
        await updateDoc(docRef, {
          banner_url: downloadUrl,
          updatedAt: serverTimestamp()
        });
      }

      return downloadUrl;
    } catch (err: any) {
      console.error('Image upload failed:', err);
      setError(`Image upload error: ${err.message}`);
      throw err;
    } finally {
      setImageUploadProgress('');
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetId = location?.id || 'temp_new_hub';
    await processAndUploadCover(file, targetId);
  };

  // Submit edits or new location
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim() || !formData.address?.trim()) {
      setError('Hub Name and Street Address are required.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const payload: Partial<Location> = {
        name: formData.name.trim(),
        address: formData.address.trim(),
        city: formData.city || 'Bellevue',
        zone: formData.zone || 'Downtown Bellevue',
        latitude: Number(formData.latitude ?? 47.6101),
        longitude: Number(formData.longitude ?? -122.2015),
        maxTruckCapacity: Number(formData.maxTruckCapacity ?? 4),
        status: (formData.status as LocationStatus) || 'active',
        operatingHours: formData.operatingHours || '11:00 AM - 3:00 PM',
        contactName: formData.contactName || '',
        contactPhone: formData.contactPhone || '',
        parkingInstructions: formData.parkingInstructions || '',
        complianceNotes: formData.complianceNotes || '',
        has50AmpPower: !!formData.has50AmpPower,
        has30AmpPower: !!formData.has30AmpPower,
        hasPublicRestroom: !!formData.hasPublicRestroom,
        hasPrivateRestroom: !!formData.hasPrivateRestroom,
        banner_url: formData.banner_url || '',
      };

      let savedId = location?.id;

      if (isNew) {
        savedId = await locationService.createLocation(payload as any);
        onSuccess(`Created authorized food truck hub: "${payload.name}"`);
      } else {
        await locationService.updateLocation(location!.id, payload);
        onSuccess(`Updated food truck hub: "${payload.name}"`);
      }

      // Synchronize assigned managers
      if (savedId) {
        for (const user of allUsers) {
          const wasAssigned = (user.assignedLocations || []).includes(savedId);
          const shouldBeAssigned = assignedManagerIds.includes(user.uid);

          if (wasAssigned !== shouldBeAssigned) {
            let nextLocations: string[];
            if (shouldBeAssigned) {
              nextLocations = Array.from(new Set([...(user.assignedLocations || []), savedId]));
            } else {
              nextLocations = (user.assignedLocations || []).filter(id => id !== savedId);
            }
            await userService.updateUserRole(user.uid, user.role, nextLocations);
          }
        }
      }

      onClose();
    } catch (err: any) {
      console.error('Save location failed:', err);
      setError(err.message || 'Failed to save location.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[94vh] shadow-2xl flex flex-col overflow-hidden my-auto">
        
        {/* MODAL HEADER & COVER BANNER */}
        <div className="relative h-44 sm:h-52 bg-slate-100 dark:bg-slate-800 shrink-0 overflow-hidden flex flex-col justify-end">
          {formData.banner_url ? (
            <img
              src={formData.banner_url}
              alt={formData.name || 'Location Banner'}
              className="absolute inset-0 w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-tr from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-700 flex flex-col items-center justify-center text-slate-400">
              <ImageIcon className="w-10 h-10 mb-1" />
              <span className="text-xs font-bold">No Cover Image Selected</span>
            </div>
          )}

          {/* Upload Progress Overlay */}
          {imageUploadProgress && (
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center text-white px-4 z-20">
              <RefreshCw className="w-6 h-6 animate-spin text-amber-400 mb-2" />
              <p className="text-xs font-bold text-center">{imageUploadProgress}</p>
            </div>
          )}

          {/* Close & Image Action Buttons Top Bar */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-slate-950/70 backdrop-blur-md text-white border border-white/20">
                {isNew ? '✨ New Regional Hub' : '⚙️ Super Admin Workspace'}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border backdrop-blur-md ${
                formData.status === 'active' ? 'bg-emerald-500/80 text-white border-emerald-400' :
                formData.status === 'maintenance' ? 'bg-amber-500/80 text-slate-950 border-amber-400' :
                'bg-rose-500/80 text-white border-rose-400'
              }`}>
                {formData.status}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 bg-slate-950/70 hover:bg-slate-950/90 backdrop-blur-md text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-white/20">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
                <input type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
              </label>

              <button
                type="button"
                onClick={onClose}
                className="p-2 bg-slate-950/70 hover:bg-slate-950/90 backdrop-blur-md text-white rounded-xl transition-all border border-white/20 cursor-pointer"
                title="Close editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Hub Title in Ribbon */}
          <div className="relative z-10 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-4 sm:p-5 text-white flex items-end justify-between">
            <div>
              <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                {formData.zone || 'Pacific Northwest'} · {formData.city || 'Bellevue'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white truncate">
                {formData.name || 'Untitled Hub Location'}
              </h2>
              <p className="text-xs text-slate-300 truncate max-w-lg">
                {formData.address || 'Enter street address below'}
              </p>
            </div>
          </div>
        </div>

        {/* TAB NAVIGATION BAR */}
        <div className="bg-slate-100 dark:bg-slate-800/80 p-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'general'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>General &amp; Address</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('amenities')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'amenities'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Power &amp; Amenities</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('parking')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'parking'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Spots &amp; Instructions</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fees')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'fees'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Spot Fees &amp; Shifts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('managers')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'managers'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Assigned Managers ({assignedManagerIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('compliance')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'compliance'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Permits &amp; Compliance</span>
          </button>

          {!isNew && (
            <button
              type="button"
              onClick={() => setActiveTab('danger')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ml-auto cursor-pointer ${
                activeTab === 'danger'
                  ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 shadow-xs font-black border border-rose-200'
                  : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Danger Zone</span>
            </button>
          )}
        </div>

        {/* MODAL FORM BODY */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB 1: GENERAL & ADDRESS */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Hub Location Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name || ''}
                    onChange={(e) => handleChange('name', e.target.value)}
                    placeholder="e.g. Bellevue Downtown Park Hub"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Zone / Regional District
                  </label>
                  <input
                    type="text"
                    value={formData.zone || ''}
                    onChange={(e) => handleChange('zone', e.target.value)}
                    placeholder="e.g. Downtown Bellevue, South Lake Union"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Street Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.address || ''}
                  onChange={(e) => handleChange('address', e.target.value)}
                  placeholder="e.g. 10650 NE 4th St"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={formData.city || 'Bellevue'}
                    onChange={(e) => handleChange('city', e.target.value)}
                    placeholder="e.g. Bellevue"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value="WA"
                    disabled
                    className="w-full bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Operational Status
                  </label>
                  <select
                    value={formData.status || 'active'}
                    onChange={(e) => handleChange('status', e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-bold"
                  >
                    <option value="active">Active (Open for Bookings)</option>
                    <option value="maintenance">Maintenance (Temporary Pause)</option>
                    <option value="closed">Closed (Off-Season / Inactive)</option>
                  </select>
                </div>
              </div>

              {/* Coordinates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    GPS Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.latitude ?? 47.6101}
                    onChange={(e) => handleChange('latitude', parseFloat(e.target.value))}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    GPS Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.longitude ?? -122.2015}
                    onChange={(e) => handleChange('longitude', parseFloat(e.target.value))}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Operating Hours
                  </label>
                  <input
                    type="text"
                    value={formData.operatingHours || ''}
                    onChange={(e) => handleChange('operatingHours', e.target.value)}
                    placeholder="e.g. 11:00 AM - 3:00 PM"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    On-Site Contact Name
                  </label>
                  <input
                    type="text"
                    value={formData.contactName || ''}
                    onChange={(e) => handleChange('contactName', e.target.value)}
                    placeholder="e.g. City Parks Coordinator"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    On-Site Contact Phone
                  </label>
                  <input
                    type="text"
                    value={formData.contactPhone || ''}
                    onChange={(e) => handleChange('contactPhone', e.target.value)}
                    placeholder="e.g. (425) 555-0199"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: POWER & AMENITIES */}
          {activeTab === 'amenities' && (
            <div className="space-y-4">
              <div className="bg-blue-50 dark:bg-blue-950/40 p-4 rounded-2xl border border-blue-200 dark:border-blue-800 text-xs text-blue-950 dark:text-blue-200 flex items-start gap-3">
                <Zap className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Power &amp; Utilities Specifications</strong>
                  Accurate electrical hookup information is critical so food trucks with high-draw induction or refrigeration equipment know what cords to bring.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <label className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${formData.has50AmpPower ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-200 text-slate-500'}`}>
                      50A
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">50 Amp Power Service</span>
                      <span className="text-[11px] text-slate-400">High-capacity NEMA 14-50 hookups</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!formData.has50AmpPower}
                    onChange={(e) => handleChange('has50AmpPower', e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded-md"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${formData.has30AmpPower ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-200 text-slate-500'}`}>
                      30A
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">30 Amp Power Service</span>
                      <span className="text-[11px] text-slate-400">Standard TT-30 RV-style hookups</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!formData.has30AmpPower}
                    onChange={(e) => handleChange('has30AmpPower', e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded-md"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${formData.hasPublicRestroom ? 'bg-blue-600 text-white font-black' : 'bg-slate-200 text-slate-500'}`}>
                      WC
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Public Restrooms</span>
                      <span className="text-[11px] text-slate-400">Available to diners and staff</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!formData.hasPublicRestroom}
                    onChange={(e) => handleChange('hasPublicRestroom', e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded-md"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:bg-slate-100">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${formData.hasPrivateRestroom ? 'bg-indigo-600 text-white font-black' : 'bg-slate-200 text-slate-500'}`}>
                      🔑
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Private Staff Restrooms</span>
                      <span className="text-[11px] text-slate-400">Code/key access for food truck operators</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!formData.hasPrivateRestroom}
                    onChange={(e) => handleChange('hasPrivateRestroom', e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded-md"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: PARKING SPOTS & INSTRUCTIONS */}
          {activeTab === 'parking' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Maximum Food Truck Capacity (Numbered Spots)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={formData.maxTruckCapacity ?? 4}
                    onChange={(e) => handleChange('maxTruckCapacity', parseInt(e.target.value) || 1)}
                    className="w-32 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-black text-slate-900 dark:text-white"
                  />
                  <span className="text-xs text-slate-500 font-medium">
                    Creates numbered parking allocations (Spot #1 through Spot #{formData.maxTruckCapacity || 4})
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Driver Arrival &amp; Parking Instructions
                </label>
                <textarea
                  rows={4}
                  value={formData.parkingInstructions || ''}
                  onChange={(e) => handleChange('parkingInstructions', e.target.value)}
                  placeholder="e.g. Enter from the south alleyway. Park parallel to curb in numbered stall. Gate access code is 4492#."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>
          )}

          {/* TAB 4: SPOT FEES & SHIFTS */}
          {activeTab === 'fees' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 dark:bg-emerald-950/40 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-200">
                <strong className="block font-bold mb-1">Location Shift &amp; Fee Management</strong>
                Configure shift slots (Lunch, Dinner, Late Night) and parking stall fees for this specific hub location.
              </div>

              {location && location.id && location.id !== 'temp_new_hub' ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/40">
                  <ShiftBuilder locationId={location.id} />
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Save this new hub first to configure dynamic shift schedules.
                </p>
              )}
            </div>
          )}

          {/* TAB 5: ASSIGNED MANAGERS */}
          {activeTab === 'managers' && (
            <div className="space-y-4">
              <div className="bg-blue-50 dark:bg-blue-950/40 p-4 rounded-2xl border border-blue-200 dark:border-blue-800 text-xs text-blue-950 dark:text-blue-200">
                <strong className="block font-bold mb-1">Assigned Location Managers ({assignedManagerIds.length})</strong>
                Select the staff members and coordinators who have administrative access to manage daily truck arrivals and check-ins at this hub.
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {allUsers
                  .filter(u => u.role === 'location_admin' || u.role === 'super_admin')
                  .map(manager => {
                    const isChecked = assignedManagerIds.includes(manager.uid);
                    return (
                      <button
                        key={manager.uid}
                        type="button"
                        onClick={() => handleToggleManager(manager.uid)}
                        className={`w-full p-3 rounded-2xl border text-left text-xs transition-all flex items-center justify-between cursor-pointer ${
                          isChecked
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 font-bold text-blue-950 dark:text-blue-100'
                            : 'bg-white dark:bg-slate-800 hover:bg-slate-50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                            isChecked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {isChecked && <CheckSquare className="w-3 h-3" />}
                          </div>
                          <div>
                            <span className="font-bold block">{manager.name || 'Unnamed Manager'}</span>
                            <span className="text-[11px] text-slate-400 font-normal">{manager.email}</span>
                          </div>
                        </div>
                        <span className="text-[10px] uppercase font-mono text-slate-400">
                          {manager.role}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 6: PERMITS & COMPLIANCE */}
          {activeTab === 'compliance' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Health Department, Fire Clearance &amp; Permit Notes
                </label>
                <textarea
                  rows={6}
                  value={formData.complianceNotes || ''}
                  onChange={(e) => handleChange('complianceNotes', e.target.value)}
                  placeholder="e.g. King County Health Department sticker required. Type 1 Hood suppression system inspection certificate must be on file."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>
          )}

          {/* TAB 7: DANGER ZONE */}
          {activeTab === 'danger' && location && (
            <div className="space-y-4">
              <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 font-black text-sm text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                  <span>Super Admin Location Management Deletion Actions</span>
                </div>
                <p className="text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                  As Super Admin, you have full authority to archive or permanently delete this location from the database.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDeleteModal(location);
                    }}
                    className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Open Archive / Purge Deletion Tool</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* FORM FOOTER BUTTONS */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Saving Hub Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isNew ? 'Create Authorized Hub' : 'Save All Changes'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
