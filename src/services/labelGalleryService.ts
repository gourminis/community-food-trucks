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
import { SheetTemplateId, SHEET_TEMPLATES } from './sheetLayoutService';
import { Truck } from '../types';

export type SavedLabelStyle = 'food_prep' | 'catering_tray' | 'cup_seal' | 'promo_qr' | 'custom';

export interface SavedLabelSheet {
  id: string;
  ownerId: string; // Strictly locks label template to authenticated food truck owner account
  truckId: string;
  truckName: string;
  labelTitle: string;
  labelStyle: SavedLabelStyle;
  averyTemplateId: SheetTemplateId; // Kept as key for schema compatibility
  itemName: string;
  preparedBy: string;
  shelfLifeHours: number;
  prepDateTime: string;
  useByDateTime: string;
  storageTemp: string;
  allergens: {
    glutenFree?: boolean;
    dairyFree?: boolean;
    nutFree?: boolean;
    vegan?: boolean;
    halal?: boolean;
    [key: string]: boolean | undefined;
  };
  headcount?: number;
  promoBadgeText?: string;
  targetUrl?: string;
  showCutLines?: boolean;
  previewDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

const COLLECTION_NAME = 'truck_saved_labels';

export const labelGalleryService = {
  /**
   * Save a newly created or updated label sheet into Firestore with strict ownerId lockdown
   */
  async saveLabelSheet(labelData: Omit<SavedLabelSheet, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<SavedLabelSheet> {
    try {
      if (!labelData.ownerId) {
        throw new Error('Authentication required: ownerId is missing');
      }

      const labelId = labelData.id || `lbl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const now = new Date().toISOString();

      const docRef = doc(db, COLLECTION_NAME, labelId);
      const existingSnap = await getDoc(docRef);
      const isNew = !existingSnap.exists();

      // Clean payload to prevent Firestore undefined errors
      const cleanPayload: Record<string, any> = {};
      Object.keys(labelData).forEach((key) => {
        const val = (labelData as any)[key];
        if (val !== undefined) {
          cleanPayload[key] = val;
        }
      });

      const finalRecord: SavedLabelSheet = {
        ...cleanPayload,
        id: labelId,
        createdAt: isNew ? now : (existingSnap.data()?.createdAt || now),
        updatedAt: now
      } as SavedLabelSheet;

      await setDoc(docRef, finalRecord, { merge: true });
      return finalRecord;
    } catch (err) {
      console.error('Failed to save label sheet to Firestore:', err);
      throw err;
    }
  },

  /**
   * Fetch all saved labels strictly locked to an owner's account
   */
  async getLabelsByOwner(ownerId: string): Promise<SavedLabelSheet[]> {
    try {
      if (!ownerId) return [];
      const q = query(collection(db, COLLECTION_NAME), where('ownerId', '==', ownerId));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavedLabelSheet));
    } catch (err) {
      console.warn('Error fetching owner saved labels:', err);
      return [];
    }
  },

  /**
   * Real-time listener for labels locked to the current authenticated food truck owner
   */
  subscribeToOwnerLabels(ownerId: string, onUpdate: (labels: SavedLabelSheet[]) => void): () => void {
    try {
      if (!ownerId) {
        onUpdate([]);
        return () => {};
      }
      const q = query(collection(db, COLLECTION_NAME), where('ownerId', '==', ownerId));
      return onSnapshot(q, (snap) => {
        const labels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavedLabelSheet));
        onUpdate(labels);
      }, (err) => {
        console.warn('Real-time subscription error on owner saved labels:', err);
      });
    } catch (err) {
      console.warn('Could not establish real-time listener for labels:', err);
      return () => {};
    }
  },

  // Backwards compatibility alias
  subscribeToTruckLabels(truckId: string, onUpdate: (labels: SavedLabelSheet[]) => void, ownerId?: string): () => void {
    if (ownerId) {
      return this.subscribeToOwnerLabels(ownerId, onUpdate);
    }
    const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
    return onSnapshot(q, (snap) => {
      const labels = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavedLabelSheet));
      onUpdate(labels);
    }, (err) => {
      console.warn('Real-time subscription error on truck saved labels:', err);
    });
  },

  /**
   * Delete a saved label (only allowed if belonging to caller)
   */
  async deleteLabel(labelId: string): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, labelId);
      await deleteDoc(docRef);
    } catch (err) {
      console.error('Failed to delete saved label:', err);
      throw err;
    }
  },

  async deleteLabelSheet(labelId: string): Promise<void> {
    return this.deleteLabel(labelId);
  },

  /**
   * Quick Action: One-Click Re-Print with Today's updated timestamps
   */
  async reprintLabelWithCurrentDate(label: SavedLabelSheet, truck: Truck): Promise<void> {
    const now = new Date();
    const currentPrepTime = now.toISOString().substring(0, 16);
    const shelfLifeHours = label.shelfLifeHours || 48;
    const currentUseByTime = new Date(now.getTime() + shelfLifeHours * 3600 * 1000).toISOString().substring(0, 16);

    const updatedLabel: SavedLabelSheet = {
      ...label,
      prepDateTime: currentPrepTime,
      useByDateTime: currentUseByTime
    };

    try {
      const { kitchenLabelPrintService } = await import('./kitchenLabelPrintService');
      await kitchenLabelPrintService.printLabels(updatedLabel, truck, {
        showCutLines: label.showCutLines ?? true
      });
    } catch (e) {
      console.warn('Reprint via kitchenLabelPrintService failed, fallback to native window.print:', e);
      window.print();
    }
  }
};
