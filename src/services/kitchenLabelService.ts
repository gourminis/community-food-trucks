import { collection, doc, getDocs, setDoc, deleteDoc, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { CanvasElement } from './labelTemplateService';
import { SmartLabelConfig, LabelBadgePreset } from './unifiedLabelEngine';

export interface KitchenPrepPreset {
  id: string;
  name: string;
  days: number;
  temp: string;
  allergens: string[];
}

export const DEFAULT_KITCHEN_PREP_PRESETS: KitchenPrepPreset[] = [
  { id: 'prep_deli_turkey', name: 'Sliced Deli Turkey', days: 7, temp: 'Keep ≤ 38°F (Deli / Cooler)', allergens: ['GF', 'DF'] },
  { id: 'prep_roast_beef', name: 'Sliced Roast Beef', days: 7, temp: 'Keep ≤ 38°F (Deli / Cooler)', allergens: ['GF', 'DF'] },
  { id: 'prep_ham', name: 'Sliced Ham', days: 7, temp: 'Keep ≤ 38°F (Deli / Cooler)', allergens: ['GF', 'DF'] },
  { id: 'prep_tomatoes', name: 'Sliced Organic Tomatoes', days: 3, temp: 'Keep ≤ 41°F (Cold Hold)', allergens: ['GF', 'VEG', 'FRESH'] },
  { id: 'prep_lettuce', name: 'Shredded Lettuce', days: 3, temp: 'Keep ≤ 41°F (Cold Hold)', allergens: ['GF', 'VEG', 'FRESH'] },
  { id: 'prep_onions', name: 'Diced Red Onions', days: 5, temp: 'Keep ≤ 41°F (Cold Hold)', allergens: ['GF', 'VEG'] },
  { id: 'prep_cheddar', name: 'Sliced Cheddar Cheese', days: 7, temp: 'Keep ≤ 38°F (Deli / Cooler)', allergens: ['GF'] },
  { id: 'prep_salsa', name: 'House Salsa Verde', days: 5, temp: 'Keep ≤ 41°F (Cold Hold)', allergens: ['GF', 'VEG'] },
  { id: 'prep_asada', name: 'Marinated Carne Asada', days: 3, temp: 'Keep ≤ 36°F (Raw Meat)', allergens: ['GF', 'DF'] },
  { id: 'prep_guac', name: 'Fresh Guacamole', days: 1, temp: 'Keep ≤ 41°F (Cold Hold)', allergens: ['GF', 'VEG', 'FRESH'] }
];

export interface KitchenLabel {
  id: string;
  truckId: string;
  name: string;
  category: 'prep' | 'food' | 'qr' | 'designer';
  sheetType: '5160' | '5163'; // 5160 = 30-up, 5163 = 10-up

  // Drag & Drop Designer Elements & Metadata
  isDesignerLabel?: boolean;
  elements?: CanvasElement[];
  canvasWidthPx?: number;
  previewDataUrl?: string;

  // Typography & Canvas
  fontFamily: 'sans' | 'mono' | 'serif';
  fontSizeScale: number; // 0.8, 1.0, 1.2, 1.4
  scaleToFit: boolean;

  // Element Toggles
  showLogo: boolean;
  showBorder: boolean;
  showTemp: boolean;

  // Template Specs
  // 1. Food Prep Label
  prepItemType?: 'veggies' | 'deli' | 'raw_meat' | 'dairy' | 'custom';
  prepDate?: string; // YYYY-MM-DD
  prepTime?: string; // HH:mm
  expDate?: string;  // YYYY-MM-DD
  expTime?: string;  // HH:mm
  storageTemp?: string;

  // 2. Food Label
  foodItemName?: string;
  foodItemDescription?: string;
  menuItemId?: string;

  // 3. QR Code Label
  qrDestination?: 'menu' | 'profile' | 'custom';
  customQrUrl?: string;
  qrHeaderText?: string;
  qrSubText?: string;

  logoUrl?: string;
  createdAt: number;
  updatedAt: number;
}

const COLLECTION_NAME = 'kitchen_labels';

export const kitchenLabelService = {
  subscribeToLabels(truckId: string, onUpdate: (labels: KitchenLabel[]) => void): () => void {
    try {
      const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
      return onSnapshot(
        q,
        (snapshot) => {
          const labels = snapshot.docs.map((doc) => doc.data() as KitchenLabel);
          labels.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          onUpdate(labels);
        },
        (error) => {
          console.warn('[kitchenLabelService] Snapshot listener warning:', error);
          onUpdate([]);
        }
      );
    } catch (err) {
      console.warn('[kitchenLabelService] Failed to establish snapshot listener:', err);
      onUpdate([]);
      return () => {};
    }
  },

  async getLabelsByTruck(truckId: string): Promise<KitchenLabel[]> {
    try {
      const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
      const snapshot = await getDocs(q);
      const labels = snapshot.docs.map((doc) => doc.data() as KitchenLabel);
      labels.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return labels;
    } catch (err) {
      console.error('[kitchenLabelService] Error getting labels:', err);
      return [];
    }
  },

  async saveLabel(labelData: Partial<KitchenLabel> & { truckId: string; name: string }): Promise<string> {
    const id = labelData.id || `lbl_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const now = Date.now();

    const record: KitchenLabel = {
      id,
      truckId: labelData.truckId,
      name: labelData.name.trim(),
      category: labelData.category || 'prep',
      sheetType: labelData.sheetType || '5160',
      isDesignerLabel: labelData.isDesignerLabel ?? (labelData.category === 'designer'),
      elements: labelData.elements || [],
      canvasWidthPx: labelData.canvasWidthPx || 525,
      previewDataUrl: labelData.previewDataUrl || '',
      fontFamily: labelData.fontFamily || 'sans',
      fontSizeScale: labelData.fontSizeScale ?? 1.0,
      scaleToFit: labelData.scaleToFit ?? true,
      showLogo: labelData.showLogo ?? false,
      showBorder: labelData.showBorder ?? true,
      showTemp: labelData.showTemp ?? true,

      prepItemType: labelData.prepItemType || 'custom',
      prepDate: labelData.prepDate || '',
      prepTime: labelData.prepTime || '',
      expDate: labelData.expDate || '',
      expTime: labelData.expTime || '',
      storageTemp: labelData.storageTemp || 'Keep Below 41°F',

      foodItemName: labelData.foodItemName || '',
      foodItemDescription: labelData.foodItemDescription || '',
      menuItemId: labelData.menuItemId || '',

      qrDestination: labelData.qrDestination || 'menu',
      customQrUrl: labelData.customQrUrl || '',
      qrHeaderText: labelData.qrHeaderText || 'Scan for Menu',
      qrSubText: labelData.qrSubText || '',

      logoUrl: labelData.logoUrl || '',
      createdAt: labelData.createdAt || now,
      updatedAt: now,
    };

    const docRef = doc(db, COLLECTION_NAME, id);
    await setDoc(docRef, record, { merge: true });
    return id;
  },

  async deleteLabel(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
  },

  // ============================================================================
  // UNIFIED SMART LABEL STUDIO (V2 CLEAN SCHEMA — AVERY 5160 / 5163 / THERMAL)
  // Stored in `kitchen_labels` with `schemaVersion: 2` to reuse strict truck-owner rules
  // ============================================================================
  subscribeToSmartLabels(truckId: string, onUpdate: (labels: SmartLabelConfig[]) => void): () => void {
    try {
      const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
      return onSnapshot(
        q,
        (snapshot) => {
          const labels = snapshot.docs
            .map((d) => ({ id: d.id, ...(d.data() as any) }))
            .filter((item) => item.schemaVersion === 2 && !item.isPresetList && !item.isBadgePresetList) as SmartLabelConfig[];
          labels.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          onUpdate(labels);
        },
        (error) => {
          console.warn('[kitchenLabelService] Smart labels listener warning:', error);
          onUpdate([]);
        }
      );
    } catch (err) {
      console.warn('[kitchenLabelService] Failed smart labels subscription:', err);
      onUpdate([]);
      return () => {};
    }
  },

  async saveSmartLabel(label: SmartLabelConfig): Promise<string> {
    const id = label.id || `slbl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = Date.now();
    // Strip undefined values so Firestore setDoc never rejects
    const clean: Record<string, any> = {};
    Object.entries({
      ...label,
      id,
      schemaVersion: 2,
      name: (label.name || label.itemName || label.qrHeadline || label.promoHeadline || 'Saved Label').trim(),
      createdAt: label.createdAt || now,
      updatedAt: now
    }).forEach(([k, v]) => {
      if (v !== undefined) clean[k] = v;
    });
    await setDoc(doc(db, COLLECTION_NAME, id), clean, { merge: true });
    return id;
  },

  async deleteSmartLabel(id: string): Promise<void> {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  },

  /**
   * Subscribe to per-truck editable Quick Kitchen Ingredient Presets.
   * Stored in `kitchen_labels` doc `prep_presets_${truckId}` with `isPresetList: true`.
   */
  subscribeToPrepPresets(truckId: string, onUpdate: (presets: KitchenPrepPreset[]) => void): () => void {
    try {
      const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
      return onSnapshot(
        q,
        (snapshot) => {
          const presetDoc = snapshot.docs.find(
            (d) =>
              d.id === `prep_presets_${truckId}` ||
              ((d.data() as any)?.isPresetList && !(d.data() as any)?.isBadgePresetList)
          );
          if (presetDoc) {
            const list = (presetDoc.data() as any)?.presets;
            if (Array.isArray(list)) {
              onUpdate(list as KitchenPrepPreset[]);
              return;
            }
          }
          onUpdate(DEFAULT_KITCHEN_PREP_PRESETS);
        },
        () => onUpdate(DEFAULT_KITCHEN_PREP_PRESETS)
      );
    } catch {
      onUpdate(DEFAULT_KITCHEN_PREP_PRESETS);
      return () => {};
    }
  },

  async savePrepPresets(truckId: string, presets: KitchenPrepPreset[]): Promise<void> {
    await setDoc(
      doc(db, COLLECTION_NAME, `prep_presets_${truckId}`),
      {
        id: `prep_presets_${truckId}`,
        truckId,
        name: 'Quick Kitchen Ingredient Presets',
        schemaVersion: 2,
        isPresetList: true,
        presets,
        updatedAt: Date.now()
      },
      { merge: true }
    );
  },

  /**
   * Subscribe to per-truck Saved Custom Allergens & Freshness Badges.
   * Stored in `kitchen_labels` doc `badge_presets_${truckId}` with `isBadgePresetList: true`.
   */
  subscribeToCustomBadges(truckId: string, onUpdate: (badges: LabelBadgePreset[]) => void): () => void {
    const localKey = `cft_custom_label_badges_${truckId}`;
    const readLocal = (): LabelBadgePreset[] => {
      try {
        const raw = localStorage.getItem(localKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
      return [];
    };

    try {
      const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
      return onSnapshot(
        q,
        (snapshot) => {
          const badgeDoc = snapshot.docs.find(
            (d) => d.id === `badge_presets_${truckId}` || (d.data() as any)?.isBadgePresetList
          );
          if (badgeDoc) {
            const list = (badgeDoc.data() as any)?.badges;
            if (Array.isArray(list)) {
              try {
                localStorage.setItem(localKey, JSON.stringify(list));
              } catch {
                // ignore
              }
              onUpdate(list as LabelBadgePreset[]);
              return;
            }
          }
          onUpdate(readLocal());
        },
        () => onUpdate(readLocal())
      );
    } catch {
      onUpdate(readLocal());
      return () => {};
    }
  },

  async saveCustomBadges(truckId: string, badges: LabelBadgePreset[]): Promise<void> {
    const localKey = `cft_custom_label_badges_${truckId}`;
    try {
      localStorage.setItem(localKey, JSON.stringify(badges));
    } catch {
      // ignore
    }
    await setDoc(
      doc(db, COLLECTION_NAME, `badge_presets_${truckId}`),
      {
        id: `badge_presets_${truckId}`,
        truckId,
        name: 'Saved Custom Allergens & Badges',
        schemaVersion: 2,
        isBadgePresetList: true,
        badges,
        updatedAt: Date.now()
      },
      { merge: true }
    );
  }
};
