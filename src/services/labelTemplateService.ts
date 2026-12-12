import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where, 
  onSnapshot,
  Timestamp,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';

export type PresetType = 
  | 'food_prep_veggies'
  | 'food_prep_meats'
  | 'food_prep_cheeses'
  | 'catering_tray'
  | 'menu_item_standard'
  | 'menu_item_live_import'
  | 'cup_tamper_seal'
  | 'promo_qr'
  | 'custom';

export type PurposeStyle = 
  | 'food_safety'
  | 'retail_packaging'
  | 'catering_delivery'
  | 'marketing_promo'
  | 'kitchen_log';

export interface CanvasElement {
  id: string;
  type: 'text' | 'qr' | 'image' | 'badge' | 'seal_text' | 'date_banner' | 'clipart' | 'shape';
  x: number; // Percentage or px within canvas
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold' | 'black' | '900';
  fontFamily?: string;
  color?: string;
  bgColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  shapeType?: 'rectangle' | 'rounded_rect' | 'circle' | 'line' | 'divider';
  clipartIcon?: string;
  qrUrl?: string;
  imageUrl?: string;
  isDraggable?: boolean;
  zIndex?: number;
  fontSizePt?: number;
  maxChars?: number;
  locked?: boolean;
  hidden?: boolean;
}

export interface LabelTemplateDoc {
  id: string;
  ownerId: string;
  truckId: string;
  truckName: string;
  templateName: string;
  presetType: PresetType;
  purposeStyle: PurposeStyle;
  
  // Canvas layout
  canvasWidthPx: number;
  canvasHeightInches: number;
  canvasWidthInches: number;
  aspectRatio: string;
  elements: CanvasElement[];
  
  // Food Safety Fields
  foodName: string;
  prepDate: Date | Timestamp | string;
  expirationDate: Date | Timestamp | string;
  employeeInitials: string;
  tempLog: string;
  ingredients: string;
  allergens: {
    glutenFree?: boolean;
    dairyFree?: boolean;
    nutFree?: boolean;
    vegan?: boolean;
    halal?: boolean;
    [key: string]: boolean | undefined;
  };
  
  // Menu item binding
  menuItemId?: string;
  price?: number;

  // QR link binding
  qrTargetUrl?: string;
  
  // Custom metadata
  previewDataUrl?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

const COLLECTION_NAME = 'label_templates';

export const labelTemplateService = {
  /**
   * Calculate auto expiration date based on prep date and preset type
   */
  calculateAutoExpirationDate(prepDate: Date, presetType: PresetType): Date {
    const exp = new Date(prepDate.getTime());
    if (presetType === 'food_prep_veggies') {
      exp.setDate(exp.getDate() + 7); // Exactly 7 days
    } else if (presetType === 'food_prep_meats') {
      exp.setDate(exp.getDate() + 3); // Exactly 3 days
    } else if (presetType === 'food_prep_cheeses') {
      exp.setDate(exp.getDate() + 5); // Exactly 5 days
    } else {
      exp.setDate(exp.getDate() + 2); // Default 2 days
    }
    return exp;
  },

  /**
   * Save or update a label template in Firestore with 300ms input debounce support
   */
  async saveLabelTemplate(data: Partial<LabelTemplateDoc> & { ownerId: string; truckId: string }): Promise<LabelTemplateDoc> {
    try {
      const templateId = data.id || `tmpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const docRef = doc(db, COLLECTION_NAME, templateId);
      
      const now = new Date();
      const prepDateObj = data.prepDate ? new Date(data.prepDate as any) : now;
      const expDateObj = data.expirationDate ? new Date(data.expirationDate as any) : this.calculateAutoExpirationDate(now, data.presetType || 'food_prep_veggies');

      // Sanitize fields
      const cleanData: Record<string, any> = {};
      Object.entries(data).forEach(([k, v]) => {
        if (v !== undefined) cleanData[k] = v;
      });

      const payload = {
        ...cleanData,
        id: templateId,
        prepDate: Timestamp.fromDate(prepDateObj),
        expirationDate: Timestamp.fromDate(expDateObj),
        updatedAt: serverTimestamp(),
        createdAt: data.createdAt ? (typeof data.createdAt === 'string' ? Timestamp.fromDate(new Date(data.createdAt)) : data.createdAt) : serverTimestamp()
      };

      await setDoc(docRef, payload, { merge: true });

      return {
        ...payload,
        prepDate: prepDateObj.toISOString(),
        expirationDate: expDateObj.toISOString(),
      } as unknown as LabelTemplateDoc;
    } catch (err) {
      console.error('Failed to save label template to Firestore:', err);
      throw err;
    }
  },

  /**
   * Subscribe to label templates for a specific food truck or owner
   */
  subscribeToTemplates(truckId: string, onUpdate: (templates: LabelTemplateDoc[]) => void): () => void {
    if (!truckId) {
      onUpdate([]);
      return () => {};
    }
    const q = query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: d.id,
          prepDate: raw.prepDate?.toDate ? raw.prepDate.toDate().toISOString() : raw.prepDate,
          expirationDate: raw.expirationDate?.toDate ? raw.expirationDate.toDate().toISOString() : raw.expirationDate
        } as LabelTemplateDoc;
      });
      onUpdate(list);
    }, (err) => {
      console.warn('Realtime subscription error for label_templates:', err);
    });
  },

  /**
   * Delete a label template
   */
  async deleteTemplate(templateId: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, templateId);
    await deleteDoc(docRef);
  }
};
