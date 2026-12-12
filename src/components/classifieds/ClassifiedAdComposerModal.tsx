import React, { useState, useEffect } from 'react';
import {
  X,
  Truck,
  Wrench,
  Zap,
  Building,
  Upload,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  MapPin,
  Phone,
  Mail,
  Globe,
  MessageSquare,
  Star,
} from 'lucide-react';
import {
  ClassifiedListing,
  ClassifiedCategory,
  ClassifiedCondition,
  ClassifiedPriceType,
  ClassifiedStatus,
  UserRole,
} from '../../types';
import {
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  classifiedsService,
} from '../../services/classifiedsService';

interface ClassifiedAdComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingListing?: ClassifiedListing | null;
  currentUserUid: string;
  currentUserName: string;
  currentUserEmail: string;
  currentUserPhone?: string;
  currentUserRole?: UserRole;
  isSuperAdmin?: boolean;
  onSuccess: (listing: ClassifiedListing, isEdit: boolean) => void;
}

const PRESET_CATEGORY_PHOTOS: Record<ClassifiedCategory, string> = {
  trucks_trailers: '/assets/images/classifieds_stepvan_foodtruck_1794211574280.jpg',
  kitchen_equipment: '/assets/images/classifieds_commercial_griddle_1794211576664.jpg',
  generators_parts_pos: '/assets/images/classifieds_inverter_generator_1794211578452.jpg',
  commissary_parking: '/assets/images/classifieds_commissary_kitchen_1794211577308.jpg',
};

export const ClassifiedAdComposerModal: React.FC<ClassifiedAdComposerModalProps> = ({
  isOpen,
  onClose,
  editingListing,
  currentUserUid,
  currentUserName,
  currentUserEmail,
  currentUserPhone = '',
  currentUserRole = 'foodie',
  isSuperAdmin = false,
  onSuccess,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ClassifiedCategory>('trucks_trailers');
  const [condition, setCondition] = useState<ClassifiedCondition>('good');
  const [price, setPrice] = useState<string>('');
  const [priceType, setPriceType] = useState<ClassifiedPriceType>('fixed');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('Bellevue');
  const [state, setState] = useState('WA');
  const [zipCode, setZipCode] = useState('98004');

  // Specifications
  const [year, setYear] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [lengthFeet, setLengthFeet] = useState('');
  const [mileage, setMileage] = useState('');
  const [generatorHours, setGeneratorHours] = useState('');
  const [powerType, setPowerType] = useState('');
  const [healthPermitState, setHealthPermitState] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [availableDate, setAvailableDate] = useState('');

  // Images
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');

  // Seller Contact Channels
  const [sellerName, setSellerName] = useState(currentUserName || 'Bellevue Foodie');
  const [sellerEmail, setSellerEmail] = useState(currentUserEmail || '');
  const [sellerPhone, setSellerPhone] = useState(currentUserPhone || '');
  const [allowPlatformMessages, setAllowPlatformMessages] = useState(true);
  const [showPhone, setShowPhone] = useState(true);
  const [showEmail, setShowEmail] = useState(true);
  const [externalUrl, setExternalUrl] = useState('');

  // Admin-only overrides
  const [status, setStatus] = useState<ClassifiedStatus>('active');
  const [isFeatured, setIsFeatured] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (editingListing) {
      setTitle(editingListing.title || '');
      setCategory(editingListing.category || 'trucks_trailers');
      setCondition(editingListing.condition || 'good');
      setPrice(String(editingListing.price ?? ''));
      setPriceType(editingListing.priceType || 'fixed');
      setDescription(editingListing.description || '');
      setCity(editingListing.city || 'Bellevue');
      setState(editingListing.state || 'WA');
      setZipCode(editingListing.zipCode || '');

      setYear(editingListing.specs?.year ? String(editingListing.specs.year) : '');
      setMakeModel(editingListing.specs?.makeModel || '');
      setLengthFeet(editingListing.specs?.lengthFeet ? String(editingListing.specs.lengthFeet) : '');
      setMileage(editingListing.specs?.mileage ? String(editingListing.specs.mileage) : '');
      setGeneratorHours(
        editingListing.specs?.generatorHours ? String(editingListing.specs.generatorHours) : ''
      );
      setPowerType(editingListing.specs?.powerType || '');
      setHealthPermitState(editingListing.specs?.healthPermitState || '');
      setDimensions(editingListing.specs?.dimensions || '');
      setAvailableDate(editingListing.specs?.availableDate || '');

      setImages(editingListing.images || []);
      setSellerName(editingListing.sellerName || currentUserName);
      setSellerEmail(editingListing.sellerEmail || currentUserEmail);
      setSellerPhone(editingListing.sellerPhone || currentUserPhone);
      setAllowPlatformMessages(editingListing.allowPlatformMessages !== false);
      setShowPhone(editingListing.showPhone !== false);
      setShowEmail(editingListing.showEmail !== false);
      setExternalUrl(editingListing.externalUrl || '');
      setStatus(editingListing.status || 'active');
      setIsFeatured(Boolean(editingListing.isFeatured));
    } else {
      setTitle('');
      setCategory('trucks_trailers');
      setCondition('good');
      setPrice('');
      setPriceType('fixed');
      setDescription('');
      setCity('Bellevue');
      setState('WA');
      setZipCode('98004');
      setYear('');
      setMakeModel('');
      setLengthFeet('');
      setMileage('');
      setGeneratorHours('');
      setPowerType('');
      setHealthPermitState('');
      setDimensions('');
      setAvailableDate('');
      setImages([]);
      setSellerName(currentUserName || 'Bellevue Foodie');
      setSellerEmail(currentUserEmail || '');
      setSellerPhone(currentUserPhone || '');
      setAllowPlatformMessages(true);
      setShowPhone(true);
      setShowEmail(true);
      setExternalUrl('');
      setStatus('active');
      setIsFeatured(false);
    }
    setErrorMsg(null);
  }, [editingListing, isOpen, currentUserName, currentUserEmail, currentUserPhone]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > 2.5 * 1024 * 1024) {
        setErrorMsg('Each image file must be under 2.5 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImages((prev) => [...prev, reader.result as string].slice(0, 6));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAddImageUrl = () => {
    const clean = imageUrlInput.trim();
    if (!clean) return;
    setImages((prev) => [...prev, clean].slice(0, 6));
    setImageUrlInput('');
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim() || title.trim().length < 5) {
      setErrorMsg('Please enter a descriptive listing title (at least 5 characters).');
      return;
    }
    if (!description.trim() || description.trim().length < 15) {
      setErrorMsg('Please provide a detailed description (at least 15 characters).');
      return;
    }
    const parsedPrice = priceType === 'contact' ? 0 : Number(price);
    if (priceType !== 'contact' && (isNaN(parsedPrice) || parsedPrice < 0)) {
      setErrorMsg('Please enter a valid numeric price.');
      return;
    }
    if (!city.trim()) {
      setErrorMsg('Please specify the city where the item is located.');
      return;
    }

    setSubmitting(true);
    try {
      const finalImages =
        images.length > 0 ? images : [PRESET_CATEGORY_PHOTOS[category]];

      const specsPayload: ClassifiedListing['specs'] = {};
      if (year.trim()) specsPayload.year = year.trim();
      if (makeModel.trim()) specsPayload.makeModel = makeModel.trim();
      if (lengthFeet.trim()) specsPayload.lengthFeet = lengthFeet.trim();
      if (mileage.trim()) specsPayload.mileage = mileage.trim();
      if (generatorHours.trim()) specsPayload.generatorHours = generatorHours.trim();
      if (powerType.trim()) specsPayload.powerType = powerType.trim();
      if (healthPermitState.trim()) specsPayload.healthPermitState = healthPermitState.trim();
      if (dimensions.trim()) specsPayload.dimensions = dimensions.trim();
      if (availableDate.trim()) specsPayload.availableDate = availableDate.trim();

      if (editingListing) {
        const updatedFields: Partial<ClassifiedListing> = {
          title: title.trim(),
          category,
          condition,
          price: parsedPrice,
          priceType,
          description: description.trim(),
          city: city.trim(),
          state: state.trim() || 'WA',
          zipCode: zipCode.trim(),
          images: finalImages,
          primaryImage: finalImages[0],
          specs: specsPayload,
          sellerName: sellerName.trim() || currentUserName,
          sellerEmail: sellerEmail.trim() || currentUserEmail,
          sellerPhone: sellerPhone.trim(),
          allowPlatformMessages,
          showPhone,
          showEmail,
          externalUrl: externalUrl.trim(),
          status,
          isFeatured: isSuperAdmin ? isFeatured : editingListing.isFeatured,
        };
        await classifiedsService.updateListing(editingListing.id, updatedFields);
        onSuccess(
          {
            ...editingListing,
            ...updatedFields,
            updatedAt: Date.now(),
          } as ClassifiedListing,
          true
        );
      } else {
        const created = await classifiedsService.createListing({
          title: title.trim(),
          category,
          condition,
          price: parsedPrice,
          priceType,
          description: description.trim(),
          city: city.trim(),
          state: state.trim() || 'WA',
          zipCode: zipCode.trim(),
          images: finalImages,
          primaryImage: finalImages[0],
          specs: specsPayload,
          sellerId: currentUserUid,
          sellerName: sellerName.trim() || currentUserName || 'Bellevue Foodie',
          sellerEmail: sellerEmail.trim() || currentUserEmail,
          sellerPhone: sellerPhone.trim(),
          sellerRole: currentUserRole || 'foodie',
          allowPlatformMessages,
          showPhone,
          showEmail,
          externalUrl: externalUrl.trim(),
          status: 'active',
          isFeatured: isSuperAdmin ? isFeatured : false,
        });
        onSuccess(created, false);
      }
      onClose();
    } catch (err: any) {
      console.error('Failed to save classified ad:', err);
      setErrorMsg(
        err?.message || 'Unable to publish classified listing. Please verify your inputs and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="composer-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div>
            <span className="text-xs font-medium text-indigo-400">
              {editingListing ? 'Update Classified Listing' : 'Free Community Classifieds'}
            </span>
            <h2 id="composer-modal-title" className="text-lg font-bold tracking-tight text-white">
              {editingListing ? `Edit: ${editingListing.title}` : 'Post a Food Truck or Equipment Listing'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-medium flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Category Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              1. Select Marketplace Category
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CLASSIFIED_CATEGORIES.map((cat) => {
                const isSelected = category === cat.id;
                const Icon =
                  cat.id === 'trucks_trailers'
                    ? Truck
                    : cat.id === 'kitchen_equipment'
                      ? Wrench
                      : cat.id === 'generators_parts_pos'
                        ? Zap
                        : Building;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-600 text-slate-900 dark:text-white ring-1 ring-indigo-600'
                        : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">{cat.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {cat.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Title, Price, Price Type & Condition */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Listing Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'trucks_trailers'
                    ? 'e.g., 2020 Freightliner MT45 20ft Turn-Key Food Truck (L&I Approved)'
                    : category === 'kitchen_equipment'
                      ? 'e.g., Vulcan 36" Stainless Countertop Gas Flat-Top Griddle'
                      : category === 'generators_parts_pos'
                        ? 'e.g., Honda EU7000iS Super Quiet Fuel-Injected Inverter Generator'
                        : 'e.g., Bellevue Commercial Commissary Prep Bay + 50A Truck Parking'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Asking Price (USD) *
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    disabled={priceType === 'contact'}
                    value={priceType === 'contact' ? '' : price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder={priceType === 'contact' ? 'Contact for Price' : '25000'}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pricing Terms
                </label>
                <select
                  value={priceType}
                  onChange={(e) => setPriceType(e.target.value as ClassifiedPriceType)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="fixed">Firm / Fixed Price</option>
                  <option value="obo">Or Best Offer (OBO)</option>
                  <option value="lease_monthly">Per Month (/mo Lease)</option>
                  <option value="contact">Contact Seller for Price</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Item Condition
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ClassifiedCondition)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CLASSIFIED_CONDITIONS.map((cond) => (
                    <option key={cond.id} value={cond.id}>
                      {cond.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Technical Specifications (Category-Adaptive) */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Technical Specifications & Build Details
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Make / Brand & Model
                </label>
                <input
                  type="text"
                  value={makeModel}
                  onChange={(e) => setMakeModel(e.target.value)}
                  placeholder={
                    category === 'trucks_trailers'
                      ? 'Freightliner MT45 / Ford F59'
                      : 'Vulcan / True / Honda'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Year Manufactured
                </label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g., 2022"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Power / Fuel Type
                </label>
                <input
                  type="text"
                  value={powerType}
                  onChange={(e) => setPowerType(e.target.value)}
                  placeholder="Diesel / Propane LP / 120V-240V 50A"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {category === 'trucks_trailers' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Truck / Trailer Length (ft)
                    </label>
                    <input
                      type="text"
                      value={lengthFeet}
                      onChange={(e) => setLengthFeet(e.target.value)}
                      placeholder="e.g., 22"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Odometer Mileage
                    </label>
                    <input
                      type="text"
                      value={mileage}
                      onChange={(e) => setMileage(e.target.value)}
                      placeholder="e.g., 42,500"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Health / L&I Permit Status
                    </label>
                    <input
                      type="text"
                      value={healthPermitState}
                      onChange={(e) => setHealthPermitState(e.target.value)}
                      placeholder="WA L&I Insignia + King County"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}

              {(category === 'kitchen_equipment' || category === 'generators_parts_pos') && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Dimensions (W x D x H)
                    </label>
                    <input
                      type="text"
                      value={dimensions}
                      onChange={(e) => setDimensions(e.target.value)}
                      placeholder='e.g., 36" W x 30" D x 16" H'
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Generator / Runtime Hours
                    </label>
                    <input
                      type="text"
                      value={generatorHours}
                      onChange={(e) => setGeneratorHours(e.target.value)}
                      placeholder="e.g., 140 hrs"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}

              {category === 'commissary_parking' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Health Commissary Approval
                    </label>
                    <input
                      type="text"
                      value={healthPermitState}
                      onChange={(e) => setHealthPermitState(e.target.value)}
                      placeholder="King County Letter Included"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Availability Date
                    </label>
                    <input
                      type="text"
                      value={availableDate}
                      onChange={(e) => setAvailableDate(e.target.value)}
                      placeholder="Immediate / Next Month"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 4. Detailed Description & Location */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Full Description, Included Equipment & Service History *
              </label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe everything included in the sale, cooking line equipment, hood dimensions, water tank capacities, maintenance history, and inspection status..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  City *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bellevue"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="WA"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ZIP Code
                </label>
                <input
                  type="text"
                  value={zipCode}
                  onChange={(e) => setZipCode(e.target.value)}
                  placeholder="98004"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* 5. Photos & Gallery Upload */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Photos & Media (Up to 6 photos — automatic studio fallback if left blank)
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-100 transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo File</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste an image URL (https://...)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                {images.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative group aspect-4/3 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100"
                  >
                    <img
                      src={img}
                      alt={`Listing preview ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-1 right-1 p-1 rounded-md bg-slate-900/80 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                      aria-label="Remove photo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/80 text-[10px] font-medium text-white">
                        Cover
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6. Buyer Contact Channels */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Seller Contact Information & Buyer Inquiry Channels
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Seller Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Contact Email *
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={sellerEmail}
                    onChange={(e) => setSellerEmail(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Direct Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    placeholder="(425) 555-0199"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                External Spec Sheet, Video Walkthrough, or Website URL (Optional)
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPlatformMessages}
                  onChange={(e) => setAllowPlatformMessages(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                <span>Enable Built-in Platform Inquiry Drawer</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPhone}
                  onChange={(e) => setShowPhone(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Phone className="w-3.5 h-3.5 text-emerald-500" />
                <span>Show Call / Text Button</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showEmail}
                  onChange={(e) => setShowEmail(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Mail className="w-3.5 h-3.5 text-amber-500" />
                <span>Show Direct Email Button</span>
              </label>
            </div>
          </div>

          {/* Super Admin Moderation & Featured Controls */}
          {isSuperAdmin && (
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Super Admin Marketplace Controls
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Pin this listing to the Featured Spotlight row or adjust listing status.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="rounded border-amber-400 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Featured Spotlight Ad</span>
                </label>

                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ClassifiedStatus)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="active">Status: Active</option>
                  <option value="sold">Status: Sold</option>
                  <option value="flagged">Status: Flagged / Hidden</option>
                  <option value="archived">Status: Archived</option>
                </select>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Saving Listing...'
                  : editingListing
                    ? 'Save Listing Changes'
                    : 'Publish Classified Ad Now'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
