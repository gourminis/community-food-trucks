import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, query, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { MenuItem } from '../types';

const MENU_COLLECTION = 'menuItems';

export const menuItemService = {
  async getMenuByTruck(truckId: string): Promise<MenuItem[]> {
    const q = query(collection(db, MENU_COLLECTION), where('truckId', '==', truckId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as MenuItem).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  },

  async createMenuItem(itemData: Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const newItemId = crypto.randomUUID();
    const itemRef = doc(db, MENU_COLLECTION, newItemId);
    
    const cleanedData = Object.fromEntries(
      Object.entries(itemData).filter(([_, v]) => v !== undefined && v !== '')
    );

    await setDoc(itemRef, {
      ...cleanedData,
      id: newItemId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    
    return newItemId;
  },

  async updateMenuItem(itemId: string, itemData: Partial<Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>>): Promise<void> {
    const itemRef = doc(db, MENU_COLLECTION, itemId);
    
    const cleanedData = Object.fromEntries(
      Object.entries(itemData).filter(([_, v]) => v !== undefined)
    );

    await updateDoc(itemRef, {
      ...cleanedData,
      updatedAt: serverTimestamp()
    });
  },

  async deleteMenuItem(itemId: string): Promise<void> {
    const itemRef = doc(db, MENU_COLLECTION, itemId);
    await deleteDoc(itemRef);
  }
};
