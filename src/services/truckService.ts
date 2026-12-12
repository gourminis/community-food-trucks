import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, query, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Truck } from '../types';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  isQuotaExhausted, 
  getCachedCollection, 
  setCachedCollection,
  FALLBACK_TRUCKS 
} from './quotaFallbackService';
import { isDocumentDirty } from '../utils/writeOptimizationUtils';
import { addCacheBuster } from '../utils/imageUtils';
import { siteActivityService } from './siteActivityService';

const TRUCKS_COLLECTION = 'trucks';

export const truckService = {
  async getAllTrucks(): Promise<Truck[]> {
    if (isQuotaExhausted()) {
      return getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    }

    try {
      const q = collection(db, TRUCKS_COLLECTION);
      const snapshot = await getDocs(q);
      const trucks = snapshot.docs.map(doc => doc.data() as Truck);
      if (trucks.length > 0) {
        setCachedCollection(TRUCKS_COLLECTION, trucks);
        return trucks;
      }
      return getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        console.warn('[truckService:getAllTrucks] Cloud quota reached. Using cached/fallback truck catalog.');
      } else {
        console.warn('[truckService:getAllTrucks] Error reading trucks:', err);
      }
      return getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    }
  },

  async getTrucksByOwner(ownerId: string): Promise<Truck[]> {
    const all = await this.getAllTrucks();
    return all.filter(t => t.ownerId === ownerId);
  },

  async getTruckById(truckId: string): Promise<Truck | null> {
    if (isQuotaExhausted()) {
      const all = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
      return all.find(t => t.id === truckId) || null;
    }

    try {
      const docRef = doc(db, TRUCKS_COLLECTION, truckId);
      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) {
        const all = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
        return all.find(t => t.id === truckId) || null;
      }
      return snapshot.data() as Truck;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      const all = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
      return all.find(t => t.id === truckId) || null;
    }
  },

  async createTruck(truckData: Omit<Truck, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const newTruckId = crypto.randomUUID();
    const busterKey = Date.now();
    const dataWithBusting: Record<string, any> = { ...truckData };

    if (dataWithBusting.profileImage) dataWithBusting.profileImage = addCacheBuster(dataWithBusting.profileImage, busterKey);
    if (dataWithBusting.truckPhoto) dataWithBusting.truckPhoto = addCacheBuster(dataWithBusting.truckPhoto, busterKey);
    if (dataWithBusting.logo) dataWithBusting.logo = addCacheBuster(dataWithBusting.logo, busterKey);
    if (dataWithBusting.image) dataWithBusting.image = addCacheBuster(dataWithBusting.image, busterKey);
    if (dataWithBusting.menuPhoto) dataWithBusting.menuPhoto = addCacheBuster(dataWithBusting.menuPhoto, busterKey);
    
    const cleanedData = Object.fromEntries(
      Object.entries(dataWithBusting).filter(([_, v]) => v !== undefined && v !== '')
    );

    const newTruck: Truck = {
      ...cleanedData,
      id: newTruckId,
      createdAt: new Date().toISOString() as any,
      updatedAt: new Date().toISOString() as any
    } as Truck;

    // Cache optimistically
    const cached = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    setCachedCollection(TRUCKS_COLLECTION, [...cached.filter(t => t.id !== newTruckId), newTruck]);

    if (!isQuotaExhausted()) {
      try {
        const truckRef = doc(db, TRUCKS_COLLECTION, newTruckId);
        await setDoc(truckRef, {
          ...cleanedData,
          id: newTruckId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        siteActivityService.logActivityEvent({
          type: 'truck_added',
          title: `New Food Truck Added: ${cleanedData.name || 'Food Truck'}`,
          description: `"${cleanedData.name || 'Food Truck'}" (${cleanedData.cuisine || 'Mobile Kitchen'}) onboarded to the fleet.`,
          actorUid: cleanedData.ownerId,
          targetId: newTruckId,
          targetModule: 'trucks'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[truckService:createTruck] Cloud write quota reached. Truck saved locally.');
        } else {
          console.error('Error creating truck in cloud:', err);
        }
      }
    }
    
    return newTruckId;
  },

  async updateTruck(truckId: string, truckData: Partial<Omit<Truck, 'id' | 'createdAt' | 'updatedAt'>>): Promise<void> {
    const cached = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    const existing = cached.find(t => t.id === truckId);

    // Apply cache-busting timestamp/UUID to profile images when updated
    const busterKey = Date.now();
    const dataWithBusting: Record<string, any> = { ...truckData };

    const bustFieldIfUpdated = (field: 'profileImage' | 'truckPhoto' | 'logo' | 'image' | 'menuPhoto') => {
      if (dataWithBusting[field] !== undefined) {
        const incoming = dataWithBusting[field];
        if (typeof incoming === 'string' && incoming.trim()) {
          const existingVal = existing ? (existing as any)[field] : undefined;
          // If updated, or if incoming lacked cache buster, bust cache with new timestamp
          if (!existingVal || incoming !== existingVal || !incoming.includes('t=')) {
            dataWithBusting[field] = addCacheBuster(incoming, busterKey);
          }
        }
      }
    };

    bustFieldIfUpdated('profileImage');
    bustFieldIfUpdated('truckPhoto');
    bustFieldIfUpdated('logo');
    bustFieldIfUpdated('image');
    bustFieldIfUpdated('menuPhoto');

    if (Array.isArray(dataWithBusting.mediaVault)) {
      dataWithBusting.mediaVault = dataWithBusting.mediaVault.map((asset: any) => {
        if (asset && asset.url && typeof asset.url === 'string') {
          return {
            ...asset,
            url: addCacheBuster(asset.url, busterKey)
          };
        }
        return asset;
      });
    }

    const cleanedData = Object.fromEntries(
      Object.entries(dataWithBusting).filter(([_, v]) => v !== undefined)
    );

    // Bypass write if data hasn't changed
    if (existing && !isDocumentDirty(existing, cleanedData)) {
      return;
    }

    setCachedCollection(
      TRUCKS_COLLECTION,
      cached.map(t => (t.id === truckId ? { ...t, ...cleanedData, updatedAt: new Date().toISOString() as any } : t))
    );

    if (!isQuotaExhausted()) {
      try {
        const truckRef = doc(db, TRUCKS_COLLECTION, truckId);
        await setDoc(truckRef, {
          ...cleanedData,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[truckService:updateTruck] Cloud write quota reached. Truck update saved locally.');
        } else {
          console.error('Error updating truck in cloud:', err);
        }
      }
    }
  },

  async deleteTruck(truckId: string): Promise<void> {
    const cached = getCachedCollection<Truck>(TRUCKS_COLLECTION, FALLBACK_TRUCKS);
    setCachedCollection(TRUCKS_COLLECTION, cached.filter(t => t.id !== truckId));

    if (!isQuotaExhausted()) {
      try {
        const truckRef = doc(db, TRUCKS_COLLECTION, truckId);
        await deleteDoc(truckRef);
        siteActivityService.logActivityEvent({
          type: 'truck_added',
          title: 'Food Truck Removed from Fleet',
          description: `Truck ID ${truckId} was deleted from the platform directory.`,
          targetId: truckId,
          targetModule: 'trucks'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('Error deleting truck in cloud:', err);
        }
      }
    }
  },

  async updateCateringPresets(
    truckId: string, 
    presets: { extrasPresets?: any[]; feeDiscountPresets?: any[] }
  ): Promise<void> {
    const truck = await this.getTruckById(truckId);
    const existingConfig = truck?.cateringPresetConfig || {};
    const updatedConfig = {
      ...existingConfig,
      ...(presets.extrasPresets !== undefined ? { extrasPresets: presets.extrasPresets } : {}),
      ...(presets.feeDiscountPresets !== undefined ? { feeDiscountPresets: presets.feeDiscountPresets } : {}),
    };

    await this.updateTruck(truckId, {
      cateringPresetConfig: updatedConfig
    });
  }
};
