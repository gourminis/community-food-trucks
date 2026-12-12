import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import { MenuItem, Truck } from '../types';
import {
  CustomSignCategory,
  CustomSignConfig
} from './customSignEngine';

// Uses `truck_saved_labels` which grants full ownerId / isTruckOwner / superAdmin CRUD
const COLLECTION_NAME = 'truck_saved_labels';

function stripUndefinedDeep<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return obj;
}

/**
 * Compresses an uploaded Truck or Client Logo while preserving PNG/WebP alpha transparency!
 */
export function compressLogoPreserveAlpha(
  file: File,
  maxDimension = 520
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const src = ev.target?.result as string;
      if (!src) {
        reject(new Error('Could not read image file.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth || img.width || 300;
        let h = img.naturalHeight || img.height || 300;
        if (w > maxDimension || h > maxDimension) {
          if (w >= h) {
            h = Math.max(1, Math.round((h * maxDimension) / w));
            w = maxDimension;
          } else {
            w = Math.max(1, Math.round((w * maxDimension) / h));
            h = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image canvas.'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        // Prefer PNG to preserve crisp vector edges & transparency; fallback to WebP if > 240KB
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 240_000) {
          const webp = canvas.toDataURL('image/webp', 0.88);
          if (webp.startsWith('data:image/webp')) {
            dataUrl = webp;
          }
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Failed to read logo file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Converts live database MenuItem records into grouped CustomSignCategory blocks.
 */
export function buildSignCategoriesFromDatabaseMenu(
  menuItems: MenuItem[],
  maxCategories = 6,
  maxItemsPerCategory = 8
): CustomSignCategory[] {
  const available = (menuItems || []).filter((m) => m.isAvailable !== false);
  const source = available.length > 0 ? available : menuItems || [];

  if (source.length === 0) {
    return [
      {
        id: 'cat_grilled_sandwiches',
        title: 'Grilled Sandwiches',
        subtitle: 'Pressed golden on artisan bakery bread',
        items: [
          {
            id: 'sample_1',
            name: 'Signature Caprese Panini',
            description: 'Fresh mozzarella, heirloom tomato, basil pesto & balsamic glaze on ciabatta.',
            price: 14,
            dietaryTags: ['VEG']
          },
          {
            id: 'sample_2',
            name: 'Smoked Turkey & Gouda Melt',
            description: 'Carved smoked turkey breast, aged gouda, caramelized onions & garlic aioli.',
            price: 15
          }
        ]
      },
      {
        id: 'cat_salads',
        title: 'Salads',
        subtitle: 'Crisp seasonal greens & house-made dressings',
        items: [
          {
            id: 'sample_3',
            name: 'Northwest Harvest Salad',
            description: 'Mixed greens, honeycrisp apple, candied pecans, goat cheese & maple vinaigrette.',
            price: 13,
            dietaryTags: ['GF', 'VEG']
          }
        ]
      },
      {
        id: 'cat_soup',
        title: 'Soup',
        subtitle: 'Simmered fresh daily in small batches',
        items: [
          {
            id: 'sample_4',
            name: 'Roasted Tomato Basil Bisque',
            description: 'Velvety fire-roasted tomatoes, sweet cream, fresh basil & parmesan crostini.',
            price: 8,
            dietaryTags: ['VEG']
          }
        ]
      }
    ];
  }

  const grouped = new Map<string, MenuItem[]>();
  for (const item of source) {
    const catName = (item.category || 'Featured Menu').trim() || 'Featured Menu';
    if (!grouped.has(catName)) {
      grouped.set(catName, []);
    }
    grouped.get(catName)!.push(item);
  }

  const result: CustomSignCategory[] = [];
  let idx = 0;
  for (const [catTitle, items] of grouped.entries()) {
    if (idx >= maxCategories) break;
    result.push({
      id: `cat_${Date.now()}_${idx}`,
      title: catTitle,
      subtitle: '',
      items: items.slice(0, maxItemsPerCategory).map((m, mIdx) => ({
        id: `item_${Date.now()}_${idx}_${mIdx}`,
        sourceMenuItemId: m.id,
        name: m.name,
        description: m.description || '',
        price: m.price,
        dietaryTags: []
      }))
    });
    idx++;
  }

  return result;
}

export interface SignStarterPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
  build: (truck: Truck, menuItems: MenuItem[]) => CustomSignConfig;
}

export const BUILT_IN_SIGN_PRESETS: SignStarterPreset[] = [
  {
    id: 'preset_street_marquee_menu',
    label: 'Bold Street Menu Board',
    badge: '8.5" × 11"',
    description: 'High-impact angled marquee header, oversized logo & window-readable dishes',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — Street Menu Board`,
      purpose: 'menu_board',
      paperSize: 'letter',
      orientation: 'portrait',
      themeId: 'street_marquee',
      paletteId: 'obsidian_ember',
      columns: 1,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: false,
      clientLogoUrl: '',
      clientName: '',
      logoFrameStyle: 'contain_clean',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.2,
      eyebrowText: 'FRESH MADE TO ORDER',
      headlineText: truck.name || 'Our Menu',
      subheadlineText: truck.cuisine || 'Handcrafted Street Fare & Signature Favorites',
      announcementBody: '',
      showPrices: true,
      showDescriptions: true,
      showBorderFrame: false,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 3, 5),
      footerText: 'Please let our crew know of any food allergies prior to ordering.',
      showQrCode: true,
      qrPresetType: 'menu',
      qrUrl: typeof window !== 'undefined' ? `${window.location.origin}/truck/${truck.id}` : '',
      qrCaption: 'Scan for Full Live Menu'
    })
  },
  {
    id: 'preset_private_event_split',
    label: 'Private Corporate Event',
    badge: 'CO-BRANDED',
    description: 'Agency Split-Rail layout: huge Truck × Client logos & hosted menu (no prices)',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — Private Catering Event Sign`,
      purpose: 'private_event',
      paperSize: 'letter',
      orientation: 'portrait',
      themeId: 'split_editorial',
      paletteId: 'midnight_amber',
      columns: 1,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: true,
      clientLogoUrl: '',
      clientName: 'Hosted Client Event',
      logoFrameStyle: 'contain_clean',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.25,
      eyebrowText: 'PRIVATE CATERING MENU',
      headlineText: 'Welcome Team!',
      subheadlineText: `Freshly Prepared On-Site by ${truck.name}`,
      announcementBody: 'Complimentary hosted meal — choose your favorite entrée & side at the window!',
      mealOptionsTagline: 'Choose 2 Items',
      showPrices: false,
      showDescriptions: true,
      showBorderFrame: false,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 3, 4),
      footerText: 'Vegetarian & gluten-friendly options available upon request.',
      showQrCode: false,
      qrPresetType: 'catering',
      qrUrl: typeof window !== 'undefined' ? `${window.location.origin}/truck/${truck.id}` : '',
      qrCaption: 'Book Us For Your Next Event'
    })
  },
  {
    id: 'preset_tabloid_bento_poster',
    label: '11" × 17" Bento Window Poster',
    badge: '11" × 17"',
    description: 'Large 2-column elevated Bento Cards poster for full service-window menus',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — 11x17 Window Menu Poster`,
      purpose: 'menu_board',
      paperSize: 'tabloid',
      orientation: 'portrait',
      themeId: 'sunlit_cards',
      paletteId: 'terracotta_sand',
      columns: 2,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: false,
      clientLogoUrl: '',
      clientName: '',
      logoFrameStyle: 'rounded_card',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.2,
      eyebrowText: 'CHEF CRAFTED STREET KITCHEN',
      headlineText: truck.name || 'Full Menu',
      subheadlineText: truck.cuisine || 'Grilled Sandwiches • Crisp Salads • House Soups',
      announcementBody: '',
      showPrices: true,
      showDescriptions: true,
      showBorderFrame: false,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 6, 8),
      footerText: 'Ask about catering for corporate lunches, weddings & private parties!',
      showQrCode: true,
      qrPresetType: 'menu',
      qrUrl: typeof window !== 'undefined' ? `${window.location.origin}/truck/${truck.id}` : '',
      qrCaption: 'Scan for Schedule & Catering'
    })
  },
  {
    id: 'preset_legal_atelier_bistro',
    label: 'Atelier Bistro (8.5" × 14")',
    badge: 'LEGAL',
    description: 'Editorial warm-ivory magazine layout with Playfair Display serifs',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — Atelier Legal Menu`,
      purpose: 'menu_board',
      paperSize: 'legal',
      orientation: 'portrait',
      themeId: 'editorial_bistro',
      paletteId: 'espresso_gold',
      columns: 1,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: false,
      clientLogoUrl: '',
      clientName: '',
      logoFrameStyle: 'contain_clean',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.25,
      eyebrowText: 'ARTISAN KITCHEN',
      headlineText: truck.name || 'Menu Selections',
      subheadlineText: 'Prepared Fresh Daily with Pacific Northwest Ingredients',
      announcementBody: '',
      showPrices: true,
      showDescriptions: true,
      showBorderFrame: false,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 4, 6),
      footerText: 'Thank you for supporting local food trucks!',
      showQrCode: false,
      qrPresetType: 'menu',
      qrUrl: typeof window !== 'undefined' ? `${window.location.origin}/truck/${truck.id}` : '',
      qrCaption: 'Follow Our Weekly Stops'
    })
  },
  {
    id: 'preset_wedding_gala',
    label: 'Grand Event & Wedding Gala',
    badge: 'BOTANICAL',
    description: 'Champagne celebration sign with delicate botanical line art & arched frame',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — Wedding & Celebration Menu`,
      purpose: 'wedding_event',
      paperSize: 'letter',
      orientation: 'portrait',
      themeId: 'gala_botanical',
      paletteId: 'forest_champagne',
      columns: 1,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: false,
      clientLogoUrl: '',
      clientName: '',
      logoFrameStyle: 'contain_clean',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.15,
      eyebrowText: 'CELEBRATION MENU',
      headlineText: 'Eat, Drink & Celebrate',
      subheadlineText: `Curated Reception Fare by ${truck.name}`,
      announcementBody: '',
      showPrices: false,
      showDescriptions: true,
      showBorderFrame: true,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 3, 3),
      footerText: 'Crafted with love for tonight’s celebration.',
      showQrCode: false,
      qrUrl: '',
      qrCaption: ''
    })
  },
  {
    id: 'preset_craft_charcoal_board',
    label: 'Artisan Charcoal Board',
    badge: 'DARK MODE',
    description: 'Matte obsidian bistro board with glowing cream & gold Fraunces typography',
    build: (truck, menuItems) => ({
      truckId: truck.id,
      truckName: truck.name,
      docKind: 'custom_sign',
      signName: `${truck.name} — Artisan Charcoal Board`,
      purpose: 'daily_specials',
      paperSize: 'letter',
      orientation: 'portrait',
      themeId: 'craft_chalkboard',
      paletteId: 'espresso_gold',
      columns: 1,
      fontScale: 'large',
      showTruckLogo: true,
      truckLogoUrl: truck.logo || truck.profileImage || '',
      showClientLogo: false,
      clientLogoUrl: '',
      clientName: '',
      logoFrameStyle: 'rounded_card',
      coBrandingLayout: 'side_by_side',
      logoScale: 1.2,
      eyebrowText: 'TODAY’S FRESH BOARD',
      headlineText: truck.name || 'Chef’s Menu',
      subheadlineText: truck.cuisine || 'Grilled to Order • Made Fresh Daily',
      announcementBody: '',
      showPrices: true,
      showDescriptions: true,
      showBorderFrame: true,
      categories: buildSignCategoriesFromDatabaseMenu(menuItems, 3, 4),
      footerText: 'Ask about daily specials & gluten-free options!',
      showQrCode: true,
      qrPresetType: 'menu',
      qrUrl: typeof window !== 'undefined' ? `${window.location.origin}/truck/${truck.id}` : '',
      qrCaption: 'Scan for Full Menu'
    })
  }
];

export const customSignService = {
  subscribeToSigns(
    truckId: string,
    ownerId: string | undefined,
    onUpdate: (signs: CustomSignConfig[]) => void
  ): () => void {
    const localKey = `cft_custom_signs_${truckId}`;

    const readLocal = (): CustomSignConfig[] => {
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
      // Query by ownerId when present (matches truck_saved_labels security rules cleanly for owners & admins)
      const q = ownerId
        ? query(collection(db, COLLECTION_NAME), where('ownerId', '==', ownerId))
        : query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId));

      return onSnapshot(
        q,
        (snapshot) => {
          const signs = snapshot.docs
            .map((d) => ({ id: d.id, ...(d.data() as any) }))
            .filter(
              (item) =>
                item.docKind === 'custom_sign' &&
                (!truckId || item.truckId === truckId)
            ) as CustomSignConfig[];

          signs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          try {
            localStorage.setItem(localKey, JSON.stringify(signs));
          } catch {
            // ignore quota
          }
          onUpdate(signs);
        },
        () => {
          onUpdate(readLocal());
        }
      );
    } catch {
      onUpdate(readLocal());
      return () => {};
    }
  },

  async saveSign(
    config: CustomSignConfig,
    ownerId: string
  ): Promise<CustomSignConfig> {
    const id =
      config.id || `sign_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = Date.now();

    const record: CustomSignConfig = stripUndefinedDeep({
      ...config,
      id,
      ownerId,
      docKind: 'custom_sign',
      createdAt: config.createdAt || now,
      updatedAt: now
    });

    const localKey = `cft_custom_signs_${config.truckId}`;
    try {
      const existingRaw = localStorage.getItem(localKey);
      const list: CustomSignConfig[] = existingRaw ? JSON.parse(existingRaw) : [];
      const next = [record, ...list.filter((item) => item.id !== id)];
      localStorage.setItem(localKey, JSON.stringify(next));
    } catch {
      // ignore local storage quota
    }

    await setDoc(doc(db, COLLECTION_NAME, id), record as Record<string, any>, {
      merge: true
    });
    return record;
  },

  async deleteSign(signId: string, truckId: string): Promise<void> {
    const localKey = `cft_custom_signs_${truckId}`;
    try {
      const existingRaw = localStorage.getItem(localKey);
      if (existingRaw) {
        const list: CustomSignConfig[] = JSON.parse(existingRaw);
        localStorage.setItem(
          localKey,
          JSON.stringify(list.filter((s) => s.id !== signId))
        );
      }
    } catch {
      // ignore
    }
    await deleteDoc(doc(db, COLLECTION_NAME, signId));
  }
};
