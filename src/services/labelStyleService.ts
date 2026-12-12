import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where, 
  onSnapshot 
} from 'firebase/firestore';
import { db } from '../firebase';

export interface LabelStylePreset {
  id: string;
  ownerId: string;
  truckId: string;
  title: string;
  code: string;
  description: string;
  accentColor: string;
  defaultShelfLifeHours: number;
  defaultStorageTemp: string;
  iconSymbol: string; // e.g. 'shield', 'seal', 'catering', 'promo', 'custom'
  isSystemDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

const COLLECTION_NAME = 'truck_label_styles';

export const SYSTEM_DEFAULT_LABEL_STYLES: LabelStylePreset[] = [
  {
    id: 'food_safety',
    ownerId: 'system',
    truckId: 'all',
    title: 'Food Safety & Kitchen Prep Log',
    code: 'food_safety',
    description: 'Health code compliant prep dating with oversized EXP timestamps, temp log, and staff initials',
    accentColor: '#059669', // Emerald
    defaultShelfLifeHours: 48,
    defaultStorageTemp: 'Keep Refrigerated (< 41°F)',
    iconSymbol: 'shield',
    isSystemDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'cup_seal',
    ownerId: 'system',
    truckId: 'all',
    title: 'Tamper-Evident Drink & Container Seal',
    code: 'cup_seal',
    description: 'Security seal strip for beverage lids, sauce cups, and delivery bag closures',
    accentColor: '#d97706', // Amber
    defaultShelfLifeHours: 24,
    defaultStorageTemp: 'Serve Fresh Immediately',
    iconSymbol: 'seal',
    isSystemDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'catering_tray',
    ownerId: 'system',
    truckId: 'all',
    title: 'Catering Platter & Buffet Warmer Tag',
    code: 'catering_tray',
    description: 'Prominent guest headcount, tray description, allergen flags, and heating instructions',
    accentColor: '#7c3aed', // Purple
    defaultShelfLifeHours: 12,
    defaultStorageTemp: 'Serve Warm (> 135°F)',
    iconSymbol: 'catering',
    isSystemDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'retail_packaging',
    ownerId: 'system',
    truckId: 'all',
    title: 'Retail Packaging & Nutrition Compliance',
    code: 'retail_packaging',
    description: 'Customer branding with allergen matrix, item price, and ingredient disclosure',
    accentColor: '#2563eb', // Blue
    defaultShelfLifeHours: 72,
    defaultStorageTemp: 'Cool, Dry Storage',
    iconSymbol: 'tag',
    isSystemDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'marketing_promo',
    ownerId: 'system',
    truckId: 'all',
    title: 'Promotional QR & Loyalty Re-Order Sticker',
    code: 'marketing_promo',
    description: 'High-conversion QR code decal with discount promo badge and re-order links',
    accentColor: '#e11d48', // Rose
    defaultShelfLifeHours: 720,
    defaultStorageTemp: 'Room Temp',
    iconSymbol: 'promo',
    isSystemDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

export const labelStyleService = {
  /**
   * Fetch all label styles (System Defaults + User Custom Styles)
   */
  async getStylesForOwner(ownerId: string, truckId?: string): Promise<LabelStylePreset[]> {
    try {
      if (!ownerId) return SYSTEM_DEFAULT_LABEL_STYLES;

      const q = query(collection(db, COLLECTION_NAME), where('ownerId', '==', ownerId));
      const snap = await getDocs(q);
      const userCustom = snap.docs.map(d => ({ id: d.id, ...d.data() } as LabelStylePreset));

      return [...SYSTEM_DEFAULT_LABEL_STYLES, ...userCustom];
    } catch (err) {
      console.warn('Error fetching custom label styles from Firestore:', err);
      return SYSTEM_DEFAULT_LABEL_STYLES;
    }
  },

  /**
   * Real-time listener for owner custom style presets
   */
  subscribeToOwnerStyles(ownerId: string, onUpdate: (styles: LabelStylePreset[]) => void): () => void {
    if (!ownerId) {
      onUpdate(SYSTEM_DEFAULT_LABEL_STYLES);
      return () => {};
    }

    try {
      const q = query(collection(db, COLLECTION_NAME), where('ownerId', '==', ownerId));
      return onSnapshot(q, (snap) => {
        const userCustom = snap.docs.map(d => ({ id: d.id, ...d.data() } as LabelStylePreset));
        onUpdate([...SYSTEM_DEFAULT_LABEL_STYLES, ...userCustom]);
      }, (err) => {
        console.warn('Error in real-time label styles listener:', err);
        onUpdate(SYSTEM_DEFAULT_LABEL_STYLES);
      });
    } catch (err) {
      console.warn('Failed to setup label styles subscription:', err);
      onUpdate(SYSTEM_DEFAULT_LABEL_STYLES);
      return () => {};
    }
  },

  /**
   * Create or update a custom Purpose & Style Preset in Firestore
   */
  async saveCustomStyle(styleData: Omit<LabelStylePreset, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<LabelStylePreset> {
    if (!styleData.ownerId) {
      throw new Error('Authentication required: ownerId is missing');
    }

    const styleId = styleData.id || `style_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const docRef = doc(db, COLLECTION_NAME, styleId);
    const existingSnap = await getDoc(docRef);
    const isNew = !existingSnap.exists();

    const cleanPayload: Record<string, any> = {};
    Object.keys(styleData).forEach((key) => {
      const val = (styleData as any)[key];
      if (val !== undefined) cleanPayload[key] = val;
    });

    const finalRecord: LabelStylePreset = {
      ...cleanPayload,
      id: styleId,
      isSystemDefault: false,
      createdAt: isNew ? now : (existingSnap.data()?.createdAt || now),
      updatedAt: now
    } as LabelStylePreset;

    await setDoc(docRef, finalRecord, { merge: true });
    return finalRecord;
  },

  /**
   * Delete a custom style preset
   */
  async deleteCustomStyle(styleId: string): Promise<void> {
    const isDefault = SYSTEM_DEFAULT_LABEL_STYLES.some(s => s.id === styleId);
    if (isDefault) {
      throw new Error('System default label styles cannot be deleted.');
    }

    const docRef = doc(db, COLLECTION_NAME, styleId);
    await deleteDoc(docRef);
  }
};
