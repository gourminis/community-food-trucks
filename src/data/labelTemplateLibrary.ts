import { KitchenLabel } from '../services/kitchenLabelService';

export interface LabelTemplatePreset {
  id: string;
  title: string;
  description: string;
  category: 'prep' | 'food' | 'qr';
  shelfLifeDays?: number;
  defaultTemp?: string;
  prepItemType?: 'veggies' | 'deli' | 'raw_meat' | 'dairy' | 'custom';
  foodItemName?: string;
  foodItemDescription?: string;
  qrHeaderText?: string;
  qrSubText?: string;
  sheetType: '5160' | '5163';
  fontFamily: 'sans' | 'mono' | 'serif';
  showLogo: boolean;
  showBorder: boolean;
  showTemp: boolean;
}

export const PRESET_LABEL_TEMPLATES: LabelTemplatePreset[] = [
  {
    id: 'prep_veggies',
    title: 'Sliced Veggies & Fresh Produce',
    description: 'Food Safety Prep Label · 3-Day Shelf Life · Keep Below 41°F',
    category: 'prep',
    shelfLifeDays: 3,
    defaultTemp: 'Keep Below 41°F',
    prepItemType: 'veggies',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: true
  },
  {
    id: 'prep_raw_meat',
    title: 'Raw Meats & Poultry',
    description: 'Strict Safety Prep Label · 2-Day Expiration · Keep Below 38°F',
    category: 'prep',
    shelfLifeDays: 2,
    defaultTemp: 'Keep Below 38°F',
    prepItemType: 'raw_meat',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: true
  },
  {
    id: 'prep_sauces',
    title: 'House Sauces & Dressings',
    description: 'Prep Label · 7-Day Shelf Life · Keep Below 41°F',
    category: 'prep',
    shelfLifeDays: 7,
    defaultTemp: 'Keep Below 41°F',
    prepItemType: 'custom',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: true
  },
  {
    id: 'prep_dairy',
    title: 'Cheese & Dairy Prep',
    description: 'Prep Label · 5-Day Shelf Life · Keep Below 40°F',
    category: 'prep',
    shelfLifeDays: 5,
    defaultTemp: 'Keep Below 40°F',
    prepItemType: 'dairy',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: true
  },
  {
    id: 'prep_deli',
    title: 'Sliced Deli Meats & Charcuterie',
    description: 'Prep Label · 4-Day Shelf Life · Keep Below 41°F',
    category: 'prep',
    shelfLifeDays: 4,
    defaultTemp: 'Keep Below 41°F',
    prepItemType: 'deli',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: true
  },
  {
    id: 'food_gourmet_special',
    title: 'Gourmet Special / Menu Item',
    description: 'Standard 5160 Food Item Label · Name, Description & Dietary Note',
    category: 'food',
    foodItemName: 'Gourmet Slider Combo',
    foodItemDescription: 'Wagyu beef slider with cheddar, onions, and house sauce on brioche.',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: false
  },
  {
    id: 'food_ingredient_label',
    title: 'Ingredient & Allergen Label',
    description: 'Standard 5160 Label · Item Ingredients & Allergen Warning',
    category: 'food',
    foodItemName: 'Artisanal Sourdough Sandwich',
    foodItemDescription: 'Flour, Water, Salt, Starter. Contains Wheat/Gluten.',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: false
  },
  {
    id: 'qr_menu_promo',
    title: 'Scan for Menu & Specials',
    description: 'Standard 5160 QR Label · Instant Link to Digital Menu',
    category: 'qr',
    qrHeaderText: 'SCAN FOR MENU',
    qrSubText: 'View daily specials and order ahead',
    sheetType: '5160',
    fontFamily: 'sans',
    showLogo: true,
    showBorder: true,
    showTemp: false
  }
];

export function buildLabelFromPreset(
  preset: LabelTemplatePreset,
  truckId: string,
  truckName?: string,
  truckLogo?: string
): Partial<KitchenLabel> & { truckId: string; name: string } {
  const now = new Date();
  const prepDateStr = now.toISOString().substring(0, 10);
  const prepTimeStr = '08:00';

  const shelfDays = preset.shelfLifeDays || 3;
  const expTimeMs = now.getTime() + shelfDays * 24 * 3600 * 1000;
  const expDateStr = new Date(expTimeMs).toISOString().substring(0, 10);
  const expTimeStr = '18:00';

  return {
    truckId,
    name: preset.title.split('·')[0].trim(),
    category: preset.category,
    sheetType: preset.sheetType,
    fontFamily: preset.fontFamily,
    fontSizeScale: 1.0,
    scaleToFit: true,
    showLogo: preset.showLogo,
    showBorder: preset.showBorder,
    showTemp: preset.showTemp,

    prepItemType: preset.prepItemType || 'custom',
    prepDate: prepDateStr,
    prepTime: prepTimeStr,
    expDate: expDateStr,
    expTime: expTimeStr,
    storageTemp: preset.defaultTemp || 'Keep Below 41°F',

    foodItemName: preset.foodItemName || preset.title,
    foodItemDescription: preset.foodItemDescription || '',

    qrDestination: 'menu',
    customQrUrl: '',
    qrHeaderText: preset.qrHeaderText || 'SCAN FOR MENU',
    qrSubText: preset.qrSubText || '',

    logoUrl: truckLogo || ''
  };
}
