import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Copy, 
  Edit3, 
  Save, 
  X, 
  Package, 
  DollarSign, 
  Users, 
  Clock, 
  Tag, 
  Utensils, 
  Layers, 
  Check, 
  AlertCircle,
  Sparkles,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  PlusCircle,
  ChevronDown,
  Coffee,
  Cookie,
  Wrench,
  Percent,
  SlidersHorizontal,
  Compass,
  Truck as TruckIcon,
  Share2
} from 'lucide-react';
import { 
  CateringMenuPackage, 
  CateringLineItem, 
  TieredPricingTier, 
  AddOnItem, 
  MediaAsset,
  ManualQuoteExtra,
  QuoteAdjuster,
  Truck as TruckType
} from '../../types';
import { cateringService, DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { auth } from '../../firebase';
import { PackageAddonEditor } from './PackageAddonEditor';
import { FeeDiscountPresetsManager } from './FeeDiscountPresetsManager';

interface SavedPackagesCRUDManagerProps {
  isOpen?: boolean;
  truckId: string;
  truckName?: string;
  trucks?: TruckType[];
  onSelectTruck?: (truckId: string) => void;
  onClose?: () => void;
  onSelectPackageForBid?: (pkg: CateringMenuPackage) => void;
  isStandalonePage?: boolean;
  initialPackageTypeFilter?: 'ALL' | 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
}

const DIETARY_OPTIONS = [
  'Gluten-Free Options',
  '100% Corn Tortillas (GF)',
  'Vegetarian Options',
  'Vegan Friendly',
  'Dairy-Free Options',
  'Nut-Free Kitchen',
  'Halal Certified Meats',
  'Kosher Style'
];

const TRENDING_CATEGORIES = [
  'Tacos',
  'BBQ',
  'Dessert',
  'Vegan',
  'Asian Fusion',
  'Burgers & Sliders',
  'Halal Certified',
  'Seafood',
  'Mediterranean',
  'Corporate Buffet',
  'Standard'
];

export const SavedPackagesCRUDManager: React.FC<SavedPackagesCRUDManagerProps> = ({
  isOpen = true,
  truckId,
  truckName = 'Your Food Truck',
  trucks: propTrucks,
  onSelectTruck,
  onClose,
  onSelectPackageForBid,
  isStandalonePage = false,
  initialPackageTypeFilter = 'ALL'
}) => {
  const [activeTabMode, setActiveTabMode] = useState<'PACKAGES' | 'EXTRAS_PRESETS' | 'FEES_PRESETS'>('PACKAGES');
  const [packageTypeFilter, setPackageTypeFilter] = useState<'ALL' | 'PRIVATE_CATERING' | 'PUBLIC_EVENT'>(initialPackageTypeFilter);
  const [activeTruckId, setActiveTruckId] = useState<string>(truckId);
  const [availableTrucks, setAvailableTrucks] = useState<TruckType[]>(propTrucks || []);
  const [cloningPackageId, setCloningPackageId] = useState<string | null>(null);

  const [packages, setPackages] = useState<CateringMenuPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [deletingPackageTarget, setDeletingPackageTarget] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Category Combobox State
  const [categorySearch, setCategorySearch] = useState('');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);

  // Editor Form State
  const [formName, setFormName] = useState('');
  const [formPackageType, setFormPackageType] = useState<'PRIVATE_CATERING' | 'PUBLIC_EVENT'>('PRIVATE_CATERING');
  const [formCategory, setFormCategory] = useState('Standard');
  const [formDesc, setFormDesc] = useState('');
  const [formBasePrice, setFormBasePrice] = useState<string | number>(24);
  const [formMinGuarantee, setFormMinGuarantee] = useState<string | number>(1500);
  const [formDepositHold, setFormDepositHold] = useState<string | number>(1500);
  const [formGuaranteePolicy, setFormGuaranteePolicy] = useState<string>(DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
  const [formMinHeadcount, setFormMinHeadcount] = useState<number>(25);
  const [formServingRate, setFormServingRate] = useState<number>(85);
  const [formDepositPct, setFormDepositPct] = useState<number>(25);
  const [formDietary, setFormDietary] = useState<string[]>([]);
  const [formLineItems, setFormLineItems] = useState<CateringLineItem[]>([
    { title: 'Signature Entree Selection', price: 16, category: 'entree', description: 'Fresh chef-prepared hot entree' },
    { title: 'Artisanal Side Accompaniment', price: 5, category: 'side', description: 'Fresh seasonal side item' },
    { title: 'Chilled Refreshment Drink', price: 3, category: 'drink', description: 'Artisanal cold beverage' }
  ]);
  const [formTieredPricing, setFormTieredPricing] = useState<TieredPricingTier[]>([
    { minHeadcount: 25, maxHeadcount: 60, pricePerPerson: 26 },
    { minHeadcount: 61, maxHeadcount: 150, pricePerPerson: 24 },
    { minHeadcount: 151, pricePerPerson: 21 }
  ]);
  const [formAddOns, setFormAddOns] = useState<AddOnItem[]>([]);
  const [formMediaAttachments, setFormMediaAttachments] = useState<MediaAsset[]>([]);

  // New Media Form Modal Inputs
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaFileName, setNewMediaFileName] = useState('');
  const [newMediaType, setNewMediaType] = useState<'IMAGE' | 'PDF_MENU'>('IMAGE');
  const [customDietaryInput, setCustomDietaryInput] = useState('');

  // Truck Presets State
  const [extrasPresets, setExtrasPresets] = useState<ManualQuoteExtra[]>([]);
  const [feePresets, setFeePresets] = useState<QuoteAdjuster[]>([]);
  const [savingPresets, setSavingPresets] = useState(false);

  // New Extra Preset Form State
  const [newExtraName, setNewExtraName] = useState('');
  const [newExtraPrice, setNewExtraPrice] = useState<string | number>(3.50);
  const [newExtraUnitType, setNewExtraUnitType] = useState<'per person' | 'flat fee'>('per person');
  const [newExtraCategory, setNewExtraCategory] = useState('Drink');

  // New Fee / Adjuster Preset Form State
  const [newFeeLabel, setNewFeeLabel] = useState('');
  const [newFeeAmount, setNewFeeAmount] = useState<string | number>(125.00);
  const [newFeeType, setNewFeeType] = useState<'TRAVEL_FEE' | 'DISCOUNT' | 'SERVICE_FEE' | 'CUSTOM'>('TRAVEL_FEE');

  useEffect(() => {
    if (truckId && truckId !== activeTruckId) {
      setActiveTruckId(truckId);
      setIsCreatingNew(false);
      setEditingPackageId(null);
    }
  }, [truckId]);

  useEffect(() => {
    if (propTrucks && propTrucks.length > 0) {
      setAvailableTrucks(propTrucks);
      return;
    }
    const fetchOwnerTrucks = async () => {
      try {
        const uid = auth.currentUser?.uid;
        if (uid) {
          const owned = await truckService.getTrucksByOwner(uid);
          if (owned.length > 0) {
            setAvailableTrucks(owned);
            return;
          }
        }
        if (activeTruckId) {
          const single = await truckService.getTruckById(activeTruckId);
          if (single) setAvailableTrucks([single]);
        }
      } catch (err) {
        console.warn('Could not load owner trucks for package manager:', err);
      }
    };
    fetchOwnerTrucks();
  }, [propTrucks, activeTruckId]);

  if (isOpen === false) return null;

  const activeTruckObj = availableTrucks.find(t => t.id === activeTruckId);
  const resolvedTruckName = activeTruckObj?.name || truckName || 'Your Food Truck';
  const otherTrucks = availableTrucks.filter(t => t.id !== activeTruckId);

  const handleTruckSwitch = (nextTruckId: string) => {
    setActiveTruckId(nextTruckId);
    setIsCreatingNew(false);
    setEditingPackageId(null);
    setCloningPackageId(null);
    if (onSelectTruck) {
      onSelectTruck(nextTruckId);
    }
  };

  const loadPackagesAndPresets = async () => {
    setLoading(true);
    try {
      if (activeTruckId) {
        const [pkgData, truckData] = await Promise.all([
          cateringService.getPackagesForTruck(activeTruckId),
          truckService.getTruckById(activeTruckId)
        ]);
        setPackages(pkgData || []);
        
        if (truckData?.cateringPresetConfig) {
          setExtrasPresets(truckData.cateringPresetConfig.extrasPresets || []);
          setFeePresets(truckData.cateringPresetConfig.feeDiscountPresets || []);
        } else {
          setExtrasPresets([]);
          setFeePresets([]);
        }
      }
    } catch (err) {
      console.error('Failed to load packages and presets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPackagesAndPresets();
  }, [activeTruckId]);

  const showToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleStartCreate = (presetType?: 'PRIVATE_CATERING' | 'PUBLIC_EVENT') => {
    const targetType =
      presetType ||
      (packageTypeFilter === 'PUBLIC_EVENT' ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING');
    setEditingPackageId(null);
    setFormPackageType(targetType);
    setFormName('');
    if (targetType === 'PUBLIC_EVENT') {
      setFormCategory('Public Event Walk-Up');
      setCategorySearch('Public Event Walk-Up');
      setFormDesc('Full walk-up public event menu served hot from the window. Refundable minimum sales guarantee option available.');
      setFormBasePrice(15);
      setFormMinGuarantee(1500);
      setFormDepositHold(1500);
      setFormGuaranteePolicy(DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
      setFormMinHeadcount(75);
      setFormServingRate(95);
      setFormDepositPct(100);
      setFormDietary(['Gluten-Free Options', 'Vegetarian Options']);
      setFormLineItems([
        { title: 'Signature Gourmet Sandwich / Entree', price: 15, unitPrice: 15, category: 'entree', description: 'Served fresh to order at the walk-up window' },
        { title: 'Classic Grilled Specialty Option', price: 14, unitPrice: 14, category: 'entree', description: 'Customer favorite walk-up entree' },
        { title: 'Artisanal Side / Soup / Salad', price: 7, unitPrice: 7, category: 'side', description: 'Available a la carte at the window' },
        { title: 'Chilled Craft Drink', price: 3.5, unitPrice: 3.5, category: 'drink', description: 'Cold bottled or house beverage' }
      ]);
      setFormTieredPricing([]);
      setFormAddOns([]);
    } else {
      setFormCategory('Corporate Buffet');
      setCategorySearch('Corporate Buffet');
      setFormDesc('Standardized multi-course catering package designed for rapid event throughput.');
      setFormBasePrice(25);
      setFormMinGuarantee(1500);
      setFormDepositHold(1500);
      setFormGuaranteePolicy(DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
      setFormMinHeadcount(30);
      setFormServingRate(90);
      setFormDepositPct(25);
      setFormDietary(['Gluten-Free Options', 'Vegetarian Options']);
      setFormLineItems([
        { title: 'Signature Entree Duo', price: 18, category: 'entree', description: 'Choice of two gourmet hot entrees' },
        { title: 'Gourmet Side & Salad', price: 4, category: 'side', description: 'Made-from-scratch accompaniment' },
        { title: 'House Craft Beverage', price: 3, category: 'drink', description: 'Specialty chilled beverages' }
      ]);
      setFormTieredPricing([
        { minHeadcount: 25, maxHeadcount: 75, pricePerPerson: 27 },
        { minHeadcount: 76, maxHeadcount: 150, pricePerPerson: 24 },
        { minHeadcount: 151, pricePerPerson: 22 }
      ]);
      setFormAddOns([
        { id: 'add-1', name: 'Fresh Guacamole & Chips Bowl', pricePerUnit: 3.5, unitLabel: 'per person', category: 'Side' },
        { id: 'add-2', name: 'Horchata & Mexican Soda Bar', pricePerUnit: 2.5, unitLabel: 'per person', category: 'Drink' }
      ]);
    }
    setFormMediaAttachments([]);
    setIsCreatingNew(true);
  };

  const syncLineItemsWithBasePrice = (targetBasePrice: number, items: CateringLineItem[]): CateringLineItem[] => {
    const cleanBase = Math.max(0, Number(targetBasePrice) || 0);
    if (!items || items.length === 0) {
      return [
        {
          title: formName.trim() || 'Signature Dish',
          price: cleanBase,
          unitPrice: cleanBase,
          category: 'entree',
        },
      ];
    }
    if (items.length === 1) {
      return [
        {
          ...items[0],
          price: cleanBase,
          unitPrice: cleanBase,
        },
      ];
    }
    const currentSum = items.reduce((acc, li) => acc + (Number(li.price ?? li.unitPrice) || 0), 0);
    if (cleanBase > 0 && Math.abs(currentSum - cleanBase) > 0.01) {
      if (currentSum > 0) {
        let runningSum = 0;
        return items.map((li, idx) => {
          const origPrice = Number(li.price ?? li.unitPrice) || 0;
          if (idx === items.length - 1) {
            const remainder = Math.max(0, Number((cleanBase - runningSum).toFixed(2)));
            return { ...li, price: remainder, unitPrice: remainder };
          }
          const scaled = Number(((origPrice / currentSum) * cleanBase).toFixed(2));
          runningSum = Number((runningSum + scaled).toFixed(2));
          return { ...li, price: scaled, unitPrice: scaled };
        });
      }
      return items.map((li, idx) => ({
        ...li,
        price: idx === 0 ? cleanBase : 0,
        unitPrice: idx === 0 ? cleanBase : 0,
      }));
    }
    return items.map(li => {
      const p = Number(li.price ?? li.unitPrice) || 0;
      return { ...li, price: p, unitPrice: p };
    });
  };

  const handleStartEdit = (pkg: CateringMenuPackage) => {
    const resolvedType: 'PRIVATE_CATERING' | 'PUBLIC_EVENT' =
      pkg.packageType === 'PUBLIC_EVENT' ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING';
    setIsCreatingNew(false);
    setEditingPackageId(pkg.id);
    setFormPackageType(resolvedType);
    setFormName(pkg.packageName);
    setFormCategory(pkg.category || (resolvedType === 'PUBLIC_EVENT' ? 'Public Event Walk-Up' : 'Standard'));
    setCategorySearch(pkg.category || (resolvedType === 'PUBLIC_EVENT' ? 'Public Event Walk-Up' : 'Standard'));
    setFormDesc(pkg.description || '');
    setFormBasePrice(pkg.basePricePerPerson);
    setFormMinGuarantee(pkg.minimumGuaranteeAmount ?? 1500);
    setFormDepositHold(pkg.depositHoldAmount ?? pkg.minimumGuaranteeAmount ?? 1500);
    setFormGuaranteePolicy(pkg.guaranteeRefundPolicy || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
    setFormMinHeadcount(pkg.minimumHeadcount);
    setFormServingRate(pkg.estimatedServingRatePerHour);
    setFormDepositPct(pkg.depositPercentage);
    setFormDietary(pkg.dietaryFlags || []);
    if (resolvedType === 'PUBLIC_EVENT') {
      setFormLineItems(
        pkg.lineItems && pkg.lineItems.length > 0
          ? pkg.lineItems.map(li => ({
              ...li,
              price: Number(li.price ?? li.unitPrice) || 0,
              unitPrice: Number(li.unitPrice ?? li.price) || 0,
            }))
          : [{ title: 'Signature Walk-Up Dish', price: pkg.basePricePerPerson || 15, unitPrice: pkg.basePricePerPerson || 15, category: 'entree' }]
      );
    } else {
      setFormLineItems(
        syncLineItemsWithBasePrice(
          pkg.basePricePerPerson,
          pkg.lineItems && pkg.lineItems.length > 0
            ? pkg.lineItems
            : [{ title: 'Signature Dish', price: pkg.basePricePerPerson, category: 'entree' }]
        )
      );
    }
    setFormTieredPricing(pkg.tieredPricing && pkg.tieredPricing.length > 0 ? pkg.tieredPricing : [
      { minHeadcount: pkg.minimumHeadcount, maxHeadcount: 75, pricePerPerson: pkg.basePricePerPerson },
      { minHeadcount: 76, pricePerPerson: Math.max(12, pkg.basePricePerPerson - 3) }
    ]);
    
    // Safely resolve add-ons from either flat optionalAddOns or nested addon_items
    let loadedAddOns: AddOnItem[] = [];
    if (pkg.optionalAddOns && pkg.optionalAddOns.length > 0) {
      loadedAddOns = [...pkg.optionalAddOns];
    } else if (Array.isArray(pkg.addon_items)) {
      loadedAddOns = [...pkg.addon_items];
    } else if (pkg.addon_items) {
      const { sides = [], drinks = [], desserts = [], equipment = [] } = pkg.addon_items as any;
      loadedAddOns = [...sides, ...drinks, ...desserts, ...equipment];
    }
    setFormAddOns(loadedAddOns);
    
    setFormMediaAttachments(pkg.mediaAttachments || []);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    // Build the structured addon_items mapping for backward compatibility
    const sides = formAddOns.filter(item => {
      const cat = item.category?.toLowerCase() || '';
      return cat === 'side' || cat === 'sides';
    });
    const drinks = formAddOns.filter(item => {
      const cat = item.category?.toLowerCase() || '';
      return cat === 'drink' || cat === 'drinks';
    });
    const desserts = formAddOns.filter(item => {
      const cat = item.category?.toLowerCase() || '';
      return cat === 'dessert' || cat === 'desserts';
    });
    const equipment = formAddOns.filter(item => {
      const cat = item.category?.toLowerCase() || '';
      return cat === 'service' || cat === 'equipment' || cat === 'services';
    });

    const addon_items = {
      sides,
      drinks,
      desserts,
      equipment
    };

    const resolvedBasePrice = Number(formBasePrice) || 0;
    const isPublicMenu = formPackageType === 'PUBLIC_EVENT';
    const resolvedMinGuarantee = isPublicMenu ? Math.max(0, Number(formMinGuarantee) || 0) : undefined;
    const resolvedDepositHold = isPublicMenu
      ? Math.max(0, Number(formDepositHold) || resolvedMinGuarantee || 0)
      : undefined;
    const normalizedLineItems = isPublicMenu
      ? formLineItems.map(li => {
          const p = Math.max(0, Number(li.price ?? li.unitPrice) || 0);
          return { ...li, price: p, unitPrice: p };
        })
      : syncLineItemsWithBasePrice(resolvedBasePrice, formLineItems);

    try {
      await cateringService.saveMenuPackage({
        id: editingPackageId || undefined,
        truckId: activeTruckId,
        packageName: formName.trim(),
        packageType: formPackageType,
        category: formCategory,
        description: formDesc,
        basePricePerPerson: resolvedBasePrice,
        ...(isPublicMenu
          ? {
              minimumGuaranteeAmount: resolvedMinGuarantee,
              depositHoldAmount: resolvedDepositHold,
              guaranteeRefundPolicy:
                formGuaranteePolicy.trim() || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS,
            }
          : {}),
        tieredPricing: isPublicMenu ? [] : formTieredPricing,
        minimumHeadcount: Number(formMinHeadcount) || 1,
        estimatedServingRatePerHour: Number(formServingRate) || 60,
        depositPercentage: isPublicMenu
          ? resolvedMinGuarantee && resolvedMinGuarantee > 0
            ? Math.min(100, Math.round(((resolvedDepositHold || 0) / resolvedMinGuarantee) * 100))
            : 100
          : Number(formDepositPct) || 25,
        dietaryFlags: formDietary,
        dietaryAccommodations: formDietary,
        optionalAddOns: formAddOns,
        addon_items,
        mediaAttachments: formMediaAttachments,
        lineItems: normalizedLineItems,
        isActive: true,
      });

      showToast(editingPackageId ? `Package updated for ${resolvedTruckName}!` : `New package created for ${resolvedTruckName}!`);
      setIsCreatingNew(false);
      setEditingPackageId(null);
      await loadPackagesAndPresets();
    } catch (err) {
      console.error('Failed to save package:', err);
    }
  };

  const handleDeletePackage = (id: string, name: string) => {
    setDeletingPackageTarget({ id, name });
  };

  const handleConfirmDeletePackage = async () => {
    if (!deletingPackageTarget) return;
    const { id, name } = deletingPackageTarget;
    setIsDeleting(true);
    try {
      await cateringService.deleteMenuPackage(id);
      showToast(`Package "${name}" deleted`);
      setDeletingPackageTarget(null);
      await loadPackagesAndPresets();
      if (editingPackageId === id) {
        setEditingPackageId(null);
        setIsCreatingNew(false);
      }
    } catch (err) {
      console.error('Failed to delete package:', err);
      showToast('Failed to delete package');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicatePackage = async (id: string) => {
    try {
      await cateringService.duplicatePackage(id, activeTruckId);
      showToast('Package duplicated successfully');
      await loadPackagesAndPresets();
    } catch (err) {
      console.error('Failed to duplicate package:', err);
    }
  };

  const handleClonePackageToTruck = async (pkg: CateringMenuPackage, targetTruckId: string) => {
    try {
      const targetTruck = availableTrucks.find(t => t.id === targetTruckId);
      await cateringService.duplicatePackage(pkg.id, targetTruckId);
      setCloningPackageId(null);
      showToast(`Cloned "${pkg.packageName}" to ${targetTruck?.name || 'selected truck'}!`);
    } catch (err) {
      console.error('Failed to clone package to truck:', err);
      showToast('Failed to clone package to truck');
    }
  };

  // Line item helpers
  const handleAddLineItem = () => {
    const nextItems: CateringLineItem[] = [
      ...formLineItems,
      {
        title: formPackageType === 'PUBLIC_EVENT' ? 'Walk-Up Menu Dish' : 'New Menu Option',
        price: formPackageType === 'PUBLIC_EVENT' ? 14 : 4,
        category: formPackageType === 'PUBLIC_EVENT' ? 'entree' : 'side',
        description: formPackageType === 'PUBLIC_EVENT' ? 'Available at walk-up window' : 'Add-on menu component'
      }
    ];
    setFormLineItems(nextItems);
    if (formPackageType !== 'PUBLIC_EVENT') {
      const newSum = Number(nextItems.reduce((acc, li) => acc + (Number(li.price) || 0), 0).toFixed(2));
      setFormBasePrice(newSum);
    }
  };

  const handleUpdateLineItem = (index: number, field: keyof CateringLineItem, value: any) => {
    const updated = [...formLineItems];
    updated[index] = { ...updated[index], [field]: value };
    setFormLineItems(updated);
    if (field === 'price' && formPackageType !== 'PUBLIC_EVENT') {
      const newSum = Number(updated.reduce((acc, li) => acc + (Number(li.price) || 0), 0).toFixed(2));
      setFormBasePrice(newSum);
    }
  };

  const handleRemoveLineItem = (index: number) => {
    const remaining = formLineItems.filter((_, i) => i !== index);
    if (formPackageType === 'PUBLIC_EVENT') {
      setFormLineItems(remaining);
      return;
    }
    if (remaining.length === 1) {
      const currentBase = Number(formBasePrice) || Number(remaining[0].price) || 0;
      setFormLineItems([
        {
          ...remaining[0],
          price: currentBase,
          unitPrice: currentBase,
        },
      ]);
    } else {
      setFormLineItems(remaining);
      if (remaining.length > 1) {
        const newSum = Number(remaining.reduce((acc, li) => acc + (Number(li.price) || 0), 0).toFixed(2));
        setFormBasePrice(newSum);
      }
    }
  };

  // Tiered pricing helpers
  const handleAddTier = () => {
    const lastTier = formTieredPricing[formTieredPricing.length - 1];
    const newMin = lastTier ? (lastTier.maxHeadcount ? lastTier.maxHeadcount + 1 : lastTier.minHeadcount + 50) : 25;
    const basePriceNum = parseFloat(String(formBasePrice)) || 25;
    setFormTieredPricing([
      ...formTieredPricing,
      { minHeadcount: newMin, pricePerPerson: Math.max(5, basePriceNum - 2) }
    ]);
  };

  const handleRemoveTier = (index: number) => {
    setFormTieredPricing(formTieredPricing.filter((_, i) => i !== index));
  };

  const handleUpdateTier = (index: number, field: keyof TieredPricingTier, value: any) => {
    const updated = [...formTieredPricing];
    updated[index] = { ...updated[index], [field]: value === '' ? undefined : Number(value) };
    setFormTieredPricing(updated);
  };

  // Media attachments helper
  const handleAddMedia = () => {
    if (!newMediaUrl.trim()) return;
    const newAsset: MediaAsset = {
      id: `media-${Date.now()}`,
      type: newMediaType,
      url: newMediaUrl.trim(),
      fileName: newMediaFileName.trim() || (newMediaType === 'PDF_MENU' ? 'Official_Catering_Menu.pdf' : 'Package_Photo.jpg'),
      uploadedAt: new Date().toISOString()
    };
    setFormMediaAttachments([...formMediaAttachments, newAsset]);
    setNewMediaUrl('');
    setNewMediaFileName('');
  };

  const handleDirectFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUri = event.target?.result as string;
      const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
      const newAsset: MediaAsset = {
        id: `media-${Date.now()}`,
        type: isPdf ? 'PDF_MENU' : 'IMAGE',
        url: dataUri,
        fileName: file.name,
        uploadedAt: new Date().toISOString()
      };
      setFormMediaAttachments(prev => [...prev, newAsset]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveMedia = (index: number) => {
    setFormMediaAttachments(formMediaAttachments.filter((_, i) => i !== index));
  };

  const toggleDietaryTag = (tag: string) => {
    if (formDietary.includes(tag)) {
      setFormDietary(formDietary.filter(t => t !== tag));
    } else {
      setFormDietary([...formDietary, tag]);
    }
  };

  const handleAddCustomDietaryTag = () => {
    const tag = customDietaryInput.trim();
    if (tag && !formDietary.includes(tag)) {
      setFormDietary([...formDietary, tag]);
      setCustomDietaryInput('');
    }
  };

  // Preset Management Handlers for Truck Profile
  const handleAddExtraPreset = async () => {
    if (!newExtraName.trim() || !activeTruckId) return;
    const isFlat = newExtraUnitType === 'flat fee';
    const newExtra: ManualQuoteExtra = {
      id: `preset-extra-${Date.now()}`,
      upgrade_id: `upg-${Date.now()}`,
      name: newExtraName.trim(),
      display_name: newExtraName.trim(),
      pricePerUnit: Number(newExtraPrice) || 0,
      unit_price: Number(newExtraPrice) || 0,
      unitLabel: newExtraUnitType,
      calculation_type: isFlat ? 'flat_fee' : 'per_guest',
      category: newExtraCategory,
      selected: false
    };

    const updated = [...extrasPresets, newExtra];
    setExtrasPresets(updated);
    setNewExtraName('');
    setNewExtraPrice(3.50);

    try {
      setSavingPresets(true);
      await truckService.updateCateringPresets(activeTruckId, { extrasPresets: updated });
      showToast(`New upgrade extra preset saved to ${resolvedTruckName}!`);
    } catch (err) {
      console.error('Error saving extra preset:', err);
    } finally {
      setSavingPresets(false);
    }
  };

  const handleRemoveExtraPreset = async (id: string) => {
    if (!activeTruckId) return;
    const updated = extrasPresets.filter(e => e.id !== id);
    setExtrasPresets(updated);
    try {
      await truckService.updateCateringPresets(activeTruckId, { extrasPresets: updated });
      showToast('Upgrade extra preset removed');
    } catch (err) {
      console.error('Error removing extra preset:', err);
    }
  };

  const handleAddFeePreset = async () => {
    if (!newFeeLabel.trim() || !activeTruckId) return;
    const amt = newFeeType === 'DISCOUNT' ? -Math.abs(Number(newFeeAmount) || 0) : Math.abs(Number(newFeeAmount) || 0);
    const newAdj: QuoteAdjuster = {
      id: `preset-fee-${Date.now()}`,
      type: newFeeType,
      label: newFeeLabel.trim(),
      amount: amt
    };

    const updated = [...feePresets, newAdj];
    setFeePresets(updated);
    setNewFeeLabel('');
    setNewFeeAmount(100);

    try {
      setSavingPresets(true);
      await truckService.updateCateringPresets(activeTruckId, { feeDiscountPresets: updated });
      showToast(`Fee / Discount preset saved to ${resolvedTruckName}!`);
    } catch (err) {
      console.error('Error saving fee preset:', err);
    } finally {
      setSavingPresets(false);
    }
  };

  const handleRemoveFeePreset = async (id: string) => {
    if (!activeTruckId) return;
    const updated = feePresets.filter(f => f.id !== id);
    setFeePresets(updated);
    try {
      await truckService.updateCateringPresets(activeTruckId, { feeDiscountPresets: updated });
      showToast('Fee / Discount preset removed');
    } catch (err) {
      console.error('Error removing fee preset:', err);
    }
  };

  const filteredCategories = TRENDING_CATEGORIES.filter(c => 
    c.toLowerCase().includes(categorySearch.toLowerCase())
  );

  const isFormOpen = isCreatingNew || editingPackageId !== null;

  const contentLayout = (
    <div className={`bg-white w-full overflow-hidden ${isStandalonePage ? 'rounded-2xl border border-slate-200 shadow-xs' : 'max-w-6xl rounded-2xl border border-slate-200 shadow-2xl my-auto max-h-[92vh]'} flex flex-col`}>
      
      {/* Compact Brand-Matched Light Header Bar */}
      <div className="bg-white px-4 py-3.5 sm:px-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shrink-0">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-200/70 flex items-center justify-center shrink-0">
              <Package className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                  Catering Menu Packages &amp; Presets
                </h2>
                {availableTrucks.length > 1 ? (
                  <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg px-2 py-0.5 max-w-[220px]">
                    <TruckIcon className="w-3 h-3 text-indigo-600 shrink-0" />
                    <select
                      value={activeTruckId}
                      onChange={(e) => handleTruckSwitch(e.target.value)}
                      aria-label="Select food truck to manage packages"
                      className="bg-transparent text-slate-800 font-semibold text-[11px] focus:outline-none cursor-pointer min-w-0 truncate"
                    >
                      {availableTrucks.map(t => (
                        <option key={t.id} value={t.id} className="bg-white text-slate-900">
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-lg truncate max-w-[180px]">
                    <TruckIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{resolvedTruckName}</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Reusable 1-click catering packages, public event menus, upgrade extras &amp; fee presets.
              </p>
            </div>
          </div>

          {!isStandalonePage && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close package manager"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0 lg:hidden"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>

        {/* Right: Segmented Tabs + Optional Modal Close */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="grid grid-cols-3 sm:inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 gap-0.5 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTabMode('PACKAGES');
                setIsCreatingNew(false);
                setEditingPackageId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all text-center truncate cursor-pointer ${
                activeTabMode === 'PACKAGES'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Packages ({packages.length})</span>
              <span className="hidden sm:inline">Menu Packages ({packages.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTabMode('EXTRAS_PRESETS');
                setIsCreatingNew(false);
                setEditingPackageId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all text-center truncate cursor-pointer ${
                activeTabMode === 'EXTRAS_PRESETS'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Extras ({extrasPresets.length})</span>
              <span className="hidden sm:inline">Upgrade Extras ({extrasPresets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTabMode('FEES_PRESETS');
                setIsCreatingNew(false);
                setEditingPackageId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all text-center truncate cursor-pointer ${
                activeTabMode === 'FEES_PRESETS'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">Fees ({feePresets.length})</span>
              <span className="hidden sm:inline">Fees &amp; Discounts ({feePresets.length})</span>
            </button>
          </div>

          {!isStandalonePage && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close package manager"
              className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Success Toast Banner */}
      {successToast && (
        <div className="bg-emerald-600 text-white px-4 sm:px-5 py-2 text-xs font-semibold flex items-center gap-2 shrink-0 animate-in fade-in">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Scrollable Content Body */}
      <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 min-w-0 bg-slate-50/40">
        
        {/* ========================================================================= */}
        {/* TAB 1: MENU PACKAGES                                                      */}
        {/* ========================================================================= */}
        {activeTabMode === 'PACKAGES' && (
          <>
            {isFormOpen ? (
              <form onSubmit={handleSavePackage} className="space-y-4 animate-in fade-in duration-150">
                {/* Compact Editor Action & Type Bar */}
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 shrink-0">
                      {editingPackageId ? 'Edit Package' : 'New Package'}
                    </h3>
                    <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setFormPackageType('PRIVATE_CATERING')}
                        className={`flex-1 sm:flex-none px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                          formPackageType === 'PRIVATE_CATERING'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Private Catering
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormPackageType('PUBLIC_EVENT')}
                        className={`flex-1 sm:flex-none px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                          formPackageType === 'PUBLIC_EVENT'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Public Event Menu
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingNew(false);
                        setEditingPackageId(null);
                      }}
                      className="flex-1 md:flex-none px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                        formPackageType === 'PUBLIC_EVENT'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{formPackageType === 'PUBLIC_EVENT' ? 'Save Public Event Menu' : 'Save Package'}</span>
                    </button>
                  </div>
                </div>

                {/* ROW 1: Core Details (Left 7) + Pricing / Guarantee (Right 5) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-7 bg-white p-4 rounded-xl border border-slate-200 space-y-3 min-w-0">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-7">
                        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                          Package Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder={formPackageType === 'PUBLIC_EVENT' ? 'e.g. Festival Walk-Up Menu' : 'e.g. Signature Street Taco Feast'}
                          className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-5 relative">
                        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                          Category
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={categorySearch}
                            onChange={(e) => {
                              setCategorySearch(e.target.value);
                              setFormCategory(e.target.value);
                              setIsCategoryOpen(true);
                            }}
                            onFocus={() => setIsCategoryOpen(true)}
                            placeholder="Select or type..."
                            className="w-full text-xs px-3 py-2 pr-7 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                          />
                          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-400 pointer-events-none" />
                        </div>

                        {isCategoryOpen && (
                          <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 max-h-44 overflow-y-auto divide-y divide-slate-100">
                            {filteredCategories.length > 0 ? (
                              filteredCategories.map(cat => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => {
                                    setFormCategory(cat);
                                    setCategorySearch(cat);
                                    setIsCategoryOpen(false);
                                  }}
                                  className={`w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-indigo-50 flex items-center justify-between cursor-pointer ${
                                    formCategory === cat ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-700'
                                  }`}
                                >
                                  <span>{cat}</span>
                                  {formCategory === cat && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                                </button>
                              ))
                            ) : (
                              <div className="p-2.5 text-xs text-slate-500">
                                Use custom category <strong>"{categorySearch}"</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={formDesc}
                        onChange={(e) => setFormDesc(e.target.value)}
                        placeholder="Describe what is included, serving style, and setup..."
                        className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none resize-none"
                      />
                    </div>
                  </div>

                  {/* Right 5: Financials & Throughput Metrics */}
                  <div className="lg:col-span-5 min-w-0">
                    {formPackageType === 'PUBLIC_EVENT' ? (
                      <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-emerald-900">
                            Minimum Guarantee &amp; Deposit Hold
                          </h4>
                          <button
                            type="button"
                            onClick={() => setFormDepositHold(formMinGuarantee)}
                            className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-semibold cursor-pointer"
                          >
                            Hold = 100%
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800 mb-1">
                              Min. Guarantee ($)
                            </label>
                            <div className="relative">
                              <DollarSign className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={0}
                                step="50"
                                value={formMinGuarantee}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  const prevEqual = String(formDepositHold) === String(formMinGuarantee);
                                  setFormMinGuarantee(nextVal);
                                  if (prevEqual) setFormDepositHold(nextVal);
                                }}
                                placeholder="1500"
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-white border border-emerald-300 rounded-lg font-bold text-emerald-950 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800 mb-1">
                              Deposit Hold ($)
                            </label>
                            <div className="relative">
                              <DollarSign className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={0}
                                step="50"
                                value={formDepositHold}
                                onChange={(e) => setFormDepositHold(e.target.value)}
                                placeholder="1500"
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-white border border-emerald-300 rounded-lg font-bold text-emerald-950 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Avg. Walk-Up ($)
                            </label>
                            <div className="relative">
                              <DollarSign className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={formBasePrice}
                                onChange={(e) => setFormBasePrice(e.target.value)}
                                placeholder="15.00"
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Guests / Hour
                            </label>
                            <div className="relative">
                              <Clock className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={1}
                                value={formServingRate}
                                onChange={(e) => setFormServingRate(Number(e.target.value) || 60)}
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800 mb-1">
                            Gross Sales Refund Policy
                          </label>
                          <textarea
                            rows={2}
                            value={formGuaranteePolicy}
                            onChange={(e) => setFormGuaranteePolicy(e.target.value)}
                            className="w-full text-[11px] p-2 bg-white border border-emerald-200 rounded-lg text-slate-700 focus:border-emerald-500 focus:outline-none resize-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-800">Pricing &amp; Capacity</h4>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Price / Guest ($)
                            </label>
                            <div className="relative">
                              <DollarSign className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="text"
                                inputMode="decimal"
                                required
                                value={formBasePrice !== undefined && formBasePrice !== null ? String(formBasePrice) : ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                    setFormBasePrice(val);
                                    const parsed = parseFloat(val);
                                    if (!isNaN(parsed) && formLineItems.length === 1) {
                                      setFormLineItems([
                                        {
                                          ...formLineItems[0],
                                          price: parsed,
                                          unitPrice: parsed,
                                        },
                                      ]);
                                    }
                                  }
                                }}
                                onBlur={() => {
                                  if (formBasePrice === '' || isNaN(Number(formBasePrice))) {
                                    setFormBasePrice(0);
                                    setFormLineItems(prev => syncLineItemsWithBasePrice(0, prev));
                                  } else {
                                    const numericPrice = Number(formBasePrice);
                                    setFormBasePrice(numericPrice);
                                    setFormLineItems(prev => syncLineItemsWithBasePrice(numericPrice, prev));
                                  }
                                }}
                                placeholder="0.00"
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg font-bold text-slate-900 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Min. Guests
                            </label>
                            <div className="relative">
                              <Users className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={1}
                                value={formMinHeadcount}
                                onChange={(e) => setFormMinHeadcount(Number(e.target.value) || 1)}
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg font-semibold text-slate-900 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Guests / Hour
                            </label>
                            <div className="relative">
                              <Clock className="w-3 h-3 absolute left-2 top-2.5 text-slate-400 pointer-events-none" />
                              <input
                                type="number"
                                min={1}
                                value={formServingRate}
                                onChange={(e) => setFormServingRate(Number(e.target.value) || 60)}
                                className="w-full text-xs pl-6 pr-2 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg font-semibold text-slate-900 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                              Deposit (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={formDepositPct}
                              onChange={(e) => setFormDepositPct(Number(e.target.value) || 0)}
                              className="w-full text-xs px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg font-semibold text-slate-900 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* ROW 2: Menu Items & Add-Ons (Left 7) + Tiered Pricing, Dietary & Media (Right 5) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-7 space-y-4 min-w-0">
                    {/* Included Menu Items / Walk-Up Dishes */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-indigo-600" />
                            <span>
                              {formPackageType === 'PUBLIC_EVENT'
                                ? 'Walk-Up Menu Items & Window Prices'
                                : 'Included Menu Items & Courses'}
                            </span>
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {formPackageType === 'PUBLIC_EVENT'
                              ? 'Dishes and walk-up window prices shown to the event organizer.'
                              : 'Itemized courses included in this catering package.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleAddLineItem}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Item</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {formLineItems.map((item, idx) => (
                          <div key={idx} className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1.5">
                            <div className="grid grid-cols-12 items-center gap-2">
                              <select
                                value={item.category || 'entree'}
                                onChange={(e) => handleUpdateLineItem(idx, 'category', e.target.value)}
                                className="col-span-5 sm:col-span-3 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700"
                              >
                                <option value="entree">Entree</option>
                                <option value="side">Side</option>
                                <option value="drink">Drink</option>
                                <option value="dessert">Dessert</option>
                                <option value="service">Service</option>
                              </select>

                              <div className="col-span-5 sm:col-span-2 relative sm:order-3">
                                <DollarSign className="w-3 h-3 absolute left-1.5 top-2 text-slate-400 pointer-events-none" />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={item.price !== undefined && item.price !== null ? String(item.price) : ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                      handleUpdateLineItem(idx, 'price', val);
                                    }
                                  }}
                                  onBlur={(e) => {
                                    const parsed = parseFloat(e.target.value);
                                    handleUpdateLineItem(idx, 'price', isNaN(parsed) ? 0 : parsed);
                                  }}
                                  placeholder="0.00"
                                  className="w-full pl-5 pr-1.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                                />
                              </div>

                              <div className="col-span-2 sm:col-span-1 flex justify-end sm:order-4">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(idx)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                                  aria-label="Remove line item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <input
                                type="text"
                                value={item.title}
                                onChange={(e) => handleUpdateLineItem(idx, 'title', e.target.value)}
                                placeholder="Item Title (e.g. Grilled Chicken Sandwich)"
                                className="col-span-12 sm:col-span-6 sm:order-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none min-w-0"
                              />
                            </div>

                            <input
                              type="text"
                              value={item.description || ''}
                              onChange={(e) => handleUpdateLineItem(idx, 'description', e.target.value)}
                              placeholder="Optional description or dietary note..."
                              className="w-full px-2.5 py-1 bg-white border border-slate-200/80 rounded-lg text-[11px] text-slate-600 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Optional Add-on Upgrades */}
                    <PackageAddonEditor 
                      addons={formAddOns} 
                      onChange={setFormAddOns} 
                    />
                  </div>

                  {/* RIGHT COLUMN: Tiered Volume Pricing, Dietary Flags & Media */}
                  <div className="lg:col-span-5 space-y-4 min-w-0">
                    {/* Tiered Volume Pricing (Private Catering Only) */}
                    {formPackageType !== 'PUBLIC_EVENT' && (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Volume Pricing Tiers</span>
                            </h4>
                            <p className="text-[11px] text-slate-500">Auto-scale price for larger groups.</p>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddTier}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tier</span>
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {formTieredPricing.map((tier, idx) => (
                            <div key={idx} className="grid grid-cols-12 items-center gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-200/80 text-xs">
                              <div className="col-span-4 flex items-center gap-1">
                                <span className="text-[10px] font-semibold text-slate-400">Min</span>
                                <input
                                  type="number"
                                  min={1}
                                  value={tier.minHeadcount}
                                  onChange={(e) => handleUpdateTier(idx, 'minHeadcount', e.target.value)}
                                  className="w-full min-w-0 px-1.5 py-1 bg-white border border-slate-200 rounded text-xs font-semibold text-slate-800"
                                />
                              </div>

                              <div className="col-span-4 flex items-center gap-1">
                                <span className="text-[10px] font-semibold text-slate-400">Max</span>
                                <input
                                  type="number"
                                  min={tier.minHeadcount}
                                  value={tier.maxHeadcount || ''}
                                  placeholder="∞"
                                  onChange={(e) => handleUpdateTier(idx, 'maxHeadcount', e.target.value)}
                                  className="w-full min-w-0 px-1.5 py-1 bg-white border border-slate-200 rounded text-xs font-semibold text-slate-800"
                                />
                              </div>

                              <div className="col-span-3 relative">
                                <DollarSign className="w-2.5 h-2.5 absolute left-1.5 top-2 text-slate-400 pointer-events-none" />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={tier.pricePerPerson !== undefined && tier.pricePerPerson !== null ? String(tier.pricePerPerson) : ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                      handleUpdateTier(idx, 'pricePerPerson', val);
                                    }
                                  }}
                                  onBlur={(e) => {
                                    const parsed = parseFloat(e.target.value);
                                    handleUpdateTier(idx, 'pricePerPerson', isNaN(parsed) ? 0 : parsed);
                                  }}
                                  placeholder="0"
                                  className="w-full min-w-0 pl-4 pr-1 py-1 bg-white border border-slate-200 rounded text-xs font-bold text-indigo-700"
                                />
                              </div>

                              <div className="col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTier(idx)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                  aria-label="Remove tier"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Dietary Tags Selector */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Dietary Accommodations</span>
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {DIETARY_OPTIONS.map(opt => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleDietaryTag(opt)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                              formDietary.includes(opt)
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={customDietaryInput}
                          onChange={(e) => setCustomDietaryInput(e.target.value)}
                          placeholder="Add custom tag..."
                          className="flex-1 min-w-0 text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomDietaryTag}
                          className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-[11px] cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    {/* Media Attachments Section */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Photos &amp; PDF Menus</span>
                        </h4>
                        <label className="cursor-pointer px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 shrink-0">
                          <ImageIcon className="w-3 h-3" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleDirectFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-12 gap-1.5">
                        <select
                          value={newMediaType}
                          onChange={(e) => setNewMediaType(e.target.value as any)}
                          className="col-span-5 text-[11px] font-semibold px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="IMAGE">Photo</option>
                          <option value="PDF_MENU">PDF Menu</option>
                        </select>
                        <input
                          type="text"
                          value={newMediaFileName}
                          onChange={(e) => setNewMediaFileName(e.target.value)}
                          placeholder="Label"
                          className="col-span-7 text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                        <input
                          type="url"
                          value={newMediaUrl}
                          onChange={(e) => setNewMediaUrl(e.target.value)}
                          placeholder="Paste image or PDF URL (https://...)"
                          className="col-span-9 text-xs px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleAddMedia}
                          className="col-span-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg text-[11px] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>

                      {formMediaAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {formMediaAttachments.map((m, idx) => (
                            <div key={m.id || idx} className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-medium">
                              {m.type === 'PDF_MENU' ? <FileText className="w-3 h-3 text-rose-500" /> : <ImageIcon className="w-3 h-3 text-indigo-500" />}
                              <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-slate-700 hover:underline max-w-[130px] truncate">
                                {m.fileName}
                              </a>
                              <button type="button" onClick={() => handleRemoveMedia(idx)} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              /* Package Cards List */
              <div className="space-y-4">
                {/* Filter Bar & Create Actions Toolbar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <div className="grid grid-cols-3 sm:inline-flex items-center p-1 bg-white rounded-xl border border-slate-200 gap-0.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setPackageTypeFilter('ALL')}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                        packageTypeFilter === 'ALL'
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({packages.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPackageTypeFilter('PRIVATE_CATERING')}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                        packageTypeFilter === 'PRIVATE_CATERING'
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="sm:hidden">Catering ({packages.filter(p => p.packageType !== 'PUBLIC_EVENT').length})</span>
                      <span className="hidden sm:inline">Private Catering ({packages.filter(p => p.packageType !== 'PUBLIC_EVENT').length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPackageTypeFilter('PUBLIC_EVENT')}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                        packageTypeFilter === 'PUBLIC_EVENT'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="sm:hidden">Public ({packages.filter(p => p.packageType === 'PUBLIC_EVENT').length})</span>
                      <span className="hidden sm:inline">Public Event Menus ({packages.filter(p => p.packageType === 'PUBLIC_EVENT').length})</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handleStartCreate('PRIVATE_CATERING')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Catering Package</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartCreate('PUBLIC_EVENT')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Public Event Menu</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const visiblePackages = packages.filter(p => {
                    if (packageTypeFilter === 'PUBLIC_EVENT') return p.packageType === 'PUBLIC_EVENT';
                    if (packageTypeFilter === 'PRIVATE_CATERING') return p.packageType !== 'PUBLIC_EVENT';
                    return true;
                  });
                  if (loading) {
                    return <div className="p-10 text-center text-slate-400 text-xs">Loading menu packages...</div>;
                  }
                  if (visiblePackages.length === 0) {
                    return (
                      <div className="text-center py-10 px-4 bg-white border border-dashed border-slate-200 rounded-2xl space-y-3">
                        <Package className="w-9 h-9 text-slate-300 mx-auto" />
                        <h3 className="text-sm font-bold text-slate-800">
                          {packageTypeFilter === 'PUBLIC_EVENT'
                            ? 'No Public Event Menus Yet'
                            : 'No Catering Packages Yet'}
                        </h3>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          {packageTypeFilter === 'PUBLIC_EVENT'
                            ? 'Create a Public Event walk-up menu with an optional Minimum Sales Guarantee & refundable deposit hold to reply to public festivals and pop-ups in 1 click.'
                            : 'Create standardized catering menu packages with per-guest pricing, courses, and upgrade add-ons to bid on RFPs in 1 click.'}
                        </p>
                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          {packageTypeFilter !== 'PUBLIC_EVENT' && (
                            <button
                              type="button"
                              onClick={() => handleStartCreate('PRIVATE_CATERING')}
                              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Create Catering Package</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartCreate('PUBLIC_EVENT')}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create Public Event Menu</span>
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className={`grid grid-cols-1 md:grid-cols-2 ${isStandalonePage ? 'xl:grid-cols-3' : ''} gap-3.5`}>
                      {visiblePackages.map(pkg => {
                        const isPublicPkg = pkg.packageType === 'PUBLIC_EVENT';
                        const minGuar = Number(pkg.minimumGuaranteeAmount) || 0;
                        const depHold = Number(pkg.depositHoldAmount ?? minGuar) || 0;
                        return (
                      <div 
                        key={pkg.id}
                        className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all hover:shadow-sm min-w-0 ${
                          isPublicPkg
                            ? 'border-emerald-200 hover:border-emerald-400'
                            : 'border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="space-y-2.5 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  isPublicPkg
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                }`}
                              >
                                {isPublicPkg ? 'Public Event Menu' : 'Private Catering'}
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                {pkg.category || 'Standard'}
                              </span>
                              {!isPublicPkg && pkg.minimumHeadcount && (
                                <span className="text-[10px] font-medium text-slate-400">
                                  Min {pkg.minimumHeadcount} guests
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 mt-1.5 truncate">{pkg.packageName}</h4>
                          </div>

                          <div className="text-right shrink-0">
                            {isPublicPkg ? (
                              <>
                                <span className="text-base font-extrabold text-emerald-700 font-mono">
                                  ${minGuar.toLocaleString()}
                                </span>
                                <span className="block text-[10px] font-semibold text-emerald-700/80">
                                  Min. Guarantee · Hold ${depHold.toLocaleString()}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-base font-extrabold text-indigo-600 font-mono">
                                  ${pkg.basePricePerPerson.toFixed(2)}
                                </span>
                                <span className="block text-[10px] font-medium text-slate-400">/ guest</span>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 line-clamp-2">{pkg.description}</p>

                        {isPublicPkg && (
                          <div className="px-2.5 py-1.5 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-[10px] text-emerald-900 font-medium leading-snug">
                            <strong>Guarantee Rule:</strong> Deposit hold refunded via gross walk-up sales up to ${minGuar.toLocaleString()} (excludes tax, tips &amp; merchant fees), or use for $0 Apply to Attend.
                          </div>
                        )}

                        {/* Line items preview */}
                        {pkg.lineItems && pkg.lineItems.length > 0 && (
                          <div className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-200/70 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">
                              {isPublicPkg ? `Walk-Up Menu (${pkg.lineItems.length})` : `Included Courses (${pkg.lineItems.length})`}
                            </span>
                            {pkg.lineItems.slice(0, 3).map((item, idx) => (
                              <div key={idx} className="flex items-center justify-between text-[11px] text-slate-700">
                                <span className="font-medium truncate mr-2">• {item.title}</span>
                                <span className="text-slate-500 font-mono shrink-0">${Number(item.price || 0).toFixed(2)}</span>
                              </div>
                            ))}
                            {pkg.lineItems.length > 3 && (
                              <span className="text-[10px] text-indigo-600 font-semibold block pt-0.5">
                                + {pkg.lineItems.length - 3} more items
                              </span>
                            )}
                          </div>
                        )}

                        </div>

                        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 flex-wrap gap-2">
                          <div className="flex items-center gap-1 flex-wrap">
                            <button
                              onClick={() => handleStartEdit(pkg)}
                              className="px-2 py-1 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              title="Edit Package"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => handleDuplicatePackage(pkg.id)}
                              className="px-2 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              title="Duplicate Package in this truck"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </button>
                            {otherTrucks.length > 0 && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() => setCloningPackageId(cloningPackageId === pkg.id ? null : pkg.id)}
                                  className="px-2 py-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                  title="Clone package to another food truck you manage"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                  <span>Clone</span>
                                </button>
                                {cloningPackageId === pkg.id && (
                                  <div className="absolute left-0 bottom-full mb-1.5 z-30 w-52 bg-slate-900 text-white rounded-xl p-2 shadow-xl border border-slate-700 space-y-1">
                                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300 border-b border-slate-800">
                                      Clone to truck
                                    </div>
                                    {otherTrucks.map(t => (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => handleClonePackageToTruck(pkg, t.id)}
                                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                                      >
                                        <span className="truncate">{t.name}</span>
                                        <span className="text-[10px] text-slate-400 shrink-0">→</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                            <button
                              onClick={() => handleDeletePackage(pkg.id, pkg.packageName)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Package"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {onSelectPackageForBid && (
                            <button
                              onClick={() => onSelectPackageForBid(pkg)}
                              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Use in Proposal</span>
                            </button>
                          )}
                        </div>
                      </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: TRUCK UPGRADE EXTRAS PRESETS                                       */}
        {/* ========================================================================= */}
        {activeTabMode === 'EXTRAS_PRESETS' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-3.5">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-indigo-950">
                    Reusable Upgrade Extras Saved to Truck Profile
                  </h4>
                  <p className="text-[11px] text-indigo-700/90 mt-0.5">
                    These options automatically appear in your Quote Compiler &amp; RFP Proposal Builder.
                  </p>
                </div>
              </div>
            </div>

            {/* Create New Extra Preset Form */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <h5 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4 text-indigo-600" />
                <span>Add Reusable Extra Preset</span>
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Extra Item Name</label>
                  <input
                    type="text"
                    value={newExtraName}
                    onChange={(e) => setNewExtraName(e.target.value)}
                    placeholder="e.g. Agua Fresca Station / Churro Bar"
                    className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Category</label>
                  <select
                    value={newExtraCategory}
                    onChange={(e) => setNewExtraCategory(e.target.value)}
                    className="w-full text-xs font-medium px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 outline-none"
                  >
                    <option value="Drink">Drink</option>
                    <option value="Side">Side</option>
                    <option value="Dessert">Dessert</option>
                    <option value="Staffing">Staffing / Service</option>
                    <option value="Equipment">Equipment / Setup</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Calculation</label>
                  <select
                    value={newExtraUnitType}
                    onChange={(e) => setNewExtraUnitType(e.target.value as any)}
                    className="w-full text-xs font-medium px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 outline-none"
                  >
                    <option value="per person">Per Person</option>
                    <option value="flat fee">Flat Fee</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Price ($)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newExtraPrice !== undefined && newExtraPrice !== null ? String(newExtraPrice) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d*\.?\d*$/.test(val)) {
                        setNewExtraPrice(val);
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseFloat(String(newExtraPrice));
                      setNewExtraPrice(isNaN(parsed) ? 0 : parsed);
                    }}
                    placeholder="0.00"
                    className="w-full text-xs font-bold px-2.5 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="sm:col-span-1">
                  <button
                    type="button"
                    disabled={savingPresets || !newExtraName.trim()}
                    onClick={handleAddExtraPreset}
                    className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    title="Add and save preset to truck profile"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="sm:hidden">Add Upgrade Extra</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Presets List */}
            <div className="space-y-2">
              <h5 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Active Saved Extras ({extrasPresets.length})
              </h5>

              {extrasPresets.length === 0 ? (
                <div className="p-8 text-center bg-white border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No upgrade extras saved to truck profile yet. Add your standard drink bars, dessert trays, or equipment fees above.
                </div>
              ) : (
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${isStandalonePage ? 'xl:grid-cols-3' : ''} gap-3`}>
                  {extrasPresets.map(extra => (
                    <div key={extra.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 shadow-2xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">{extra.name}</span>
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {extra.category || 'Upgrade'}
                          </span>
                        </div>
                        <p className="text-[11px] text-indigo-600 font-bold font-mono mt-0.5">
                          ${(extra.unit_price ?? extra.pricePerUnit).toFixed(2)} ({extra.unitLabel || 'per person'})
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveExtraPreset(extra.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                        title="Remove preset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: TRUCK FEES, SURCHARGES & DISCOUNTS PRESETS                          */}
        {/* ========================================================================= */}
        {activeTabMode === 'FEES_PRESETS' && (
          <div className="space-y-6 animate-in fade-in">
            <FeeDiscountPresetsManager 
              truckId={activeTruckId} 
              onPresetsChanged={() => loadPackagesAndPresets()}
            />
          </div>
        )}
      </div>

      {/* Delete Package In-App Confirmation Modal */}
      {deletingPackageTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-extrabold text-slate-900">Delete Menu Package?</h3>
              <p className="text-xs text-slate-600 mt-1">
                Are you sure you want to delete <span className="font-bold text-slate-900">"{deletingPackageTarget.name}"</span>? This action will remove the package template from your presets.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingPackageTarget(null)}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeletePackage}
                className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <span>Deleting...</span>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Package</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isStandalonePage) {
    return contentLayout;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
      {contentLayout}
    </div>
  );
};
